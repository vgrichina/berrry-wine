'use strict';
// Generated synthetic data only. No retained runs/raw decoded WARP. Two 64KiB
// memory banks, two instances, all four supported scalar global types. Native
// launches are sequential and require caller's finite weighted-slot custody.
const fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const assert=require('node:assert/strict'),crypto=require('node:crypto'),zlib=require('node:zlib');
const C=require('../tools/perf-compressed-endpoint-consumer.cjs');
const O=require('../tools/perf-original-observer.cjs');
const {createSnapshotRegistry}=require('../lib/snapshot/registry.js');
const P=require('../tools/perf-suite.js'),S=require('../tools/wasm-replay/wasm-sigs.js'),L=require('../tools/wasm-replay/log-format.js');
const W=require('../lib/snapshot/wasm-state.js'),F=require('../lib/snapshot/format.js'),codec=require('../lib/snapshot/codec.js');
const Recorder=require('../tools/wasm-replay/record.js'),{compile}=require('../tools/watx.js');
const out=process.argv.find(a=>a.startsWith('--out='))?.slice(6), native=process.argv.includes('--native');
const gdiMode=process.argv.includes('--gdi');
const root=out?path.resolve(out):fs.mkdtempSync(path.join(os.tmpdir(),'original-observer-'));
if(out)fs.mkdirSync(root); // NEW only; preserve every historical failure.
const hash=b=>crypto.createHash('sha256').update(b).digest('hex');
let checks=0;
function test(name,fn){fn();checks++;console.log('PASS '+name);}
const replace=(file,bytes)=>{const tmp=file+'.new-'+crypto.randomUUID();fs.writeFileSync(tmp,bytes,{flag:'wx'});fs.renameSync(tmp,file);};
const write=(file,value)=>replace(file,JSON.stringify(value,null,2));
const snapshotDonors=new Map();
function snapshotWrite(file,chunks){
  F.writeSnapshot(file,chunks);
  // Storage reuse only, after the full writer closed. All equality checks
  // below still parse/read the exact independent bytes from their own path.
  const bytes=fs.readFileSync(file),key=bytes.length+':'+hash(bytes),donor=snapshotDonors.get(key);
  if(donor&&fs.existsSync(donor)&&fs.readFileSync(donor).equals(bytes)){
    const tmp=file+'.same-'+crypto.randomUUID();fs.linkSync(donor,tmp);fs.renameSync(tmp,file);
    assert(fs.readFileSync(file).equals(bytes));
  }else snapshotDonors.set(key,file);
}
const pin=(base,name)=>({path:name,sha256:hash(fs.readFileSync(path.join(base,name)))});
if(process.argv.includes('--empty-midi')) {
  try {emptyMidiMain();}finally{if(!out)fs.rmSync(root,{recursive:true,force:true});}
} else if(process.argv.includes('--interpreter')) {
  interpreterMain().catch(e=>{console.error(e);process.exitCode=1;}).finally(()=>{if(!out)fs.rmSync(root,{recursive:true,force:true});});
} else {
const base=Buffer.from(compile(`
 (import "host" "memory" (memory 2 2 shared))
 (import "host" "input" (func $input (param i32) (result i32)))
 (global $tick (mut i32) (i32.const 0))
 (global $present (mut i32) (i32.const 0))
 (global $big (mut i64) (i64.const 9223372036854775807))
 (global $single (mut f32) (f32.const -0))
 (global $double (mut f64) (f64.const 1.25))
 (func (export "get_tick_count") (result i32) (global.get $tick))
 (func (export "get_present_frame_ends") (result i32) (global.get $present))
 (func (export "consume") (param $k i32) (effects) (result i32)
   (i32.atomic.load8_u (i32.const 65536)))
 (func (export "run") (effects)
   (global.set $tick (i32.add (global.get $tick) (i32.const 5000)))
   (global.set $present (i32.add (global.get $present) (i32.const 1)))
   (global.set $big (i64.add (global.get $big) (i64.const 1)))
   (global.set $single (f32.add (global.get $single) (f32.const 0.5)))
   (global.set $double (f64.add (global.get $double) (f64.const -0.25)))
   (i32.store (i32.const 0) (call $input (i32.or (global.get $tick) (i32.const -2147483648)))))
`,new Map(),{mode:'production'}).wasmBinary);
const wasm=W.prepareModuleBytes(base),sigs=S.parse(wasm),gl=sigs.globals.filter(g=>g.mutable),baseGl=W.mutableGlobals(base);
const Native={Module:WebAssembly.Module,Memory:WebAssembly.Memory,Instance:WebAssembly.Instance};

// Three genuinely separate executions: raw native transition oracle, original
// bridge, then recorder+bridge. Neither original bridge execution calls replay.
const hostParts=[{id:'clock',version:1},{id:'run-loop',version:1},...Array.from({length:17},(_,i)=>({id:'authored-host-part-'+i,version:i+1}))];
const instances=[{kind:'main',tid:0},{kind:'coop',tid:7}];
function saveSnapshot(dir,b,memory,inst){
  const clock={tick:{batch:b-1,callsInBatch:0,lastTick:(b-1)*5000,pausedMs:0},epoch:{batch:0,ms:0,step:5000},readers:null,startup:{active:false,offset:0}};
  const saved={memory:W.saveMemory(memory).data,globals:W.saveGlobals(inst.map(x=>x.exports),baseGl)};
  const chunks=[{tag:'META',data:Buffer.from(JSON.stringify({format:1,batch:b,moduleSha:hash(base),gexport:1,schema:codec.digest(hostParts.map(p=>[p.id,p.version])),parts:hostParts.map(p=>p.id),instances,fingerprint:['SYNTHETIC TWO INSTANCE ONLY']}))},
    {tag:'MEMM',data:saved.memory},{tag:'GLOB',data:Buffer.from(JSON.stringify(saved.globals))}];
  for(const p of hostParts){const enc=codec.encode(p.id==='clock'?clock:{scheduledInputs:[],heldKeys:[]});chunks.push({tag:'HOST',id:p.id,data:Buffer.concat([Buffer.from(JSON.stringify({v:p.version})+'\0'),F.encodeHost(enc.json,enc.blobs)])});}
  const file=path.join(dir,b===2?'start.wasnap':'end.wasnap');snapshotWrite(file,chunks);return {file,saved};
}
function originalExecution(mode,dir,transient=null,optimized=true,blockCrossings=false) {
  fs.mkdirSync(dir);const memory=new Native.Memory({initial:2,maximum:2,shared:true}),bytes=new Uint8Array(memory.buffer),inst=[];
  bytes[bytes.length-1]=35;
  const input=path.join(dir,'input.json');fs.writeFileSync(input,'[]\n');
  const registry=createSnapshotRegistry();
  const bridge=mode==='raw'?null:O.create({sourceBytes:base,memory,input,registry,startBatch:2,endBatch:4,serializedWriters:true,optimized,blockCrossings,
    sourceFiles:['host.js','test/run.js','lib/snapshot/session.js','test/perf-original-observer.cjs'].map(p=>path.resolve(__dirname,'..',p))});
  // Production registers scheduler parts after module bootstrap.
  for(const p of hostParts)registry.state(p.id,{}, {version:p.version});
  const rec=mode==='record'?Recorder.create({file:path.join(dir,'window.warp.gz'),wasmBytes:wasm,memory,maxPages:2,from:2,to:4,
    compression:'gzip',outputBudget:1024*1024,segmentBytes:128,scanThreads:0,sync:'all',guest:null}):null;
  for(let i=0;i<2;i++){
    const imports={host:{memory,input:k=>{
      for(let j=0;j<288;j++)bytes[65536+j]=(k+j)&255;
      const ref=transient?.global!==undefined?inst[0].exports['__wrg'+transient.global]:null,old=ref?.value;
      if(ref)ref.value=typeof old==='bigint'?old+1n:old+1;
      if(transient?.memory)bytes[bytes.length-2]=71;
      const answer=inst[1].exports.consume(k);
      if(ref)ref.value=old;if(transient?.memory)bytes[bytes.length-2]=0;
      return answer | 0x80000000;
    }}};
    inst.push(bridge?bridge.instantiate(imports,rec?{instantiate:(m,i)=>rec.instantiate(m,i)}:{}):new Native.Instance(new Native.Module(wasm),imports));
  }
  const endpoints=[],saved=[];
  for(let b=0;b<=4;b++){
    if(b<2){if(rec)rec.mark(1,b);continue;}
    let snap;
    if(transient?.boundaryHostMemory&&b>=3)bytes[60000]=b===3?23:47;
    if(b===2||b===4){
      // Independent direct reads, not observer.state(), inspect every byte and
      // every actual mutable global before the adapter consumes the snapshot.
      endpoints.push({batch:b,memoryBytes:memory.buffer.byteLength,memorySha256:hash(Buffer.from(memory.buffer)),rows:inst.map((x,instance)=>({instance,
        globals:gl.map(g=>({index:g.index,type:g.type,words:L.valueWords(g.type,x.exports['__wrg'+g.index].value)}))}))});
      snap=saveSnapshot(dir,b,memory,inst);saved.push(snap.saved);
    }
    const bd={batch:b,snapshot:snap?.file,boundary:snap?{batch:b,guestMilliseconds:(b-1)*5000,presentation:{guestMs:(b-1)*5000,logical:null,rows:{main:{frameEnds:b-2},T7:{frameEnds:b-2}}}}:undefined};
    if(bridge){if(transient?.edit)transient.edit({bd,registry,input,snap,bridge,batch:b});
      if(!(transient?.missingMark&&b===3))bridge.boundary(bd);
      if(transient?.duplicateMark&&b===2)bridge.boundary(bd);
    }
    if(rec)rec.mark(1,b);if(b===4)break;
    if(transient?.boundaryHostMemory&&b===3)bytes[60000]=99;
    inst.forEach(x=>x.exports.run());
  }
  if(rec){rec.finish();assert.ok(!rec.report().error,rec.report().error);}
  const observation=bridge?.finish();if(observation)assert.deepEqual(observation.endpoints,endpoints);
  return {endpoints,saved,observation};
}
function fixture(){
  const dir=path.join(root,'fixture');fs.mkdirSync(dir);
  const raw=originalExecution('raw',path.join(root,'raw-original'));
  const original=originalExecution('observe',path.join(root,'observed-original'));
  test('compact original evidence preserves complete live proof and cannot grant recovered authority',()=>{
    const P=require('../tools/perf-proof-storage.cjs'),directory=path.join(root,'compact-evidence');
    O.writeEvidence(directory,original.observation,{compact:true});
    const disk=P.read(path.join(directory,'original.json.gz'));
    assert.deepEqual(disk,original.observation);O.authenticate(original.observation);
    assert.throws(()=>O.authenticate(disk),/live original/);
    const receipt=JSON.parse(fs.readFileSync(path.join(directory,'original.json.gz.recovery.json')));
    assert.equal(receipt.plainBytes,Buffer.byteLength(JSON.stringify(disk)+'\n'));
    assert.equal(receipt.plainSha256,hash(Buffer.from(JSON.stringify(disk)+'\n')));
    assert.equal(receipt.source.sha256,hash(fs.readFileSync(receipt.source.path)));
  });
  const recorded=originalExecution('record',path.join(root,'recorded-original'));
  const unoptimized=originalExecution('observe',path.join(root,'unoptimized-original'),null,false);
  for(const key of ['endpoints','crossings','inputCoverage'])assert.deepEqual(original.observation[key],unoptimized.observation[key]);
  const blocks=originalExecution('observe',path.join(root,'blocks-original'),null,true,true);
  const blocksRecorded=originalExecution('record',path.join(root,'blocks-recorded'),null,true,true);
  test('full-block original/record crossing proof and independently full-scanned coverage',()=>{
    assert.deepEqual(blocks.observation.crossings,blocksRecorded.observation.crossings);
    for(const key of ['endpoints','inputCoverage']){
      assert.deepEqual(blocks.observation[key],unoptimized.observation[key]);
      assert.deepEqual(blocks.observation[key],blocksRecorded.observation[key]);
    }
  });
  for(const [j,transient] of [{memory:true},...gl.map(g=>({global:g.index}))].entries()){
    const observed=originalExecution('observe',path.join(root,'block-transient-'+j),transient,true,true);
    const eager=originalExecution('observe',path.join(root,'eager-transient-'+j),transient,false);
    test('full-block transient memory/global '+j+' preserves endpoint and exact input coverage',()=>{
      assert.deepEqual(observed.observation.endpoints,blocks.observation.endpoints);
      assert.notEqual(observed.observation.crossings.sha256,blocks.observation.crossings.sha256);
      assert.deepEqual(observed.observation.inputCoverage,eager.observation.inputCoverage);
    });
  }
  test('endpoint synchronization preserves exact original coverage across intermediate host writes',()=>{
    const o=originalExecution('observe',path.join(root,'boundary-host-original'),{boundaryHostMemory:true});
    const r=originalExecution('record',path.join(root,'boundary-host-record'),{boundaryHostMemory:true});
    for(const key of ['endpoints','crossings','inputCoverage'])assert.deepEqual(o.observation[key],r.observation[key]);
    assert.deepEqual(C.audit(path.join(root,'boundary-host-record/window.warp.gz'),wasm,1024*1024).inputCoverage,o.observation.inputCoverage);
    const eager=originalExecution('observe',path.join(root,'boundary-host-eager'),{boundaryHostMemory:true},false);
    const blocks=originalExecution('observe',path.join(root,'boundary-host-blocks'),{boundaryHostMemory:true},true,true);
    for(const key of ['endpoints','inputCoverage']){
      assert.deepEqual(o.observation[key],eager.observation[key]);assert.deepEqual(blocks.observation[key],eager.observation[key]);
    }
    assert.notEqual(o.observation.inputCoverage.sha256,original.observation.inputCoverage.sha256);
  });
  const current=C.observer;
  // Historical canonical serializer is an independent byte-format oracle;
  // changing the fast path must not silently change existing proof chains.
  const fast="json([chain,kind,name,inst,phase,value]).slice(0,-1)+','+JSON.stringify(observed)+']'";
  assert.ok(current.toString().includes(fast));
  C.observer=Function('return ('+current.toString().replace(fast,'json([chain,kind,name,inst,phase,value,observed])')+')')();
  try{
    const legacy=originalExecution('observe',path.join(root,'legacy-serializer'));
    for(const key of ['endpoints','crossings','inputCoverage'])assert.deepEqual(original.observation[key],legacy.observation[key]);
  }finally{C.observer=current;}
  assert.deepEqual(original.endpoints,raw.endpoints);assert.deepEqual(original.saved,raw.saved);
  assert.deepEqual(recorded.endpoints,raw.endpoints);assert.deepEqual(recorded.saved,raw.saved);
  assert.deepEqual(recorded.observation.crossings,original.observation.crossings);
  assert.deepEqual(recorded.observation.inputCoverage,original.observation.inputCoverage);
  for(const n of fs.readdirSync(path.join(root,'recorded-original')))if(n.startsWith('window.'))fs.copyFileSync(path.join(root,'recorded-original',n),path.join(dir,n));
  fs.writeFileSync(path.join(dir,'base.wasm'),base);fs.writeFileSync(path.join(dir,'module.wasm'),wasm);
  fs.writeFileSync(path.join(dir,'input.json'),'[]\n');
  write(path.join(dir,'host-schema.json'),{schemaVersion:1,parts:hostParts});
  const schema=codec.digest(hostParts.map(p=>[p.id,p.version]));
  const instances=[{kind:'main',tid:0},{kind:'coop',tid:7}];
  for(const [n,b] of [2,4].entries()){
    const clock={tick:{batch:b-1,callsInBatch:0,lastTick:(b-1)*5000,pausedMs:0},epoch:{batch:0,ms:0,step:5000},readers:null,startup:{active:false,offset:0}};
    const chunks=[{tag:'META',data:Buffer.from(JSON.stringify({format:1,batch:b,moduleSha:hash(base),gexport:1,schema,parts:hostParts.map(p=>p.id),instances,fingerprint:['SYNTHETIC TWO INSTANCE ONLY']}))},
      {tag:'MEMM',data:original.saved[n].memory},{tag:'GLOB',data:Buffer.from(JSON.stringify(original.saved[n].globals))}];
    for(const p of hostParts){const enc=codec.encode(p.id==='clock'?clock:{scheduledInputs:[],heldKeys:[]});chunks.push({tag:'HOST',id:p.id,data:Buffer.concat([Buffer.from(JSON.stringify({v:p.version})+'\0'),F.encodeHost(enc.json,enc.blobs)])});}
    snapshotWrite(path.join(dir,n?'end.wasnap':'start.wasnap'),chunks);
  }
  const parsed=C.audit(path.join(dir,'window.warp.gz'),wasm,65536), work={startBatch:2,endBatch:4,replayCalls:4,guestMilliseconds:10000,presentedFrames:4,guestClock:'virtual',presentSource:'presentation-events'};
  const originalObservation={schemaVersion:1,kind:'original-full-state-observation',inputSha256:pin(dir,'input.json').sha256,...original.observation};
  write(path.join(dir,'original.json'),originalObservation);
  write(path.join(dir,'source.json'),original.observation.producer.sources.map(p=>({path:p.path.replace(/^.*\/wine-assembly\//,''),sha256:p.sha256})));
  fs.writeFileSync(path.join(dir,'boundaries.log'),[2,4].map(b=>'[replay-boundary] '+JSON.stringify({batch:b,guestMilliseconds:(b-1)*5000,presentation:{guestMs:(b-1)*5000,logical:null,rows:{main:{frameEnds:b-2},T7:{frameEnds:b-2}}}})).join('\n')+'\n');
  const replayTransport={compression:'gzip',manifest:pin(dir,'window.warp.gz.transport.json'),maxSegmentBytes:65536,cpuScope:'transport-host-and-native-shell'};
  const recipe={schemaVersion:1,kind:'game-measurement',app:'fixture',commit:'a'.repeat(40),sourcePatch:null,batch:{requested:2,slide:0,actual:2},
    input:pin(dir,'input.json'),snapshot:pin(dir,'start.wasnap'),wasm:pin(dir,'module.wasm'),replay:pin(dir,'window.warp.gz'),replayTransport,work};
  const expected=Object.fromEntries(['counts','hash','firstMark','lastMark','runCalls'].map(k=>[k,parsed[k]]));
  const logs=['base.wasm','end.wasnap','source.json','host-schema.json','original.json','boundaries.log'].map(n=>pin(dir,n));
  // Schema assertions exercise production guards; fixture is never submitted
  // as gameplay or measurement evidence. It remains synthetic test data.
  const evidence={schemaVersion:1,kind:'game-capture',synthetic:false,route:'gameplay',verification:'reviewed',snapshotRestored:true,replayVerified:true,hermetic:true,
    captureCommand:'SYNTHETIC TEST ONLY',reviewedBy:'SYNTHETIC TEST ONLY',app:recipe.app,commit:recipe.commit,sourcePatchSha256:null,work,logs,replayTransport,replayWindow:expected};
  for(const k of ['input','snapshot','wasm','replay'])evidence[k+'Sha256']=recipe[k].sha256;
  write(path.join(dir,'capture.json'),evidence);recipe.evidence=pin(dir,'capture.json');write(path.join(dir,'recipe.json'),recipe);
  const request={schemaVersion:1,kind:'compressed-endpoint-request',recipeDirectory:dir};
  for(const [k,n] of Object.entries({sourceBase:'base.wasm',endSnapshot:'end.wasnap',sourceManifest:'source.json',hostSchema:'host-schema.json',originalObservation:'original.json',boundaryLog:'boundaries.log'}))request[k]=pin(dir,n);
  write(path.join(dir,'request.json'),request);return {dir,request,parsed,expected,originalObservation};
}
let mutation=0;
function fresh(f,edit){const d=path.join(root,'mutation-'+mutation++);fs.mkdirSync(d);const dir=path.join(d,'fixture');fs.mkdirSync(dir);
  // Immutable fixture inputs are shared. Every mutation below replaces its
  // own pathname atomically, so no write can modify the donor or another case.
  for(const n of fs.readdirSync(f.dir))fs.linkSync(path.join(f.dir,n),path.join(dir,n));
  const r=JSON.parse(fs.readFileSync(path.join(dir,'recipe.json'))),e=JSON.parse(fs.readFileSync(path.join(dir,'capture.json'))),q=structuredClone(f.request);q.recipeDirectory=dir;
  const api={dir,r,e,q,edit(name,fn){const file=path.join(dir,name),v=JSON.parse(fs.readFileSync(file));fn(v);write(file,v);
    for(const x of e.logs)if(x.path===name)x.sha256=pin(dir,name).sha256;
    for(const k of Object.keys(q))if(q[k]?.path===name)q[k]=pin(dir,name);
  }};edit(api);
  e.replayTransport=r.replayTransport;e.work=r.work;
  write(path.join(dir,'capture.json'),e);r.evidence=pin(dir,'capture.json');write(path.join(dir,'recipe.json'),r);return q;
}
async function main(){
  for(const n of [0,1,55,56,63,64,65,257,131072])test('portable SHA256 byte length '+n,()=>{const b=Buffer.alloc(n);for(let i=0;i<n;i++)b[i]=(i*73+19)&255;assert.equal(C.portableSha(b),hash(b));});
  const f=fixture();
  test('compressed original request consumes identical complete proof and retains its exact pin',()=>{
    const request=fresh(f,a=>{
      const file=path.join(a.dir,'original.json.gz');require('../tools/perf-proof-storage.cjs').write(file,f.originalObservation);
      const compressed=pin(a.dir,'original.json.gz');a.e.logs=a.e.logs.map(p=>p.path==='original.json'?compressed:p);a.q.originalObservation=compressed;
    });
    const inputs=C.loadRequest(request);assert.deepEqual(inputs.original,f.originalObservation);C.observeNode(inputs);
  });
  test('valid multi-instance full memory/globals independent original execution',()=>{const i=C.loadRequest(f.request);C.observeNode(i);assert.equal(i.parsed.counts.insts,2);assert.ok(JSON.parse(fs.readFileSync(path.join(f.dir,'window.warp.gz.transport.json'))).segments.length>1);});
  for(const at of [0,1]){
    test('memory endpoint '+at,()=>assert.throws(()=>C.loadRequest(fresh(f,a=>a.edit('original.json',v=>{v.endpoints[at].memorySha256='0'.repeat(64);}))),/memory/));
    for(const instance of [0,1])for(const [j,g] of gl.entries())test('endpoint '+at+' instance '+instance+' global type '+g.type+' index '+g.index,()=>assert.throws(()=>C.loadRequest(fresh(f,a=>a.edit('original.json',v=>{v.endpoints[at].rows[instance].globals[j].words[0]^=1;}))),/global/));
  }
  const changes=[
    ['duration outside 8..12sec',a=>{a.r.work.guestMilliseconds=7999;},/integer/],
    ['valid-range duration tampering',a=>{a.r.work.guestMilliseconds=9000;},/duration/],
    ['presentation denominator tampering',a=>{a.r.work.presentedFrames++;},/denominator/],
    ['input artifact tampering',a=>replace(path.join(a.dir,'input.json'),'[1]'),/SHA-256/],
    ['input coverage tampering',a=>a.edit('original.json',v=>{v.inputCoverage.sha256='0'.repeat(64);}),/coverage/],
    ['evidence crossing tampering',a=>{a.e.replayWindow.counts.icalls++;},/audit/],
    ['marks tampering',a=>{a.e.replayWindow.lastMark++;},/audit/],
    ['run calls tampering',a=>{a.e.replayWindow.runCalls++;},/audit/],
    ['missing original evidence pin',a=>{a.e.logs.pop();},/pin/],
    ['host version tampering',a=>a.edit('host-schema.json',v=>{v.parts[0].version++;}),/schema/],
    ['host part missing',a=>a.edit('host-schema.json',v=>{v.parts.pop();}),/schema/],
    ['source manifest incomplete',a=>a.edit('source.json',v=>{v.shift();}),/manifest/],
  ];
  for(const [name,edit,error] of changes)test(name,()=>assert.throws(()=>C.loadRequest(fresh(f,edit)),error));
  test('presentation instance omitted',()=>assert.throws(()=>C.loadRequest(fresh(f,a=>{
    const file=path.join(a.dir,'boundaries.log');let text=fs.readFileSync(file,'utf8').replace(/,"T7":\{"frameEnds":0\}/,'');replace(file,text);
    a.e.logs.find(p=>p.path==='boundaries.log').sha256=pin(a.dir,'boundaries.log').sha256;a.q.boundaryLog=pin(a.dir,'boundaries.log');
  })),/presentation/));
  for(const [name,change,error] of [
    ['missing segment',(m,p)=>fs.unlinkSync(p+'.s1'),/ENOENT/],
    ['truncated segment',(m,p)=>{const s=m.segments.at(-1),file=s.index?p+'.s'+s.index:p;replace(file,fs.readFileSync(file).subarray(0,s.gzipBytes-3));},/file size/],
    ['extra segment',(m,p)=>fs.writeFileSync(p+'.s'+m.segments.length,'extra'),/unmanifested/],
    ['extra nonconsecutive segment',(m,p)=>fs.writeFileSync(p+'.s999','extra'),/extra/],
    ['decoded digest',(m)=>{m.segments.at(-1).sha256='0'.repeat(64);},/decoded digest/],
    ['length cap',(m)=>{m.segments.at(-1).bytes=65540;},/size limit/],
    ['chain link',(m,p)=>{const row=m.segments[1],file=p+'.s1',b=zlib.gunzipSync(fs.readFileSync(file));b.writeUInt32LE(99,4);const packed=zlib.gzipSync(b);replace(file,packed);Object.assign(row,{sha256:hash(b),gzipSha256:hash(packed),gzipBytes:packed.length});},/linkage/],
  ])test(name,()=>assert.throws(()=>C.loadRequest(fresh(f,a=>{
    const p=path.join(a.dir,'window.warp.gz'),file=p+'.transport.json',m=JSON.parse(fs.readFileSync(file));change(m,p);write(file,m);a.r.replayTransport.manifest=pin(a.dir,'window.warp.gz.transport.json');
  })),error));
  const inputs=C.loadRequest(f.request),actual=C.observeNode(inputs);
  test('original adapter full canonical registry includes all 19 parts',()=>assert.equal(inputs.original.producer.hostSchema.parts.length,19));
  for(const transient of [{memory:true},...baseGl.map(g=>({global:g.index}))])test('LIVE original adapter observes reverted transient '+JSON.stringify(transient),()=>{
    const o=originalExecution('observe',path.join(root,'transient-'+mutation++),transient).observation;
    const plain=originalExecution('observe',path.join(root,'transient-plain-'+mutation++),transient,false).observation;
    for(const key of ['endpoints','crossings','inputCoverage'])assert.deepEqual(o[key],plain[key]);
    assert.deepEqual(o.endpoints,inputs.original.endpoints);assert.notDeepEqual(o.crossings,inputs.original.crossings);
    const expected={...inputs,original:{...inputs.original,crossings:o.crossings}};assert.throws(()=>C.validateObservation(actual,expected),/crossing state/);
  });
  for(const [name,edit,error] of [
    ['timestamp',({bd})=>{if(bd.boundary)bd.boundary.guestMilliseconds++;},/clock/],
    ['present count',({bd})=>{if(bd.boundary)bd.boundary.presentation.rows.T7.frameEnds++;},/presentation/],
    ['host schema',({registry})=>{registry.get('run-loop').version++;},/schema/],
    ['independent input',({input})=>fs.writeFileSync(input,'[1]'),/input.*source/],
    ['GDI unsupported',({bd})=>{if(bd.boundary)bd.boundary.presentation.gdiDisplay={changes:1};},/GDI unsupported/],
    ['memory bank omitted',({snap})=>{if(snap){const c=F.readSnapshot(snap.file),m=c.find(c=>c.tag==='MEMM'),copy=new WebAssembly.Memory({initial:2,maximum:2,shared:true});W.restoreMemory(copy,m.data);new Uint8Array(copy.buffer)[copy.buffer.byteLength-1]=0;m.data=W.saveMemory(copy).data;snapshotWrite(snap.file,c);}},/memory/],
    ['HOST version',({snap})=>{if(snap){const c=F.readSnapshot(snap.file),p=c.find(c=>c.tag==='HOST'&&c.id==='run-loop'),z=p.data.indexOf(0);p.data=Buffer.concat([Buffer.from('{"v":9}\0'),p.data.subarray(z+1)]);snapshotWrite(snap.file,c);}},/version/],
    ['global omitted',({snap})=>{if(snap){const c=F.readSnapshot(snap.file),g=c.find(c=>c.tag==='GLOB');const v=JSON.parse(g.data);v[1].pop();g.data=Buffer.from(JSON.stringify(v));snapshotWrite(snap.file,c);}},/global/],
  ])test('LIVE original refuses '+name,()=>assert.throws(()=>originalExecution('observe',path.join(root,'negative-'+mutation++),{edit}),error));
  for(const key of ['missingMark','duplicateMark'])test('LIVE original refuses '+key,()=>assert.throws(()=>originalExecution('observe',path.join(root,'negative-'+mutation++),{[key]:true}),/loop top/));
  for(const delta of [-2,2,-1])test('original crossing missing/duplicate/truncated '+delta,()=>assert.throws(()=>C.loadRequest(fresh(f,a=>a.edit('original.json',v=>{v.crossings.events+=delta;}))),/crossings/));

  test('changed then reverted crossing memory state fails despite identical endpoints',()=>{
    const fake=structuredClone(actual);fake.proof.crossings.sha256='0'.repeat(64);assert.throws(()=>C.validateObservation(fake,inputs),/crossing state/);
    const o=C.observer(Native,sigs,hash,L.valueWords),memory=new o.webAssembly.Memory({initial:2,maximum:2,shared:true}),arr=new Uint8Array(memory.buffer);
    let inst;inst=new o.webAssembly.Instance(new Native.Module(wasm),{host:{memory,input:()=>{arr[9]=7;inst.exports.consume(0);arr[9]=0;return 0;}}});
    o.mark(1,0);inst.exports.run();o.mark(1,2);
    const first=o.finish();assert.equal(arr[9],0);
    const other=C.observer(Native,sigs,hash,L.valueWords),mem2=new other.webAssembly.Memory({initial:2,maximum:2,shared:true});let x;
    x=new other.webAssembly.Instance(new Native.Module(wasm),{host:{memory:mem2,input:()=>{x.exports.consume(0);return 0;}}});other.mark(1,0);x.exports.run();other.mark(1,2);
    assert.deepEqual(first.endpoints,other.finish().endpoints);assert.notEqual(first.crossings.sha256,other.finish().crossings.sha256);
  });
  for(const g of gl.filter(g=>g.index<baseGl.length))test('changed then reverted global at nested crossing type '+g.type+' index '+g.index,()=>{
    function execute(change){const o=C.observer(Native,sigs,hash,L.valueWords,[0,2]),memory=new o.webAssembly.Memory({initial:2,maximum:2,shared:true});let x;
      x=new o.webAssembly.Instance(new Native.Module(wasm),{host:{memory,input:()=>{const ref=x.exports['__wrg'+g.index],old=ref.value;
        if(change)ref.value=g.type===0x7e?old+1n:old+1;x.exports.consume(0);ref.value=old;return 0;}}});
      o.mark(1,0);x.exports.run();o.mark(1,2);return o.finish();}
    const a=execute(false),b=execute(true);assert.deepEqual(a.endpoints,b.endpoints);assert.notEqual(a.crossings.sha256,b.crossings.sha256);
  });
  test('measurement and comparison remain failclosed',()=>{
    assert.throws(()=>P.requireMeasurementIntegration(inputs.loaded),/compressed consumer only/);
    assert.throws(()=>require('../tools/perf-warp-runner.cjs').runJob({schemaVersion:1,operation:'fixed-work-replay',directory:f.dir}),/compressed consumer only/);
  });
  const receipts=[];
  test('replay results cannot be passed to original evidence writer',()=>assert.throws(()=>O.writeEvidence(path.join(root,'forged-replay-evidence'),actual.proof),/adapter output/));
  if(native)for(const [engine,key] of [['d8','WARP_D8'],['sm','WARP_SM']]){
    assert.ok(process.env[key],key+' required');const scripts=path.join(root,engine);fs.mkdirSync(scripts);
    const receipt=await require('../tools/perf-compressed-projection.cjs').qualifyNative({request:f.request,engine,executable:process.env[key],scriptDirectory:scripts});
    test(engine+' actual native both FULL endpoints every global and crossing',()=>{
      assert.equal(receipt.cpu,null);assert.equal(receipt.fps,null);assert.equal(receipt.retained.closure.stdoutEOF,true);assert.equal(receipt.retained.closure.stderrEOF,true);
      assert.deepEqual(receipt.observation.proof,actual.proof);receipts.push(receipt);
    });
    for(const at of [0,1]){
      test(engine+' rejects native memory endpoint '+at,()=>{const expected={...inputs,original:structuredClone(inputs.original)};
        expected.original.endpoints[at].memorySha256='0'.repeat(64);assert.throws(()=>C.validateObservation(receipt.observation,expected),/endpoints/);});
      for(const instance of [0,1])for(const [j,g] of gl.entries())test(engine+' rejects native endpoint '+at+' instance '+instance+' global '+g.index+' type '+g.type,()=>{
        const expected={...inputs,original:structuredClone(inputs.original)};expected.original.endpoints[at].rows[instance].globals[j].words[0]^=1;
        assert.throws(()=>C.validateObservation(receipt.observation,expected),/endpoints/);
      });
    }
    for(const [name,edit] of [
      ['late native failure',r=>{r.closure.code=7;}],['signal',r=>{r.closure.signal='SIGTERM';}],
      ['stdout EOF',r=>{r.closure.stdoutEOF=false;}],['stderr EOF',r=>{r.closure.stderrEOF=false;}],
      ['transfer incomplete',r=>{r.closure.done=false;}],['unused segment',r=>{r.closure.requested--;}],
      ['duplicate observation',r=>{r.stdout+=r.stdout;}],['unexpected output',r=>{r.stdout='warning\n'+r.stdout;}],
    ])test(engine+' refuses '+name+' after valid native result',()=>{const r=structuredClone(receipt.retained);edit(r);assert.throws(()=>C.acceptNative(r,inputs),/native/);});
  }
  if(native)test('explicit suite qualification projection accepts BOTH native, CPU stays rejected',()=>{
    const projection=P.projectCompressedQualification({request:f.request,qualifications:receipts});assert.equal(projection.measurementReady,false);assert.equal(projection.cpu,null);
    for(const qs of [[],[receipts[0]],[receipts[0],receipts[0]]])assert.throws(()=>P.projectCompressedQualification({request:f.request,qualifications:qs}),/BOTH/);
    for(const [name,edit] of [['identity',q=>q.identities.recipeSha256='0'.repeat(64)],['crossing',q=>q.observation.proof.crossings.events--],['EOF',q=>q.retained.closure.stderrEOF=false],['engine family',q=>q.nativeExecution.engine='sm'],['omitted dependency',q=>{delete q.toolSha256[require.resolve('../tools/wasm-replay/replay-core.js')];}]]){
      const qs=structuredClone(receipts);edit(qs[0]);assert.throws(()=>P.projectCompressedQualification({request:f.request,qualifications:qs}),/identity|mismatch|native/);
    }
    for(const [name,edit,error] of [
      ['replay-only producer',v=>{delete v.producer;},/original observer/],
      ['original tool drift',v=>{v.producer.toolSha256[require.resolve('../tools/perf-original-observer.cjs')]='0'.repeat(64);},/tool identity/],
      ['original input pin',v=>{v.producer.input.sha256='0'.repeat(64);},/input identity/],
      ['original schema pin',v=>{v.producer.hostSchema.parts.pop();},/host schema/],
      ['original boundary pin',v=>{v.producer.boundaries[1].guestMilliseconds++;},/boundary/],
      ['original hook count',v=>{v.producer.imports--;},/hook coverage/],
    ])assert.throws(()=>P.projectCompressedQualification({request:fresh(f,a=>a.edit('original.json',edit)),qualifications:receipts}),error,name);
    assert.throws(()=>P.requireMeasurementIntegration(C.loadRequest(f.request).loaded),/compressed consumer only/);
  });
  test('no decoded WARP files persisted',()=>{function walk(d){for(const n of fs.readdirSync(d)){const p=path.join(d,n);if(fs.statSync(p).isDirectory())walk(p);else{
    assert.ok(!n.endsWith('.warp'));const fd=fs.openSync(p,'r'),b=Buffer.alloc(4);fs.readSync(fd,b,0,4,0);fs.closeSync(fd);assert.notEqual(b.readUInt32LE(),L.MAGIC);}}}walk(root);});
  write(path.join(root,'checks.json'),{checks,native,syntheticOnly:true,cpu:null,fps:null,receipts});
  console.log(JSON.stringify({checks,native,cpu:null,fps:null}));
}
main().catch(e=>{if(e.retained)write(path.join(root,'native-failure.json'),e.retained);console.error(e);process.exitCode=1;}).finally(()=>{if(!out)fs.rmSync(root,{recursive:true,force:true});});

}

// Original integration against the real maintained audio-service capability.
// The wrapped control executes the SAME function but cannot inherit its proof.
// Optional larger fixed work is an instrumentation cost fixture, never game CPU.
function emptyMidiMain(){
  const pages=+(process.argv.find(a=>a.startsWith('--fixture-pages='))?.split('=')[1]||2);
  const calls=+(process.argv.find(a=>a.startsWith('--fixture-calls='))?.split('=')[1]||5);
  assert.ok(Number.isInteger(pages)&&pages>=2&&pages<=8192&&Number.isInteger(calls)&&calls>0&&calls<=100);
  const base=Buffer.from(compile(`
    (import "host" "memory" (memory ${pages} ${pages} shared))
    (import "host" "midi_stream_service" (func $service (param i32)))
    (global $tick (mut i32) (i32.const 0))
    (global $present (mut i32) (i32.const 0))
    (global $wide (mut i64) (i64.const -1))
    (global $float (mut f64) (f64.const -0))
    (func (export "get_tick_count") (result i32) (global.get $tick))
    (func (export "get_present_frame_ends") (result i32) (global.get $present))
    (func (export "run") (effects)
      (global.set $tick (i32.add (global.get $tick) (i32.const 5000)))
      (global.set $present (i32.add (global.get $present) (i32.const 1)))
      (global.set $wide (i64.add (global.get $wide) (i64.const 1)))
      (call $service (global.get $tick)))`,new Map(),{mode:'production'}).wasmBinary);
  const gl=W.mutableGlobals(base);
  const parts=[{id:'clock',version:1},...Array.from({length:18},(_,i)=>({id:'midi-fixture-'+i,version:1}))];
  const identities=[{kind:'main',tid:0},{kind:'coop',tid:7}];
  function run(kind,blockCrossings=true){
    const dir=path.join(root,kind);fs.mkdirSync(dir);const input=dir+'/input.json';fs.writeFileSync(input,'[]');
    const memory=new WebAssembly.Memory({initial:pages,maximum:pages,shared:true});
    const registry=createSnapshotRegistry(),hostValues=parts.map((p,i)=>({i,bytes:new Uint8Array([0,17,i,255]),values:new Map([['x',i]])}));
    parts.forEach((p,i)=>registry.state(p.id,hostValues[i],{version:p.version}));
    const bridge=O.create({sourceBytes:base,memory,input,registry,startBatch:2,endBatch:4,serializedWriters:true,blockCrossings,
      sourceFiles:['host.js','test/run.js','lib/snapshot/session.js'].map(f=>path.resolve(__dirname,'..',f))});
    const inst=[],hosts=[];
    for(let i=0;i<2;i++){
      const {imports:h}=require('../lib/host-audio.js').createAudioHost({getMemory:()=>memory.buffer,exports:{}},
        {getHost:()=>({}),profileNow:()=>0,profileEvent:()=>{}});hosts.push(h);
      const fn=h.midi_stream_service;
      if(kind==='nonempty')h.midi_stream_open(0,0,0,0);
      const service=['exact','flat-exact','nonempty','transition'].includes(kind)?fn:kind==='mutating'?n=>{
        const b=new Uint8Array(memory.buffer);b[b.length-1]=91;inst[1].exports.get_tick_count();b[b.length-1]=0;fn(n);
      }:kind==='proxy'?new Proxy(fn,{}):n=>fn(n);
      inst.push(bridge.instantiate({host:{memory,midi_stream_service:service}}));
    }
    // Count actual full crossing scans, without changing their bytes/results.
    const B=require('../tools/perf-full-state-blocks.cjs'),create=B.createNode;let scans=0;
    B.createNode=m=>{const r=create(m),cross=r.crossHex;r.crossHex=()=>{scans++;return cross();};return r;};
    const started=process.hrtime.bigint();let crossingElapsedMs=0;
    try {for(let batch=2;batch<=4;batch++){
      let snapshot,boundary;
      if(batch===2||batch===4){
        const clock={tick:{batch:batch-1,callsInBatch:0,lastTick:(batch-1)*5000,pausedMs:0},epoch:{batch:0,ms:0,step:5000},readers:null,startup:{active:false,offset:0}};
        const chunks=[{tag:'META',data:Buffer.from(JSON.stringify({format:1,batch,moduleSha:hash(base),gexport:1,schema:codec.digest(parts.map(p=>[p.id,p.version])),parts:parts.map(p=>p.id),instances:identities,fingerprint:['EMPTY MIDI FIXTURE']}))},
          {tag:'MEMM',data:W.saveMemory(memory).data},{tag:'GLOB',data:Buffer.from(JSON.stringify(W.saveGlobals(inst.map(x=>x.exports),gl)))}];
        parts.forEach((p,i)=>{const enc=codec.encode(i?hostValues[i]:clock);chunks.push({tag:'HOST',id:p.id,data:Buffer.concat([Buffer.from('{"v":1}\0'),F.encodeHost(enc.json,enc.blobs)])});});
        snapshot=dir+'/'+batch+'.wasnap';snapshotWrite(snapshot,chunks);
        boundary={batch,guestMilliseconds:(batch-1)*5000,presentation:{guestMs:(batch-1)*5000,logical:null,
          rows:{main:{frameEnds:batch===2?0:calls},T7:{frameEnds:batch===2?0:calls}}}};
      }
      bridge.boundary({batch,snapshot,boundary});
      if(batch===2){const at=process.hrtime.bigint();let handles;
        for(let i=0;i<calls;i++){
          if(kind==='transition'&&i===1)handles=hosts.map(h=>h.midi_stream_open(0,0,0,0));
          if(kind==='transition'&&i===2)hosts.forEach((h,j)=>h.midi_stream_control(handles[j],0,0));
          inst.forEach(x=>x.exports.run());}
        crossingElapsedMs=Number(process.hrtime.bigint()-at)/1e6;}
    }
    const observation=bridge.finish();bridge.release();
    // Complete serializer JSON and every blob remain identical on the two ends.
    const partBytes=batch=>F.readSnapshot(dir+'/'+batch+'.wasnap').filter(c=>c.tag==='HOST').map(c=>c.data.toString('hex'));
    return {observation,scans,crossingElapsedMs,elapsedMs:Number(process.hrtime.bigint()-started)/1e6,parts:partBytes(2),endParts:partBytes(4)};
    }finally{B.createNode=create;}
  }
  const control=run('wrapped'),candidate=run('exact'),proxy=pages===2?run('proxy'):null,mutating=pages===2?run('mutating'):null,nonempty=pages===2?run('nonempty'):null,transition=pages===2?run('transition'):null;
  for(const key of ['endpoints','crossings','inputCoverage'])assert.deepEqual(candidate.observation[key],control.observation[key]);
  assert.deepEqual(candidate.parts,control.parts);assert.deepEqual(candidate.endParts,control.endParts);
  assert.equal(control.scans-candidate.scans,calls*2,'one full return scan saved for every exact empty service');
  if(proxy){assert.equal(proxy.scans,control.scans);assert.deepEqual(proxy.observation.crossings,control.observation.crossings);}
  if(nonempty){assert.equal(nonempty.scans,control.scans);assert.deepEqual(nonempty.observation.crossings,control.observation.crossings);}
  if(transition){assert.equal(control.scans-transition.scans,2*(calls-(calls>1?1:0)));
    for(const key of ['endpoints','crossings','inputCoverage'])assert.deepEqual(transition.observation[key],control.observation[key]);}
  if(mutating){assert.deepEqual(mutating.observation.endpoints,control.observation.endpoints);assert.notDeepEqual(mutating.observation.crossings,control.observation.crossings);}
  if(pages===2){const a=run('flat-control',false),b=run('flat-exact',false);
    for(const key of ['endpoints','crossings','inputCoverage'])assert.deepEqual(a.observation[key],b.observation[key]);}
  const result={kind:'fixed-empty-midi-original-cost-fixture',pages,callsPerInstance:calls,instances:2,authoredHostParts:19,
    exactFidelity:true,control:{scans:control.scans,elapsedMs:control.elapsedMs,crossingElapsedMs:control.crossingElapsedMs},candidate:{scans:candidate.scans,elapsedMs:candidate.elapsedMs,crossingElapsedMs:candidate.crossingElapsedMs},cpu:null,fps:null};
  write(root+'/empty-midi-checks.json',result);console.log(JSON.stringify(result));
}

// Real shipped x86 interpreter, not an extracted algorithm or replacement run.
// This authored PE is emulator compatibility engineering. Ten guest seconds
// below are schema TEST DATA, never gameplay or a performance measurement.
async function interpreterMain(){
  const base=fs.readFileSync(path.resolve(__dirname,'../build/wine-assembly.wasm'));
  const wasm=W.prepareModuleBytes(base),sigs=S.parse(wasm),gl=sigs.globals.filter(g=>g.mutable),baseGl=W.mutableGlobals(base);
  fs.writeFileSync(path.join(root,'base.wasm'),base);
  const facts=JSON.parse(fs.readFileSync(path.resolve(__dirname,'../build/watx-facts.json')));
  assert.equal(facts.artifact.sha256,hash(base),'exact interpreter build facts');
  write(path.join(root,'module-inputs.json'),{sourceSha256:hash(base),snapshotTwinSha256:hash(wasm),inputs:facts.inputs,compiler:facts.compiler});
  fs.writeFileSync(path.join(root,'module.wasm'),wasm);
  const {makePe}=require('../tools/snapshot-harness-fixtures.js');
  const pe=gdiMode?makePe({'kernel32.dll':['GetTickCount','Sleep','ExitProcess'],
    'user32.dll':['GetDC','ReleaseDC'],'gdi32.dll':['SetPixel']},Buffer.from([
    0x6a,0,0xff,0x15,0x10,0x19,0x40,0x00, // GetDC(NULL)
    0x89,0xc3,                             // EBX = screen HDC
    0x6a,0,0xff,0x15,0x04,0x19,0x40,0x00, // boot Sleep before observation
    0xff,0x15,0x00,0x19,0x40,0x00,         // GetTickCount
    0xa3,0x04,0x30,0x40,0x00,              // store clock
    0x68,0xff,0,0,0,0x6a,1,0x6a,1,0x53,
    0xff,0x15,0x1c,0x19,0x40,0x00,         // SetPixel(HDC,1,1,red)
    0xa3,0x00,0x30,0x40,0x00,
    0x6a,0,0xff,0x15,0x04,0x19,0x40,0x00, // Sleep(0)
    0x53,0x6a,0,0xff,0x15,0x14,0x19,0x40,0x00, // normal ReleaseDC after window
    0x6a,0,0xff,0x15,0x08,0x19,0x40,0x00, // normal ExitProcess after window
    0xeb,0xfe]),[]):makePe(['GetTickCount','Sleep'],Buffer.from([
    0xc7,0x05,0x00,0x30,0x40,0x00,7,0,0,0, // MOV [403000],7
    0xff,0x15,0x00,0x19,0x40,0x00,          // CALL GetTickCount
    0xa3,0x04,0x30,0x40,0x00,               // MOV [403004],EAX
    0x6a,0,0xff,0x15,0x04,0x19,0x40,0x00,  // Sleep(0), yield normally
    0xeb,0xfe]),[]);
  fs.writeFileSync(path.join(root,'authored.exe'),pe);
  const parts=[{id:'clock',version:1},...Array.from({length:18},(_,i)=>({id:'authored-host-part-'+i,version:i+1}))];
  // Load the actual host/render implementation before freezing its source
  // closure. The interpreter module itself is pinned separately above.
  require('../lib/host-imports.js');require('../lib/renderer.js');require('../lib/snapshot/host-parts.js');
  const repository=path.resolve(__dirname,'..')+path.sep;
  const sourceFiles=[...new Set([...Object.keys(require.cache).filter(p=>p.startsWith(repository)),
    ...['host.js','test/run.js','lib/snapshot/session.js','test/perf-original-observer.cjs'].map(p=>path.resolve(__dirname,'..',p))])];
  // Independent word codec. No consumer observer/state/valueWords function.
  function words(type,value){const b=new ArrayBuffer(8),d=new DataView(b);
    if(type===0x7f)d.setInt32(0,value,true);else if(type===0x7e)d.setBigInt64(0,value,true);
    else if(type===0x7d)d.setFloat32(0,value,true);else if(type===0x7c)d.setFloat64(0,value,true);else throw Error('unsupported type');
    return type===0x7f?[d.getInt32(0,true)]:type===0x7e||type===0x7c?[d.getUint32(0,true),d.getUint32(4,true)]:[d.getUint32(0,true)];}
  const Native={Instance:WebAssembly.Instance,Module:WebAssembly.Module,Memory:WebAssembly.Memory};
  async function execution(mode){
    const dir=path.join(root,mode);fs.mkdirSync(dir);const input=path.join(dir,'input.json');fs.writeFileSync(input,'[]\n');
    const memory=new Native.Memory({initial:8192,maximum:8192,shared:true});
    const registry=createSnapshotRegistry();
    const renderer=gdiMode?new (require('../lib/renderer.js').Win98Renderer)(require('../lib/raster-canvas.js').createCanvas(8,8)):null;
    const contexts=Array.from({length:2},()=>({getMemory:()=>memory.buffer,renderer,
      sharedGdi:gdiMode?{}:undefined,resourceJson:{menus:{},dialogs:{},strings:{},bitmaps:{}}}));
    if(gdiMode)contexts[1].sharedGdi=contexts[0].sharedGdi;
    const hosts=contexts.map(ctx=>require('../lib/host-imports.js').createHostImports(ctx));
    for(const ctx of contexts)ctx.onExit=code=>{ctx.exited=code;};
    if(gdiMode){
      registry.state('clock',{});
      require('../lib/snapshot/host-parts.js').registerHostParts({registry,ctx:contexts[0],...hosts[0],renderer});
      for(let i=registry.ids().length;i<19;i++)registry.state('authored-host-part-'+i,{});
    }else for(const p of parts)registry.state(p.id,{}, {version:p.version});
    const actualParts=registry.ids().map(id=>({id,version:registry.get(id).version}));
    const bridge=mode==='raw'?null:O.create({sourceBytes:base,memory,input,sourceFiles,registry,startBatch:2,endBatch:3,serializedWriters:true,
      ...(gdiMode?{display:{renderer,ctx:contexts[0],...hosts[0]}}:{})});
    const recorder=mode==='record'?Recorder.create({file:path.join(dir,'window.warp.gz'),wasmBytes:wasm,memory,maxPages:8192,
      from:2,to:3,sync:'all',scanThreads:0,compression:'gzip',outputBudget:8*1024*1024,segmentBytes:1024*1024,guest:null}):null;
    const rows=[],raw=[],snapshots=[],endpoints=[];let active=false,chain='compressed-full-crossings-sha256-v1',events=0,clockCalls=0,nestedEip=null;
    function fullState(){return {memoryBytes:memory.buffer.byteLength,memorySha256:hash(Buffer.from(memory.buffer)),rows:raw.map((ex,instance)=>({instance,
      globals:gl.map(g=>({index:g.index,type:g.type,words:words(g.type,ex['__wrg'+g.index].value)}))}))};}
    function sample(kind,name,index,phase,value){const json=JSON.stringify([chain,kind,name,index,phase,value,fullState()],(_,v)=>typeof v==='bigint'?{i64:v.toString()}:typeof v==='number'&&!Number.isFinite(v)?String(v):Object.is(v,-0)?'-0':v);
      chain=hash(Buffer.from(json,'ascii'));events++;}
    function wrap(kind,name,index,fn){return (...args)=>{if(!active)return fn(...args);sample(kind,name,index,'call',args);const result=fn(...args);sample(kind,name,index,'return',result);return result;};}
    for(let i=0;i<2;i++){
      const ctx=contexts[i],host=hosts[i].host;host.memory=memory;
      host.log=host.log_i32=host.log_api_exit=()=>{};
      host.get_ticks=()=>{clockCalls++;if(active||bridge?.state==='observing'){
        nestedEip=rows[1].exports.get_eip(); // actual nested crossing on second interpreter
        if(!gdiMode)rows[0].exports.test_present_frame_end(); // actual emulator counter, TEST DATA
      }return 20000;};
      if(mode==='raw'){
        for(const f of sigs.funcImports)host[f.name]=wrap('import',f.name,i,host[f.name]);
        const native=new Native.Instance(new Native.Module(wasm),{host});raw.push(native.exports);const exports={};
        for(const [name,v] of Object.entries(native.exports))exports[name]=typeof v==='function'?wrap('export',name,i,v):v;
        rows.push({exports});
      }else{
        const instance=bridge.instantiate({host},recorder?{instantiate:(m,h)=>recorder.instantiate(m,h)}:{});rows.push(instance);raw.push(instance.exports);
      }
    }
    contexts.forEach((ctx,i)=>{ctx.exports=rows[i].exports;});
    if(renderer){renderer.wasm=rows[0];renderer.wasmMemory=memory;}
    const e=rows[0].exports;new Uint8Array(memory.buffer).set(pe,e.get_staging());
    assert.equal(e.load_pe(pe.length)>>>0,0x402000,'real PE loaded at entry');e.set_api_log(0);const marker=e.guest_to_wasm(0x403000);
    if(gdiMode){e.run(1000);renderer.flushRepaint();} // actual guest boot, not replay
    const identities=[{kind:'main',tid:0},{kind:'coop',tid:7}];
    function boundary(batch){
      const live=fullState();endpoints.push({batch,...live});
      const c={tick:{batch:batch-1,callsInBatch:0,lastTick:(batch-1)*10000,pausedMs:0},epoch:{batch:0,ms:0,step:10000},readers:null,startup:{active:false,offset:0}};
      const chunks=[{tag:'META',data:Buffer.from(JSON.stringify({format:1,batch,moduleSha:hash(base),gexport:1,schema:codec.digest(actualParts.map(p=>[p.id,p.version])),parts:actualParts.map(p=>p.id),instances:identities,fingerprint:['AUTHORED PE TEST DATA ONLY']}))},
        {tag:'MEMM',data:W.saveMemory(memory).data},{tag:'GLOB',data:Buffer.from(JSON.stringify(W.saveGlobals(raw,baseGl)))}];
      for(const p of actualParts){const enc=p.id==='clock'?codec.encode(c):gdiMode?registry.get(p.id).save():codec.encode({authoredFixture:true});chunks.push({tag:'HOST',id:p.id,data:Buffer.concat([Buffer.from(JSON.stringify({v:p.version})+'\0'),F.encodeHost(enc.json,enc.blobs)])});}
      const file=path.join(dir,batch===2?'start.wasnap':'end.wasnap');snapshotWrite(file,chunks);snapshots.push(file);
      const p=QPresent();const b={batch,guestMilliseconds:(batch-1)*10000,presentation:{guestMs:(batch-1)*10000,logical:null,rows:{main:{frameEnds:p[0]},T7:{frameEnds:p[1]}}}};
      if(bridge)bridge.boundary({batch,snapshot:file,boundary:b});if(recorder)recorder.mark(1,batch);
    }
    function QPresent(){const index=require('../tools/perf-crossbuild-qualify.cjs').getterGlobal(wasm,'get_present_frame_ends');return raw.map(ex=>ex['__wrg'+index].value>>>0);}
    if(recorder)recorder.mark(1,0);boundary(2);active=true;e.run(1000);
    if(renderer)renderer.flushRepaint();
    active=false;boundary(3);
    assert.equal(new DataView(memory.buffer).getUint32(marker,true),gdiMode?255:7,'authored x86/API result retired');
    if(renderer)assert.deepEqual([...renderer.ctx.getImageData(1,1,1,1).data],[255,0,0,255],'actual original PE GDI pixel displayed');
    assert.equal(new DataView(memory.buffer).getUint32(marker+4,true),20000,'authored x86 store of actual host clock');
    // These calls are intentionally outside the observed original window.
    // Direct memory reads use the original guest map export only during boot;
    // independent end state and actual x86 result are read from full memory.
    const tick=require('../tools/perf-crossbuild-qualify.cjs').getterGlobal(wasm,'get_tick_count');
    assert.equal(raw[0]['__wrg'+tick].value,20000,'actual GetTickCount retired');
    assert.equal(QPresent()[0],gdiMode?0:1,'separate actual emulator DX presentation events (test data)');
    assert.equal(clockCalls,1);assert.equal(typeof nestedEip,'number');
    if(recorder){recorder.finish();assert.ok(!recorder.report().error,recorder.report().error);}
    const observation=bridge?.finish();if(observation){assert.deepEqual(observation.endpoints,endpoints);assert.equal(observation.producer.hostSchema.parts.length,19);
      O.writeEvidence(path.join(dir,'new-observer-evidence'),observation);
      assert.throws(()=>O.writeEvidence(path.join(dir,'forged'),structuredClone(observation)),/adapter output/);
      observation.tampered=true;assert.throws(()=>O.writeEvidence(path.join(dir,'tampered'),observation),/adapter output/);delete observation.tampered;
    }
    if(gdiMode){bridge?.release();e.run(1000);assert.equal(contexts[0].exited,0,'normal original guest ExitProcess after sealed window');}
    for(const ctx of contexts)ctx.stopAudio();
    return {endpoints,crossings:observation?.crossings||{encoding:'compressed-full-crossings-sha256-v1',events,sha256:chain},observation,
      snapshots,dir,clockCalls,nestedEip};
  }
  const raw=await execution('raw');if(global.gc)global.gc();
  const original=await execution('original');if(global.gc)global.gc();
  test('actual PE independent original raw transitions, full memory and EVERY global versus bridge',()=>{assert.deepEqual(original.endpoints,raw.endpoints);assert.deepEqual(original.crossings,raw.crossings);assert.ok(raw.crossings.events>=8);});
  const recorded=await execution('record');if(global.gc)global.gc();
  test('actual PE recording is a separate execution with identical original proof',()=>{assert.deepEqual(recorded.endpoints,raw.endpoints);assert.deepEqual(recorded.crossings,raw.crossings);});
  const parsed=C.audit(path.join(recorded.dir,'window.warp.gz'),wasm,8*1024*1024);
  test('independent original import/MEM input coverage matches authenticated compressed grammar',()=>assert.deepEqual(original.observation.inputCoverage,parsed.inputCoverage));
  // A NEW schema-only capture request made entirely from the actual original
  // observation and its independent snapshots. Never gameplay evidence.
  const work={startBatch:2,endBatch:3,replayCalls:parsed.runCalls,guestMilliseconds:10000,presentedFrames:1,guestClock:'virtual',presentSource:'presentation-events'};
  const replayTransport={compression:'gzip',manifest:pin(root,'record/window.warp.gz.transport.json'),maxSegmentBytes:8*1024*1024,cpuScope:'transport-host-and-native-shell'};
  const recipe={schemaVersion:1,kind:'game-measurement',app:path.basename(root),commit:'a'.repeat(40),sourcePatch:null,batch:{requested:2,slide:0,actual:2},
    input:pin(root,'original/input.json'),snapshot:pin(root,'original/start.wasnap'),wasm:pin(root,'module.wasm'),replay:pin(root,'record/window.warp.gz'),replayTransport,work};
  const names={sourceBase:'base.wasm',endSnapshot:'original/end.wasnap',sourceManifest:'original/new-observer-evidence/source.json',hostSchema:'original/new-observer-evidence/host-schema.json',originalObservation:'original/new-observer-evidence/original.json',boundaryLog:'original/new-observer-evidence/boundaries.log'};
  const evidence={schemaVersion:1,kind:'game-capture',synthetic:false,route:'gameplay',verification:'reviewed',snapshotRestored:true,replayVerified:true,hermetic:true,
    captureCommand:'AUTHORED PE SCHEMA TEST DATA ONLY',reviewedBy:'AUTHORED PE SCHEMA TEST DATA ONLY',app:recipe.app,commit:recipe.commit,sourcePatchSha256:null,work,logs:Object.values(names).map(n=>pin(root,n)),replayTransport,
    replayWindow:Object.fromEntries(['counts','hash','firstMark','lastMark','runCalls'].map(k=>[k,parsed[k]]))};
  for(const k of ['input','snapshot','wasm','replay'])evidence[k+'Sha256']=recipe[k].sha256;
  write(path.join(root,'capture.json'),evidence);recipe.evidence=pin(root,'capture.json');write(path.join(root,'recipe.json'),recipe);
  const request={schemaVersion:1,kind:gdiMode?'compressed-gdi-endpoint-request':'compressed-endpoint-request',recipeDirectory:root,...Object.fromEntries(Object.entries(names).map(([k,n])=>[k,pin(root,n)]))};write(path.join(root,'request.json'),request);
  const originalObservation=original.observation;
  const inputs=gdiMode?require('../tools/perf-original-gdi-adapter.cjs').loadRequest(request,originalObservation):C.loadRequest(request),receipts=[],qualifications=[];
  test('actual interpreter original request independently validates both snapshots/schema/clock/present/input',()=>assert.deepEqual(inputs.original.crossings,raw.crossings));
  if(gdiMode){
    const G=require('../tools/perf-original-gdi-adapter.cjs');let mutation=0;
    test('GDI admission refuses deserialized or absent original authority',()=>{
      assert.throws(()=>G.loadRequest(request,structuredClone(originalObservation)),/live original/);
      assert.throws(()=>G.loadRequest(request),/live original/);
    });
    // NEW offline variants use hard links for immutable binary data. Every
    // edited path is atomically replaced in the new directory, never written
    // through a link into a successful or historical fixture.
    function variant(edit){
      const dir=path.join(root,'negative-'+mutation++,path.basename(root));fs.mkdirSync(dir,{recursive:true});
      function linkTree(from,to){if(fs.statSync(from).isDirectory()){fs.mkdirSync(to);for(const n of fs.readdirSync(from))linkTree(path.join(from,n),path.join(to,n));}else fs.linkSync(from,to);}
      for(const n of ['base.wasm','module.wasm','original','record'])linkTree(path.join(root,n),path.join(dir,n));
      const r=structuredClone(recipe),e=structuredClone(evidence),q={...structuredClone(request),recipeDirectory:dir};
      function replace(name,bytes){const file=path.join(dir,name),tmp=file+'.authored-new';fs.writeFileSync(tmp,bytes,{flag:'wx'});fs.renameSync(tmp,file);
        const p=pin(dir,name);for(const v of e.logs)if(v.path===name)v.sha256=p.sha256;
        for(const [k,v] of Object.entries(q))if(v?.path===name)q[k]=p;
        for(const [k,v] of Object.entries(r))if(v?.path===name){r[k]=p;if(k!=='evidence')e[k+'Sha256']=p.sha256;}}
      edit({r,e,q,replace,dir});e.work=r.work;write(path.join(dir,'capture.json'),e);r.evidence=pin(dir,'capture.json');write(path.join(dir,'recipe.json'),r);return q;
    }
    for(const [name,edit,error] of [
      ['duration below 8sec',a=>{a.r.work.guestMilliseconds=7999;},/integer/],
      ['duration above 12sec',a=>{a.r.work.guestMilliseconds=12001;},/8..12/],
      ['valid range duration drift',a=>{a.r.work.guestMilliseconds=9000;},/duration/],
      ['GDI denominator drift',a=>{a.r.work.presentedFrames++;},/denominator/],
      ['input drift',a=>a.replace('original/input.json',Buffer.from('[1]\n')),/input identity/],
      ['original event forgery with new disk hashes',a=>{const o=structuredClone(originalObservation);o.producer.gdi.events[0].changed=false;a.replace(names.originalObservation,Buffer.from(JSON.stringify(o)));},/capability/],
      ['missing original evidence pin',a=>a.e.logs.pop(),/pin/],
      ['missing full global',a=>{const chunks=F.readSnapshot(path.join(a.dir,names.endSnapshot)),c=chunks.find(c=>c.tag==='GLOB'),v=JSON.parse(c.data);v[1].pop();c.data=Buffer.from(JSON.stringify(v));const file=path.join(a.dir,'new-snapshot.wasnap');snapshotWrite(file,chunks);a.replace(names.endSnapshot,fs.readFileSync(file));},/global/],
      ['missing host part',a=>{const chunks=F.readSnapshot(path.join(a.dir,names.endSnapshot)).filter(c=>c.id!=='gdi');const file=path.join(a.dir,'new-snapshot.wasnap');snapshotWrite(file,chunks);a.replace(names.endSnapshot,fs.readFileSync(file));},/host[ -]part/],
      ['canonical renderer drift with matching cursor',a=>{const chunks=F.readSnapshot(path.join(a.dir,names.endSnapshot)),c=chunks.find(c=>c.id==='renderer'),z=c.data.indexOf(0),enc=F.decodeHost(c.data.subarray(z+1));enc.json.$o._nextZ++;c.data=Buffer.concat([c.data.subarray(0,z+1),F.encodeHost(enc.json,enc.blobs)]);const file=path.join(a.dir,'new-snapshot.wasnap');snapshotWrite(file,chunks);a.replace(names.endSnapshot,fs.readFileSync(file));},/renderer endpoint/],
    ])test('actual GDI request refuses '+name,()=>{assert.throws(()=>G.loadRequest(variant(edit),originalObservation),error);if(global.gc)global.gc();});
    test('modified live original capability refuses then exact original remains valid',()=>{
      originalObservation.producer.gdi.events[0].changed=!originalObservation.producer.gdi.events[0].changed;
      assert.throws(()=>G.loadRequest(request,originalObservation),/live original/);
      originalObservation.producer.gdi.events[0].changed=!originalObservation.producer.gdi.events[0].changed;
      O.authenticate(originalObservation);
    });
  }
  if(native)for(const [engine,key] of [['d8','WARP_D8'],['sm','WARP_SM']]){
    assert.ok(process.env[key]);const scriptDirectory=path.join(root,engine);fs.mkdirSync(scriptDirectory);
    const q=await require('../tools/perf-compressed-projection.cjs').qualifyNative({request,engine,executable:process.env[key],scriptDirectory,timeoutMs:gdiMode?900000:300000,originalObservation});
    const packed=zlib.gzipSync(Buffer.from(JSON.stringify(q))),file=path.join(root,engine+'-qualification.json.gz'),fd=fs.openSync(file,'wx');
    try{fs.writeFileSync(fd,packed);fs.fsyncSync(fd);}finally{fs.closeSync(fd);}
    test(engine+' actual full interpreter PE qualification equals independent ORIGINAL crossing proof',()=>{assert.deepEqual(q.observation.proof.crossings,raw.crossings);receipts.push({engine,closure:q.retained.closure});qualifications.push(q);});
  }
  if(native)test('actual PE explicit suite qualification projection authenticates BOTH native engines',()=>{const projection=P.projectCompressedQualification({request,qualifications,originalObservation});assert.equal(projection.measurementReady,false);assert.equal(projection.cpu,null);assert.equal(projection.fps,null);
    if(gdiMode){assert.equal(projection.presentationDenominator.gdiDisplayChanges,1);assert.equal(projection.directXFrameEnds,0);assert.equal(projection.presentationDenominator.logicalGameFrames,null);
      assert.throws(()=>P.projectCompressedQualification({request,qualifications,originalObservation:structuredClone(originalObservation)}),/live original/);
      assert.throws(()=>P.projectCompressedQualification({request,qualifications}),/live original/);
      assert.throws(()=>C.loadRequest({...request,kind:'compressed-endpoint-request'}),/denominator/);
      assert.throws(()=>P.requireMeasurementIntegration(inputs.loaded),/compressed consumer only/);
    }write(path.join(root,'projection.json'),projection);});
  write(path.join(root,'checks.json'),{checks,native,gdi:gdiMode,actualInterpreter:true,authoredPE:true,syntheticOnly:true,mutableGlobals:gl.length,instances:2,memoryBytes:536870912,events:raw.crossings.events,rawOriginalCrossings:raw.crossings,originalBridgeCrossings:original.crossings,recordedCrossings:recorded.crossings,originalEndpointMemory:raw.endpoints.map(e=>({batch:e.batch,sha256:e.memorySha256})),receipts,cpu:null,fps:null});
  console.log(JSON.stringify({checks,native,actualInterpreter:true,events:raw.crossings.events,cpu:null,fps:null}));
}
