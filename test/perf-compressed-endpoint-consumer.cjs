'use strict';
// Generated synthetic data only. No retained runs/raw decoded WARP. Two 64KiB
// memory banks, two instances, all four supported scalar global types. Native
// launches are sequential and require caller's finite weighted-slot custody.
const fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const assert=require('node:assert/strict'),crypto=require('node:crypto'),zlib=require('node:zlib');
const C=require('../tools/perf-compressed-endpoint-consumer.cjs');
const P=require('../tools/perf-suite.js'),S=require('../tools/wasm-replay/wasm-sigs.js'),L=require('../tools/wasm-replay/log-format.js');
const W=require('../lib/snapshot/wasm-state.js'),F=require('../lib/snapshot/format.js'),codec=require('../lib/snapshot/codec.js');
const Recorder=require('../tools/wasm-replay/record.js'),{compile}=require('../tools/watx.js');
const out=process.argv.find(a=>a.startsWith('--out='))?.slice(6), native=process.argv.includes('--native');
const root=out?path.resolve(out):fs.mkdtempSync(path.join(os.tmpdir(),'compressed-endpoints-'));
if(out)fs.mkdirSync(root); // NEW only; preserve every historical failure.
const hash=b=>crypto.createHash('sha256').update(b).digest('hex');
let checks=0;
function test(name,fn){fn();checks++;console.log('PASS '+name);}
const write=(file,value)=>fs.writeFileSync(file,JSON.stringify(value,null,2));
const pin=(base,name)=>({path:name,sha256:hash(fs.readFileSync(path.join(base,name)))});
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
   (i32.load8_u (i32.const 65536)))
 (func (export "run") (effects)
   (global.set $tick (i32.add (global.get $tick) (i32.const 5000)))
   (global.set $present (i32.add (global.get $present) (i32.const 1)))
   (global.set $big (i64.add (global.get $big) (i64.const 1)))
   (global.set $single (f32.add (global.get $single) (f32.const 0.5)))
   (global.set $double (f64.add (global.get $double) (f64.const -0.25)))
   (i32.store (i32.const 0) (call $input (global.get $tick))))
