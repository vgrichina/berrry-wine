'use strict';
const assert = require('assert');
const { ThreadManager } = require('../lib/thread-manager');
const tm = Object.create(ThreadManager.prototype);
Object.assign(tm, { threads: new Map(), _pendingThreads: [], _now: () => 1000,
  _waitNow: () => 1000,
  _lastCooperativeRunHadWork: false, _hasPendingMessage: () => false });
const thread = { state: 'active', waitPolls: 1, waitStartedAt: 995,
  // An ordinary local event handle: not a native child-process wait.
  instance: { exports: { get_yield_reason: () => 1, get_wait_timeout: () => 0xFFFFFFFF,
    get_wait_handle: () => 0x44 } } };
tm.threads.set(1, thread);
assert.strictEqual(tm.parkedThreadDelay(50), 50, 'an observed infinite event wait sleeps');
thread.instance.exports.get_wait_timeout = () => 12;
assert.strictEqual(tm.parkedThreadDelay(50), 7, 'bounded wait deadline');
thread.waitStartedAt = 980;
assert.strictEqual(tm.parkedThreadDelay(50), 0, 'expired wait must run');
thread.instance.exports.get_yield_reason = () => 7;
thread.instance.exports.next_timer_due_ms = () => 9;
assert.strictEqual(tm.parkedThreadDelay(50), 9, 'message-wait timer deadline');
tm._hasPendingMessage = () => true;
assert.strictEqual(tm.parkedThreadDelay(50), 0, 'pending message is runnable');
tm._hasPendingMessage = () => false;
thread.sleepUntil = 1017;
assert.strictEqual(tm.parkedThreadDelay(50), 17, 'sleep deadline');
tm._now = () => 900000;
assert.strictEqual(tm.parkedThreadDelay(50), 17, 'sleep uses the guest wait clock, not profiling time');
thread.sleepUntil = 0;
thread.waitStartedAt = 995;
thread.instance.exports.get_yield_reason = () => 1;
assert.strictEqual(tm.parkedThreadDelay(50), 7, 'bounded waits use the guest wait clock');
// Yield 9 is any park on an import thunk. Only a completion-port wait knows
// when it can end; a lock or console wait still has to be retried.
thread.instance.exports.get_yield_reason = () => 9;
assert.strictEqual(tm.parkedThreadDelay(50), 0, 'a lock wait is retried');
thread.instance.exports.iocp_wait_left = () => -1;
assert.strictEqual(tm.parkedThreadDelay(50), 50, 'an empty port with no timeout sleeps');
thread.instance.exports.iocp_wait_left = () => 6;
assert.strictEqual(tm.parkedThreadDelay(50), 6, 'a bounded port wait sleeps to its deadline');
thread.instance.exports.iocp_wait_left = () => 0;
assert.strictEqual(tm.parkedThreadDelay(50), 0, 'a queued completion is runnable');
{
  // The service clock skips to the main thread's Sleep deadline past a worker
  // idle on its port (Warcraft III: Sleep(50) took thousands of batches).
  const idle = Object.assign(Object.create(ThreadManager.prototype), {
    threads: new Map([[1, thread]]), _pendingThreads: [], _waitNow: () => 1000,
    _sleepRemaining: () => 0, _hasPendingMessage: () => false,
    _mainThreadState: { state: 'active' }, _mainSleepUntil: 1050, _mainWaitPolls: 0,
    mainInstance: { exports: { get_yield_reason: () => 0 } } });
  thread.instance.exports.iocp_wait_left = () => -1;
  assert.strictEqual(idle.serviceIdleDelay(), 50, 'idle port waiter does not hold the clock');
  thread.instance.exports.iocp_wait_left = () => 0;
  assert.strictEqual(idle.serviceIdleDelay(), 0, 'a satisfied one runs first');
  delete thread.instance.exports.iocp_wait_left;
  assert.strictEqual(idle.serviceIdleDelay(), 0, 'an unknown yield 9 is never skipped');
}
thread.instance.exports.get_yield_reason = () => 1;
tm._lastCooperativeRunHadWork = true;
assert.strictEqual(tm.parkedThreadDelay(50), 0, 'a productive turn may have signaled another thread');
tm._lastCooperativeRunHadWork = false;
tm._pendingThreads.push({});
assert.strictEqual(tm.parkedThreadDelay(50), 0, 'pending spawn prevents sleeping');
tm._pendingThreads = [];
tm.workerBackend = true;
assert.strictEqual(tm.parkedThreadDelay(50), 0, 'true Worker backend is not inferred idle');
console.log('PASS cooperative idle deadlines preserve pending work and wait timeouts');
