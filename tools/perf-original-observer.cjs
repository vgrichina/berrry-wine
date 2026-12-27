'use strict';
// Opt-in ORIGINAL runtime adapter. No replay reader, recorder changes, guest
// writes or process-wide WebAssembly replacement. Instantiate through this
// adapter and give its exports to the host/scheduler, including nested calls.
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const {isDeepStrictEqual:equal}=require('node:util');
const C=require('./perf-compressed-endpoint-consumer.cjs');
const S=require('./wasm-replay/wasm-sigs.js'),L=require('./wasm-replay/log-format.js');
const W=require('../lib/snapshot/wasm-state.js'),Q=require('./perf-crossbuild-qualify.cjs');
const codec=require('../lib/snapshot/codec.js');
const proofStorage=require('./perf-proof-storage.cjs');
const sha=b=>crypto.createHash('sha256').update(b).digest('hex');
const check=(v,m)=>{if(!v)throw Error('original observer: '+m);};
const authoredOutputs=new WeakMap();
const pin=file=>({path:path.resolve(file),sha256:sha(fs.readFileSync(file))});
function create({sourceBytes,memory,input,sourceFiles,registry,startBatch,endBatch,serializedWriters=false,display=null,optimized=true,blockCrossings=false,windowPolicy,captureSegment=false,costFile=null}) {
  check(serializedWriters===true,'exclusive serialized original writers required; concurrent Workers unsupported');
  check(memory instanceof WebAssembly.Memory,'actual memory required');
  check(Number.isSafeInteger(startBatch)&&startBatch>0&&Number.isSafeInteger(endBatch)&&endBatch>startBatch,'batch window');
  check(typeof optimized==='boolean','boolean optimization policy required');
  check(typeof blockCrossings==='boolean'&&(!blockCrossings||optimized),'explicit optimized block-crossing policy required');
  check(typeof captureSegment==='boolean','explicit partial segment policy required');
  const importOwners=new WeakMap();
  const emptyMidi=optimized?require('../lib/midi-service-write-set.js').isEmptyService:null;
  const readonlyKey=optimized?require('../lib/renderer.js').isReadonlyCliKeyDownQuery:null;
  const emptyApiExit=optimized?require('../lib/host-imports.js').isMaintainedEmptyApiExit:null;
  const emptyLog=optimized?require('../lib/host-imports.js').isMaintainedEmptyLog:null;
  const readonlyCalls=optimized?{
    ...require('./perf-readonly-endpoint.cjs').create(WebAssembly),
    // The coercing wrapper below is ours; only its exact underlying callback
    // may carry maintained empty-default, live empty-device or renderer-query proof. Never promote
    // a name, proxy, forwarding thread host or saved empty/nonempty answer.
    eligibleImport(fn,name,args){const owner=importOwners.get(fn);
      return !!owner&&args.every(v=>typeof v==='number'||typeof v==='bigint')&&
        (emptyMidi(owner,name,memory)||readonlyKey(owner,name,args)||emptyApiExit(owner,name)||emptyLog(owner,name));}
  }:null;
  const source=Buffer.from(sourceBytes),wasm=W.prepareModuleBytes(source),sigs=S.parse(wasm),module=readonlyCalls?readonlyCalls.compile(wasm):new WebAssembly.Module(wasm);
  check(sigs.imports.every(i=>i.module==='host'&&['memory','func'].includes(i.kind)),'unsupported import namespace/type');
  const gl=sigs.globals.filter(g=>g.mutable),baseGl=S.parse(source).globals.filter(g=>g.mutable);
  check(gl.length&&gl.every(g=>[0x7f,0x7e,0x7d,0x7c].includes(g.type)),'unsupported mutable global type');
  const inputPin=pin(input),sources=sourceFiles.map(pin);
  const toolFiles=[__filename,require.resolve('./perf-compressed-endpoint-consumer.cjs'),require.resolve('./perf-crossbuild-qualify.cjs'),
    require.resolve('./perf-active-window.cjs'),require.resolve('./perf-proof-storage.cjs'),
    require.resolve('./wasm-replay/wasm-sigs.js'),require.resolve('./wasm-replay/log-format.js'),
    ...['wasm-state.js','codec.js','format.js'].map(n=>require.resolve('../lib/snapshot/'+n)),
    require.resolve('../lib/batch-clock.js'),require.resolve('../lib/guest-clock.js')];
  check(!display||['gdi','directdraw','d3dim','opengl',undefined].includes(display.kind),'explicit presentation adapter');
  const displayKind=display?.kind==='opengl'?'opengl':display?.kind==='d3dim'?'d3dim':display?.kind==='directdraw'?'directDraw':'gdi';
  const displayAdapter=displayKind==='opengl'?'./perf-original-opengl-adapter.cjs':displayKind==='d3dim'?'./perf-original-d3dim-adapter.cjs':displayKind==='directDraw'?'./perf-original-directdraw-adapter.cjs':'./perf-original-gdi-adapter.cjs';
  if(display)toolFiles.push(...require(displayAdapter).toolFiles);
  if(optimized)toolFiles.push(...['perf-readonly-endpoint.cjs','wasm-export-memory-effects.cjs','wasm-abi-diff.js'].map(n=>require.resolve('./'+n)));
  if(optimized)toolFiles.push(require.resolve('../lib/midi-service-write-set.js'));
  if(optimized)toolFiles.push(require.resolve('../lib/renderer.js'),require.resolve('../lib/renderer-input.js'));
  if(optimized)toolFiles.push(require.resolve('../lib/host-imports.js'));
  if(optimized)toolFiles.push(require.resolve('./perf-full-state-blocks.cjs'));
  if(costFile)toolFiles.push(require.resolve('./perf-observer-cost.cjs'));
  const toolSha256=Object.fromEntries(toolFiles.map(f=>[f,sha(fs.readFileSync(f))]));
  check(new Set(sources.map(p=>p.path)).size===sources.length&&['host.js','test/run.js','lib/snapshot/session.js'].every(n=>sources.some(p=>p.path.endsWith('/'+n))),'complete independent source manifest');
  check(registry&&typeof registry.ids==='function'&&typeof registry.get==='function','live snapshot registry required');
  const descriptors=()=>registry.ids().map(id=>({id,version:registry.get(id).version}));
  let parts,schema; // Runtime may register its final parts after instantiation.
  const rows=[],boundaries=[],snapshotPins=[];let state='boot',o=null,shadow=null,coverage=null,lastBatch=null,depth=0,hostDepth=0,marks=0,blockReader=null;
  let imports=0,exports=0,firstMeta=null;
  const displayPresentGlobal=display?Q.getterGlobal(wasm,'get_present_frame_ends'):null;
  const displayObserver=display?require(displayAdapter).attach({...display,registry,
    // The audit needs a counter read, not another Wasm crossing. Read the
    // proven getter's actual mutable global, including in recorder instances.
    instances:()=>rows.map(r=>({get_present_frame_ends:()=>r.native.exports['__wrg'+displayPresentGlobal].value})),
    identity:{schemaVersion:1,session:crypto.randomUUID(),
      input:inputPin,sourceSha256:sha(source),wasmSha256:sha(wasm),sources,startBatch,endBatch}}):null;
  const cost=costFile?require('./perf-observer-cost.cjs').create(costFile):null;
  const timed=(phase,name,fn)=>cost?cost.measure(phase,name,fn):fn();
  function fail(error){state='failed';shadow=null;try{cost?.close();}finally{throw error;}}
  function guard(fn){try{return fn();}catch(e){return fail(e);}}
  function identities(){check(Object.entries(toolSha256).every(([f,h])=>sha(fs.readFileSync(f))===h),'observer/tool drift');check(equal(descriptors(),parts),'live host schema drift');for(const p of [inputPin,...sources])check(sha(fs.readFileSync(p.path))===p.sha256,'input/source drift');}
  const bytes=()=>Buffer.from(memory.buffer);
  const zeroBank=Buffer.alloc(65536);
  const bankShadow=(bank,end)=>optimized?shadow.banks[bank/65536]:shadow.subarray(bank,end);
  function copyBank(b,bank,end){if(!optimized){b.copy(shadow,bank,bank,end);return;}
    const n=bank/65536,prior=shadow.banks[n];
    if(prior===zeroBank)shadow.banks[n]=Buffer.from(b.subarray(bank,end));else b.copy(prior,0,bank,end);}
  // Independent full sync=all coverage encoder. The public coverage grammar
  // defines 64KiB scan banks and changed runs separated by 16 equal bytes.
  // Read every bank; retain only a shadow and SHA, never a decoded WARP.
  function absorb(parkedReturn=false){if(blockReader){shadow={length:memory.buffer.byteLength,banks:parkedReturn?blockReader.coverageAfter():blockReader.coverageScan()};return;}
    const b=bytes();check(b.length===shadow.length,'memory size changed');
    if(!optimized){b.copy(shadow);return;}
    // Exact comparisons, never guest dirty hints. Every bank is visited; only
    // changed banks need copying. The sole serialized writer is parked here.
    for(let i=0;i<b.length;i+=65536){const end=Math.min(i+65536,b.length);
      if(!b.subarray(i,end).equals(bankShadow(i,end)))copyBank(b,i,end);}}
  function diff(parkedReturn=false){if(blockReader){const banks=parkedReturn?blockReader.coverageAfter():blockReader.coverageScan();
      for(let bank=0;bank<banks.length;bank++){const b=banks[bank],prior=shadow.banks[bank];if(b===prior)continue;let i=0;
        while(i<b.length){while(i<b.length&&b[i]===prior[i])i++;if(i===b.length)break;
          let j=i+1,gap=0;while(j<b.length&&gap<16){gap=b[j]===prior[j]?gap+1:0;j++;}
          const stop=j-gap;coverage.update(JSON.stringify(['mem',bank*65536+i,stop-i]));coverage.update(b.subarray(i,stop));i=j;}}
      shadow={length:memory.buffer.byteLength,banks};return;}
    const b=bytes();check(b.length===shadow.length,'memory size changed');
    for(let bank=0;bank<b.length;bank+=65536){const end=Math.min(bank+65536,b.length);let i=bank;
      const prior=bankShadow(bank,end);
      if(optimized&&b.subarray(bank,end).equals(prior))continue;
      while(i<end){while(i<end&&b[i]===prior[i-bank])i++;if(i===end)break;
        let j=i+1,gap=0;while(j<end&&gap<16){gap=b[j]===prior[j-bank]?gap+1:0;j++;}
        const stop=j-gap;coverage.update(JSON.stringify(['mem',i,stop-i]));coverage.update(b.subarray(i,stop));i=j;
      }copyBank(b,bank,end);}}
  const value=(types,values)=>types.flatMap((t,i)=>L.valueWords(t,values[i]));
  function coerced(t,v){if(t===0x7f)return Number(v)|0;if(t===0x7e)return BigInt.asIntN(64,BigInt(v));if(t===0x7d)return Math.fround(Number(v));if(t===0x7c)return Number(v);throw Error('unsupported value');}
  function register(row,index){
    // Register the existing actual interpreter instance in the read-only
    // observer. The shim returns it; it does NOT instantiate/replay anything.
    row.observed=new o.webAssembly.Instance(module,{host:row.original}).exports;
  }
  function instantiate(hostImports,{instantiate:nativeInstantiate}={}){return guard(()=>{
    check(state==='boot','instances must exist before the fixed window');
    check(hostImports?.host?.memory===memory,'one exact shared memory');
    const index=rows.length,row={original:{...hostImports.host},native:null,observed:null};
    for(const f of sigs.funcImports){
      check(f.results.length<=1,'multi-result host import unsupported');
      const original=row.original[f.name];check(typeof original==='function','missing original host function '+f.name);
      row.original[f.name]=(...args)=>{const r=state==='observing'?timed('host-body',f.name,()=>original(...args)):original(...args);check(!r||typeof r.then!=='function','async host import unsupported');
        return f.results.length?coerced(f.results[0],r):undefined;};
      importOwners.set(row.original[f.name],original);
    }
    const host={...row.original};
    for(const [id,f] of sigs.funcImports.entries()){
      const fn=row.original[f.name];check(typeof fn==='function','missing original host function '+f.name);
      host[f.name]=function(...args){check(state!=='failed'&&state!=='closed'&&state!=='ended','runtime observation is closed');if(state!=='observing')return fn(...args);
        return guard(()=>{check(depth>0,'host delegation is not a guest crossing');
          timed('coverage','absorb',()=>absorb());coverage.update(JSON.stringify(['import',id,index,value(f.params,args)]));imports++;hostDepth++;
          let result;try{result=timed('host',f.name,()=>row.host[f.name](...args));}finally{hostDepth--;}
          check(!result||typeof result.then!=='function','async host import unsupported');
          timed('coverage','diff-return',()=>diff(true));coverage.update(JSON.stringify(['return',value(f.results,[result])]));return result;
        });};
    }
    const raw=nativeInstantiate?nativeInstantiate(module,{host}):new WebAssembly.Instance(module,{host});
    check(raw?.exports&&gl.every(g=>raw.exports['__wrg'+g.index] instanceof WebAssembly.Global),'actual complete mutable-global exports');
    row.native=raw;rows.push(row);const ex={};
    for(const f of sigs.exports){const v=raw.exports[f.name];if(f.kind!=='func'){ex[f.name]=v;continue;}
      ex[f.name]=function(...args){return guard(()=>{
        check(state!=='failed'&&state!=='closed'&&state!=='ended','runtime observation is closed');
        if(state!=='observing')return v(...args);
        const values=f.params.map((t,i)=>coerced(t,args[i]));timed('coverage','diff',()=>diff());exports++;depth++;let result;
        try{result=timed('export',f.name,()=>row.observed[f.name](...values));}finally{depth--;}
        timed('coverage','absorb-return',()=>absorb(true));return result;
      });};}
    return {exports:ex};
  });}
  function begin(){
    parts=descriptors();schema=codec.digest(parts.map(p=>[p.id,p.version]));
    check(parts.length&&new Set(parts.map(p=>p.id)).size===parts.length&&parts.every(p=>Number.isSafeInteger(p.version)&&p.version>0),'host schema');
    if(display&&displayKind!=='gdi'){
      const authority=require('../lib/snapshot/cli-schema.js');
      authority.validate({parts,authority:authority.identity()},{parts:registry.ids(),schema:registry.schemaHash()},
        sources.map(p=>({path:path.relative(path.resolve(__dirname,'..'),p.path),sha256:p.sha256})));
    }
    identities();check(rows.length>0,'no original instances');
    let next=0;
    const Native={Module:WebAssembly.Module,Memory:function(){return memory;},Instance:function(m,i){
      const row=rows[next++];row.host=i.host;return row.native;
    }};
    function reader(m){const r=blockReader=require('./perf-full-state-blocks.cjs').createNode(m,{flatCrossings:!blockCrossings});
      if(cost)for(const name of ['fullHex','crossHex','coverageScan','coverageAfter','globalsHash'])if(r[name]){
        const fn=r[name];r[name]=(...args)=>timed('reader',name,()=>fn(...args));}
      return r;}
    o=C.observer(Native,sigs,sha,L.valueWords,[startBatch,endBatch],optimized?reader:undefined,readonlyCalls);new o.webAssembly.Memory({});
    for(const [i,row] of rows.entries())register(row,i);
    shadow=optimized?{length:memory.buffer.byteLength,banks:new Array(memory.buffer.byteLength/65536).fill(zeroBank)}:Buffer.from(new Uint8Array(memory.buffer));
    coverage=crypto.createHash('sha256');coverage.update('compressed-input-coverage-v1\0');state='observing';
  }
  function boundary({batch,snapshot,boundary}){return guard(()=>{
    check(depth===0&&hostDepth===0,'boundary inside crossing');
    check(state==='boot'||state==='observing','boundary after closure');
    if(state==='boot'){check(batch===startBatch,'start boundary missing');begin();}
    check(lastBatch===null||batch===lastBatch+1,'missing/duplicate/out-of-order loop top');lastBatch=batch;
    check(batch<=endBatch,'past end boundary');
    cost?.mark(batch);
    // The recorder drains host writes before EVERY MARK. A host may write at
    // an intermediate loop top and overwrite those bytes before the next
    // export; delaying the diff would silently lose that coverage event.
    marks++;
    if(batch===startBatch||batch===endBatch){
      check(snapshot&&boundary,'original endpoint snapshot and boundary required');identities();
      // Parse/validate external data first, then sample the actual endpoint
      // once. The mark and the snapshot comparison share this exact parked
      // state; no guest/Host call occurs between its production and use.
      const saved=Q.snapshot(snapshot,source,true);
      if(batch===startBatch)absorb();else diff();
      const live=o.mark(1,batch);
      if(firstMeta)check(equal(firstMeta.instances,saved.meta.instances)&&equal(firstMeta.fingerprint,saved.meta.fingerprint),'original snapshot instance/fingerprint drift');else firstMeta=saved.meta;
      check(saved.meta.batch===batch&&saved.memorySha256===live.memorySha256&&saved.meta.instances.length===rows.length,'snapshot full memory/instance endpoint');
      check(saved.meta.schema===schema&&equal(saved.meta.parts,parts.map(p=>p.id)),'exact complete canonical host schema');
      const F=require('../lib/snapshot/format.js'),chunks=F.readSnapshot(snapshot).filter(c=>c.tag==='HOST');
      for(const p of parts){const found=chunks.filter(c=>c.id===p.id);check(found.length===1,'host part uniqueness');
        const z=found[0].data.indexOf(0);check(z>0&&JSON.parse(found[0].data.subarray(0,z)).v===p.version,'host part version');F.decodeHost(found[0].data.subarray(z+1));}
      check(saved.globals.length===rows.length,'snapshot omitted instance');
      for(const [i,row] of live.rows.entries()){
        check(saved.globals[i].length===baseGl.length,'snapshot omitted global');
        for(const [j,g] of gl.entries()){const idx=baseGl.findIndex(v=>v.index===g.index);
          check(equal(row.globals[j].words,L.valueWords(g.type,idx<0?0:saved.globals[i][idx])),'snapshot every global words');}
      }
      const clock=boundary.guestMilliseconds;
      check(boundary.batch===batch&&clock===saved.hostClock.publishedMilliseconds&&boundary.presentation?.guestMs===clock&&boundary.presentation.logical===null,'original clock boundary');
      const present=Q.getterGlobal(wasm,'get_present_frame_ends'),expected={};
      saved.meta.instances.forEach((v,i)=>{check(v.kind===(i?'coop':'main')&&(i||v.tid===0),'instance identity');
        // Retired cooperative instances remain in the canonical snapshot and
        // a later live instance can reuse their guest tid. Preserve every
        // instance's ordinal, rather than collapsing its complete globals.
        const id=i?(displayKind!=='gdi'?'I'+i+':':'')+'T'+v.tid:'main';check(!Object.hasOwn(expected,id),'duplicate thread identity');expected[id]={frameEnds:live.rows[i].globals.find(g=>g.index===present).words[0]>>>0};});
      check(equal(expected,boundary.presentation.rows),'all-instance original presentation count');
      check(!Object.hasOwn(boundary.presentation,'gdiDisplay'),'GDI unsupported: caller-supplied ledger; live renderer adapter required');
      check(!Object.hasOwn(boundary.presentation,'directDraw'),'caller-supplied DirectDraw ledger');
      check(!Object.hasOwn(boundary.presentation,'d3dim'),'caller-supplied D3DIM ledger');
      check(!Object.hasOwn(boundary.presentation,'opengl'),'caller-supplied OpenGL ledger');
      const observedBoundary=structuredClone(boundary);
      if(displayObserver)observedBoundary.presentation[displayKind==='gdi'?'gdiDisplay':displayKind]=displayObserver.endpoint(batch,snapshot);
      boundaries.push(observedBoundary);snapshotPins.push(pin(snapshot));
    }else{diff();o.mark(1,batch);}
    if(batch===endBatch){state='ended';shadow=null;}
  });}
  function finish(){return guard(()=>{
    check(state==='ended'&&marks===endBatch-startBatch+1,'incomplete original crossing window');identities();
    check(snapshotPins.every(p=>sha(fs.readFileSync(p.path))===p.sha256),'snapshot artifact drift');
    const proof=o.finish(),last=proof.endpoints.at(-1),{batch:ignored,...lastState}=last;
    check(equal(o.state(),lastState),'original state changed after end boundary');
    const duration=boundaries[1].guestMilliseconds-boundaries[0].guestMilliseconds;
    const displayProof=displayObserver?.finish();
    const actualPresentations=displayProof?.report?.presentations??displayProof?.report?.gdiDisplayChanges??0;
    // A sealed segment is deliberately NOT a qualifying whole-window original.
    // Keep every byte/crossing check above and below; only defer corpus window
    // admission until the complete, joined series has actually been captured.
    if(!captureSegment)require('./perf-active-window.cjs').validate({guestMilliseconds:duration,presentedFrames:windowPolicy?actualPresentations:1},windowPolicy);
    check(proof.crossings.events===2*(imports+exports),'missing/truncated original crossing');
    state='closed';
    const observation={schemaVersion:1,kind:captureSegment?'original-full-state-segment':'original-full-state-observation',inputSha256:inputPin.sha256,
      endpoints:proof.endpoints,crossings:proof.crossings,inputCoverage:{encoding:'compressed-input-coverage-v1',sha256:coverage.digest('hex')},
      producer:{schemaVersion:1,mode:'live-original-import-export-hooks-v1',adapterSha256:toolSha256[__filename],toolSha256,
        sourceSha256:sha(source),wasmSha256:sha(wasm),input:inputPin,sources,snapshots:snapshotPins,
        hostSchema:{schemaVersion:1,parts,...(display&&displayKind!=='gdi'?{authority:require('../lib/snapshot/cli-schema.js').identity()}: {})},boundaries,instances:rows.length,imports,exports,marks,serializedWriters:true,
        ...(displayObserver?{[displayKind]:displayProof}: {})}};
    authoredOutputs.set(observation,sha(JSON.stringify(observation)));return observation;
  });}
  function release(){
    check(state==='closed','finish the observation before releasing original execution');
    displayObserver?.release();cost?.close();state='released';
  }
  return {wasmBytes:Buffer.from(wasm),instantiate,boundary,finish,release,get state(){return state;}};
}
function writeEvidence(directory,observation,{compact=false}={}){
  check(authoredOutputs.has(observation)&&authoredOutputs.get(observation)===sha(JSON.stringify(observation))&&observation?.producer?.mode==='live-original-import-export-hooks-v1','original adapter output required');
  fs.mkdirSync(directory); // NEW only. Never upgrade historical evidence.
  const files={[compact?'original.json.gz':'original.json']:observation,'host-schema.json':observation.producer.hostSchema,
    'source.json':observation.producer.sources.map(p=>({path:path.relative(path.resolve(__dirname,'..'),p.path),sha256:p.sha256}))};
  let recovery=null;
  for(const [name,value] of Object.entries(files)){
    if(name.endsWith('.gz')){const receipt=proofStorage.write(path.join(directory,name),value);recovery={schemaVersion:1,kind:'exact-proof-gzip',source:pin(path.join(directory,name)),...receipt};continue;}
    const fd=fs.openSync(path.join(directory,name),'wx');try{fs.writeFileSync(fd,JSON.stringify(value,null,2)+'\n');fs.fsyncSync(fd);}finally{fs.closeSync(fd);}}
  if(recovery){const name='original.json.gz.recovery.json';files[name]=recovery;const fd=fs.openSync(path.join(directory,name),'wx');
    try{fs.writeFileSync(fd,JSON.stringify(recovery)+'\n');fs.fsyncSync(fd);}finally{fs.closeSync(fd);}}
  const file=path.join(directory,'boundaries.log'),fd=fs.openSync(file,'wx');try{fs.writeFileSync(fd,observation.producer.boundaries.map(b=>'[replay-boundary] '+JSON.stringify(b)).join('\n')+'\n');fs.fsyncSync(fd);}finally{fs.closeSync(fd);}
  const directoryFd=fs.openSync(directory,'r');try{fs.fsyncSync(directoryFd);}finally{fs.closeSync(directoryFd);}
  return Object.fromEntries([...Object.keys(files),'boundaries.log'].map(n=>[n,{path:n,sha256:sha(fs.readFileSync(path.join(directory,n)))}]));
}
// An explicit live capability, not a signature root supplied by a caller.
// A recovered/serialized artifact can be inspected but cannot mint a new run.
function authenticate(observation){
  check(observation?.kind==='original-full-state-observation'&&authoredOutputs.has(observation)&&authoredOutputs.get(observation)===sha(JSON.stringify(observation)),
    'unchanged live original adapter output required');
  if(observation.producer.d3dim)require('./perf-original-d3dim-adapter.cjs').authenticate(observation.producer.d3dim);
  if(observation.producer.opengl)require('./perf-original-opengl-adapter.cjs').authenticate(observation.producer.opengl);
  return observation;
}
function authenticateSegment(observation){
  check(observation?.kind==='original-full-state-segment'&&authoredOutputs.has(observation)&&authoredOutputs.get(observation)===sha(JSON.stringify(observation)),
    'unchanged live partial segment required');
  return observation;
}
module.exports={create,writeEvidence,authenticate,authenticateSegment};
