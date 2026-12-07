'use strict';
// SYNTHETIC PROTOCOL TESTS ONLY. All fixtures are generated in a temporary
// directory. No retained runs, game bytes, engine CPU or benchmark boxes.
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const Q=require('../tools/perf-crossbuild-qualify.cjs');
const L=require('../tools/wasm-replay/log-format.js');
const S=require('../tools/wasm-replay/wasm-sigs.js');
const W=require('../lib/snapshot/wasm-state.js');
const F=require('../lib/snapshot/format.js');
const perf=require('../tools/perf-suite.js');
const u=n=>{const a=[];do{let b=n&127;n>>>=7;if(n)b|=128;a.push(b);}while(n);return a;};
const str=s=>[...u(Buffer.byteLength(s)),...Buffer.from(s)];
const section=(id,b)=>Buffer.from([id,...u(b.length),...b]);
// Compose a tiny valid module, including complete explicit identities (also
// the append-only snapshot wrapper/depth slots, ignored by the base engine).
function base(named=true){
  const ex=[['run',0,1],['get_tick_count',0,2],['get_present_frame_ends',0,3]];
  const nm=(k,rows)=>{const b=[rows.length,...rows.flatMap((n,i)=>[...u(i),...str(n)])];return [k,...u(b.length),...b];};
  const run=[0,0x23,0,0x41,0xe4,0,0x6a,0x24,0,0x23,1,0x41,1,0x6a,0x24,1,0x41,0,0x23,0,0x36,2,0,0x23,0,0x10,0,0x1a,11];
  const bs=[run,[0,0x23,0,11],[0,0x23,1,11]];
  return Buffer.concat([Buffer.from('0061736d01000000','hex'),section(1,[3,0x60,1,0x7f,1,0x7f,0x60,0,0,0x60,0,1,0x7f]),section(2,[2,...str('host'),...str('emit'),0,0,...str('host'),...str('memory'),2,1,1,1]),section(3,[3,1,2,2]),section(4,[1,0x70,0,2]),section(6,[2,0x7f,1,0x41,0,11,0x7f,1,0x41,0,11]),section(7,[3,...ex.flatMap(([n,k,i])=>[...str(n),k,...u(i)])]),section(9,[1,0,0x41,0,11,2,1,2]),section(10,[3,...bs.flatMap(b=>[...u(b.length),...b])]),section(0,[...str('wine-region-layout'),...Buffer.from('TEST FIXED LAYOUT')]),...(named?[section(0,[...str('name'),...nm(1,['emit','run','clock','presents','depth-wrapper']),...nm(7,['guest-clock','presentation-count','snapshot-depth'])])]:[])]);
}
function changeBody(bytes,index,edit){const m=S.parse(bytes),bs=Q.bodies(bytes);bs[index-m.funcImports.length]=edit(bs[index-m.funcImports.length]);return Buffer.concat([bytes.subarray(0,8),...Q.parts(bytes).map(s=>s.id===10?section(10,[...u(bs.length),...bs.flatMap(b=>[...u(b.length),...b])]):section(s.id,s.body))]);}
function changeSection(bytes,id,edit){return Buffer.concat([bytes.subarray(0,8),...Q.parts(bytes).map(s=>section(s.id,s.id===id?edit(Buffer.from(s.body)):s.body))]);}
const nop=b=>Buffer.concat([b.subarray(0,1),Buffer.from([1]),b.subarray(1)]);
function fixture(dir,app='TEST_ONLY',original=base(),calls=80){
 const d=path.join(dir,'source',app);fs.mkdirSync(d,{recursive:true});
 const put=(n,b)=>{const f=path.join(d,n);fs.writeFileSync(f,b);return Q.pin(f);};
 const json=(n,v)=>put(n,JSON.stringify(v));
 const twin=W.prepareModuleBytes(original), m=S.parse(twin);
 const sourceBase=put('base.wasm',original), wasm=put('module.wasm',twin);
 const candidate=put('candidate.wasm',changeBody(twin,1,nop));
 const memory=new WebAssembly.Memory({initial:1,maximum:1}),saved=W.saveMemory(memory).data;
 const snapshotFile=path.join(d,'s.wasnap');
 F.writeSnapshot(snapshotFile,[{tag:'META',data:Buffer.from(JSON.stringify({format:1,batch:0,moduleSha:sourceBase.sha256,gexport:1,schema:'TEST-HOST-SCHEMA',parts:['TEST'],instances:[{kind:'main',tid:0}],fingerprint:['TEST ONLY']}))},{tag:'MEMM',data:saved},{tag:'GLOB',data:Buffer.from('[[0,0]]')},{tag:'HOST',id:'TEST',data:Buffer.alloc(0)}]);
 const run=m.exports.findIndex(e=>e.name==='run'),events=[L.T_SNAP,1,3,0,0x7f,0,1,0x7f,0,2,0x7f,0,0,L.T_MARK,1,0];
 for(let i=1;i<=calls;i++)events.push(L.T_XCALL,run,0,L.T_ICALL,0,0,i*100,L.T_IRET,i*100,L.T_XRET,L.T_MARK,1,i);
 const mem=new Uint32Array(16384);mem[0]=calls*100;const hash=L.hashWords(mem,0,mem.length);
 events.push(L.T_HASH,...hash,L.T_END);
 const arr=new Uint32Array([L.MAGIC,3,1,1,m.funcImports.length,m.exports.length,twin.length,L.fnvBytes(twin),...events]);
 const replay=put('window.warp',Buffer.from(arr.buffer)),input=put('input.txt','TEST ONLY NO INPUT');
 const rows=['host.js','test/run.js','lib/snapshot/session.js'].map(p=>({path:p,sha256:Q.sha(Buffer.from('TEST ONLY '+p))}));
 const sourceManifest=json('source.json',rows),expected={firstMark:0,lastMark:calls,runCalls:calls,hash,counts:{xcalls:calls,icalls:calls,mem:0,memBytes:0,insts:1}};
 const work={startBatch:0,endBatch:calls,replayCalls:calls,guestMilliseconds:calls*100,presentedFrames:calls,guestClock:'virtual',presentSource:'presentation-events'};
 const a=p=>({path:path.basename(p.path),sha256:p.sha256});
 const recipe={schemaVersion:1,kind:'game-measurement',app,commit:'a'.repeat(40),sourcePatch:null,batch:{requested:0,slide:0,actual:0},work,input:a(input),snapshot:a(Q.pin(snapshotFile)),wasm:a(wasm),replay:a(replay)};
 const capture={schemaVersion:1,kind:'game-capture',synthetic:false,route:'gameplay',verification:'reviewed',snapshotRestored:true,replayVerified:true,hermetic:true,captureCommand:'SYNTHETIC TEST ONLY',reviewedBy:'SYNTHETIC TEST ONLY',app:recipe.app,commit:recipe.commit,sourcePatchSha256:null,work,logs:[a(sourceManifest)],replayWindow:expected,replaySegments:[]};
 for(const k of ['input','snapshot','wasm','replay'])capture[k+'Sha256']=recipe[k].sha256;
 recipe.evidence=a(json('capture.json',capture));json('recipe.json',recipe);
 const descriptor={schemaVersion:1,recipeDirectory:d,sourceBase,sourceManifest,baseline:{wasm,commit:recipe.commit,sourcePatchSha256:null,hostManifest:sourceManifest},candidate:{wasm:candidate,commit:'b'.repeat(40),sourcePatchSha256:null,hostManifest:sourceManifest}};
 const descriptorFile=path.join(dir,'descriptor.json');fs.writeFileSync(descriptorFile,JSON.stringify(descriptor));
 return {descriptor,descriptorFile,twin,original,dir:d,expected,work,replay:replay.path,candidate:candidate.path};
}
async function temp(fn){const d=fs.mkdtempSync(path.join(os.tmpdir(),'perf-crossbuild-test-'));try{return await fn(d);}finally{fs.rmSync(d,{recursive:true,force:true});}}

