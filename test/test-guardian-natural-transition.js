'use strict';
const a = require('node:assert/strict');
const {observeChain, createMonitor, EXIT_OVERLAP_MS, NATURAL_REASON} = require('../tools/guardian-natural-transition.cjs');
const uid = process.getuid(), expiry = Date.parse('2026-12-25T22:14:09.453Z');
function fixture(now = expiry - 1) {
  const chain = [84192, 225436, 315558].map((pid, i) => {
    const end = expiry + i * 3600000, registered = {pid, start: String(100 + i), script: '/owned/guardian-' + pid + '.cjs', scriptSHA256: 'hash-' + i, expiry: new Date(end).toISOString()};
    const ready = {pid, scriptSHA256: registered.scriptSHA256, startedAt: new Date(end - 10800000).toISOString(), durationMs: 10800000, predecessorIdentity: i ? {pid: [84192, 225436][i - 1], start: String(99 + i)} : null};
    const live = {pid, start: registered.start, uid, args: ['node', registered.script], state: 'S'};
    return {registered, ready, live, priorLiveProof: structuredClone(live), naturalReceipt: null};
  });
  return {chain, now, uid, runtimeDeadline: expiry + 3600000, wholeDeadline: expiry + 3600000, protectedPIDs: [91, 92]};
}
function receipt(f, delay = 246) {
  return {reason: NATURAL_REASON, error: null, resultWrittenLast: true, startedAt: f.chain[0].ready.startedAt, stoppedAt: new Date(expiry + delay).toISOString(), samples: 43074, signals: []};
}
const run = f => observeChain(f.chain, f);
let count = 0;
function test(name, fn) { fn(); count++; console.log('PASS ' + name); }
test('actual 22:14 deadline race is pending, with no projected active identity', () => {
  const f = fixture(expiry + 68); const r = run(f); a(r.pending); a.equal(r.active, null); a.equal(r.transitions[0].state, 'await-natural-exit');
});
test('receipt precedes actual exit: still fenced; zombie and reaped validate exact history', () => {
  const f = fixture(expiry + 250); f.chain[0].naturalReceipt = receipt(f); a(run(f).pending);
  f.chain[0].live = {...f.chain[0].live, state: 'Z', args: []}; a.equal(run(f).active.pid, 225436);
  f.chain[0].live = null; a.equal(run(f).active.pid, 225436);
});
test('absent/zombie before receipt waits, never silently accepts missing evidence', () => {
  for (const live of [null, {...fixture().chain[0].live, state: 'Z', args: []}]) {
    const f = fixture(expiry + 50); f.chain[0].live = live; a(run(f).pending);
    f.now = expiry + EXIT_OVERLAP_MS; a.throws(() => run(f), /timed out/);
  }
});
test('Linux cleared cmdline before Z remains pending even with a receipt', () => {
  const f=fixture(expiry+250);f.chain[0].live.args=[];f.chain[0].naturalReceipt=receipt(f);a(run(f).pending);
});
test('overlap deadline is anchored to fixed expiry, not first observation or repeated checks', () => {
  const f = fixture(expiry + EXIT_OVERLAP_MS - 1); a(run(f).pending); f.now++; a.throws(() => run(f), /timed out/);
});
test('strict final guardian expiry and supervisor reserve remain unchanged', () => {
  const f = fixture(expiry + 7200000); f.runtimeDeadline = f.now + 60000; f.wholeDeadline = f.now - 900000;
  for (let i = 0; i < 2; i++) { f.chain[i].live = null; f.chain[i].naturalReceipt = {...receipt(f, 0), startedAt: f.chain[i].ready.startedAt, stoppedAt: f.chain[i].registered.expiry}; }
  a.throws(() => run(f), /last guardian expired/);
  const g = fixture(); g.wholeDeadline = expiry + 7200000; a.throws(() => run(g), /reserve/);
  const h = fixture(); h.runtimeDeadline = h.now; a.throws(() => run(h), /runtime deadline/);
});
test('wrong identity, unexplained early death and malformed natural receipts fail closed', () => {
  const mutations = [f => f.chain[0].live.start = 'wrong', f => f.chain[0].live.uid++, f => f.chain[0].live.args = ['wrong-script'], f => f.chain[0].priorLiveProof.start = 'wrong', f => f.chain[0].priorLiveProof = null, f => f.chain[0].ready.durationMs++, f => f.chain[1].ready.predecessorIdentity.start = 'wrong'];
  for (const mutate of mutations) { const f = fixture(expiry + 250); mutate(f); a.throws(() => run(f)); }
  for (const state of [null, {...fixture().chain[0].live, state: 'Z', args: []}]) { const f = fixture(); f.chain[0].live = state; a.throws(() => run(f), /early exit/); }
  for (const mutate of [r => r.error = 'error', r => r.reason = 'SIGTERM', r => r.resultWrittenLast = false, r => r.startedAt = 'wrong', r => r.stoppedAt = new Date(expiry - 1).toISOString(), r => r.stoppedAt = new Date(expiry + 251).toISOString(), r => r.samples = 0, r => r.signals = [{model: 91}], r => r.signals = [{target: 92}]]) {
    const f = fixture(expiry + 250); f.chain[0].live = null; f.chain[0].naturalReceipt = receipt(f); mutate(f.chain[0].naturalReceipt); a.throws(() => run(f));
  }
});
(async () => {
  let f = fixture(), guards = 0, sends = 0, sleeps = 0;
  const handle = {id: 'same-live-handle'};
  const m = createMonitor({read: () => f, guard: () => { guards++; }, now: () => f.now, sleep: async () => {
    sleeps++; a.equal(sends, 0); f.now += 20;
    if (sleeps === 3) { f.chain[0].live = null; f.chain[0].naturalReceipt = receipt(f, 60); }
  }});
  m.inspect(); delete f.chain[0].priorLiveProof; f.now = expiry;
  const state = await m.beforeAction(); a(!state.pending); a.equal(state.active.pid, 225436); sends++; a.equal(handle.id, 'same-live-handle'); a.equal(sleeps, 3); a(guards >= 5);
  f.chain[0].naturalReceipt = null; a(!m.inspect().pending); // retained durable receipt/history
  f.chain[0].naturalReceipt = {...receipt(f, 60), samples: 2}; a.throws(() => m.inspect(), /receipt changed/);
  console.log('PASS paused action resumes same live handle after actual exit and retained receipt'); count++;
  f = fixture(expiry); let guardCalls = 0;
  const bad = createMonitor({read: () => f, guard: () => { if (++guardCalls === 2) throw Error('RAM/disk/fleet guard'); }, now: () => f.now, sleep: async () => { f.now += 20; }});
  await a.rejects(bad.beforeAction(), /RAM\/disk\/fleet/); a.equal(sends, 1);
  console.log('PASS resource guard still enforced during pending transition'); count++;
  f = fixture(expiry);
  const late = createMonitor({read:()=>f,guard(){},now:()=>f.now});late.inspect();
  f.now=expiry+EXIT_OVERLAP_MS;f.chain[0].live=null;f.chain[0].naturalReceipt=receipt(f);
  a.throws(()=>late.inspect(),/observation timed out/);
  console.log('PASS late actual-state observation cannot reopen a timed-out pending transition');count++;
  await naturalProcess(); count++;
  console.log(JSON.stringify({pass: true, cases: count}));
})().catch(error => { console.error(error); process.exitCode = 1; });

