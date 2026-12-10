#!/usr/bin/env node

'use strict';

// A finite MsgWaitForMultipleObjects(Ex) with nothing ready must WAIT: until
// a handle signals, a message its wake mask accepts is queued, or the guest
// clock passes the deadline. It used to answer WAIT_TIMEOUT at once, so
// msi.dll's engine thread (a 30 s wait per cross-thread Invoke) logged
// "Invoke wait timed out" and re-posted on every poll: 578k log lines and a
// guest hour of InstallFinalize for the Arx Fatalis demo.
//
// Part A drives $msgwait_run (09a5b) in WAT under each host park style.
// Part B drives ThreadManager's half of the scheduler park (style 1) with
// a parked frame: handle, message, deadline, and the idle-delay hint.

const assert = require('assert');
const { bootRenderHarness } = require('./render-helper');
const { ThreadManager } = require('../lib/thread-manager');

const WAIT_TIMEOUT = 0x102;
const QS_KEY = 0x1, QS_PAINT = 0x20, QS_ALLINPUT = 0x4FF;
const RET = 0x401234, THUNK = 0x7777;

const extraWat = String.raw`
  (global $t_sp (mut i32) (i32.const 0))
  (func (export "t_frame")
    ;; A real guest stack slot: the style-2 park keys its record by ESP.
    (global.set $t_sp (i32.const 0x073FFF00))
    (i32.store offset=16 (global.get $reg_base) (global.get $t_sp))
    (call $gs32 (global.get $t_sp) (i32.const ${RET})))
  (func (export "t_call") (param $count i32) (param $handles i32) (param $timeout i32)
      (param $mask i32) (param $flags i32) (result i32)
    (global.set $current_thunk_eip (i32.const ${THUNK}))
    (global.set $eip (i32.const 0))
    (call $msgwait_run (local.get $count) (local.get $handles)
      (i32.and (local.get $flags) (i32.const 1)) (local.get $timeout)
      (local.get $mask) (local.get $flags) (i32.const 0)))
  (func (export "t_eax") (result i32) (i32.load (global.get $reg_base)))
  (func (export "t_popped") (result i32)
    (i32.sub (i32.load offset=16 (global.get $reg_base)) (global.get $t_sp)))
  (func (export "t_eip") (result i32) (global.get $eip))
  (func (export "t_yield") (result i32) (global.get $yield_reason))
  (func (export "t_wait") (param $field i32) (result i32)
    (if (result i32) (i32.eq (local.get $field) (i32.const 0)) (then (global.get $wait_handle))
      (else (if (result i32) (i32.eq (local.get $field) (i32.const 1)) (then (global.get $wait_timeout))
        (else (global.get $wait_stack_bytes))))))
  (func (export "t_reset")
    ;; Back to the caller's frame, as a re-entry from the thunk would find it.
    (i32.store offset=16 (global.get $reg_base) (global.get $t_sp))
    (global.set $yield_flag (i32.const 0))
    (global.set $yield_reason (i32.const 0))
    (global.set $wait_msg_mask (i32.const 0))
    (global.set $handler_set_eip (i32.const 0))
    (global.set $steps (i32.const 1)))
  (func (export "t_paint") (param $v i32) (global.set $paint_pending (local.get $v)))
  (func (export "t_depth") (param $v i32) (global.set $sync_msg_depth (local.get $v)))
`;