function correctnessFixture(d) {
 const f=fixture(d,'TEST_ONLY',base(),2), recipe=JSON.parse(fs.readFileSync(path.join(f.dir,'recipe.json')));
 const end=path.join(f.dir,'end.wasnap'), chunks=F.readSnapshot(path.join(f.dir,'s.wasnap'));
 const memory=new WebAssembly.Memory({initial:1,maximum:1});new Uint32Array(memory.buffer)[0]=200;
 F.writeSnapshot(end,chunks.map(c=>c.tag==='META'?{...c,data:Buffer.from(JSON.stringify({...JSON.parse(c.data),batch:2}))}:c.tag==='MEMM'?{...c,data:W.saveMemory(memory).data}:c.tag==='GLOB'?{...c,data:Buffer.from('[[200,2]]')}:c));
 // Real clock-part wire encoding; host publication and guest global are
 // independently checked, even when this simple fixture has equal deltas.
 for(const [file,batch,tickBatch,lastTick] of [[path.join(f.dir,'s.wasnap'),0,0,0],[end,2,1,200]]) {
   const clock={tick:{batch:tickBatch,callsInBatch:0,lastTick,pausedMs:0},epoch:{batch:0,ms:0,step:200},readers:null,startup:{active:false,offset:0}};
   const encoded=require('../lib/snapshot/codec.js').encode(clock);
   F.writeSnapshot(file,F.readSnapshot(file).map(c=>c.tag==='META'?{...c,data:Buffer.from(JSON.stringify({...JSON.parse(c.data),parts:['clock']}))}:c.tag==='HOST'?{tag:'HOST',id:'clock',data:Buffer.concat([Buffer.from('{"v":1}\0'),F.encodeHost(encoded.json,encoded.blobs)])}:c));
 }
 const boundaryLog=path.join(f.dir,'stdout.log');
 fs.writeFileSync(boundaryLog,[0,2].map((batch,n)=>'[replay-boundary] '+JSON.stringify({batch,guestMilliseconds:n*200,presentation:{guestMs:n*200,rows:{main:{frameEnds:n*2}}}})).join('\n')+'\n');
 const evidenceFile=path.join(f.dir,recipe.evidence.path),evidence=JSON.parse(fs.readFileSync(evidenceFile));
 evidence.snapshotSha256=Q.pin(path.join(f.dir,'s.wasnap')).sha256;
 evidence.logs.push({path:'stdout.log',sha256:Q.pin(boundaryLog).sha256});fs.writeFileSync(evidenceFile,JSON.stringify(evidence));
 const capture={...recipe,kind:'standalone-correctness-capture',captureDirectory:f.dir,endSnapshot:Q.pin(end),boundaryLog:Q.pin(boundaryLog)};
 delete capture.batch;
 for(const k of ['input','snapshot','wasm','replay','evidence'])capture[k]=Q.pin(path.join(f.dir,recipe[k].path));
 const captureFile=path.join(d,'correctness-capture.json');fs.writeFileSync(captureFile,JSON.stringify(capture));
 f.descriptor.kind='crossbuild-correctness-capture-descriptor';delete f.descriptor.recipeDirectory;f.descriptor.capture=Q.pin(captureFile);
 fs.writeFileSync(f.descriptorFile,JSON.stringify(f.descriptor));
 return {...f,capture,captureFile,save(){fs.writeFileSync(captureFile,JSON.stringify(capture));f.descriptor.capture=Q.pin(captureFile);fs.writeFileSync(f.descriptorFile,JSON.stringify(f.descriptor));}};
}