async function naturalProcess() {
  const fs = require('node:fs'), cp = require('node:child_process'), os = require('node:os'), path = require('node:path');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'guardian-natural-test-'));
  const result = path.join(dir, 'natural.json'), marker = path.join(dir, 'owned-guardian.cjs');
  const code = `const fs=require('node:fs');process.send({ready:true});process.once('message',m=>{setTimeout(()=>{const fd=fs.openSync(m.file,'wx');fs.writeFileSync(fd,JSON.stringify({reason:m.reason,error:null,resultWrittenLast:true,startedAt:m.startedAt,stoppedAt:new Date().toISOString(),samples:1,signals:[]}));fs.fsyncSync(fd);fs.closeSync(fd);setTimeout(()=>process.exit(0),100);},Math.max(0,m.expiry+100-Date.now()));});setTimeout(()=>process.exit(3),4000);`;
  const child = cp.spawn(process.execPath, ['-e', code, marker], {stdio: ['ignore', 'ignore', 'inherit', 'ipc']});
  const joined = new Promise((resolve, reject) => { child.once('error', reject); child.once('close', (code, signal) => resolve({code, signal})); });
  const watchdog = setTimeout(() => child.kill('SIGKILL'), 5000);
  function identity() {
    try { const raw=fs.readFileSync('/proc/'+child.pid+'/stat','utf8'), parts=raw.slice(raw.lastIndexOf(')')+2).split(' '); return {pid:child.pid,start:parts[19],uid:fs.statSync('/proc/'+child.pid).uid,state:parts[0],args:fs.readFileSync('/proc/'+child.pid+'/cmdline','utf8').split('\0')}; }
    catch(e) { if(['ENOENT','ESRCH'].includes(e.code))return null;throw e; }
  }
  try {
    await new Promise(resolve => child.once('message', resolve));
    const end=Date.now()+150, f=fixture(), delta=end-expiry;
    for (const row of f.chain) { row.registered.expiry=new Date(Date.parse(row.registered.expiry)+delta).toISOString();row.ready.startedAt=new Date(Date.parse(row.ready.startedAt)+delta).toISOString(); }
    f.runtimeDeadline+=delta;f.wholeDeadline+=delta;
    const first=f.chain[0];first.registered.pid=child.pid;first.registered.script=marker;first.ready.pid=child.pid;first.live=identity();first.registered.start=first.live.start;first.priorLiveProof=first.live;f.chain[1].ready.predecessorIdentity={pid:child.pid,start:first.live.start};
    child.send({file:result,expiry:end,startedAt:first.ready.startedAt,reason:NATURAL_REASON});
    let pending=0, receiptWhileLive=0;
    const monitor=createMonitor({read:()=>{first.live=identity();first.naturalReceipt=fs.existsSync(result)?JSON.parse(fs.readFileSync(result)):null;return f;},guard:()=>{a(Date.now()<end+3000);},record:r=>{if(r.pending)pending++;if(r.pending&&first.live&&first.naturalReceipt)receiptWhileLive++;}});
    monitor.inspect();await new Promise(resolve=>setTimeout(resolve,Math.max(0,end-Date.now())));
    const sameHandle=child;const observed=await monitor.beforeAction();a.equal(child,sameHandle);a(pending>0);a(receiptWhileLive>0);a.equal(observed.active.pid,225436);
    a.deepEqual(await joined,{code:0,signal:null});a.equal(identity(),null);
    console.log('PASS one owned game-free process: deadline, receipt while live, actual natural exit, joined same handle');
  } finally { clearTimeout(watchdog);if(identity())child.kill('SIGKILL');await joined;fs.rmSync(dir,{recursive:true,force:true}); }
}
