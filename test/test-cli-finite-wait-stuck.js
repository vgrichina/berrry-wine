'use strict';

// Actual unattended CLI, no scheduled actions: a finite kernel wait has
// unchanged CPU state for longer than the detector's ordinary batch budget.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const { MiniPe } = require('./helpers/mini-pe');
const { ThreadManager } = require('../lib/thread-manager');

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cli-finite-wait-'));
function image(mode) {
  const pe = new MiniPe({ imports: { 'kernel32.dll': [
    'CreateSemaphoreA', 'CreateThread', 'WaitForSingleObject', 'GetTickCount', 'ExitProcess',
  ] } });
  pe.data('event', 4); pe.data('start', 4);
  pe.label('main');
  // Match a process with a dormant sibling, without giving it any work.
  pe.push(0); pe.push(4); pe.push(0); pe.pushLabel('child'); pe.push(0); pe.push(0);
  pe.callImport('CreateThread');
  if (mode === 'spin') { pe.label('spin'); pe.jmp('spin'); }
  pe.push(0); pe.push(1); pe.push(0); pe.push(0); pe.callImport('CreateSemaphoreA');
  pe.storeEax('event');
  pe.callImport('GetTickCount'); pe.storeEax('start');
  pe.push(mode === 'infinite' ? 0xFFFFFFFF : 32); pe.pushMem('event');
  pe.callImport('WaitForSingleObject');
  pe.cmpEax(0x102); pe.jnz('bad');
  pe.callImport('GetTickCount');
  pe._b(0x2b, 0x05); pe._d(pe.addr('start')); // sub eax,[start]
  pe.cmpEax(32); pe._b(0x0f, 0x82); pe._rel('bad'); // jb bad
  pe.push(0); pe.callImport('ExitProcess');
  pe.label('bad'); pe.push(7); pe.callImport('ExitProcess');
  pe.label('child'); pe.ret(4);
  return pe.build('main');
}
try {
  const freeze = path.join(dir, 'freeze.cjs');
  fs.writeFileSync(freeze, `const {ThreadManager}=require(${JSON.stringify(path.join(__dirname, '../lib/thread-manager'))});
const check=ThreadManager.prototype.checkMainYield;
ThreadManager.prototype.checkMainYield=function(...args) {
  const result=check.apply(this,args);
  if(this._mainWaitStartedAt && !this.frozenClock) {
    this.frozenClock=true; const now=this._waitNow(); this._waitNow=()=>now;
  }
  return result;
};\n`);
  for (const mode of ['finite', 'infinite', 'spin', 'frozen']) {
    const exe = path.join(dir, mode + '.exe'); fs.writeFileSync(exe, image(mode));
    const r = spawnSync(process.execPath, [...(mode === 'frozen' ? ['--require', freeze] : []),
      'test/run.js', '--exe=' + exe,
      '--no-build', '--quiet-api', '--quiet-blocks', '--no-close',
      '--clock=service', '--batch-size=1000', '--max-batches=1000', '--max-seconds=20'],
      { cwd: path.join(__dirname, '..'), encoding: 'utf8', timeout: 30000, maxBuffer: 2 ** 22 });
    const out = (r.stdout || '') + (r.stderr || '');
    assert.equal(r.error, undefined, out); assert.equal(r.signal, null, out);
    assert.equal(r.status, 0, out);
    if (mode === 'finite') {
      assert.doesNotMatch(out, /STUCK|CRASH|RuntimeError/, out);
      assert.match(out, /\[Exit\] code=0/, out);
    } else assert.match(out, /STUCK at EIP=.* after 11 batches/, out);
    console.log('PASS ordinary CLI ' + mode);
  }
  // Probe the real scheduler method without acquiring any sync object. Frozen
  // and overdue waits supply no decreasing positive remainder, and INFINITE
  // must never become a finite deadline after unsigned conversion.
  let now = 100, timeout = 32, reason = 1;
  const tm = Object.create(ThreadManager.prototype);
  tm.mainInstance = { exports: { get_yield_reason: () => reason,
    get_wait_timeout: () => timeout, get_wait_handle: () => 1 } };
  tm._mainWaitStartedAt = 100; tm._mainWaitPolls = 1;
  tm._nativeProcessWait = () => false; tm._waitNow = () => now;
  assert.equal(tm.mainFiniteWaitRemaining(), 32);
  assert.equal(tm.mainFiniteWaitRemaining(), 32, 'frozen clock is not progress');
  now++; assert.equal(tm.mainFiniteWaitRemaining(), 31);
  now = 132; assert.equal(tm.mainFiniteWaitRemaining(), null, 'due wait must complete');
  now = 133; assert.equal(tm.mainFiniteWaitRemaining(), null);
  now = 100; timeout = -1; assert.equal(tm.mainFiniteWaitRemaining(), null);
  timeout = 32; reason = 0; assert.equal(tm.mainFiniteWaitRemaining(), null);
  reason = 1; tm._mainWaitPolls = 0; assert.equal(tm.mainFiniteWaitRemaining(), null);
  console.log('PASS finite wait clock probe is bounded, observed, and non-consuming');
} finally { fs.rmSync(dir, { recursive: true, force: true }); }