test('standalone short correctness capture uses full crossings and refuses every benchmark consumer',()=>temp(async d=>{
 const f=correctnessFixture(d);
 assert.throws(()=>perf.loadRecipe(f.dir),/guestMilliseconds/);
 assert.throws(()=>Q.loadInputs(f.descriptor),/wrong-purpose/);
 const i=Q.loadInputs(f.descriptor,'correctness');assert.equal(i.state.boundaryMode,'all-crossings-full-state');
 const out=path.join(d,'proof','correctness.json');const q=await Q.qualify(f.descriptorFile,out,'correctness');
 assert.equal(q.kind,'crossbuild-correctness-capture-result');assert.equal(q.work.guestMilliseconds,200);
 Q.validateCorrectnessCapture(Q.pin(out));
 assert.throws(()=>Q.validateQualification(Q.pin(out)),/wrong-purpose/);
 const target=path.join(d,'projection','TEST_ONLY');fs.mkdirSync(target,{recursive:true});
 fs.writeFileSync(path.join(target,'qualified-replay.json'),JSON.stringify({schemaVersion:1,kind:'qualified-crossbuild-projection',qualification:Q.pin(out),side:'candidate'}));
 assert.throws(()=>perf.loadRecipe(target),/wrong-purpose/);
 await assert.rejects(require('../tools/bench-box.js').plan({task:'wrong-purpose',repeats:5,recipes:[target,target]}),/wrong-purpose/);
 assert.throws(()=>perf.loadSuite(path.join(d,'projection')),/wrong-purpose/);
 const attemptedBenchmark={...i.l,recipe:{...i.l.recipe,batch:{requested:0,slide:0,actual:0}}};
 assert.throws(()=>require('../tools/perf-compare.cjs').compareMeasurements({suite:[attemptedBenchmark],records:[]},{suite:[],records:[]},{baselineCommit:f.capture.commit,candidateCommit:f.capture.commit}),/game-measurement/);
 // A result type relabel cannot turn a correctness descriptor into a benchmark.
 q.kind='crossbuild-fixed-work-qualification';fs.writeFileSync(out,JSON.stringify(q));
 assert.throws(()=>Q.validateQualification(Q.pin(out)),/wrong-purpose/);
}));

test('correctness scope rejects malformed durations, clocks, counters, manifests, segments and endpoints offline',()=>temp(async d=>{
 const f=correctnessFixture(d), original=structuredClone(f.capture);
 for(const work of [{guestMilliseconds:0},{guestMilliseconds:1.5},{guestMilliseconds:'200'},{guestMilliseconds:Infinity},{guestClock:'wall'},{presentedFrames:0},{presentSource:'fps'},{replayCalls:3},{endBatch:3}]) {
   f.capture.work={...original.work,...work};f.save();assert.throws(()=>Q.loadInputs(f.descriptor,'correctness'),/correctness|capture identity\/work/);
 }
 Object.assign(f.capture,structuredClone(original));f.save();
 const evidence=JSON.parse(fs.readFileSync(f.capture.evidence.path));
 const changedEvidence=edit=>{const e=structuredClone(evidence);edit(e);const file=path.join(d,'changed-evidence.json');fs.writeFileSync(file,JSON.stringify(e));f.capture.evidence=Q.pin(file);f.save();};
 changedEvidence(e=>e.logs=[]);assert.throws(()=>Q.loadInputs(f.descriptor,'correctness'),/logs absent/);
 changedEvidence(e=>e.replaySegments=[{path:'bad.s2',sha256:'0'.repeat(64)}]);assert.throws(()=>Q.loadInputs(f.descriptor,'correctness'),/noncontiguous/);
 changedEvidence(e=>e.replayWindow.lastMark=3);assert.throws(()=>Q.loadInputs(f.descriptor,'correctness'),/audit mismatch/);
 changedEvidence(e=>e.work={...e.work,guestMilliseconds:201});f.capture.work.guestMilliseconds=201;f.save();
 // Static provenance can agree on a false denominator; the actual maintained
 // observer and its consumer must still reject the clock read from execution.
 assert.throws(()=>Q.loadInputs(f.descriptor,'correctness'),/denominator/);
 Object.assign(f.capture,structuredClone(original));f.save();let i=Q.loadInputs(f.descriptor,'correctness');
 const job={wasm:f.candidate,log:f.replay,segments:i.segments,snapshotState:i.state},o=Q.observe(job);
 for(const edit of [v=>v.boundaries[0].clock++,v=>v.boundaries[1].clock++,v=>v.boundaries[1].present[0]++,v=>v.hostLoopTopBoundaries[0].publishedMilliseconds++,v=>v.guestMilliseconds++,v=>v.presentedFrames++]) {
   const bad=structuredClone(o);edit(bad);assert.throws(()=>Q.validateObservation(bad,i.expected,original.work,i.state),/endpoints|denominator/);
 }
 const log=fs.readFileSync(f.capture.boundaryLog.path,'utf8');
 fs.writeFileSync(f.capture.boundaryLog.path,log.replace('"guestMilliseconds":200','"guestMilliseconds":201'));
 f.capture.boundaryLog=Q.pin(f.capture.boundaryLog.path);f.save();
 assert.throws(()=>Q.loadInputs(f.descriptor,'correctness'),/hash drift/);
 fs.writeFileSync(f.capture.boundaryLog.path,log);Object.assign(f.capture,structuredClone(original));f.save();
 const badState=structuredClone(i.state);badState.end.memorySha256='0'.repeat(64);
 assert.throws(()=>Q.observe({...job,snapshotState:badState}),/end WASNAP/);
 badState.end=i.state.end;badState.end.globals=[[201,2]];
 assert.throws(()=>Q.observe({...job,snapshotState:badState}),/end WASNAP/);
 f.capture.endSnapshot=f.capture.snapshot;f.save();assert.throws(()=>Q.loadInputs(f.descriptor,'correctness'),/end snapshot/);
 Object.assign(f.capture,original);f.save();
 fs.appendFileSync(f.replay,Buffer.alloc(4));f.capture.replay=Q.pin(f.replay);f.save();
 assert.throws(()=>Q.loadInputs(f.descriptor,'correctness'),/replay hash mismatch/);
 assert.throws(()=>Q.audit(f.replay,f.twin,[]),/trailing/);
}));