function partB() {
  const memory = new WebAssembly.Memory({ initial: 2, maximum: 2, shared: true });
  let now = 1000, hostInput = false;
  const tm = new ThreadManager({}, memory, { exports: { get_sync_table: () => 0 } },
    () => ({ host: {} }), { waitNow: () => now, hasMessage: () => hostInput });
  tm._log = () => {};
  const ev = tm.createEvent(0, 0, '') >>> 0;      // auto-reset, unsignaled
  const handlesPtr = 0x8000;
  new DataView(memory.buffer).setUint32(handlesPtr, ev, true);

  function parked({ count = 1, timeout = 500, mask = QS_ALLINPUT, waitAll = 0, ready = () => 0, due = -1 }) {
    let yr = 1, eax, esp = 0x2000, eip = 0;
    return {
      get_sync_table: () => 0, get_yield_reason: () => yr, get_wait_handle: () => count,
      get_wait_handles_ptr: () => (count ? handlesPtr : 0), get_wait_all: () => waitAll,
      get_wait_timeout: () => timeout, get_wait_stack_bytes: () => 24,
      get_wait_msg_mask: () => (0x80000000 | mask) >>> 0,
      msgwait_ready: m => ((ready() & m) ? 1 : 0), next_timer_due_ms: () => due,
      get_current_thread_id: () => 1, get_esp: () => esp, guest_read32: () => RET,
      get_eip: () => eip, clear_yield: () => { yr = 0; }, set_eax: v => { eax = v >>> 0; },
      set_esp: v => { esp = v; }, set_eip: v => { eip = v; },
      done: () => ({ yr, eax, popped: esp - 0x2000, eip }),
    };
  }
  const main = e => { tm.mainInstance.exports = e; tm._mainWaitPolls = 0; tm._mainWaitStartedAt = 0; };

  // Handle wake. No other thread exists: an ordinary bounded wait would take
  // the "nothing can signal it" early timeout, but input still can.
  let e = parked({});
  main(e);
  assert.strictEqual(tm.checkMainYield(), true, 'a parked MsgWait with nothing ready stays parked');
  now += 100;
  assert.strictEqual(tm.checkMainYield(), true, 'still parked before its deadline');
  assert.strictEqual(tm.serviceIdleDelay(), 400, 'the idle hint is the time left to the deadline');
  tm.setEvent(ev);
  assert.strictEqual(tm.checkMainYield(), false, 'a signaled handle completes the wait');
  assert.deepStrictEqual(e.done(), { yr: 0, eax: 0, popped: 24, eip: RET }, 'WAIT_OBJECT_0, 24-byte frame');

  // Message wake, filtered by the wake mask.
  let queued = QS_PAINT;
  e = parked({ mask: QS_KEY, ready: () => queued });
  main(e);
  assert.strictEqual(tm.checkMainYield(), true, 'a paint does not satisfy a QS_KEY wait');
  e = parked({ mask: QS_ALLINPUT, ready: () => queued });
  main(e);
  assert.strictEqual(tm.checkMainYield(), false, 'a queued paint satisfies QS_ALLINPUT');
  assert.strictEqual(e.done().eax, 1, 'message wake is WAIT_OBJECT_0 + nCount');

  // Host input not yet in the guest queue wakes the main thread too.
  e = parked({ ready: () => 0 });
  main(e);
  assert.strictEqual(tm.checkMainYield(), true);
  hostInput = true;
  assert.strictEqual(tm.checkMainYield(), false, 'queued host input wakes main');
  assert.strictEqual(e.done().eax, 1);
  hostInput = false;

  // bWaitAll: signaled objects alone are not enough.
  tm.setEvent(ev);
  e = parked({ waitAll: 1, ready: () => 0 });
  main(e);
  assert.strictEqual(tm.checkMainYield(), true, 'waitAll without input keeps waiting');
  queued = QS_PAINT;
  e = parked({ waitAll: 1, ready: () => queued });
  main(e);
  assert.strictEqual(tm.checkMainYield(), false, 'waitAll with input and all objects completes');
  assert.strictEqual(e.done().eax, 0);

  // Deadline, on the scheduler's guest clock; a timer due sooner shortens the idle hint.
  e = parked({ timeout: 300, due: 50 });
  main(e);
  assert.strictEqual(tm.checkMainYield(), true);
  assert.strictEqual(tm.serviceIdleDelay(), 50, 'a due timer bounds the idle hint');
  now += 299;
  assert.strictEqual(tm.checkMainYield(), true, 'not timed out 1 ms early');
  now += 1;
  assert.strictEqual(tm.checkMainYield(), false, 'times out at the deadline');
  assert.deepStrictEqual(e.done(), { yr: 0, eax: WAIT_TIMEOUT, popped: 24, eip: RET });

  // The page-side resolver (Worker slice results) carries the mask as waitMsgMask.
  const state = { waitPolls: 0, waitStartedAt: 0 };
  const r = { waitHandle: 1, waitHandlesPtr: handlesPtr, waitAll: false, waitTimeout: 200,
    waitStackBytes: 24, waitMsgMask: (0x80000000 | QS_ALLINPUT) >>> 0 };
  assert.strictEqual(tm.resolveWait(r, state, { threadId: 2 }), null);
  tm.setEvent(ev);
  assert.deepStrictEqual(tm.resolveWait(r, state, { threadId: 2 }), { result: 0, waitStackBytes: 24 });
  assert.strictEqual(tm.resolveWait(r, state, { threadId: 2 }), null);
  now += 200;
  assert.deepStrictEqual(tm.resolveWait(r, state, { threadId: 2 }), { result: WAIT_TIMEOUT, waitStackBytes: 24 });
}

