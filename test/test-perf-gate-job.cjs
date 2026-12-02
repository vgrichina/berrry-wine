'use strict';

// TEST ONLY controls: no game, engine, compiler, box or actual CPU measurement.
// Mini Git metadata below is generated test data, never a repository copy.
const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {execFileSync,spawn} = require('node:child_process');
const job = require('../tools/perf-gate-job.cjs');
const overlay = require('../ops/performance-readiness.cjs');
const perf = require('../tools/perf-suite.js');
const bench = require('../tools/bench-box.js');
const format = require('../lib/snapshot/format.js');
const SHA = perf.sha256;
const save=(p,v)=>{fs.mkdirSync(path.dirname(p),{recursive:true});fs.writeFileSync(p,JSON.stringify(v));};
const read=p=>JSON.parse(fs.readFileSync(p));
const fileHash=p=>SHA(fs.readFileSync(p));
const tool=path.resolve(__dirname,'../tools/perf-gate-job.cjs');
function fixture(t) {
  const root=fs.mkdtempSync('/tmp/perf-job-TEST-ONLY-');
  t.after(()=>fs.rmSync(root,{recursive:true,force:true}));
  const git=(...args)=>execFileSync('git',args,{cwd:root,stdio:'pipe'}).toString().trim();
  git('init','-b','main');git('config','user.email','test-only@example.invalid');git('config','user.name','TEST ONLY');
  fs.mkdirSync(path.join(root,'src'));fs.writeFileSync(path.join(root,'src/test.wat'),'TEST ONLY inert source');
  git('add','--','src/test.wat');git('commit','-m','TEST ONLY first');
  fs.writeFileSync(path.join(root,'note.txt'),'TEST ONLY second');git('add','--','note.txt');git('commit','-m','TEST ONLY second');
  save(path.join(root,'scratch/perf-suite/game/recipe.json'),{kind:'game-preparation',app:'game',commit:git('rev-parse','HEAD')});
  return {root,git};
}
function cli(args) {
  const child=spawn(process.execPath,[tool,...args],{stdio:['ignore','pipe','pipe']});
  let out='',err='';child.stdout.on('data',b=>{out+=b;});child.stderr.on('data',b=>{err+=b;});
  return new Promise((resolve,reject)=>{child.on('error',reject);child.on('close',(code,signal)=>resolve({code,signal,out,err}));});
}
test('real concurrent CLI scheduling creates one durable whole-suite job, no execution',async t=>{
  const {root}=fixture(t);
  const outcomes=await Promise.all(Array.from({length:5},()=>cli(['tick','--root='+root])));
  assert(outcomes.every(r=>[0,3].includes(r.code)),JSON.stringify(outcomes));
  const ids=outcomes.map(r=>JSON.parse(r.out).jobId);assert.equal(new Set(ids).size,1);
  assert.equal(fs.readdirSync(path.join(job.home(root),'jobs')).length,1);
  const queued=read(job.jobFile(root,ids[0]));assert.equal(queued.status,'pending-qualification');
  assert.equal(queued.destination,'quietrunner');assert.equal(queued.identity.inventory[0].app,'game');
  assert.equal(queued.identity.inventory[0].recipeSha256,fileHash(path.join(root,'scratch/perf-suite/game/recipe.json')));
  assert.equal(read(path.join(job.home(root),'readiness.json')).entries[0].gate.status,'unknown');
  assert.equal(fs.existsSync(path.join(root,'messageboard.txt')),false);
  assert.equal(fs.existsSync(path.join(job.home(root),'lease.json')),false);
});
test('UTC daily cycle, main change, module/source/recipe drift enqueue; same tick survives restart',async t=>{
  const {root,git}=fixture(t), now=Date.now();
  const first=await job.tick({root,now});
  assert.equal((await job.tick({root,now})).jobId,first.jobId);
  const daily=await job.tick({root,now:now+86400000});assert.notEqual(daily.jobId,first.jobId);assert.equal(daily.trigger,'daily-cycle');
  fs.appendFileSync(path.join(root,'src/test.wat'),' dirty');
  const dirty=await job.tick({root,now:now+86400000});assert.notEqual(dirty.jobId,daily.jobId);
  assert.match(read(job.jobFile(root,dirty.jobId)).identity.sourcePatchSha256,/^[a-f0-9]{64}$/);
  git('add','--','src/test.wat');git('commit','-m','TEST ONLY main moves');
  const moved=await job.tick({root,now:now+86400000});assert.equal(moved.trigger,'main-change');
  fs.mkdirSync(path.join(root,'build'));fs.writeFileSync(path.join(root,'build/wine-assembly.wasm'),'TEST ONLY inert module');
  const module=await job.tick({root,now:now+86400000});assert.notEqual(module.jobId,moved.jobId);
  fs.appendFileSync(path.join(root,'scratch/perf-suite/game/recipe.json'),' ');
  const recipe=await job.tick({root,now:now+86400000});assert.notEqual(recipe.jobId,module.jobId);
  const before=fs.readdirSync(path.join(job.home(root),'jobs')).length;
  assert.equal((await job.tick({root,config:{enabled:false}})).status,'disabled');
  assert.equal(fs.readdirSync(path.join(job.home(root),'jobs')).length,before);
});
test('actual watchdog once cycle services the queue even with no dashboard work and no emulator activity claim',async t=>{
  const {root}=fixture(t), http=require('node:http');
  save(path.join(root,'ops/work-watchdog.json'),{enabled:false,healthAlert:{enabled:false},rolloutGzip:{enabled:false},runPrune:{enabled:false}});
  const server=http.createServer((req,res)=>{res.setHeader('Content-Type','application/json');res.end(JSON.stringify(req.url==='/api/state'
    ?{generatedAt:new Date().toISOString(),tasks:[],agents:[]}:[]));});
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));t.after(()=>server.close());
  const source=`require(${JSON.stringify(path.resolve(__dirname,'../ops/work-watchdog.js'))}).run({root:${JSON.stringify(root)},base:${JSON.stringify('http://127.0.0.1:'+server.address().port)}}).catch(e=>{console.error(e);process.exitCode=1;});`;
  const child=spawn(process.execPath,['-e',source,'--','--once'],{stdio:['ignore','pipe','pipe']});
  let error='';child.stderr.on('data',b=>{error+=b;});child.stdout.resume();
  const code=await new Promise(resolve=>child.on('close',resolve));assert.equal(code,0,error);
  const state=read(path.join(root,'scratch/work-watchdog/state.json'));
  assert.equal(state.performanceGate.status,'pending-qualification');
  assert.equal(read(job.jobFile(root,state.performanceGate.jobId)).destination,'quietrunner');
  assert.equal(fs.existsSync(path.join(root,'scratch/work-watchdog/lock')),false);
});
test('failed consumption durably retains attempts/partials, refuses dirty/missing/synthetic and superseded jobs',async t=>{
  const {root}=fixture(t), first=await job.tick({root});
  const file=job.jobFile(root,first.jobId), queued=read(file);
  queued.observations.push({kind:'TEST ONLY partial checkpoint'});save(file,queued);
  for(let n=0;n<2;n++) {
    const r=await job.consume({root,id:first.jobId,submission:{synthetic:true}});
    assert.equal(r.status,'pending-qualification');
  }
  const after=read(file);assert.equal(after.attempts.length,2);assert.equal(after.observations.length,1);
  assert(after.attempts.every(a=>a.status==='rejected'));
  assert.equal(overlay.load(root).entries[0].gate.status,'unknown');
  fs.mkdirSync(path.join(root,'build'));fs.writeFileSync(path.join(root,'build/wine-assembly.wasm'),'TEST ONLY inert module');
  const withModule=await job.tick({root});
  const synthetic=await job.consume({root,id:withModule.jobId,submission:{synthetic:true}});
  assert.match(synthetic.reason,/synthetic/);
  fs.appendFileSync(path.join(root,'src/test.wat'),' changed');
  await job.tick({root});
  await assert.rejects(job.consume({root,id:first.jobId,submission:{}}),/superseded/);
  assert.equal(fs.existsSync(path.join(root,'messageboard.txt')),false);
});
test('performance feed expires and invalidates on actual module, recipe and source changes',async t=>{
  const {root}=fixture(t), r=await job.tick({root});
  assert.equal(overlay.load(root).entries[0].performance.status,'pending-qualification');
  fs.writeFileSync(path.join(root,'src/untracked.wat'),'TEST ONLY dirty new source');
  assert.equal(overlay.load(root).entries[0].performance.status,'stale');
  fs.unlinkSync(path.join(root,'src/untracked.wat'));
  const p=path.join(job.home(root),'readiness.json'),statePath=path.join(job.home(root),'state.json');
  const report=read(p),state=read(statePath);report.checkedAt=new Date(Date.now()-40*3600000).toISOString();save(p,report);
  state.readiness.sha256=fileHash(p);save(statePath,state);
  assert.equal(overlay.load(root).entries[0].gate.status,'unknown');
  report.checkedAt=new Date().toISOString();save(p,report);state.readiness.sha256=fileHash(p);save(statePath,state);
  assert.equal(overlay.load(root).entries[0].performance.status,'pending-qualification');
  fs.appendFileSync(path.join(root,'scratch/perf-suite/game/recipe.json'),' ');
  assert.equal(overlay.load(root).entries[0].performance.status,'stale');
  assert.equal(r.status,'pending-qualification');
});
test('overlay preserves every other gate/gameplay, cannot promote incomplete review; updates list and detail',()=>{
  const other=Object.fromEntries(['gameplay','input','correctness','distribution','package'].map(k=>[k,{status:'passed',source:k,summary:k}]));
  const entry={id:'candidate',name:'TEST ONLY',appIds:['game'],scope:'game',productionMembership:'no',reviewedAt:null,
    reviewStale:true,fixture:{localMissing:false},reviewedGameplay:{runKey:'keep'},blockers:[],status:'review-needed',rank:2,
    gates:{...structuredClone(other),performance:{status:'unknown'}}};
  const snapshot={releaseReadiness:{entries:[entry],counts:{ready:0,blocked:0,'review-needed':1}},candidates:[{id:'candidate'}]};
  const report={entries:[{app:'game',gate:{status:'passed',summary:'TEST ONLY',source:'TEST ONLY'},performance:{status:'TEST ONLY'}}]};
  overlay.overlay(snapshot,report);assert.equal(entry.status,'review-needed');
  assert.deepEqual(Object.fromEntries(Object.entries(entry.gates).filter(([k])=>k!=='performance')),other);
  assert.deepEqual(entry.reviewedGameplay,{runKey:'keep'});
  assert.equal(snapshot.candidates[0].releaseReadiness,entry);
  entry.reviewedAt=new Date().toISOString();entry.reviewStale=false;
  overlay.overlay(snapshot,report);assert.equal(entry.status,'ready');assert.equal(snapshot.releaseReadiness.counts.ready,1);
  report.entries[0].gate.status='blocked';overlay.overlay(snapshot,report);assert.equal(entry.status,'blocked');
  assert.equal(entry.blockers[0].code,'gate:performance');
  report.entries[0].gate.status='unknown';overlay.overlay(snapshot,report);assert.equal(entry.status,'review-needed');
  assert.equal(entry.blockers.length,0);assert.deepEqual(entry.gates.gameplay,other.gameplay);
  assert.equal(entry.prospect,'gameplay-reviewed');
});
test('append-only regression alert dedup survives lost job checkpoint; synthetic never posts',t=>{
  const {root}=fixture(t), board=path.join(root,'messageboard.txt');fs.writeFileSync(board,'TEST ONLY existing owner line\n');
  const report={proposalOnly:true,status:'regression',commitRange:{baseline:'a'.repeat(40),candidate:'b'.repeat(40),range:'a'.repeat(40)+'..'+'b'.repeat(40)},
    entries:[{synthetic:true,performance:{engines:[{app:'TEST_ONLY',engine:'d8',regression:true,identities:{},cpuMsPerPresentedFrame:{baseline:1,candidate:2,deltaPercent:100}}]}}]};
  job.appendAlerts(root,{},report);assert.equal(fs.readFileSync(board,'utf8'),'TEST ONLY existing owner line\n');
  report.entries[0].synthetic=false; // TEST ONLY private board control, not a measured result.
  job.appendAlerts(root,{},report);job.appendAlerts(root,{},report);
  const lines=fs.readFileSync(board,'utf8').trim().split('\n');assert.equal(lines.length,2);assert.equal(lines[0],'TEST ONLY existing owner line');
  assert(lines[1].includes(report.commitRange.range));assert(lines[1].includes('[perf-alert:'));
  assert(lines[1].includes('user+system CPU/frame'));
  report.entries[0].performance.engines[0].cpuMetric='user';
  job.appendAlerts(root,{},report);job.appendAlerts(root,{},report);
  const updated=fs.readFileSync(board,'utf8').trim().split('\n');
  assert.equal(updated.length,3);assert(updated[2].includes('user CPU/frame'));
});