test('correctness admission rechecks altered actual host clock state and repinned original boundary counters',()=>temp(async d=>{
 const f=correctnessFixture(d),original=structuredClone(f.capture),chunks=F.readSnapshot(f.capture.endSnapshot.path);
 const codec=require('../lib/snapshot/codec.js');
 const host=chunks.find(c=>c.tag==='HOST'&&c.id==='clock'),z=host.data.indexOf(0),wire=F.decodeHost(host.data.subarray(z+1));
 for(const edit of [c=>c.tick.batch++,c=>c.tick.pausedMs++,c=>c.epoch.ms++,c=>c.startup.active=true,c=>c.readers=[]]) {
   const clock=codec.decode(wire.json,wire.blobs);edit(clock);const enc=codec.encode(clock);
   F.writeSnapshot(f.capture.endSnapshot.path,chunks.map(c=>c===host?{...c,data:Buffer.concat([Buffer.from('{"v":1}\0'),F.encodeHost(enc.json,enc.blobs)])}:c));
   f.capture.endSnapshot=Q.pin(f.capture.endSnapshot.path);f.save();
   assert.throws(()=>Q.loadInputs(f.descriptor,'correctness'),/clock|boundary/);
 }
 F.writeSnapshot(original.endSnapshot.path,chunks);Object.assign(f.capture,original);f.save();
 const log=fs.readFileSync(f.capture.boundaryLog.path,'utf8'),ev=JSON.parse(fs.readFileSync(f.capture.evidence.path));
 for(const [from,to] of [['"guestMilliseconds":200','"guestMilliseconds":201'],['"frameEnds":2','"frameEnds":3'],['"batch":2','"batch":3']]) {
   fs.writeFileSync(f.capture.boundaryLog.path,log.replace(from,to));f.capture.boundaryLog=Q.pin(f.capture.boundaryLog.path);
   const evidence=structuredClone(ev);evidence.logs.find(a=>a.path==='stdout.log').sha256=f.capture.boundaryLog.sha256;
   fs.writeFileSync(f.capture.evidence.path,JSON.stringify(evidence));f.capture.evidence=Q.pin(f.capture.evidence.path);f.save();
   assert.throws(()=>Q.loadInputs(f.descriptor,'correctness'),/boundary mismatch/);
 }
}));

test('correctness consumer rechecks supervision closure and full endpoint observations',()=>temp(async d=>{
 const f=correctnessFixture(d),out=path.join(d,'proof','correctness.json');const q=await Q.qualify(f.descriptorFile,out,'correctness');
 const original=structuredClone(q),r=q.runs.candidate, receipt=JSON.parse(fs.readFileSync(r.receipt.path));
 for(const edit of [v=>v.exit=1,v=>v.signal='SIGTERM',v=>v.leaked=true,v=>v.cleanupDeadline=v.deadline,v=>v.command[0]='/wrong/node']) {
   const bad=structuredClone(receipt);edit(bad);fs.writeFileSync(r.receipt.path,JSON.stringify(bad));r.receipt=Q.pin(r.receipt.path);fs.writeFileSync(out,JSON.stringify(q));
   assert.throws(()=>Q.validateCorrectnessCapture(Q.pin(out)),/scope failed|supervision/);
 }
 fs.writeFileSync(r.receipt.path,JSON.stringify(receipt));r.receipt=Q.pin(r.receipt.path);
 const closure=JSON.parse(fs.readFileSync(r.closure.path));
 for(const field of ['stdoutEOF','stderrEOF','joined','fsynced']) {
   const bad={...closure,[field]:false};fs.writeFileSync(r.closure.path,JSON.stringify(bad));r.closure=Q.pin(r.closure.path);fs.writeFileSync(out,JSON.stringify(q));
   assert.throws(()=>Q.validateCorrectnessCapture(Q.pin(out)),/closure failed/);
 }
 fs.writeFileSync(r.closure.path,JSON.stringify(closure));r.closure=Q.pin(r.closure.path);
 const obs=JSON.parse(fs.readFileSync(r.observation.path));obs.end.globalsSha256='0'.repeat(64);fs.writeFileSync(r.observation.path,JSON.stringify(obs));r.observation=Q.pin(r.observation.path);fs.writeFileSync(out,JSON.stringify(q));
 assert.throws(()=>Q.validateCorrectnessCapture(Q.pin(out)),/semantic proof mismatch/);
 assert.equal(original.timing,false);
}));

test('qualification allowance defaults to 300 and accepts only explicit finite seconds up to 1800',()=>{
 assert.equal(Q.observationSeconds({}),300);
 assert.equal(Q.observationSeconds({observationSeconds:1800}),1800);
 for(const seconds of [0,-1,1801,Infinity,NaN,null,'1800',1.5])
  assert.throws(()=>Q.observationSeconds({observationSeconds:seconds}),/observationSeconds/);
});
test('explicit longer allowance is pinned through supervision and consumer validation',()=>temp(async d=>{
 const f=fixture(d);f.descriptor.observationSeconds=1800;
 fs.writeFileSync(f.descriptorFile,JSON.stringify(f.descriptor));
 const out=path.join(d,'proof','qualification.json'),q=await Q.qualify(f.descriptorFile,out);
 assert.equal(q.observationSeconds,1800);Q.validateQualification(Q.pin(out));
 for(const side of ['baseline','candidate']){
  const r=JSON.parse(fs.readFileSync(q.runs[side].receipt.path));
  const allowance=r.deadline-Date.parse(r.startedAt)/1000;
  assert(allowance>1790&&allowance<=1800);
  assert.equal(r.cleanupDeadline-r.deadline,15);
 }
 q.observationSeconds=300;fs.writeFileSync(out,JSON.stringify(q));
 assert.throws(()=>Q.validateQualification(Q.pin(out)),/supervision allowance drift/);
}));

