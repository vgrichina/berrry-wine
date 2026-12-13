'use strict';
const assert = require('node:assert/strict');
const { ThreadManager } = require('../lib/thread-manager');
// Registry unit tests, not claims of executing guest TIDs. Actual TIDs 1..16
// are checked by the independent PE in the browser integration test.
function manager() {
  const tm = Object.create(ThreadManager.prototype), calls = [];
  Object.assign(tm, {
    _mainThreadState: { tid: 0, state: 'active', isMain: true }, threads: new Map(),
    _pendingThreads: [], _threadHandleAliases: new Map(), _nextHandle: 0xe1000,
    _syncHandleToIdx: new Map(), _issuedAuthorityEvents: new Set(), _runningThreadHandle: 0,
    _audioThreadHotUntil: new Map(), _cancelAuthorityWait: tid => calls.push(['wait', tid]),
    _getVfs: () => ({ releaseIoState: tid => calls.push(['io', tid]) }),
    _abandonMutexesOwnedBy: tid => calls.push(['mutex', tid]),
    _emitThreadEvent: (kind, info) => calls.push([kind, info.tid + 1]),
    _onThreadExit: info => calls.push(['notify', info.tid + 1]),
    mainInstance: { exports: {} },
  });
  return { tm, calls };
}
for (const code of [0, 37, 259, 260, 0xffffffff]) {
  const { tm, calls } = manager(), alias = tm.duplicateCurrentThread(1);
  assert.equal(tm.processThreadExitCode(), null);
  assert.throws(() => tm.completeMainThreadExit({}), /no ExitThread intent/);
  tm.exitThread(code); assert.equal(tm.getExitCodeThread(alias), 259);
  assert.equal(tm.waitSingle(alias, 0), 258);
  assert.equal(tm._mainThreadState.state, 'active', 'intent is not completion');
  assert.equal(tm.processThreadExitCode(), null);
  const link = { _threadSendWaitRetire: () => calls.push(['send', 1]) };
  tm.completeMainThreadExit(link);
  assert.equal(tm._mainThreadState.link, undefined, 'durable primary handle retains no Worker/Memory owner');
  assert.equal(tm.getExitCodeThread(alias), code >>> 0); assert.equal(tm.waitSingle(alias, 0), 0);
  assert.equal(tm.processThreadExitCode(), code >>> 0, '259 is a DWORD, never a live-state discriminator');
  const before = calls.length;
  tm.completeMainThreadExit(link); tm.exitThread(123);
  assert.equal(calls.length, before, 'cleanup fanout happens once');
  assert.equal(tm.processThreadExitCode(), code >>> 0);
  for (const kind of ['wait', 'io', 'mutex', 'exit', 'notify', 'send']) assert.equal(calls.filter(c => c[0] === kind).length, 1);
}
for (const count of [1, 15]) {
  const { tm } = manager();
  for (let i = 1; i <= count; i++) tm.threads.set(i, { tid: i, state: 'active', suspendCount: 1 });
  tm.exitThread(37); tm.completeMainThreadExit({});
  assert.equal(tm.processThreadExitCode(), null, 'suspended threads keep process live');
  for (let i = count; i >= 1; i--) {
    tm._runningThreadHandle = i; tm.exitThread(i + 100);
    assert.equal(tm.threads.get(i).state, 'active');
    tm._markThreadExited(i, tm.threads.get(i), i + 100, 'ExitThread');
    assert.equal(tm.processThreadExitCode(), i === 1 ? 101 : null);
  }
  // Aliases do not add live threads, including a reference to another process.
  tm._threadHandleAliases.set(0xe50001, { state: 'active' });
  assert.equal(tm.processThreadExitCode(), 101);
  tm._pendingThreads.push({ tid: 1, suspendCount: 1 });
  assert.equal(tm.processThreadExitCode(), null, 'unstarted threads keep process live');
  tm._pendingThreads.length = 0;
  assert.equal(tm.processThreadExitCode(), 101);
}
{
  const { tm } = manager(), prior = { tid: 1, state: 'active' };
  tm.threads.set(7, prior); tm._runningThreadHandle = 7; tm.exitThread(41);
  assert(!tm._mainThreadState._exitRequested, 'secondary import intent stays on its owner');
  tm._markThreadExited(7, prior, 41, 'ThreadProc return');
  assert.equal(tm.processThreadExitCode(), null, 'secondary completion cannot end a live main');
  tm.exitThread(99); assert.equal(prior.exitCode, 41, 'late import cannot alter exited owner');
}
console.log('test-main-exitthread-registry: PASS');