`,new Map(),{mode:'production'}).wasmBinary);
const wasm=W.prepareModuleBytes(base),sigs=S.parse(wasm),gl=sigs.globals.filter(g=>g.mutable),baseGl=W.mutableGlobals(base);
const Native={Module:WebAssembly.Module,Memory:WebAssembly.Memory,Instance:WebAssembly.Instance};

// Execute original authored module independently of replay. Original trace
// instrumentation is deliberately the same explicit observation protocol;
// recorder semantics and replay engine are separate execution paths.
function originalExecution(record,dir) {
  const o=C.observer(Native,sigs,hash,L.valueWords,[2,4]), memory=new o.webAssembly.Memory({initial:2,maximum:2,shared:true});
  const bytes=new Uint8Array(memory.buffer), inst=[];
  bytes[bytes.length-1]=35;
  const rec=record?Recorder.create({file:path.join(dir,'window.warp.gz'),wasmBytes:wasm,memory,maxPages:2,from:2,to:4,
    compression:'gzip',outputBudget:1024*1024,segmentBytes:128,scanThreads:0,sync:'all',guest:null}):null;
  function create(){
    const imports={host:{memory,input:k=>{
      for(let j=0;j<288;j++)bytes[65536+j]=(k+j)&255;
      return inst[1].exports.consume(k);
    }}};
    if(rec){const saved=WebAssembly.Instance;WebAssembly.Instance=o.webAssembly.Instance;
      try{inst.push(rec.instantiate(new Native.Module(wasm),imports));}finally{WebAssembly.Instance=saved;}}
    else inst.push(new o.webAssembly.Instance(new Native.Module(wasm),imports));
  }
  create();create();
  const endpoints=[],saved=[];
  for(let b=0;b<=4;b++){
    if(b<2){if(rec)rec.mark(1,b);continue;}
    o.mark(1,b);
    if(b===2||b===4){endpoints.push({batch:b,...o.state()});saved.push({memory:W.saveMemory(memory).data,globals:W.saveGlobals(inst.map(x=>x.exports),baseGl)});}
    if(rec)rec.mark(1,b);
    if(b===4)break;
    inst.forEach(x=>x.exports.run());
  }
  if(rec){rec.finish();assert.ok(!rec.report().error,rec.report().error);}
  return {proof:{endpoints,crossings:o.finish().crossings},saved};
}
function fixture(){
  const dir=path.join(root,'fixture');fs.mkdirSync(dir);
  const original=originalExecution(false,dir), recorded=originalExecution(true,dir);
  assert.deepEqual(recorded,original);
  fs.writeFileSync(path.join(dir,'base.wasm'),base);fs.writeFileSync(path.join(dir,'module.wasm'),wasm);
  fs.writeFileSync(path.join(dir,'input.json'),'[]\n');
  const hostParts=[{id:'clock',version:1},{id:'run-loop',version:1}];
  write(path.join(dir,'host-schema.json'),{schemaVersion:1,parts:hostParts});
  const schema=codec.digest(hostParts.map(p=>[p.id,p.version]));
  const instances=[{kind:'main',tid:0},{kind:'coop',tid:7}];
  for(const [n,b] of [2,4].entries()){
    const clock={tick:{batch:b-1,callsInBatch:0,lastTick:(b-1)*5000,pausedMs:0},epoch:{batch:0,ms:0,step:5000},readers:null,startup:{active:false,offset:0}};
    const chunks=[{tag:'META',data:Buffer.from(JSON.stringify({format:1,batch:b,moduleSha:hash(base),gexport:1,schema,parts:hostParts.map(p=>p.id),instances,fingerprint:['SYNTHETIC TWO INSTANCE ONLY']}))},
      {tag:'MEMM',data:original.saved[n].memory},{tag:'GLOB',data:Buffer.from(JSON.stringify(original.saved[n].globals))}];
    for(const p of hostParts){const enc=codec.encode(p.id==='clock'?clock:{scheduledInputs:[],heldKeys:[]});chunks.push({tag:'HOST',id:p.id,data:Buffer.concat([Buffer.from('{"v":1}\0'),F.encodeHost(enc.json,enc.blobs)])});}
    F.writeSnapshot(path.join(dir,n?'end.wasnap':'start.wasnap'),chunks);
  }
  const parsed=C.audit(path.join(dir,'window.warp.gz'),wasm,65536), work={startBatch:2,endBatch:4,replayCalls:4,guestMilliseconds:10000,presentedFrames:4,guestClock:'virtual',presentSource:'presentation-events'};
  const originalObservation={schemaVersion:1,kind:'original-full-state-observation',inputSha256:pin(dir,'input.json').sha256,...original.proof,inputCoverage:parsed.inputCoverage};
  write(path.join(dir,'original.json'),originalObservation);
  write(path.join(dir,'source.json'),['host.js','test/run.js','lib/snapshot/session.js'].map(p=>({path:p,sha256:hash('SYNTHETIC '+p)})));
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
  for(const n of fs.readdirSync(f.dir))fs.copyFileSync(path.join(f.dir,n),path.join(dir,n));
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
  test('valid multi-instance full memory/globals independent original execution',()=>{const i=C.loadRequest(f.request);C.observeNode(i);assert.equal(i.parsed.counts.insts,2);assert.ok(JSON.parse(fs.readFileSync(path.join(f.dir,'window.warp.gz.transport.json'))).segments.length>1);});
  for(const at of [0,1]){
    test('memory endpoint '+at,()=>assert.throws(()=>C.loadRequest(fresh(f,a=>a.edit('original.json',v=>{v.endpoints[at].memorySha256='0'.repeat(64);}))),/memory/));
    for(const instance of [0,1])for(const [j,g] of gl.entries())test('endpoint '+at+' instance '+instance+' global type '+g.type+' index '+g.index,()=>assert.throws(()=>C.loadRequest(fresh(f,a=>a.edit('original.json',v=>{v.endpoints[at].rows[instance].globals[j].words[0]^=1;}))),/global/));
  }
  const changes=[
    ['duration outside 8..12sec',a=>{a.r.work.guestMilliseconds=7999;},/integer/],
    ['valid-range duration tampering',a=>{a.r.work.guestMilliseconds=9000;},/duration/],
    ['presentation denominator tampering',a=>{a.r.work.presentedFrames++;},/denominator/],
    ['input artifact tampering',a=>fs.writeFileSync(path.join(a.dir,'input.json'),'[1]'),/SHA-256/],
    ['input coverage tampering',a=>a.edit('original.json',v=>{v.inputCoverage.sha256='0'.repeat(64);}),/coverage/],
    ['evidence crossing tampering',a=>{a.e.replayWindow.counts.icalls++;},/audit/],
    ['marks tampering',a=>{a.e.replayWindow.lastMark++;},/audit/],
    ['run calls tampering',a=>{a.e.replayWindow.runCalls++;},/audit/],
    ['missing original evidence pin',a=>{a.e.logs.pop();},/pin/],
    ['host version tampering',a=>a.edit('host-schema.json',v=>{v.parts[0].version++;}),/schema/],
    ['host part missing',a=>a.edit('host-schema.json',v=>{v.parts.pop();}),/schema/],
    ['source manifest incomplete',a=>a.edit('source.json',v=>{v.pop();}),/manifest/],
  ];
  for(const [name,edit,error] of changes)test(name,()=>assert.throws(()=>C.loadRequest(fresh(f,edit)),error));
  test('presentation instance omitted',()=>assert.throws(()=>C.loadRequest(fresh(f,a=>{
    const file=path.join(a.dir,'boundaries.log');let text=fs.readFileSync(file,'utf8').replace(/,"T7":\{"frameEnds":0\}/,'');fs.writeFileSync(file,text);
    a.e.logs.find(p=>p.path==='boundaries.log').sha256=pin(a.dir,'boundaries.log').sha256;a.q.boundaryLog=pin(a.dir,'boundaries.log');
  })),/presentation/));
  for(const [name,change,error] of [
    ['missing segment',(m,p)=>fs.unlinkSync(p+'.s1'),/ENOENT/],
    ['truncated segment',(m,p)=>{const s=m.segments.at(-1),file=s.index?p+'.s'+s.index:p;fs.truncateSync(file,s.gzipBytes-3);},/file size/],
    ['extra segment',(m,p)=>fs.writeFileSync(p+'.s'+m.segments.length,'extra'),/unmanifested/],
    ['extra nonconsecutive segment',(m,p)=>fs.writeFileSync(p+'.s999','extra'),/extra/],
    ['decoded digest',(m)=>{m.segments.at(-1).sha256='0'.repeat(64);},/decoded digest/],
    ['length cap',(m)=>{m.segments.at(-1).bytes=65540;},/size limit/],
    ['chain link',(m,p)=>{const row=m.segments[1],file=p+'.s1',b=zlib.gunzipSync(fs.readFileSync(file));b.writeUInt32LE(99,4);const packed=zlib.gzipSync(b);fs.writeFileSync(file,packed);Object.assign(row,{sha256:hash(b),gzipSha256:hash(packed),gzipBytes:packed.length});},/linkage/],
  ])test(name,()=>assert.throws(()=>C.loadRequest(fresh(f,a=>{
    const p=path.join(a.dir,'window.warp.gz'),file=p+'.transport.json',m=JSON.parse(fs.readFileSync(file));change(m,p);write(file,m);a.r.replayTransport.manifest=pin(a.dir,'window.warp.gz.transport.json');
  })),error));
  const inputs=C.loadRequest(f.request),actual=C.observeNode(inputs);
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
  if(native)for(const [engine,key] of [['d8','WARP_D8'],['sm','WARP_SM']]){
    assert.ok(process.env[key],key+' required');const scripts=path.join(root,engine);fs.mkdirSync(scripts);
    const receipt=await C.qualify({request:f.request,engine,executable:process.env[key],scriptDirectory:scripts});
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
  test('no decoded WARP files persisted',()=>{function walk(d){for(const n of fs.readdirSync(d)){const p=path.join(d,n);if(fs.statSync(p).isDirectory())walk(p);else{
    assert.ok(!n.endsWith('.warp'));const fd=fs.openSync(p,'r'),b=Buffer.alloc(4);fs.readSync(fd,b,0,4,0);fs.closeSync(fd);assert.notEqual(b.readUInt32LE(),L.MAGIC);}}}walk(root);});
  write(path.join(root,'checks.json'),{checks,native,syntheticOnly:true,cpu:null,fps:null,receipts});
  console.log(JSON.stringify({checks,native,cpu:null,fps:null}));
}
main().catch(e=>{if(e.retained)write(path.join(root,'native-failure.json'),e.retained);console.error(e);process.exitCode=1;}).finally(()=>{if(!out)fs.rmSync(root,{recursive:true,force:true});});