test('fresh compiler-emitted identities survive snapshot preparation and full general-body qualification',()=>temp(async d=>{
 const {compile}=require('../tools/watx.js');
 const source=`(import "host" "emit" (func $emit (param i32) (result i32)))
 (import "host" "memory" (memory 1 1))
 (global $clock (mut i32) (i32.const 0))
 (global $presents (mut i32) (i32.const 0))
 (func $run (export "run")
   (global.set $clock (i32.add (global.get $clock) STEP))
   (global.set $presents (i32.add (global.get $presents) (i32.const 1)))
   (i32.store (i32.const 0) (global.get $clock))
   (drop (call $emit (global.get $clock))))
 (func $clock_read (export "get_tick_count") (result i32) (global.get $clock))
 (func $presents_read (export "get_present_frame_ends") (result i32) (global.get $presents))`;
 const build=step=>{
   const r=compile(source.replace('STEP',step),new Map(),{mode:'production',standardWat:true,runtimeBuiltins:false,tailCalls:false,nameSection:true});
   assert(r.success,r.error);
   return require('../tools/region-layout-hash.js').appendSection(Buffer.from(r.wasmBinary),'TEST FIXED LAYOUT');
 };
 const f=fixture(d,'TEST_ONLY',build('(i32.const 100)'));
 const variant=W.prepareModuleBytes(build('(i32.add (i32.const 40) (i32.const 60))'));
 fs.writeFileSync(f.candidate,variant);f.descriptor.candidate.wasm=Q.pin(f.candidate);fs.writeFileSync(f.descriptorFile,JSON.stringify(f.descriptor));
 assert.equal(Q.compatible(f.twin,variant).kind,'named-code-only');
 const originals=['recipe.json','s.wasnap','window.warp','base.wasm','module.wasm'].map(n=>[n,Q.pin(path.join(f.dir,n)).sha256]);
 const out=path.join(d,'compiler-proof','qualification.json'),q=await Q.qualify(f.descriptorFile,out);
 assert.equal(q.status,'complete');Q.validateQualification(Q.pin(out));
 for(const side of ['baseline','candidate']){
   const observation=JSON.parse(fs.readFileSync(q.runs[side].observation.path));
   assert.equal(observation.boundaryProof.mode,'all-crossings-full-state');
   assert.equal(observation.guestMilliseconds,8000);assert.equal(observation.presentedFrames,80);
   const receipt=JSON.parse(fs.readFileSync(q.runs[side].receipt.path));assert.equal(receipt.exit,0);assert.equal(receipt.leaked,false);
 }
 for(const [n,hash] of originals)assert.equal(Q.pin(path.join(f.dir,n)).sha256,hash);
}));

test('structural proof rejects ABI, table identities, globals, data/layout and name-only changes',()=>{
 const s=W.prepareModuleBytes(base());
 assert.equal(Q.compatible(s,changeBody(s,1,nop)).kind,'entry-nop-control');
 for(const id of [1,2,3,4,6,7,9,0])assert.throws(()=>Q.compatible(s,changeSection(s,id,b=>{b[b.length-1]^=1;return b;})),/mismatch|invalid/);
 assert.throws(()=>Q.compatible(s,s),/distinct code/);
 const unnamed=W.prepareModuleBytes(base(false));
 const bad=changeBody(unnamed,1,b=>{const a=Buffer.from(b);a[4]=0xe5;return a;});
 assert.throws(()=>Q.compatible(unnamed,bad),/complete function\/global/);
 assert.equal(Q.compatible(s,changeBody(s,1,b=>{const a=Buffer.from(b);a[4]=0xe5;return a;})).kind,'named-code-only');
});
test('strict original fixed work passes, changed behavior and changed denominator fail',()=>temp(async d=>{
 const f=fixture(d), i=Q.loadInputs(f.descriptor);
 const job={wasm:f.candidate,log:f.replay,segments:i.segments,snapshotState:i.state};
 const o=Q.observe(job);Q.validateObservation(o,f.expected,f.work);
 assert.equal(o.presentedFrames,80);assert.equal(o.guestMilliseconds,8000);assert.deepEqual(o.result.hash.recorded,f.expected.hash);
 assert.throws(()=>Q.validateObservation(o,f.expected,{...f.work,presentedFrames:81}),/denominator/);
 const bad=changeBody(f.twin,1,b=>{const a=Buffer.from(b);a[4]=0xe5;return a;});
 const p=path.join(d,'bad.wasm');fs.writeFileSync(p,bad);
 assert.throws(()=>Q.observe({...job,wasm:p}),/recorded/);
 const corrupted=structuredClone(i.state);corrupted.memorySha256='0'.repeat(64);
 assert.throws(()=>Q.observe({...job,snapshotState:corrupted}),/WARP SNAP differs/);
 const truncated=path.join(d,'truncated.warp');fs.writeFileSync(truncated,fs.readFileSync(f.replay).subarray(0,-4));
 assert.throws(()=>Q.audit(truncated,f.twin,[]),/truncated/);
 fs.appendFileSync(f.replay,Buffer.alloc(4));assert.throws(()=>Q.audit(f.replay,f.twin,[]),/trailing/);
}));
test('qualification requires supervised independent runs; projection, runner and tamper checks retain originals',()=>temp(async d=>{
 const f=fixture(d), out=path.join(d,'proof','qualification.json'), before=fs.readFileSync(path.join(f.dir,'recipe.json'));
 const q=await Q.qualify(f.descriptorFile,out);assert.equal(q.status,'complete');
 const target=path.join(d,'candidate','TEST_ONLY');fs.mkdirSync(target,{recursive:true});
 fs.writeFileSync(path.join(target,'qualified-replay.json'),JSON.stringify({schemaVersion:1,kind:'qualified-crossbuild-projection',qualification:Q.pin(out),side:'candidate'}));
 const loaded=perf.loadRecipe(target);assert.equal(loaded.recipe.wasm.sha256,f.descriptor.candidate.wasm.sha256);assert.equal(loaded.recipe.commit,'b'.repeat(40));
 assert.equal(loaded.qualification.sourceWasmSha256,Q.sha(f.twin));assert.deepEqual(fs.readFileSync(path.join(f.dir,'recipe.json')),before);
 const receipt=JSON.parse(fs.readFileSync(q.runs.candidate.receipt.path));assert.equal(receipt.exit,0);assert.equal(receipt.leaked,false);
 const o=JSON.parse(fs.readFileSync(q.runs.candidate.observation.path));o.end.memorySha256='0'.repeat(64);fs.writeFileSync(q.runs.candidate.observation.path,JSON.stringify(o));
 assert.throws(()=>perf.loadRecipe(target),/artifact hash drift/);
}));

