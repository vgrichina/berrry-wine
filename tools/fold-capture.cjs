'use strict';
// Original-game capture only. Full-state observations never provide a bounded
// footprint or pure-import waiver to the recorder.
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),assert=require('node:assert/strict'),z=require('node:zlib');
// Preserve recorder instance order, including retired instances which remain
// in WARP/SNAP. Live thread-manager rows cannot name that complete set.
function nativeBoundary({batch,guestMilliseconds,work}){
 assert(Number.isSafeInteger(batch)&&batch>=0);
 assert(Number.isSafeInteger(guestMilliseconds)&&guestMilliseconds>=0);
 assert(Array.isArray(work)&&work.length>0);
 const rows={};for(const [index,row]of work.entries()){
  assert.equal(row.instance,index,'all original recorder instances in order');
  assert(Number.isSafeInteger(row.presents)&&row.presents>=0&&row.presents<=0xffffffff);
  rows['instance-'+index]={frameEnds:row.presents};
 }
 return '[replay-boundary] '+JSON.stringify({batch,guestMilliseconds,
  presentation:{guestMs:guestMilliseconds,rows}})+'\n';
}
function install({config,publication,policy}){
 assert(require('node:worker_threads').isMainThread,'capture observes the main recorder');
 assert(path.isAbsolute(config.directory));
 if(config.nativeBoundaryLog!==undefined)assert(path.isAbsolute(config.nativeBoundaryLog)&&path.dirname(config.nativeBoundaryLog)===config.directory,'owned original boundary log');
 if(config.nativeBoundaryLog!==undefined)assert(!fs.existsSync(config.nativeBoundaryLog),'fresh original boundary log');
 assert(publication&&typeof publication.attach==='function');
 const root=path.resolve(__dirname,'..'),dir=config.directory;
 const restorePublication=publication.install();
 const sha=b=>crypto.createHash('sha256').update(b).digest('hex'),S=require(root+'/tools/wasm-replay/wasm-sigs'),L=require(root+'/tools/wasm-replay/log-format'),F=require(root+'/lib/snapshot/format');
 let registry,ctx;const wiring=require(root+'/lib/snapshot/run-wiring'),register=wiring.registerHostSnapshotParts;
 wiring.registerHostSnapshotParts=opts=>{const out=register(opts);registry=opts.ctx.snapshot;ctx=opts.ctx;return out;};
 const R=require(root+'/tools/wasm-replay/record'),create=R.create;
 const capturedCreate=opts=>{
  if(config.expectedUopOpt!==undefined)policy.expected(config.expectedUopOpt);
  assert.equal(opts.from,config.from);assert.equal(opts.to,config.to);assert.equal(opts.memory.buffer.byteLength,536870912);
  for(const key of ['scanRanges','exportScanRanges','scanWriters','pure','heavy'])assert(!opts[key]?.length,'no caller range/name authority: '+key);
  assert(!opts.exportAllocationMap);assert.equal(opts.compression,'gzip');
  if(config.preparedModuleRecovery){
   // Storage authentication only. The recorder still receives and compiles
   // these exact original bytes; no module identity or function is rewritten.
   const P=require(root+'/lib/snapshot/phase-storage');
   const pin=P.identity(config.preparedModuleRecovery);
   assert.equal(pin.sha256,config.preparedModuleRecoverySHA256,'pinned prepared-module recovery recipe');
   const wrapper=JSON.parse(fs.readFileSync(pin.path)),manifest=wrapper.manifest||wrapper;
   const recovered=P.readBuffer(manifest);
   assert(recovered.equals(Buffer.from(opts.wasmBytes)),'EVERY actual recorded module byte');
   P.verified(pin);
   fs.writeFileSync(dir+'/actual-recorded-module.recovery.json',JSON.stringify({
    schema:1,kind:'authenticated-recorded-module-recovery',recipe:pin,
    original:{bytes:recovered.length,sha256:sha(recovered)},
    everyActualModuleByteCompared:true,recovery:'phase-storage.readBuffer(recipe.manifest || recipe); authenticate recipe and original identities before native replay'
   })+'\n',{flag:'wx'});
  }else{
   const moduleFile=dir+'/actual-recorded-module.wasm';fs.writeFileSync(moduleFile,opts.wasmBytes,{flag:'wx'});
  }
  const storageOpts={};if(config.snapshotShadow!==undefined){assert.equal(config.snapshotShadow,'sparse-zero-pages');assert.equal(opts.completeEffectsSerializedWriters,true,'maintained CLI proves exclusive synchronous writer custody');storageOpts.snapshotShadow=config.snapshotShadow;}if(config.snapshotGzipDictionary){const P=require(root+'/lib/snapshot/phase-storage');storageOpts.snapshotGzipDictionary=P.identity(config.rawReferenceBase);}if(config.gzipBoundaryGlobals&&opts.boundaryGlobals){storageOpts.boundaryGlobals=opts.boundaryGlobals+'.gz';storageOpts.boundaryGlobalsCompression='gzip';}
  if(config.zeroAtomicReturns!==undefined){assert.equal(typeof config.zeroAtomicReturns,'boolean');storageOpts.completeEffectsZeroAtomicReturns=config.zeroAtomicReturns;if(config.zeroAtomicReturns)assert.equal(opts.completeEffectsSerializedWriters,true,'zero-atomic proof requires actual maintained serialized writer custody');}
  // The caller installs publication before constructing the recorder.
  const r=create({...opts,...storageOpts,sync:'all',syncExports:'all',syncImports:'all',completeEffects:true,completeEffectsObservers:'crossings',progress:true});
  const parsed=S.parse(opts.wasmBytes),gl=parsed.globals.map(g=>({...g,name:parsed.exports.find(e=>e.kind==='global'&&e.index===g.index&&e.name==='__wrg'+g.index)?.name||parsed.exports.find(e=>e.kind==='global'&&e.index===g.index&&e.name==='__wro'+g.index)?.name||parsed.exports.find(e=>e.kind==='global'&&e.index===g.index)?.name}));assert(gl.every(g=>g.name),'all actual native cells exported');
  const actual=[],NativeInstance=WebAssembly.Instance,instantiate=r.instantiate,mark=r.mark;let collecting=false;
  const proxy=new Proxy(NativeInstance,{construct(target,args){const v=Reflect.construct(target,args);if(collecting)actual.push(v.exports);return v;}});WebAssembly.Instance=proxy;
  // Preserve the supplied identity, including genuinely foreign modules.
  // The maintained CLI privately compiles its exact original module.
  r.instantiate=(given,imports)=>{assert(!collecting);collecting=true;try{return instantiate(given,imports);}finally{collecting=false;}};
  const raw=()=>actual.map((e,instance)=>({instance,globals:gl.map(g=>{const cell=e[g.name];assert(cell instanceof WebAssembly.Global);const value=cell.value;assert(!(typeof value==='number'&&Number.isNaN(value)),'NaN needs raw storage proof');return{index:g.index,name:g.name,type:g.type,mutable:g.mutable,words:L.valueWords(g.type,value)};})}));
  function endpoint(name,batch){
   assert(actual.length&&registry);const memory=Buffer.from(opts.memory.buffer),before=sha(memory),rows=raw(),parts=registry.save({batch});
   const work=actual.map((e,instance)=>{const supported=typeof e.delphi_copy_attempts==='function';return{instance,guestTid:e.get_current_thread_id(),executingCounterSchema:supported?'copyrecord-executing-v1':'UNAVAILABLE in original paired control',executingCopyRecord:supported?{attempts:e.uop_dfold_stat(4),accepted:e.uop_dfold_stat(5),fallback:e.uop_dfold_stat(6)}:null,semanticCopyRecordAttempts:supported?e.delphi_copy_attempts():null,opt:e.get_uop_opt()>>>0,steps:e.get_steps(),blocks:e.get_blocks_now(),lastRunBlocks:e.get_last_run_blocks(),api:e.get_api_calls?e.get_api_calls():null,presents:e.get_present_frame_ends()};});
   if(config.expectedUopOpt!==undefined)policy.admit(work,config.expectedUopOpt);
   F.writeSnapshot(dir+'/'+name+'-host.wasnap',parts.map(p=>({tag:'HOST',id:p.id,data:Buffer.concat([Buffer.from(JSON.stringify({v:p.version})),Buffer.from([0]),F.encodeHost(p.json,p.blobs)]),compress:true})),{base:config.rawReferenceBase,maxOutputBytes:config.hostMaximumBytes,minimumFreeBytes:config.minimumFreeBytes});
   const encoded=Buffer.from(JSON.stringify(rows));fs.writeFileSync(dir+'/'+name+'-all-raw-globals.json.gz',z.gzipSync(encoded),{flag:'wx'});
   const guestMilliseconds=config.nativeBoundaryLog===undefined?null:ctx.pitNowMs();
   assert.deepEqual(raw(),rows);assert.deepEqual(registry.save({batch}),parts);assert.equal(sha(memory),before,'full512 observer pure');
   fs.writeFileSync(dir+'/'+name+'-work.json',JSON.stringify({name,batch,at:new Date().toISOString(),moduleSHA256:sha(opts.wasmBytes),memoryBytes:memory.length,memorySHA256:before,memoryHash:L.hashWords(new Uint32Array(opts.memory.buffer),0,opts.memory.buffer.byteLength/4),emittedEventCounts:r.report().counts,instances:actual.length,allActualGlobalsPerInstance:gl.length,rawGlobalsSHA256:sha(encoded),observerPure:true,work,hostParts:parts.map(p=>({id:p.id,version:p.version,jsonSHA256:sha(JSON.stringify(p.json)),blobs:p.blobs.map(b=>({bytes:b.byteLength,sha256:sha(b)}))})),memoryRecovery:'Exact original recorder SNAP, every recorded MEM event and END retained in WARP; no duplicate full capsule.'},null,2)+'\n',{flag:'wx'});
   if(config.nativeBoundaryLog!==undefined){assert.equal(ctx.pitNowMs(),guestMilliseconds,'published clock observation is pure');return{batch,guestMilliseconds,work};}
  }
  r.mark=(kind,batch,...args)=>{let boundary;if(kind===L.MARK_BATCH&&batch===opts.from)boundary=endpoint('START',batch);if(kind===L.MARK_BATCH&&batch===opts.to)boundary=endpoint('MARK',batch);if(boundary)fs.appendFileSync(config.nativeBoundaryLog,nativeBoundary(boundary));const v=mark(kind,batch,...args);if(kind===L.MARK_BATCH&&batch===opts.to)endpoint('actualEND',batch);return v;};
  publication.attach(r,dir+'/scanner-joins.json',()=>{assert.equal(WebAssembly.Instance,proxy);WebAssembly.Instance=NativeInstance;});
  return r;
 };
 R.create=capturedCreate;
 const capturedRegister=wiring.registerHostSnapshotParts;
 return()=>{assert.equal(R.create,capturedCreate,'restore capture after outer recorder adapters');assert.equal(wiring.registerHostSnapshotParts,capturedRegister);R.create=create;wiring.registerHostSnapshotParts=register;restorePublication();};
}
module.exports={install,nativeBoundary};

