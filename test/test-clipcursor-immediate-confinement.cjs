#!/usr/bin/env node
'use strict';
const assert = require('node:assert/strict');
const { bootRenderHarness } = require('./render-helper');

// Microsoft defines screen-coordinate confinement and SetCursorPos clamping:
// https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-clipcursor
// https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-setcursorpos
// Immediate movement is an existing project invariant, kept distinct from
// the documented subsequent-move guarantee. See the 10472 contract note for
// the precise outstanding real-Windows timing probe. No Wine oracle.
// This fixture has ONE 640x480 monitor at (0,0), not a negative-origin
// virtual monitor. NULL releases the application clip, not the screen bounds.
// Use in-screen nonempty RECTs; exercise negative signed requests at the
// screen edges. Negative RECT marshalling remains in test-clipcursor-mapping.cjs.
// https://learn.microsoft.com/en-us/windows/win32/gdi/the-virtual-screen
// Immediate confinement remains the project's existing regression requirement;
// Microsoft's wording explicitly specifies subsequent moves, not its timing.
const extraWat = String.raw`
  (func (export "confinement_init")
    (global.set $thunk_guest_base (i32.add (global.get $image_base)
      (i32.sub (global.get $THUNK_BASE) (global.get $GUEST_BASE))))
    (call $update_thunk_end))
  (func (export "confinement_module") (param $p i32) (result i32)
    (call $handle_GetModuleHandleA (local.get $p) (i32.const 0) (i32.const 0)
      (i32.const 0) (i32.const 0) (i32.const 0))
    (i32.load (global.get $reg_base)))
  (func (export "confinement_resolve") (param $m i32) (param $p i32) (result i32)
    (call $handle_GetProcAddress (local.get $m) (local.get $p) (i32.const 0)
      (i32.const 0) (i32.const 0) (i32.const 0))
    (i32.load (global.get $reg_base)))
  (func (export "confinement_regs") (result i32) (global.get $reg_base))
  (func (export "confinement_call") (param $p i32)
    (call $win32_dispatch
      (i32.shr_u (i32.sub (local.get $p) (global.get $thunk_guest_base)) (i32.const 3))))
`;