test('named general body edits prove full memory and globals at every import/export, catching transient output',()=>temp(async d=>{
 const f=fixture(d);
 const replace=bytes=>{fs.writeFileSync(f.candidate,bytes);f.descriptor.candidate.wasm=Q.pin(f.candidate);fs.writeFileSync(f.descriptorFile,JSON.stringify(f.descriptor));return Q.loadInputs(f.descriptor);};
 const positive=changeBody(f.twin,1,b=>Buffer.concat([b.subarray(0,1),Buffer.from([0x41,0,0x1a]),b.subarray(1)]));
 let i=replace(positive);assert.equal(i.variants.candidate.compatibility.kind,'named-code-only');
 const job={wasm:f.candidate,log:f.replay,segments:i.segments,snapshotState:i.state};
 const before=Q.observe({...job,wasm:f.descriptor.baseline.wasm.path}),after=Q.observe(job);
 assert.deepEqual(after,before);assert.equal(after.boundaryProof.mode,'all-crossings-full-state');assert(after.boundaryProof.events>300);
 // The final memory, crossing args, return values and recorded full hash all
 // match. A guest buffer differs WHILE the host import consumes output. The
 // added complete crossing-state proof must detect it, independent of WARP's
 // last memory hash and independent of a candidate-authored expected value.
 const transientFixed=changeBody(f.twin,1,b=>Buffer.concat([b.subarray(0,1),Buffer.from([0x41,4,0x41,0xe3,0,0x36,2,0]),b.subarray(1,-1),Buffer.from([0x41,4,0x41,0,0x36,2,0,11])]));
 i=replace(transientFixed);
 const changed=Q.observe({...job,snapshotState:i.state});
 assert.equal(changed.result.ok,true);assert.deepEqual(changed.end,before.end);
 assert.notEqual(changed.boundaryProof.sha256,before.boundaryProof.sha256);
 const output=path.join(d,'rejected','qualification.json');
 await assert.rejects(Q.qualify(f.descriptorFile,output),/semantics differ/);
 assert.equal(fs.existsSync(output),false);
 // A hidden function-table mutation is unsupported even if the replay never
 // calls that slot and every final linear-memory word would match.
 const hidden=changeBody(f.twin,1,b=>Buffer.concat([b.subarray(0,1),Buffer.from([0x41,0,0xd0,0x70,0x26,0]),b.subarray(1)]));
 assert(WebAssembly.validate(hidden));assert.throws(()=>Q.compatible(f.twin,hidden),/mutable table/);
}));

test('host schema/source drift and replaced identities refuse before restoring candidate',()=>temp(async d=>{
 const f=fixture(d), host=path.join(d,'changed-host.json');
 fs.writeFileSync(host,JSON.stringify([{path:'host.js',sha256:'0'.repeat(64)}]));
 f.descriptor.candidate.hostManifest=Q.pin(host);assert.throws(()=>Q.loadInputs(f.descriptor),/host source\/schema/);
 f.descriptor.candidate.hostManifest=f.descriptor.sourceManifest;
 f.descriptor.baseline.commit='c'.repeat(40);assert.throws(()=>Q.loadInputs(f.descriptor),/baseline must be exact/);
}));

test('qualification pins the native supervisor process-identity dependency and refuses missing or altered pins',()=>temp(async d=>{
 const f=correctnessFixture(d),out=path.join(d,'proof','correctness.json');
 const q=await Q.qualify(f.descriptorFile,out,'correctness');
 const identity=Q.pin(require.resolve('../lib/cli-child-observation.js'));
 assert.deepEqual(q.producer.filter(p=>p.path===identity.path),[identity]);
 Q.validateCorrectnessCapture(Q.pin(out));
 for(const producer of [q.producer.filter(p=>p.path!==identity.path),q.producer.map(p=>p.path===identity.path?{...p,sha256:'0'.repeat(64)}:p)]) {
   fs.writeFileSync(out,JSON.stringify({...q,producer}));
   assert.throws(()=>Q.validateCorrectnessCapture(Q.pin(out)),/producer drift/);
 }
 fs.writeFileSync(out,JSON.stringify(q));Q.validateCorrectnessCapture(Q.pin(out));
}));

test('durable gate consumes the same verified proof; source/build/module and canonical checks remain failclosed',()=>temp(async d=>{
 const cp=require('node:child_process'),gate=require('../tools/perf-gate-job.cjs');
 const git=args=>cp.execFileSync('git',args,{cwd:d,stdio:'pipe'}).toString().trim();
 git(['init','-b','main']);
 for(const name of ['host.js','test/run.js','lib/snapshot/session.js']){fs.mkdirSync(path.dirname(path.join(d,name)),{recursive:true});fs.writeFileSync(path.join(d,name),'TEST ONLY '+name);}
 git(['add','--','host.js','test/run.js','lib/snapshot/session.js']);git(['-c','user.name=SyntheticTest','-c','user.email=test@example.invalid','commit','-m','synthetic fixture only']);
 const commit=git(['rev-parse','HEAD']),f=fixture(d);f.descriptor.candidate.commit=commit;fs.writeFileSync(f.descriptorFile,JSON.stringify(f.descriptor));
 const out=path.join(d,'proof','qualification.json');await Q.qualify(f.descriptorFile,out);
 for(const side of ['baseline','candidate']){const dir=path.join(d,side,'TEST_ONLY');fs.mkdirSync(dir,{recursive:true});fs.writeFileSync(path.join(dir,'qualified-replay.json'),JSON.stringify({schemaVersion:1,kind:'qualified-crossbuild-projection',qualification:Q.pin(out),side}));}
 fs.mkdirSync(path.join(d,'build'));fs.writeFileSync(path.join(d,'build/wine-assembly.wasm'),changeBody(f.original,1,nop));
 const identity=gate.identity(d,'candidate'),job={identity,baselineCommit:'a'.repeat(40)};
 const attest={status:'passed',commit,sourceTreeSha256:identity.sourceTreeSha256,sourcePatchSha256:null,moduleSha256:identity.moduleSha256,producerSha256:Q.pin(require.resolve('../tools/perf-gate-job.cjs')).sha256};
 fs.mkdirSync(gate.home(d),{recursive:true});fs.writeFileSync(path.join(gate.home(d),'build-attestation.json'),JSON.stringify(attest));
 const submission={baselineSuite:'baseline',candidateSuite:'candidate'};
 const sides=gate.loadQualifiedPair(d,job,submission);
 assert.equal(sides.candidate.suite[0].recipe.wasm.sha256,Q.pin(f.candidate).sha256);
 assert.notEqual(sides.baseline.suite[0].recipe.wasm.sha256,sides.candidate.suite[0].recipe.wasm.sha256);
 fs.writeFileSync(path.join(d,'build/wine-assembly.wasm'),f.twin);
 assert.throws(()=>gate.loadQualifiedPair(d,job,submission),/stale source\/module/);
}));

