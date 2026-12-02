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
function fixture(dir,app='TEST_ONLY',original=base()){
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
 for(let i=1;i<=80;i++)events.push(L.T_XCALL,run,0,L.T_ICALL,0,0,i*100,L.T_IRET,i*100,L.T_XRET,L.T_MARK,1,i);
 const mem=new Uint32Array(16384);mem[0]=8000;const hash=L.hashWords(mem,0,mem.length);
 events.push(L.T_HASH,...hash,L.T_END);
 const arr=new Uint32Array([L.MAGIC,3,1,1,m.funcImports.length,m.exports.length,twin.length,L.fnvBytes(twin),...events]);
 const replay=put('window.warp',Buffer.from(arr.buffer)),input=put('input.txt','TEST ONLY NO INPUT');
 const rows=['host.js','test/run.js','lib/snapshot/session.js'].map(p=>({path:p,sha256:Q.sha(Buffer.from('TEST ONLY '+p))}));
 const sourceManifest=json('source.json',rows),expected={firstMark:0,lastMark:80,runCalls:80,hash,counts:{xcalls:80,icalls:80,mem:0,memBytes:0,insts:1}};
 const work={startBatch:0,endBatch:80,replayCalls:80,guestMilliseconds:8000,presentedFrames:80,guestClock:'virtual',presentSource:'presentation-events'};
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
