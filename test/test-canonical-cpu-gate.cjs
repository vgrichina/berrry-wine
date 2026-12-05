'use strict';
const {test}=require('node:test'),a=require('node:assert/strict');
const G=require('../tools/canonical-cpu-gate.cjs'),B=require('../tools/bench-box.js');
const manifest=require('../tools/canonical-cpu-gate.json');
const clone=v=>structuredClone(v);
function batch(){return {repeats:5,cpuMetric:'user+system',games:manifest.captures.map(c=>clone(c.identity))};}
function row(cpu=100000){return {app:'sol',engine:'v8',identity:{engine:clone(manifest.engines.v8),capture:clone(manifest.captures[2].identity),host:{cores:4},runnerSha256:'r'},medianCpuMicroseconds:cpu,medianCpuMilliseconds:cpu/1000};}
test('canonical admission pins each recipe, module, work, endpoint and GDI denominator',()=>{
  a.equal(G.admit(batch(),manifest).games.length,6);
  a.deepEqual(manifest.captures.map(c=>c.identity.app),['red_alert_95_demo','baldurs_gate2_demo','sol','heroes3_demo','aoe2','captain_claw_demo']);
  for(const mutate of [b=>b.games.pop(),b=>b.repeats=3,b=>b.cpuMetric='user',b=>b.games[0].moduleSha256='0'.repeat(64),b=>{b.games[0].captureModuleSha256=b.games[0].moduleSha256;b.games[0].moduleSha256='0'.repeat(64);},b=>b.games[1].work.guestMilliseconds++,b=>b.games[2].expected.globalBoundaries.boundaries.pop(),b=>b.games[0].expected.memoryBoundaries.pop(),b=>b.games[1].expected.memoryBoundaries[0].hash[0]++,b=>b.games[2].presentationDenominator.logicalGameFrames=2,b=>b.games[2].recipeSha256='f'.repeat(64),b=>b.games[2].segmentSha256.push('f'.repeat(64))]){
    const b=batch();mutate(b);a.throws(()=>G.admit(b,manifest));
  }
});
test('all six identities refuse changes before a batch can reach allocation',async()=>{
  const original=B.plan;
  try{
    for(let i=0;i<6;i++)for(const mutate of [g=>g.recipeSha256='0'.repeat(64),g=>g.moduleSha256='0'.repeat(64),g=>g.recordingSha256='0'.repeat(64),g=>g.segmentSha256.push('0'.repeat(64)),g=>g.expected.globalBoundaries.boundaries[1].instances.pop(),g=>g.expected.memoryBoundaries[0].bytes--,g=>g.work.replayCalls++]){
      B.plan=async()=>{const b=batch();mutate(b.games[i]);return b;};
      await a.rejects(G.plan(manifest),/incomparable/);
    }
    B.plan=async()=>{const b=batch();[b.games[3],b.games[4]]=[b.games[4],b.games[3]];return b;};
    await a.rejects(G.plan(manifest),/incomparable/);
    B.plan=async()=>{const b=batch();b.games=b.games.slice(0,3);return b;};
    await a.rejects(G.plan(manifest),/six games/);
  }finally{B.plan=original;}
});
test('six-game medians recompute all twelve rows from combined integer counters',()=>{
  const b=batch(),samples=[];
  for(const g of b.games)for(const engine of ['v8','sm'])for(const [repetition,total] of [9000,2000,5000,1000,7000].entries())samples.push({app:g.app,engine,repetition,cpuMetric:'user+system',cpu:{userMicroseconds:total-500,systemMicroseconds:500},cpuMilliseconds:total/1000});
  const rows=B.progressRows(b,samples);
  a.equal(rows.length,12);
  for(const r of rows){a.equal(r.complete,true);a.equal(r.medianRepetition,2);a.equal(r.medianCpuMilliseconds,5);a.equal(r.cpuMsPerGuestSecond,5000/r.work.guestMilliseconds);a.equal(r.cpuMsPerPresentedFrame,5/r.work.presentedFrames);}
  samples[0].cpuMilliseconds=1;
  a.throws(()=>B.progressRows(b,samples),/arithmetic mismatch/);
});
test('invocation commits cannot relabel a retained module as an emulator build change',()=>{
  const c=row();c.testedBuild={commit:'actual-source',moduleSha256:'retained-module'};
  const report=G.compare({rows:[c]},{rows:[clone(c)]},{fromCommit:'old-tooling',toCommit:'new-tooling'});
  a.equal(report.rows[0].comparisonKind,'same-build-retiming');a.deepEqual(report.commitRange,{from:'actual-source',to:'actual-source'});
});
test('first baseline makes no historical regression or improvement claim',()=>{
  const report=G.compare({rows:[row()]},null,{toCommit:'a',engines:manifest.engines});
  a.equal(report.status,'baseline');a.equal(report.rows[0].changePercent,null);a.equal(report.commitRange.from,null);
});
test('strict greater than 3 percent regression carries exact commit range',()=>{
  for(const [cpu,status] of [[103000,'pass'],[103001,'regression'],[99999,'pass']]){
    const r=G.compare({rows:[row(cpu)]},{rows:[row()]},{fromCommit:'old',toCommit:'new',engines:manifest.engines});
    a.equal(r.status,status);a.deepEqual(r.rows[0].commitRange,{from:'old',to:'new'});
  }
});
test('changed engines, modules, work, scope, host or runner are incomparable without a percentage',()=>{
  for(const mutate of [r=>r.identity.engine.version='next',r=>r.identity.engine.sha256='new',r=>r.identity.capture.moduleSha256='new',r=>r.identity.capture.work.guestMilliseconds++,r=>r.identity.host.cores++,r=>r.identity.runnerSha256='new',r=>r.identity.cpuMetric='user']){
    const current=row(1);mutate(current);const report=G.compare({rows:[current]},{rows:[row()]},{engines:manifest.engines});
    a.equal(report.status,'incomparable');a.equal(report.rows[0].changePercent,null);
  }
  a.equal(G.compare({rows:[row()]},{rows:[]},{engines:manifest.engines}).status,'incomparable');
});
test('middle receipt is ordered by USER+SYS; normalization uses actual guest time and publications',()=>{
  const b=batch();b.games=b.games.filter(g=>g.app==='sol');
  const samples=[[5000,1000],[1000,9000],[7000,1000],[2000,5000],[9000,0]].map(([u,s],i)=>({app:'sol',engine:'v8',repetition:i,cpuMetric:'user+system',cpu:{userMicroseconds:u,systemMicroseconds:s}}));
  const [r]=B.progressRows(b,samples);
  a.equal(r.medianRepetition,2);a.equal(r.medianCpuMilliseconds,8);a.equal(r.userCpuMilliseconds,7);a.equal(r.systemCpuMilliseconds,1);
  a.equal(r.cpuMsPerGuestSecond,0.8);a.equal(r.cpuMsPerPresentedFrame,4);a.equal(r.presentationDenominator.logicalGameFrames,null);
});
test('incomplete and failed replay/process receipts are rejected before median selection',()=>{
  a.throws(()=>B.validateReplay({ok:true,hashMode:'sampled'},batch().games[0].expected));
  a.throws(()=>B.acceptSample('', '', {status:1}, batch().games[0].expected));
});
test('remote downloads require exact sealed bytes and failed exec is never followed by a sealing command',async()=>{
  const fs=require('node:fs'),os=require('node:os'),path=require('node:path'),crypto=require('node:crypto');
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'wine-canonical-gate-'));
  const originalExec=B.Boat.prototype.exec,originalJSON=B.Boat.prototype.execJSON,originalDownload=B.Boat.prototype.download;
  try{
    const boat=Object.create(G.VerifiedBoat.prototype);Object.assign(boat,{out:dir,pins:{},transfers:[]});
    let calls=0;B.Boat.prototype.exec=async()=>{calls++;throw Error('closed runtime');};
    await a.rejects(boat.exec({},'failed'),/closed runtime/);a.equal(calls,1);
    const bytes=Buffer.from('receipt'),pin={bytes:bytes.length,sha256:crypto.createHash('sha256').update(bytes).digest('hex')};
    B.Boat.prototype.exec=async()=>{calls++;return 'done';};
    B.Boat.prototype.execJSON=async()=>{calls++;return {'test.stdout':pin};};
    a.equal(await boat.exec({},'good'),'done');a.equal(calls,3);
    B.Boat.prototype.download=async()=>bytes;
    a.deepEqual(await boat.download({},'/results/test.stdout'),bytes);a.equal(boat.transfers.length,1);
    B.Boat.prototype.download=async()=>Buffer.from('tampered');
    await a.rejects(boat.download({},'/results/test.stdout'),/digest mismatch/);a.equal(boat.transfers.length,1);
    await a.rejects(boat.download({},'/results/unsealed'),/digest mismatch/);
    const sealed=boat.pins;
    for(const invalid of [null,[],{'bad.stdout':{bytes:-1,sha256:pin.sha256}},{'bad.stdout':{bytes:7,sha256:'truncated'}},{'../bad':pin}]){
      B.Boat.prototype.execJSON=async()=>invalid;
      await a.rejects(boat.exec({},'bad inventory'),/invalid remote digest inventory/);
      a.equal(boat.pins,sealed,'invalid inventory never replaces accepted seals');
    }
  }finally{B.Boat.prototype.exec=originalExec;B.Boat.prototype.execJSON=originalJSON;B.Boat.prototype.download=originalDownload;fs.rmSync(dir,{recursive:true,force:true});}
});