test('quietrunner plans projections with pinned original fingerprint module and unchanged full validation, without allocation',()=>temp(async d=>{
 const recipes=[];
 for(let n=0;n<4;n++){
   const dir=path.join(d,'app'+n);fs.mkdirSync(dir);const f=fixture(dir,'TEST_ONLY_'+n),output=path.join(dir,'proof','qualification.json');await Q.qualify(f.descriptorFile,output);
   const target=path.join(dir,'candidate','TEST_ONLY_'+n);fs.mkdirSync(target,{recursive:true});fs.writeFileSync(path.join(target,'qualified-replay.json'),JSON.stringify({schemaVersion:1,kind:'qualified-crossbuild-projection',qualification:Q.pin(output),side:'candidate'}));recipes.push(target);
 }
 const bench=require('../tools/bench-box.js');
 const plan=await bench.plan({task:'synthetic-crossbuild',repeats:5,recipes});
 assert.equal(plan.games.length,4);assert.equal(plan.files.filter(f=>f.remote.endsWith('/recording-module.wasm')).length,4);
 assert(plan.games.every(g=>g.qualification&&g.sourceModuleSha256&&g.moduleSha256!==g.sourceModuleSha256));
 await assert.rejects(bench.plan({task:'synthetic-crossbuild',repeats:5,recipes:[...recipes.slice(0,3),recipes[0]]}),/duplicate game/);
 const game={app:'TEST_ONLY',qualification:{path:'proof.json',sha256:'0'.repeat(64)}};
 const command=require('../tools/bench-box.js').remoteReplay(game,'v8','TEST');
 assert(command.includes('recording-module.wasm'));assert(command.split("'\\''").join("'").includes("hash:'full'"));assert(!command.includes('crossBuild:true'));
}));

test('actual recorder SNAP/MARK precede boundary getter exports; host publication and guest global retain different exact deltas',()=>temp(async d=>{
 const {compile}=require('../tools/watx.js');
 const original=Buffer.from(compile(`
 (import "host" "memory" (memory 1 1))
 (import "host" "get_ticks" (func $ticks (result i32)))
 (global $clock (mut i32) (i32.const 0))
 (global $present (mut i32) (i32.const 0))
 (func (export "run") (effects)
   ${Array(13).fill('(global.set $clock (call $ticks))').join('\n')}
   (global.set $present (i32.add (global.get $present) (i32.const 3))))
 (func (export "get_tick_count") (result i32) (global.get $clock))
 (func (export "get_present_frame_ends") (result i32) (global.get $present))
 `,new Map(),{mode:'production'}).wasmBinary);
 const twin=W.prepareModuleBytes(original), wasm=path.join(d,'actual.wasm'),log=path.join(d,'actual.warp');fs.writeFileSync(wasm,twin);
 const memory=new WebAssembly.Memory({initial:1,maximum:1}),batchClock=require('../lib/batch-clock.js').createBatchClock(200);
 const guestClock=require('../lib/guest-clock.js').createGuestClockSource({batchClock});
 const recorder=require('../tools/wasm-replay/record.js').create({file:log,memory,wasmBytes:twin,from:1,to:2,sync:'all',scanThreads:0,maxPages:1});
 const inst=recorder.instantiate(new WebAssembly.Module(twin),{host:{memory,get_ticks:guestClock.ticks}});
 const clockIndex=Q.getterGlobal(twin,'get_tick_count');
 Object.assign(batchClock.state,{batch:0,callsInBatch:43,lastTick:42});inst.exports['__wrg'+clockIndex].value=42;
 const globals=()=>S.parse(twin).globals.filter(g=>g.mutable).map(g=>inst.exports['__wrg'+g.index].value);
 const initial={memorySha256:Q.sha(Buffer.from(memory.buffer)),globals:globals()};
 const host=[],guest=[];
 const boundary=batch=>recorder.mark(L.MARK_BATCH,batch,()=>{
   host.push({batch,publishedMilliseconds:guestClock.publish(),tick:{...batchClock.state},epoch:{...batchClock.epoch}});
   guest.push({batch,clock:inst.exports.get_tick_count(),present:[inst.exports.get_present_frame_ends()]});
 });
 boundary(1);batchClock.state.batch=1;batchClock.state.callsInBatch=0;inst.exports.run();boundary(2);recorder.finish();
 const expected=Q.audit(log,twin,[]);
 assert.equal(expected.runCalls,1);assert.equal(expected.counts.xcalls,5,'boundary getter calls are recorded after both MARKs');
 assert.deepEqual(guest.map(g=>g.clock),[42,212]);assert.deepEqual(host.map(h=>h.publishedMilliseconds),[0,200]);
 const indices=S.parse(original).globals.filter(g=>g.mutable).map(g=>g.index);
 const state={sourceWasm:wasm,boundaryMode:'all-crossings-full-state',globalIndices:indices,memorySha256:initial.memorySha256,globals:[indices.map(i=>initial.globals[i])],end:{memorySha256:Q.sha(Buffer.from(memory.buffer)),globals:[indices.map(i=>globals()[i])]},clockBoundaries:{hostLoopTop:host,guestGlobal:guest}};
 const o=Q.observe({wasm,log,segments:[],snapshotState:state});
 assert.equal(o.guestMilliseconds,170);assert.equal(o.presentedFrames,3);assert.deepEqual(o.boundaries,guest);
 const work={guestMilliseconds:200,presentedFrames:3};Q.validateObservation(o,expected,work,state);
 assert.throws(()=>Q.validateObservation(o,expected,work),/denominator/,'benchmark path retains exact getter denominator guard');
 assert(o.boundaryProof.events>0);assert.equal(o.boundaryProof.memoryBytes,65536);
 // The END getter exports occur after the last mark. They must be pure;
 // endpoint checking cannot use an invented state or the host base instead.
 const bad=structuredClone(state);bad.end.globals[0][0]++;
 assert.throws(()=>Q.observe({wasm,log,segments:[],snapshotState:bad}),/end WASNAP/);
}));

