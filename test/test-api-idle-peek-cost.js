#!/usr/bin/env node

'use strict';

// Per-call cost tripwire for the idle message poll. Nearly every game calls
// PeekMessageA (and GetTickCount) once per frame or more; with nothing queued
// the call must answer "no message" without walking the 256-slot window table.
//
// 10bcc413e (RedrawWindow internal paint) dropped the paint selector's
// "nothing dirty anywhere" early-out so it could find internal-paint requests,
// and every idle PeekMessageA paid a full MAX_WINDOWS walk with four calls per
// slot: the perf suite's api_storm (GetTickCount + PeekMessageA loop) went from
// 4.9k to 24.7k native instructions per API call (box, perf instructions:u).
// Internal paint requests are now counted in PAINT_WORK_COUNTS, so the
// early-out is exact again.
//
// CI has no hardware counters, so this measures a ratio inside one process,
// interleaved, min-of-N: idle PeekMessageA against the same call made to walk
// the table (one internal paint pending on a window another thread owns, so
// the walk runs and finds nothing this thread may take -- same answer, same
// path, plus the walk). With the early-out the idle call is several times
// cheaper; without it the two are equal. GetTickCount is held to the same
// yardstick. Load scales both arms alike, so the ratio is load-robust; the
// threshold (idle <= 0.5 x walk) is deliberately generous.

const assert = require('assert');
const { bootRenderHarness } = require('./render-helper');

const MAIN = 0x10001;
const FOREIGN = 0x10003;   // owned by guest thread 99, never the current one
const CALLS = 4000;
const ROUNDS = 15;

const extraWat = String.raw`
  (func $test_ipc_add (param $hwnd i32) (param $parent i32) (param $tid i32)
    (local $slot i32)
    (call $wnd_table_set (local.get $hwnd) (i32.const 0x00401000))
    (drop (call $wnd_set_style (local.get $hwnd)
      (select (i32.const 0x50000000) (i32.const 0x10000000) (local.get $parent))))
    (if (local.get $parent)
      (then (call $wnd_set_parent (local.get $hwnd) (local.get $parent))))
    (local.set $slot (call $wnd_table_find (local.get $hwnd)))
    (i32.store (call $wnd_thread_addr (local.get $slot)) (local.get $tid)))
  (func (export "test_ipc_setup")
    (global.set $next_hwnd (i32.const 0x10010))
    (global.set $main_hwnd (i32.const 0x10001))
    (call $test_ipc_add (i32.const 0x10001) (i32.const 0) (i32.const 0))
    (call $test_ipc_add (i32.const 0x10002) (i32.const 0x10001) (i32.const 0))
    (call $test_ipc_add (i32.const 0x10003) (i32.const 0) (i32.const 99)))
  (func (export "test_ipc_internal") (param $hwnd i32) (param $on i32)
    (if (local.get $on)
      (then (call $nc_flags_set (local.get $hwnd) (i32.const 16)))
      (else (call $nc_flags_clear (local.get $hwnd) (i32.const 16)))))
  ;; $which 0: PeekMessageA(msg, 0, 0, 0, PM_NOREMOVE); 1: GetTickCount.
  ;; Returns the last call's EAX.
  (func (export "test_ipc_loop") (param $which i32) (param $n i32) (result i32)
    (local $sp i32) (local $ip i32) (local $r i32)
    (local.set $sp (i32.load offset=16 (global.get $reg_base)))
    (local.set $ip (global.get $eip))
    (block $done (loop $l
      (br_if $done (i32.eqz (local.get $n)))
      (if (local.get $which)
        (then (call $handle_GetTickCount (i32.const 0) (i32.const 0)
          (i32.const 0) (i32.const 0) (i32.const 0) (i32.const 0)))
        (else (call $handle_PeekMessageA (i32.const 0x3000) (i32.const 0)
          (i32.const 0) (i32.const 0) (i32.const 0) (i32.const 0))))
      (local.set $r (i32.load (global.get $reg_base)))
      (i32.store offset=16 (global.get $reg_base) (local.get $sp))
      (global.set $eip (local.get $ip))
      (global.set $yield_flag (i32.const 0))
      (global.set $yield_reason (i32.const 0))
      (global.set $handler_set_eip (i32.const 0))
      (local.set $n (i32.sub (local.get $n) (i32.const 1)))
      (br $l)))
    (local.get $r))
`;

(async () => {
  const { exports: wat } = await bootRenderHarness({ extraWat, fonts: 'none' });
  wat.test_ipc_setup();
  assert.strictEqual(wat.paint_work_audit(), 0);

  const arms = {
    idlePeek: () => { wat.test_ipc_internal(FOREIGN, 0); return wat.test_ipc_loop(0, CALLS); },
    walkPeek: () => { wat.test_ipc_internal(FOREIGN, 1); return wat.test_ipc_loop(0, CALLS); },
    tick: () => { wat.test_ipc_internal(FOREIGN, 0); return wat.test_ipc_loop(1, CALLS); },
  };
  // Same answer on both Peek arms: the foreign window's internal paint is not
  // this thread's to take, so the walk finds nothing.
  assert.strictEqual(arms.idlePeek(), 0, 'idle PeekMessageA returns no message');
  assert.strictEqual(arms.walkPeek(), 0, 'a foreign internal paint is not ours');
  assert.strictEqual(wat.paint_work_count(5), 1, 'internal paint request is counted');
  assert.strictEqual(wat.paint_work_audit(), 0);

  const best = { idlePeek: Infinity, walkPeek: Infinity, tick: Infinity };
  for (let round = 0; round < ROUNDS; round++) {
    for (const [name, fn] of Object.entries(arms)) {
      const t0 = process.hrtime.bigint();
      fn();
      const ns = Number(process.hrtime.bigint() - t0) / CALLS;
      if (round > 1) best[name] = Math.min(best[name], ns);   // two warm-up rounds
    }
  }
  wat.test_ipc_internal(FOREIGN, 0);
  assert.strictEqual(wat.paint_work_count(5), 0);

  const ratio = k => best[k] / best.walkPeek;
  console.log(`ns/call (min of ${ROUNDS - 2}x${CALLS}): idle PeekMessageA ${best.idlePeek.toFixed(1)}, ` +
    `PeekMessageA + 256-slot walk ${best.walkPeek.toFixed(1)}, GetTickCount ${best.tick.toFixed(1)}; ` +
    `idle/walk ${ratio('idlePeek').toFixed(3)}, tick/walk ${ratio('tick').toFixed(3)}`);
  assert.ok(ratio('idlePeek') <= 0.5,
    `idle PeekMessageA costs ${ratio('idlePeek').toFixed(2)}x a PeekMessageA that walks the window table: ` +
    'the idle poll is walking MAX_WINDOWS slots again (see 10bcc413e / PAINT_WORK_COUNTS)');
  assert.ok(ratio('tick') <= 0.5,
    `GetTickCount costs ${ratio('tick').toFixed(2)}x a window-table walk`);
  console.log('PASS  idle PeekMessageA / GetTickCount stay well under one window-table walk');
})().catch(err => { console.error(err); process.exit(1); });