async function exercise({ tailCalls = true } = {}) {
  const { exports: e, memory, renderer } = await bootRenderHarness({ extraWat, fonts: 'none', width: 640, height: 480, tailCalls });
  e.init_thread(1, 0x400000, 0, 0, 0, 0, 0);
  e.heap_init(0x800000); e.confinement_init(); e.set_api_log(0);
  const view = new DataView(memory.buffer), mem = new Uint8Array(memory.buffer);
  const wa = p => e.guest_to_wasm(p) >>> 0, regs = e.confinement_regs() >>> 0;
  const storage = e.guest_alloc(256) >>> 0, stackArea = e.guest_alloc(256) >>> 0;
  const rect = storage + 32, point = storage + 96, clipOut = storage + 128, stack = stackArea + 64;
  const bytes = (p, n) => mem.subarray(wa(p), wa(p) + n);
  function text(s) {
    const p = e.guest_alloc(s.length + 1) >>> 0;
    bytes(p, s.length + 1).set(Buffer.from(s + '\0')); return p;
  }
  view.setUint32(regs + 16, stack, true);
  const user32 = e.confinement_module(text('USER32.DLL')) >>> 0;
  assert.ok(user32, 'public USER32 module');
  const entries = {};
  for (const name of ['ClipCursor', 'SetCursorPos', 'GetCursorPos', 'GetClipCursor']) {
    view.setUint32(regs + 16, stack, true);
    entries[name] = e.confinement_resolve(user32, text(name)) >>> 0;
    assert.ok(entries[name], name + ' public resolver');
  }
  const failures = []; let calls = 0, cases = 0;
  const same = (actual, expected, label) => {
    if (JSON.stringify(actual) !== JSON.stringify(expected)) failures.push({ label, actual, expected });
  };
  function invoke(name, args) {
    bytes(stackArea, 256).fill(0xCC);
    for (let i = 0; i < 8; i++) view.setUint32(regs + i * 4, 0x41320000 + i, true);
    view.setUint32(regs + 16, stack, true);
    view.setUint32(wa(stack), 0x12345678, true);
    args.forEach((v, i) => view.setInt32(wa(stack) + 4 + i * 4, v, true));
    const savedStack = Buffer.from(bytes(stackArea, 256));
    const saved = [e.get_eip(), e.get_handler_set_eip(), e.test_get_last_error(),
      e.get_flag_op(), e.get_flag_a(), e.get_flag_b(), e.get_flag_res(), e.get_flag_sign_shift(),
      e.get_capture_hwnd(), e.get_cursor(), e.get_cursor_display_count()];
    e.confinement_call(entries[name]);
    assert.equal(view.getUint32(regs, true), 1, name + ' BOOL');
    assert.equal(view.getUint32(regs + 16, true), stack + (args.length + 1) * 4, name + ' stdcall');
    for (const i of [1, 2, 3, 5, 6, 7])
      assert.equal(view.getUint32(regs + i * 4, true), 0x41320000 + i, name + ' register ' + i);
    assert.deepEqual(Buffer.from(bytes(stackArea, 256)), savedStack, name + ' stack guards');
    assert.deepEqual([e.get_eip(), e.get_handler_set_eip(), e.test_get_last_error(),
      e.get_flag_op(), e.get_flag_a(), e.get_flag_b(), e.get_flag_res(), e.get_flag_sign_shift(),
      e.get_capture_hwnd(), e.get_cursor(), e.get_cursor_display_count()], saved,
    name + ' preserves flags, error, instruction and capture/cursor state');
    calls++;
  }
  // Read the producer before GetCursorPos: its own clamp can conceal a late
  // ClipCursor implementation that never moves the physical emulated point.
  function physical(expected, label) {
    same([renderer._mouseX | 0, renderer._mouseY | 0], expected, label + ' producer');
  }
  function clipQuery(expected, label) {
    const before = Buffer.from(bytes(storage, 256));
    invoke('GetClipCursor', [clipOut]);
    same(Array.from({ length: 4 }, (_, i) => view.getInt32(wa(clipOut) + i * 4, true)), expected, label);
    const after = Buffer.from(bytes(storage, 256));
    after.copy(before, 128, 128, 144);
    assert.deepEqual(after, before, label + ' RECT output guards');
  }
  function query(expected, label) {
    physical(expected, label);
    const before = Buffer.from(bytes(storage, 256));
    invoke('GetCursorPos', [point]);
    const actual = [view.getInt32(wa(point), true), view.getInt32(wa(point) + 4, true)];
    same(actual, expected, label);
    const after = Buffer.from(bytes(storage, 256));
    // POINT is the only permitted output, irrespective of the position read.
    after.copy(before, 96, 96, 104);
    assert.deepEqual(after, before, label + ' POINT guards and immutable RECT');
  }
  invoke('ClipCursor', [0]);
  clipQuery([0, 0, 640, 480], 'fixture single-monitor geometry');
  // Keep the 19 interior/edge/corner/excluded-boundary cases for every
  // original shape, translated wholly onto the declared monitor. Add an
  // origin-edge rectangle so negative INT requests remain behavioral tests.
  for (const bounds of [[100, 80, 200, 140], [400, 300, 500, 360], [220, 185, 270, 225], [0, 0, 50, 40]]) {
    const [l, t, r, b] = bounds, mx = (l + r) >> 1, my = (t + b) >> 1;
    // Interior, every included edge/corner, every outside edge/corner, and the
    // exact excluded right/bottom boundary. All expected points are literal.
    const samples = [
      [[mx, my], [mx, my]], [[l, my], [l, my]], [[r - 1, my], [r - 1, my]],
      [[mx, t], [mx, t]], [[mx, b - 1], [mx, b - 1]],
      [[l, t], [l, t]], [[r - 1, t], [r - 1, t]],
      [[l, b - 1], [l, b - 1]], [[r - 1, b - 1], [r - 1, b - 1]],
      [[l - 7, my], [l, my]], [[r + 7, my], [r - 1, my]],
      [[mx, t - 7], [mx, t]], [[mx, b + 7], [mx, b - 1]],
      [[l - 7, t - 7], [l, t]], [[r + 7, t - 7], [r - 1, t]],
      [[l - 7, b + 7], [l, b - 1]], [[r + 7, b + 7], [r - 1, b - 1]],
      [[r, my], [r - 1, my]], [[mx, b], [mx, b - 1]],
    ];
    for (const [start, expected] of samples) {
      bytes(storage, 256).fill(0xA5);
      bounds.forEach((v, i) => view.setInt32(wa(rect) + i * 4, v, true));
      invoke('ClipCursor', [0]); invoke('SetCursorPos', start);
      // Independent geometry oracle: NULL permits exactly [0,640)x[0,480).
      const setup = [Math.max(0, Math.min(639, start[0])), Math.max(0, Math.min(479, start[1]))];
      query(setup, 'unclipped setup ' + start);
      const before = Buffer.from(bytes(storage, 256));
      const queued = renderer.inputQueue.slice();
      const physicalKeys = { ...renderer._physicalKeys }, asyncKeys = { ...renderer._asyncKeys };
      invoke('ClipCursor', [rect]);
      physical(expected, 'immediate before any observer');
      assert.deepEqual(renderer.inputQueue, queued, 'confinement does not synthesize input');
      assert.deepEqual({ ...renderer._physicalKeys }, physicalKeys, 'physical keys unchanged');
      assert.deepEqual({ ...renderer._asyncKeys }, asyncKeys, 'async keys unchanged');
      assert.deepEqual(Buffer.from(bytes(storage, 256)), before, 'ClipCursor does not write RECT or guards');
      // No mouse input, SetCursorPos or renderer update between these APIs.
      query(expected, 'immediate ' + bounds + ' from ' + start);
      clipQuery(bounds, 'active screen-coordinate RECT');
      invoke('SetCursorPos', [r + 7, b + 7]);
      query([r - 1, b - 1], 'later clipped SetCursorPos');
      invoke('SetCursorPos', expected);
      renderer.queueMouseInput(1, 1000, 1000, 0, 0);
      query([r - 1, b - 1], 'later clipped relative motion');
      invoke('SetCursorPos', expected);
      invoke('ClipCursor', [0]); query(expected, 'NULL release preserves current point');
      clipQuery([0, 0, 640, 480], 'NULL restores screen bounds');
      invoke('SetCursorPos', start); query(setup, 'later unclipped SetCursorPos');
      invoke('SetCursorPos', [300, 220]);
      renderer.queueMouseInput(1, -3, 4, 0, 0);
      query([297, 224], 'later unclipped relative motion outside the old rectangle');
      // Replacing an active clip must immediately use the NEW rectangle.
      invoke('ClipCursor', [rect]);
      const next = [60, 45, 70, 55];
      next.forEach((v, i) => view.setInt32(wa(rect) + i * 4, v, true));
      invoke('ClipCursor', [rect]);
      const replaced = bounds[0] === 0 ? [60, 45] : [69, 54];
      physical(replaced, 'clip replacement immediate');
      query(replaced, 'clip replacement public point');
      clipQuery(next, 'replacement RECT');
      invoke('ClipCursor', [0]);
      query(replaced, 'replacement release preserves point');
      cases++;
    }
  }
  // Full-width signed requests must clamp before the packed host observer.
  for (const [request, expected] of [
    [[-27, 5], [0, 5]], [[5, -27], [5, 0]], [[-27, -5], [0, 0]],
    [[-2147483648, 5], [0, 5]], [[5, -2147483648], [5, 0]],
    [[-65535, 65537], [0, 479]], [[65536, -65535], [639, 0]],
  ]) {
    invoke('SetCursorPos', request); query(expected, 'signed screen request ' + request);
  }
  invoke('ClipCursor', [0]);
  console.log(JSON.stringify({ cases, calls, failures }));
  assert.equal(failures.length, 0, 'ClipCursor immediately confines the existing point without another input');
  console.log('PASS immediate confinement: ' + cases + ' public API cases, signed edges/corners, release, motion, ABI and guards');
}
if (require.main === module) exercise().catch(error => { console.error(error); process.exitCode = 1; });
module.exports = { exercise, extraWat };