function nativeFixture(t, users=[500,100,300,200,400], systems=[1,1,1,1,1]) {
  const root=fs.mkdtempSync('/tmp/perf-native-TEST-ONLY-');t.after(()=>fs.rmSync(root,{recursive:true,force:true}));
  const app='test_only',dir=path.join(root,app);fs.mkdirSync(dir);
  const artifact=(file,bytes)=>{fs.writeFileSync(path.join(dir,file),bytes);return {path:file,sha256:SHA(bytes)};};
  const recipe={schemaVersion:1,kind:'game-measurement',app,commit:'a'.repeat(40),sourcePatch:null,
    batch:{requested:10,actual:10,slide:0},work:{startBatch:10,endBatch:110,replayCalls:100,guestMilliseconds:10000,presentedFrames:200,guestClock:'virtual',presentSource:'presentation-events'}};
  recipe.wasm=artifact('module.wasm',Buffer.from('TEST ONLY no WASM'));
  format.writeSnapshot(path.join(dir,'state.wasnap'),[{tag:'META',id:'',data:Buffer.from(JSON.stringify({moduleSha:recipe.wasm.sha256}))}]);
  recipe.snapshot={path:'state.wasnap',sha256:fileHash(path.join(dir,'state.wasnap'))};
  recipe.input=artifact('input.txt','TEST ONLY no input');recipe.replay=artifact('window.warp','TEST ONLY no replay');
  const expected={hash:[12,34],firstMark:10,lastMark:110,runCalls:100,counts:{xcalls:1,icalls:2,mem:0,memBytes:0,insts:1}};
  const capture={schemaVersion:1,kind:'game-capture',synthetic:false,route:'gameplay',verification:'reviewed',snapshotRestored:true,replayVerified:true,hermetic:true,
    captureCommand:'TEST ONLY inert protocol fixture',reviewedBy:'TEST ONLY',app,commit:recipe.commit,sourcePatchSha256:null,work:recipe.work,
    ...Object.fromEntries(['input','wasm','snapshot','replay'].map(k=>[k+'Sha256',recipe[k].sha256])),replayWindow:expected,
    logs:[artifact('capture.log','TEST ONLY not capture evidence')]};
  recipe.evidence=artifact('capture.json',JSON.stringify(capture));save(path.join(dir,'recipe.json'),recipe);
  const loaded=perf.loadRecipe(dir), suite=[loaded];
  const native={format:'ELF',realpath:'/TEST_ONLY/native',sha256:SHA('TEST ONLY ELF'),version:'TEST ONLY version'};
  const counterSourceSha256=fileHash(path.resolve(__dirname,'../tools/wat-microbench/cpurun.c'));
  const environment={cores:1,lscpu:{lscpu:[{field:'Model name:',data:'TEST ONLY CPU'}]},host:'TEST ONLY HOST',architecture:'TEST ONLY ARCH',engines:{v8:native,sm:native},counterSha256:SHA('TEST ONLY counter'),counterSourceSha256};
  const runnerSha256=fileHash(path.resolve(__dirname,'../tools/bench-box.js'));
  const batch={repeats:5,runnerSha256,counterSourceSha256,games:[{app,recipeSha256:loaded.recipeSha256,moduleSha256:recipe.wasm.sha256,work:recipe.work,expected}],
    files:['wasm-sigs.js','log-format.js','replay-core.js'].map(n=>({remote:'/home/user/bench/tools/wasm-replay/'+n,sha256:fileHash(path.resolve(__dirname,'../tools/wasm-replay',n))}))};
  const stopReceipt={boxId:'bx_testonly',verifiedState:'archived',verifiedAt:new Date().toISOString()};
  save(path.join(root,'plan.json'),batch);save(path.join(root,'lease.json'),{id:'bx_testonly',name:'wine-bench-test-only-202612020900',createdAt:new Date(1).toISOString(),startedAt:1,deadline:1000,stopReceipt});
  save(path.join(root,'result.json'),{status:'complete',benchmarkVerified:true,error:null,boxId:'bx_testonly',environment,stopReceipt});
  save(path.join(root,'remote/environment.json'),environment);
  for(let rep=0;rep<5;rep++)for(const engine of perf.ENGINES) {
    const out=path.join(root,'records','rep-'+rep),replay={ok:true,hashMode:'full',hash:{ok:true,recorded:expected.hash,replayed:expected.hash},...expected,marks:101,flushed:false,settings:[],looseMismatches:{}};
    // expected.hash is metadata; actual replay.hash is a full verification object.
    replay.hash={ok:true,recorded:expected.hash,replayed:expected.hash};
    const termination={status:0,signal:null,error:false,timedOut:false,overflow:false};
    const custody={schemaVersion:1,source:'independent-proc-task-children-poll',target:'engine-process',counterPid:1,enginePid:2,startToken:String(100+rep*2+perf.ENGINES.indexOf(engine)),observations:1,descendants:[],leaked:false,custodyError:null,identityUnchanged:true,identity:native,counterSha256:environment.counterSha256};
    const raw={stdout:'WARP-RESULT '+JSON.stringify(replay)+'\n',stderr:`CPURUN ${users[rep]} ${systems[rep]} 0\n`,termination,custody,environment,runnerSha256};
    const accepted=bench.acceptSample(raw.stdout,raw.stderr,termination,expected,custody,native,environment.counterSha256);
    const log='logs/'+app+'.'+engine+'.json';save(path.join(out,log),raw);
    const record={schemaVersion:1,kind:'game-measurement',synthetic:false,app,commit:recipe.commit,recipeSha256:loaded.recipeSha256,sourcePatchSha256:null,runnerSha256,
      ...Object.fromEntries(['input','wasm','snapshot','replay'].map(k=>[k+'Sha256',recipe[k].sha256])),
      engine:{name:engine,version:native.version,tier:'default mixed tiering (compile/restore/tier-up included)',architecture:environment.architecture,host:environment.host,executableSha256:native.sha256},
      status:'complete',exitCode:0,signal:null,replayVerified:true,snapshotRestored:true,work:recipe.work,cpu:accepted.cpu,correctness:replay,
      engineTermination:{status:'verified',source:'wait4-child-receipt',exitCode:0,signal:null},logs:[{path:log,sha256:fileHash(path.join(out,log))}]};
    save(path.join(out,app+'.'+engine+'.json'),record);
  }
  return {root,suite};
}
test('TEST ONLY USER and combined choose different actual median receipts through gate comparator',t=>{
  const {root,suite}=nativeFixture(t,undefined,[1,1000,900,2,3]);
  const user=job.nativeMedians(root,suite,{cpuMetric:'user'}), combined=job.nativeMedians(root,suite);
  assert.equal(user.cpuMetric,'user'); assert.equal(user.provenance.cpuMetric,'user');
  assert.equal(combined.cpuMetric,'user+system');
  for(const name of perf.ENGINES) {
    const u=user.records.find(r=>r.engine.name===name), c=combined.records.find(r=>r.engine.name===name);
    assert.deepEqual(u,read(path.join(root,'records/rep-2',`test_only.${name}.json`)));
    assert.deepEqual(c,read(path.join(root,'records/rep-0',`test_only.${name}.json`)));
    assert.equal(u.cpu.userMicroseconds,300);assert.equal(u.cpu.systemMicroseconds,900);
    assert.equal(c.cpu.userMicroseconds,500);assert.equal(c.cpu.systemMicroseconds,1);
  }
  const gate=require('../tools/perf-gate.cjs'), commit=suite[0].recipe.commit;
  const request={apps:['test_only'],baselineCommit:commit,currentCommit:commit,currentSourcePatchSha256:null,activeEmulatorRuns:null,lastMeasuredCommit:null};
  for(const side of [user,combined]) {
    const report=gate.evaluateMeasurements(side,side,request);
    assert.equal(report.status,'passed');
    assert.equal(report.entries[0].performance.engines.length,2);
    for(const row of report.entries[0].performance.engines) {
      assert.equal(row.cpuMetric,side.cpuMetric);
      assert.equal(row.cpuMsPerPresentedFrame.baseline,(side===user?0.3:0.501)/suite[0].recipe.work.presentedFrames);
    }
  }
  assert.throws(()=>gate.evaluateMeasurements(user,combined,request),/metric mismatch/);
  assert.throws(()=>job.nativeMedians(root,suite,{cpuMetric:'system'}),/cpuMetric/);
});
test('TEST ONLY USER rejects a zero non-median observation with positive SYS',t=>{
  const {root,suite}=nativeFixture(t,[0,100,300,200,400]);
  assert.equal(job.nativeMedians(root,suite).records.length,2);
  assert.throws(()=>job.nativeMedians(root,suite,{cpuMetric:'user'}),/selected CPU must be positive/);
});
test('TEST ONLY retained native controls select median actual sample, reject forged CPU/missing engine/unknown cleanup',t=>{
  const {root,suite}=nativeFixture(t);
  const measured=job.nativeMedians(root,suite);assert.equal(measured.records.length,2);
  assert(measured.records.every(r=>r.cpu.userMicroseconds===300 && r.cpu.systemMicroseconds===1));
  const file=path.join(root,'records/rep-0/test_only.d8.json'), original=read(file);
  save(file,{...original,cpu:{...original.cpu,userMicroseconds:999}});
  assert.throws(()=>job.nativeMedians(root,suite),/differs from independent/);save(file,original);
  const logFile=path.join(root,'records/rep-0',original.logs[0].path), rawBytes=fs.readFileSync(logFile), raw=JSON.parse(rawBytes);
  raw.custody.leaked=true;save(logFile,raw);original.logs[0].sha256=fileHash(logFile);save(file,original);
  assert.throws(()=>job.nativeMedians(root,suite),/no-descendant/);fs.writeFileSync(logFile,rawBytes);original.logs[0].sha256=fileHash(logFile);save(file,original);
  fs.renameSync(file,file+'.missing');assert.throws(()=>job.nativeMedians(root,suite),/missing or unexpected/);fs.renameSync(file+'.missing',file);
  const result=read(path.join(root,'result.json'));result.status='cleanup-required';save(path.join(root,'result.json'),result);
  assert.throws(()=>job.nativeMedians(root,suite),/incomplete/);
});
test('TEST ONLY snapshot module metadata checks prevent arbitrary module replacement',t=>{
  const {root,suite}=nativeFixture(t), l=suite[0];
  assert.equal(job.snapshotMeta(l.artifacts.snapshot).moduleSha,l.recipe.wasm.sha256);
  const bytes=fs.readFileSync(l.artifacts.snapshot);bytes[bytes.indexOf(Buffer.from(l.recipe.wasm.sha256))]=48;
  fs.writeFileSync(l.artifacts.snapshot,bytes);assert.throws(()=>job.snapshotMeta(l.artifacts.snapshot),/META hash/);
});
