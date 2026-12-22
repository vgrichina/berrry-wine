'use strict';
// Configuration admission only: no guest, timer wait or measurement is created.
const assert=require('node:assert/strict');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {configure}=require('../tools/perf-production-runner.cjs');
const root=fs.mkdtempSync(path.join(os.tmpdir(),'perf-time-bounds-'));
// Test data for configuration admission, not timeouts used by this test.
const fortyMinutes=40*60*1000,fifteenMinutes=15*60*1000;
let cases=0;
function fixture(overrides={},seconds=2400){
  const dir=path.join(root,String(++cases));fs.mkdirSync(dir);
  const file=path.join(dir,'config.json');
  const config={directory:path.join(dir,'authored_time_bounds'),app:'authored_time_bounds',
    commit:'0'.repeat(40),reviewedBy:'AUTHORED CONFIGURATION TEST ONLY',
    startBatch:1,endBatch:2,presentation:'directdraw',timeoutMs:fortyMinutes,recordTimeoutMs:fortyMinutes,
    clock:{mode:'service',blocksPerSecond:5000},...overrides};
  fs.writeFileSync(file,JSON.stringify(config));
  const args=['--no-build','--wasm='+path.join(dir,'unused.wasm'),'--live-present',
    '--clock=service','--cpu-blocks-per-second=5000','--max-batches=3','--max-seconds='+seconds];
  return {file,config,args};
}
function original(f){return configure([...f.args,'--perf-original='+f.file]);}
try{
  const full=fixture();assert.ok(original(full));
  assert.ok(configure([...full.args,'--perf-record='+full.file]),'same finite bound for independent recording');
  assert.ok(original(fixture({timeoutMs:fifteenMinutes,recordTimeoutMs:fifteenMinutes},900)),'existing 15-minute requests');
  assert.ok(original(fixture({timeoutMs:300000,recordTimeoutMs:fortyMinutes},300)),'independent explicit record bound');
  assert.ok(original(fixture({recordTimeoutMs:undefined})),'omitted recording timeout remains supported');
  for(const recordScanThreads of [0,1,2,3,4])assert.ok(original(fixture({recordScanThreads})), 'bounded existing full-memory scanner count');
  for(const recordScanThreads of [-1,1.5,5,null,'4',true]){
    assert.throws(()=>original(fixture({recordScanThreads})),/record scanner count/, 'invalid scanner count must fail before runtime');
  }
  for(const presentation of ['directdraw','d3dim','opengl']){
    assert.ok(original(fixture({presentation})),'explicit display measurement capture: '+presentation);
  }
  for(const presentation of ['gdi',undefined]){
    assert.ok(original(fixture({presentation,timeoutMs:fifteenMinutes,recordTimeoutMs:fifteenMinutes},900)),'legacy capture ceiling preserved');
    assert.throws(()=>original(fixture({presentation})),/finite capture timeout/,'legacy capture must retain native replay ceiling');
    assert.throws(()=>original(fixture({presentation,timeoutMs:fifteenMinutes},900)),/finite recording timeout/,'legacy record ceiling preserved');
  }
  for(const field of ['timeoutMs','recordTimeoutMs']){
    for(const value of [0,-1,1.5,2400001,Number.MAX_SAFE_INTEGER,Infinity,null,'2400000']){
      assert.throws(()=>original(fixture({[field]:value})),/finite (?:capture|recording) timeout/,field+' rejects '+value);
    }
  }
  assert.throws(()=>original(fixture({},2401)),/finite guest bounds/,'outer CLI bound cannot exceed ceiling');
  assert.throws(()=>original(fixture({},0)),/finite guest bounds/,'outer CLI bound must be positive');
  // Longer wall time grants no authority to alter guest time or skip proof.
  const clock=fixture();clock.args.push('--real-ticks');
  assert.throws(()=>original(clock),/hermetic run/);
  const replay=fixture();replay.args.push('--replay-sync=heavy');
  assert.throws(()=>original(replay),/hermetic run/);
  const drift=fixture();original(drift);
  fs.writeFileSync(drift.file,JSON.stringify({...drift.config,recordTimeoutMs:fortyMinutes-1}));
  assert.throws(()=>configure([...drift.args,'--perf-record='+drift.file]),/record configuration drift/);
  console.log('PASS production time bounds: explicit 40-minute original/record admission, finite limits, hermetic clock/proof and record identity preserved');
}finally{fs.rmSync(root,{recursive:true,force:true});}
