#!/usr/bin/env node
'use strict';

// A PeekMessage(PM_REMOVE) pump that drains its queue and then does frame
// work reaches the frame between WM_TIMERs, however long the frame takes.
//
// This is the shape of GTA III's WinMain loop (gta3.exe 0x582a10): peek with
// PM_REMOVE|PM_NOYIELD, dispatch while a message comes back, run a frame when
// none does. Its Miles mixer sets SetTimer(NULL, 0x1001, 50ms, proc). USER
// keeps at most one WM_TIMER pending per timer, generates it only when the
// queue is otherwise empty, and coalesces every period missed while the app
// was busy into that one message -- so a frame costing more than the period
// must not come back to a backlog of timers to catch up on.
//
// Each iteration below: drain PeekMessage, charging `dispatchMs` of guest time
// per WM_TIMER dispatched, then charge `frameMs` of frame work. The timer must
// come back exactly once per drain while the dispatch costs less than the
// period, and the frame must run every iteration.
//
// What this does NOT promise: a callback that itself costs a whole period or
// more (on any CPU, real or modeled) is due again by the time it returns, and
// USER delivers it again; that pump starves on Windows too. GTA III's
// level-splash stall at the default CLI clock is that case -- see
// docs/re-notes/gta3.md, "WM_TIMER starvation is the modeled CPU".

const assert = require('assert');
const { bootRenderHarness } = require('./render-helper');

const extraWat = String.raw`
  (func (export "test_peek_remove") (param $msg i32) (result i32)
    (local $saved_esp i32)
    (local.set $saved_esp (i32.load offset=16 (global.get $reg_base)))
    (global.set $yield_flag (i32.const 0))
    (call $handle_PeekMessageA
      (local.get $msg) (i32.const 0) (i32.const 0) (i32.const 0)
      (i32.const 3) (i32.const 0))
    (i32.store offset=16 (global.get $reg_base) (local.get $saved_esp))
    (i32.load offset=0 (global.get $reg_base)))
`;

(async () => {
  let now = 0;
  const { exports: e, memory } = await bootRenderHarness({
    extraWat,
    extraHostOverrides: { get_ticks: () => now },
  });
  const msg = 0x3000;
  const WM_TIMER = 0x113;
  const read = off => new DataView(memory.buffer).getUint32(e.get_guest_base() + msg + off, true);

  function pump({ id, intervalMs, dispatchMs, frameMs, iterations, setAt }) {
    now = setAt;
    e.test_timer_set(0, id, intervalMs, 0x401000);
    let frames = 0, timers = 0, maxPerDrain = 0, others = 0;
    for (let it = 0; it < iterations; it++) {
      let drained = 0;
      // A drain that never empties is the bug; bound it so the test reports.
      for (let guard = 0; guard < 64 && e.test_peek_remove(msg); guard++) {
        if (read(4) === WM_TIMER && read(8) === id) {
          timers++; drained++;
          now += dispatchMs;
        } else {
          others++;
        }
      }
      maxPerDrain = Math.max(maxPerDrain, drained);
      frames++;
      now += frameMs;
    }
    e.test_timer_kill(0, id);
    return { frames, timers, maxPerDrain, others };
  }

  const cases = [
    // Free callback, frame longer than one period and longer than two.
    { id: 0x1001, intervalMs: 50, dispatchMs: 0, frameMs: 80, iterations: 200, setAt: 7 },
    { id: 0x1002, intervalMs: 50, dispatchMs: 0, frameMs: 130, iterations: 200, setAt: 13 },
    // Callback costing time, still under one period. The timer stays on its
    // own period grid (USER resets the countdown when it fires, Wine's
    // restart_timer steps `when` by whole periods), so when a grid point
    // falls inside the callback the timer is due again on the next peek:
    // two in that drain, never more, and never a backlog.
    { id: 0x1003, intervalMs: 50, dispatchMs: 20, frameMs: 210, iterations: 200, setAt: 3 },
    // GTA III's real numbers on a fast CPU: ~1ms mixer, ~33ms frame. Frames
    // shorter than the period skip a WM_TIMER sometimes, never gain one.
    { id: 0x1004, intervalMs: 50, dispatchMs: 1, frameMs: 33, iterations: 300, setAt: 0 },
  ];
  for (const c of cases) {
    const r = pump(c);
    const label = `${c.intervalMs}ms timer, ${c.dispatchMs}ms dispatch, ${c.frameMs}ms frame`;
    assert.strictEqual(r.frames, c.iterations, `${label}: the frame runs every iteration`);
    // One period boundary can pass inside a dispatch shorter than a period.
    const allowed = c.dispatchMs > 0 ? 2 : 1;
    assert.ok(r.maxPerDrain <= allowed,
      `${label}: at most ${allowed} WM_TIMER per drain (saw ${r.maxPerDrain} back to back)`);
    const span = c.iterations * (c.frameMs + c.dispatchMs);
    assert.ok(r.timers <= Math.ceil(span / c.intervalMs) + 1,
      `${label}: ${r.timers} WM_TIMERs is more than one per elapsed period`);
    if (c.frameMs + c.dispatchMs >= c.intervalMs)
      assert.ok(r.timers >= c.iterations - 1,
        `${label}: a due timer is still delivered once per drain (${r.timers}/${c.iterations})`);
    assert.strictEqual(r.others, 0, `${label}: nothing but WM_TIMER in the queue`);
  }

  console.log('PASS  PeekMessage pump reaches its frame between WM_TIMERs; missed periods never queue up');
})().catch(error => {
  console.error(error && error.stack || error);
  process.exit(1);
});