(async () => {
  let ticks = 5000, handleState = 0xFFFF;
  const { exports: w } = await bootRenderHarness({
    extraWat, fonts: 'none',
    extraHostOverrides: { wait_multiple: () => handleState, get_ticks: () => ticks },
  });
  const H = 0x3000;
  w.t_frame();
  const call = (count, timeout, mask = QS_ALLINPUT, flags = 0) => {
    w.t_reset();
    return w.t_call(count, H, timeout, mask, flags);
  };

  // Style 0, a host that cannot park: the old immediate answers.
  assert.strictEqual(w.get_msgwait_park(), 0, 'harness default: no park');
  assert.strictEqual(call(1, 100), 1);
  assert.strictEqual(w.t_eax(), WAIT_TIMEOUT, 'no park: finite idle wait times out at once');
  assert.strictEqual(w.t_popped(), 24);
  assert.strictEqual(w.t_eip(), RET, 'completion resumes at the return address');
  assert.strictEqual(call(1, -1), 1);
  assert.strictEqual(w.t_eax(), 1, 'INFINITE idle keeps its message wake');

  // Zero timeout is a poll in every style.
  for (const style of [0, 1, 2]) {
    w.set_msgwait_park(style);
    assert.strictEqual(call(1, 0), 1, `style ${style}: zero timeout completes`);
    assert.strictEqual(w.t_eax(), WAIT_TIMEOUT, `style ${style}: zero-timeout poll times out`);
    assert.strictEqual(w.t_popped(), 24);
  }

  // Style 1: scheduler park. Yield 1, frame intact, $wait_msg_mask set.
  w.set_msgwait_park(1);
  assert.strictEqual(call(1, 30000, QS_ALLINPUT), 0, 'style 1 parks');
  assert.strictEqual(w.t_yield(), 1);
  assert.strictEqual(w.t_popped(), 0, 'parked frame is not popped');
  assert.strictEqual(w.get_wait_msg_mask() >>> 0, (0x80000000 | QS_ALLINPUT) >>> 0, 'message-aware flag + mask');
  assert.deepStrictEqual([w.t_wait(0), w.t_wait(1), w.t_wait(2)], [1, 30000, 24]);
  w.clear_yield();
  assert.strictEqual(w.get_wait_msg_mask(), 0, 'clear_yield drops the flag');
  // The queue half the scheduler asks through msgwait_ready.
  assert.strictEqual(w.msgwait_ready(QS_ALLINPUT), 0);
  w.t_paint(1);
  assert.strictEqual(w.msgwait_ready(QS_PAINT), 1);
  assert.strictEqual(w.msgwait_ready(QS_KEY), 0, 'the mask filters by QS class');
  w.t_paint(0);
  // Nested in a synchronous SendMessage: cannot yield, keeps WAIT_TIMEOUT.
  w.t_depth(1);
  assert.strictEqual(call(1, 30000), 1);
  assert.strictEqual(w.t_eax(), WAIT_TIMEOUT, 'nested wait keeps the immediate answer');
  w.t_depth(0);

  // Style 2: re-entry park (guest Worker). Each wake reason in turn.
  w.set_msgwait_park(2);
  const reenter = (count, timeout, mask) => w.t_call(count, H, timeout, mask, 0);
  // (a) handle
  assert.strictEqual(call(1, 1000), 0, 'style 2 parks');
  assert.deepStrictEqual([w.t_yield(), w.t_eip(), w.t_popped()], [15, THUNK, 0],
    'peek-spin park on the thunk, frame intact');
  assert.strictEqual(w.next_timer_due_ms(), 1000, 'the deadline is the next due time');
  w.t_reset(); ticks += 400;
  assert.strictEqual(reenter(1, 1000, QS_ALLINPUT), 0, 're-entry before the deadline parks again');
  assert.strictEqual(w.next_timer_due_ms(), 600, 'deadline kept across re-entries');
  handleState = 0;
  w.t_reset();
  assert.strictEqual(reenter(1, 1000, QS_ALLINPUT), 1);
  assert.deepStrictEqual([w.t_eax(), w.t_popped(), w.t_eip()], [0, 24, RET], 'handle: WAIT_OBJECT_0');
  handleState = 0xFFFF;
  // (b) message, and a message outside the mask
  assert.strictEqual(call(1, 1000, QS_KEY), 0);
  w.t_paint(1);
  w.t_reset();
  assert.strictEqual(reenter(1, 1000, QS_KEY), 0, 'a paint does not wake a QS_KEY wait');
  w.t_reset();
  assert.strictEqual(call(1, 1000, QS_ALLINPUT), 1, 'a queued paint wakes QS_ALLINPUT');
  assert.deepStrictEqual([w.t_eax(), w.t_popped()], [1, 24], 'message: WAIT_OBJECT_0 + nCount');
  w.t_paint(0);
  // (c) deadline (a fresh call: the previous completion ended the record)
  assert.strictEqual(call(0, 250, QS_ALLINPUT), 0);
  w.t_reset(); ticks += 249;
  assert.strictEqual(reenter(0, 250, QS_ALLINPUT), 0, 'not 1 ms early');
  w.t_reset(); ticks += 1;
  assert.strictEqual(reenter(0, 250, QS_ALLINPUT), 1);
  assert.deepStrictEqual([w.t_eax(), w.t_popped(), w.t_eip()], [WAIT_TIMEOUT, 24, RET], 'deadline: WAIT_TIMEOUT');

  partB();
  console.log('PASS  finite MsgWaitForMultipleObjects parks until a handle, a message or its deadline');
})().catch(error => {
  console.error(error && error.stack || error);
  process.exit(1);
});