test('bounded admission waits through real flock contention, releases, starts once',async()=>{
  const fs=require('node:fs'),os=require('node:os'),path=require('node:path'),cp=require('node:child_process');
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'canonical-slot-test-'));
  const lock=path.join(dir,'slot'),marker=path.join(dir,'starts');
  const holder=cp.spawn('flock',[lock,process.execPath,'-e',"console.log('locked');process.stdin.resume()"],{stdio:['pipe','pipe','inherit']});
  await new Promise((resolve,reject)=>{holder.stdout.once('data',resolve);holder.once('error',reject);});
  const closed=new Promise(resolve=>holder.once('exit',resolve));
  let probes=0;
  try{
    const release=setTimeout(()=>holder.stdin.end(),80);
    const result=await G.replaySlot(async()=>{
      probes++;
      const p=cp.spawnSync('flock',['-E','200','-n',lock,process.execPath,'-e',"require('fs').appendFileSync(process.argv[1],'started\\n')",marker]);
      return {exit:p.status,signal:p.signal,leaked:false};
    },{timeoutMs:2000,pollMs:10});
    clearTimeout(release);await closed;
    a.equal(result.value.exit,0);a.ok(probes>3);a.equal(fs.readFileSync(marker,'utf8'),'started\n');
  }finally{holder.stdin.end();await closed;fs.rmSync(dir,{recursive:true});}
});
test('slot deadline is shared across every busy probe, not restarted per slot',async()=>{
  const slots=[],start=performance.now();
  await a.rejects(G.replaySlot(async slot=>{slots.push(slot);return {exit:200,signal:null,leaked:false};},{timeoutMs:60,pollMs:10}),e=>{
    a.match(e.message,/admission expired.*no runtime started/);a.equal(e.admission.attempts,slots.length);return true;
  });
  a.ok(slots.length>3);a.deepEqual(slots.slice(0,3),[1,2,3]);a.ok(performance.now()-start<1000);
});
test('admission cancellation interrupts sleep and prevents another probe',async()=>{
  const c=new AbortController();let probes=0;
  const task=G.replaySlot(async()=>{probes++;return {exit:200,signal:null,leaked:false};},{signal:c.signal,timeoutMs:2000,pollMs:1500});
  setTimeout(()=>c.abort(),20);
  await a.rejects(task,{name:'AbortError'});a.equal(probes,3);
  await a.rejects(G.replaySlot(async()=>{a.fail('pre-aborted probe');},{signal:c.signal}),{name:'AbortError'});
});
test('a started, failed, signalled or unknown runtime is never retried',async()=>{
  for(const value of [{exit:0,signal:null,leaked:false},{exit:1,signal:null,leaked:false},{exit:200,signal:'SIGTERM',leaked:false},{exit:200,signal:null,leaked:true},{exit:200,signal:null}]){
    let probes=0;const r=await G.replaySlot(async()=>{probes++;return value;});a.equal(probes,1);a.equal(r.value,value);
  }
  const c=new AbortController();let probes=0;
  await a.rejects(G.replaySlot(async()=>{probes++;c.abort();return {exit:200,signal:null,leaked:false};},{signal:c.signal}),{name:'AbortError'});
  a.equal(probes,1);
});
