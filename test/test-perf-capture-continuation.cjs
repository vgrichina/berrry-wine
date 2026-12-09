'use strict';
// Authored state and a real two-instance observer, no retained game evidence.
const fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const assert=require('node:assert/strict'),crypto=require('node:crypto');
const T=require('../tools/perf-capture-continuation.cjs'),O=require('../tools/perf-original-observer.cjs');
const F=require('../lib/snapshot/format.js'),W=require('../lib/snapshot/wasm-state.js'),codec=require('../lib/snapshot/codec.js');
const {createSnapshotRegistry}=require('../lib/snapshot/registry.js'),{compile}=require('../tools/watx.js');
const root=fs.mkdtempSync(path.join(os.tmpdir(),'capture-continuation-'));
const sha=b=>crypto.createHash('sha256').update(b).digest('hex');
let checks=0;
const ok=(name,fn)=>{fn();checks++;console.log('PASS '+name);};
try{
  // Exact joins compare full decoded chunks, including zeros, every instance,
  // canonical host blobs, pending input, flags, and the complete metadata.
  const rows=[{tag:'META',data:Buffer.from(JSON.stringify({batch:3,savedAt:'a',instances:[{tid:0},{tid:7}],fingerprint:['authored']}))},
    {tag:'MEMM',data:Buffer.alloc(64)}, {tag:'GLOB',data:Buffer.from('[[0,1],[2,3]]')},
    {tag:'HOST',id:'run-loop',data:Buffer.from('held left; scheduled move at 3')},
    {tag:'HOST',id:'renderer',data:Buffer.from('completed publication 47')}];
  const a=path.join(root,'a.wasnap'),b=path.join(root,'b.wasnap');
  F.writeSnapshot(a,rows);const later=rows.map(r=>({...r,data:Buffer.from(r.data)}));
  const meta=JSON.parse(later[0].data);meta.savedAt='b';later[0].data=Buffer.from(JSON.stringify(meta));F.writeSnapshot(b,later);
  ok('only savedAt may change across an exact boundary',()=>T.exactJoin(T.pin(a),T.pin(b)));
  for(let i=0;i<rows.length;i++)ok('reject changed complete chunk '+i,()=>{
    const changed=later.map(r=>({...r,data:Buffer.from(r.data)}));changed[i].data[changed[i].data.length-2]^=1;
    const f=path.join(root,'tamper'+i+'.wasnap');F.writeSnapshot(f,changed);assert.throws(()=>T.exactJoin(T.pin(a),T.pin(f)));});
  ok('reject artifact drift even if the remaining state matches',()=>{const p=T.pin(b);fs.appendFileSync(b,'x');assert.throws(()=>T.exactJoin(T.pin(a),p),/artifact drift/);});
  const series=path.join(root,'series.json');T.write(series,{schemaVersion:1,kind:'full-state-capture-series',startBatch:2,endBatch:5,inputSpec:'2:mousemove:4:5',sourceSha256:'a',wasmSha256:'b'});
  const segment={phase:'original',series:T.pin(series)},admission={segment,startBatch:2,endBatch:3,inputSpec:'2:mousemove:4:5',sourceSha256:'a',wasmSha256:'b'};
  ok('admit only explicit first interval of the pinned series',()=>T.admit(admission));
  ok('independent phase requires pinned original reference',()=>assert.throws(()=>T.admit({...admission,segment:{...segment,phase:'record'}}),/reference required/));
  for(const delta of [{startBatch:3},{endBatch:6},{endBatch:2},{inputSpec:'2:mouseup:4:5'},{sourceSha256:'x'},{wasmSha256:'x'}])
    ok('reject series gap/input/module tampering '+JSON.stringify(delta),()=>assert.throws(()=>T.admit({...admission,...delta})));
  const source=Buffer.from(compile(`
    (import "host" "memory" (memory 2 2 shared))
    (import "host" "input" (func $input))
    (global $present (mut i32) (i32.const 0))
    (global $tick (mut i32) (i32.const 0))
    (func (export "get_present_frame_ends") (result i32) (global.get $present))
    (func (export "get_tick_count") (result i32) (global.get $tick))
    (func (export "run") (effects)
      (global.set $present (i32.add (global.get $present) (i32.const 1)))
      (global.set $tick (i32.add (global.get $tick) (i32.const 1)))
      (i32.store8 (i32.const 131071) (i32.const 99)) (call $input)
      (i32.store8 (i32.const 131071) (i32.const 0)))`,new Map(),{mode:'production'}).wasmBinary);
  const globals=W.mutableGlobals(source),parts=[{id:'clock',version:1},...Array.from({length:18},(_,i)=>({id:'part'+i,version:1}))];
  function run(name,captureSegment,duration){
    const dir=path.join(root,name);fs.mkdirSync(dir);const input=path.join(dir,'input.json');fs.writeFileSync(input,'authored');
    const memory=new WebAssembly.Memory({initial:2,maximum:2,shared:true}),registry=createSnapshotRegistry();
    parts.forEach(p=>registry.state(p.id,{}, {version:p.version}));
    const ob=O.create({sourceBytes:source,memory,input,sourceFiles:['host.js','test/run.js','lib/snapshot/session.js'].map(p=>path.resolve(p)),registry,
      startBatch:2,endBatch:3,serializedWriters:true,blockCrossings:true,captureSegment});
    const instances=Array.from({length:2},()=>ob.instantiate({host:{memory,input(){new Uint8Array(memory.buffer)[65536]=17;}}}));
    function boundary(batch){const clock={tick:{batch:batch-1,callsInBatch:0,lastTick:(batch-2)*duration,pausedMs:0},epoch:{batch:0,ms:0,step:duration},readers:null,startup:{active:false,offset:0}};
      const chunks=[{tag:'META',data:Buffer.from(JSON.stringify({format:1,batch,moduleSha:sha(source),gexport:1,schema:codec.digest(parts.map(p=>[p.id,p.version])),parts:parts.map(p=>p.id),instances:[{kind:'main',tid:0},{kind:'coop',tid:7}],fingerprint:['authored']}))},
        {tag:'MEMM',data:W.saveMemory(memory).data},{tag:'GLOB',data:Buffer.from(JSON.stringify(W.saveGlobals(instances.map(i=>i.exports),globals)))}];
      for(const p of parts){const enc=codec.encode(p.id==='clock'?clock:{});chunks.push({tag:'HOST',id:p.id,data:Buffer.concat([Buffer.from('{"v":1}\0'),F.encodeHost(enc.json,enc.blobs)])});}
      const snapshot=path.join(dir,batch+'.wasnap');F.writeSnapshot(snapshot,chunks);
      ob.boundary({batch,snapshot,boundary:{batch,guestMilliseconds:(batch-1)*duration,presentation:{guestMs:(batch-1)*duration,logical:null,rows:{main:{frameEnds:batch-2},T7:{frameEnds:batch-2}}}}});}
    boundary(2);instances.forEach(i=>i.exports.run());boundary(3);const proof=ob.finish();ob.release();return proof;
  }
  const full=run('full',false,10000),partial=run('partial',true,10000);
  ok('partial keeps every crossing, full endpoint and input byte',()=>{for(const k of ['endpoints','crossings','inputCoverage'])assert.deepEqual(partial[k],full[k]);});
  ok('same-process full capability still works',()=>assert.equal(O.authenticate(full),full));
  ok('partial cannot mint full-window authority',()=>assert.throws(()=>O.authenticate(partial)));
  ok('same-process partial capability works',()=>assert.equal(O.authenticateSegment(partial),partial));
  ok('serialized partial cannot mint live authority',()=>assert.throws(()=>O.authenticateSegment(JSON.parse(JSON.stringify(partial)))));
  ok('partial is explicitly labelled and permits a short interval',()=>assert.equal(run('short',true,1000).kind,'original-full-state-segment'));
  ok('whole-window duration gate remains unchanged',()=>assert.throws(()=>run('short-full',false,1000),/8..12/));
  ok('sealing requires genuine live capability',()=>assert.throws(()=>T.seal({segment,observation:JSON.parse(JSON.stringify(partial))}),/live partial/));
  const configure=require('../tools/perf-production-runner.cjs').configure;
  const baseConfig={directory:path.join(root,'fixture'),app:'fixture',commit:'a'.repeat(40),reviewedBy:'authored configuration test',startBatch:2,endBatch:3,
    timeoutMs:9600000,presentation:'directdraw',captureSegment:{phase:'original',series:T.pin(series)}};
  let serial=0;
  function config(delta={},extra=[]){const c={...baseConfig,...delta},file=path.join(root,'config'+serial+++'.json');fs.writeFileSync(file,JSON.stringify(c));
    const args=['--no-build','--wasm=authored-unused.wasm','--clock=batch','--tick-ms-per-batch=10000','--live-present','--max-batches=5','--max-seconds=9600',...extra,'--perf-original='+file];
    return {api:configure(args),args};}
  ok('finite segment configuration stops at its canonical boundary',()=>assert(config().args.includes('--snapshot-save-exit')));
  for(const delta of [{presentation:'gdi'},{captureSegment:{phase:'record'}},{quitBatch:4},{timeoutMs:9600001}])
    ok('reject invalid segment config '+JSON.stringify(delta),()=>assert.throws(()=>config(delta)));
  ok('normal capture retains the original finite timeout limit',()=>assert.throws(()=>config({captureSegment:undefined}),/finite capture timeout/));
  ok('continuation retains hermetic snapshot rules',()=>assert.throws(()=>config({},['--threads']),/cooperative hermetic/));
  console.log('PASS '+checks+' continuation checks');
}finally{fs.rmSync(root,{recursive:true,force:true});}