// Independent eager encoder: no shadows, equality checks or cached hashes.
function eagerMemoryObserver() {
 return memory=>{
   const bytes=new Uint8Array(memory),blocks=[];
   for(let p=0;p<bytes.length;p+=65536)blocks.push(require('node:crypto').createHash('sha256').update(bytes.subarray(p,p+65536)).digest());
   return Buffer.concat(blocks);
 };
}
function eagerObserve(job) {
 const file=require.resolve('../tools/perf-crossbuild-qualify.cjs'),source=fs.readFileSync(file,'utf8');
 const needle='const memoryState=fullMemoryObserver();';assert.equal(source.split(needle).length,2);
 const Module=require('node:module'),reference=new Module(file,module);reference.filename=file;reference.paths=module.paths;
 reference._compile(source.replace(needle,'const memoryState=('+eagerMemoryObserver.toString()+')();'),file);
 return reference.exports.observe(job);
}

test('full-byte cache equals independent eager encoding across sparse, dense, boundary and reverted single-byte changes',()=>{
 const memory=new ArrayBuffer(3*65536),bytes=new Uint8Array(memory),fast=Q.fullMemoryObserver(),eager=eagerMemoryObserver();
 const compare=()=>assert.deepEqual(Buffer.from(fast(memory)),eager(memory));
 compare();compare();
 for(const address of [0,1,32767,65535,65536,65537,131071,131072,bytes.length-1]) {
   const before=Buffer.from(fast(memory));bytes[address]^=1;compare();assert.notDeepEqual(fast(memory),before);
   bytes[address]^=1;compare();assert.deepEqual(fast(memory),before);
 }
 for(let i=0;i<bytes.length;i++)bytes[i]=(i*73+19)&255;
 compare();compare();
 let seed=0x938401;
 for(let i=0;i<100;i++){seed=(Math.imul(seed,1664525)+1013904223)>>>0;bytes[seed%bytes.length]^=(seed>>>24)||1;compare();}
 bytes.fill(0);compare();compare();
 // Returned views and cached shadows never alias guest memory.
 const retained=Buffer.from(fast(memory));bytes[bytes.length-1]=1;assert.deepEqual(eager(new ArrayBuffer(bytes.length)),retained);compare();
 assert.throws(()=>fast(new ArrayBuffer(4*65536)),/layout changed/);
 assert.throws(()=>Q.fullMemoryObserver()(new ArrayBuffer(1)),/memory layout/);
});

test('nested reentry preserves eager full state and detects transient single-byte and global corruption with exact endpoints',()=>temp(d=>{
 const {compile}=require('../tools/watx.js');
 const make=(byte,global)=>W.prepareModuleBytes(Buffer.from(compile(`
 (import "host" "memory" (memory 3 3))
 (import "host" "bridge" (func $bridge))
 (import "host" "emit" (func $emit))
 (global $clock (mut i32) (i32.const 0))
 (global $present (mut i32) (i32.const 0))
 (global $scratch (mut i64) (i64.const 0))
 (func (export "inner") (effects)
   (i32.store8 (i32.const 131071) (i32.const ${byte}))
   (global.set $scratch (i64.const ${global}))
   (call $emit)
   (i32.store8 (i32.const 131071) (i32.const 0))
   (global.set $scratch (i64.const 0)))
 (func (export "run") (effects)
   (global.set $clock (i32.add (global.get $clock) (i32.const 100)))
   (global.set $present (i32.add (global.get $present) (i32.const 1)))
   (call $bridge))
 (func (export "get_tick_count") (result i32) (global.get $clock))
 (func (export "get_present_frame_ends") (result i32) (global.get $present))
 `,new Map(),{mode:'production'}).wasmBinary));
 const original=make(0,0),memory=new WebAssembly.Memory({initial:3,maximum:3}),log=path.join(d,'nested.warp');
 const recorder=require('../tools/wasm-replay/record.js').create({file:log,memory,wasmBytes:original,from:0,to:1,sync:'all',scanThreads:0,maxPages:3});
 let instance;instance=recorder.instantiate(new WebAssembly.Module(original),{host:{memory,bridge:()=>instance.exports.inner(),emit:()=>{}}});
 const indices=S.parse(original).globals.filter(g=>g.mutable).map(g=>g.index),globals=()=>[indices.map(i=>{const v=instance.exports['__wrg'+i].value;return typeof v==='bigint'?v.toString():v;})];
 const initial={memorySha256:Q.sha(Buffer.from(memory.buffer)),globals:globals()};
 recorder.mark(L.MARK_BATCH,0);instance.exports.run();recorder.mark(L.MARK_BATCH,1);recorder.finish();
 const originalFile=path.join(d,'original.wasm');fs.writeFileSync(originalFile,original);
 const state={sourceWasm:originalFile,boundaryMode:'all-crossings-full-state',globalIndices:indices,...initial,end:{memorySha256:Q.sha(Buffer.from(memory.buffer)),globals:globals()}};
 const job={wasm:originalFile,log,segments:[],snapshotState:state},baseline=Q.observe(job);
 assert.deepEqual(baseline,eagerObserve(job));assert.equal(baseline.boundaryProof.events,8);
 assert.equal(baseline.boundaryProof.memoryEncoding,'full-state-chunks-sha256-v1');
 for(const [name,byte,global] of [['byte',1,0],['global',0,1],['both',1,1]]) {
   const file=path.join(d,name+'.wasm');fs.writeFileSync(file,make(byte,global));const changedJob={...job,wasm:file};
   const changed=Q.observe(changedJob);assert.deepEqual(changed,eagerObserve(changedJob));
   assert.equal(changed.result.ok,true);assert.deepEqual(changed.initial,baseline.initial);assert.deepEqual(changed.end,baseline.end);
   assert.deepEqual(changed.boundaries,baseline.boundaries);assert.equal(changed.boundaryProof.events,baseline.boundaryProof.events);
   assert.notEqual(changed.boundaryProof.sha256,baseline.boundaryProof.sha256,name+' transient corruption must be detected');
 }
 for(const memoryEncoding of [undefined,'flat-historical','full-state-chunks-sha256-v2']) {
   const changed=structuredClone(baseline);changed.boundaryProof.memoryEncoding=memoryEncoding;
   assert.throws(()=>Q.validateObservation(changed,{}, {},state),/memory encoding/);
 }
}));
