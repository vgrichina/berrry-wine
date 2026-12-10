#!/usr/bin/env node
'use strict';

// A secondary top-level cannot use main_hwnd's single pending WM_SIZE slot.
// USER sizes it on its first ShowWindow, synchronously: Wine's show_window
// clears WIN_NEED_SIZE and SENDS WM_SIZE then WM_MOVE before ShowWindow
// returns. Unreal SE's GlideDrv viewport depends on that: OpenWindow shows
// the viewport, grSstWinOpen marks it fullscreen and the engine paints, all
// before the message pump runs. A posted WM_SIZE arrived after WinDrv had
// stopped allocating its DIB on it, and Lock asserted ScreenPointer.
// A child keeps the queued notification (its creation already sized it).

const { checkLoadPeEntry } = require('../lib/process-boot');
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const { bootRenderHarness } = require('./render-helper');

const ROOT = path.join(__dirname, '..');
const packedSize = (514 | (386 << 16)) >>> 0;
const extraWat = String.raw`
  (func (export "test_create_windows") (param $wndproc i32) (result i64)
    (local $main i32) (local $secondary i32)
    (local.set $main (global.get $next_hwnd))
    (global.set $next_hwnd (i32.add (global.get $next_hwnd) (i32.const 1)))
    (call $wnd_table_set (local.get $main) (global.get $WNDPROC_BUILTIN))
    (drop (call $wnd_set_style (local.get $main) (i32.const 0x10000000)))
    (global.set $main_hwnd (local.get $main))
    (global.set $show_window_activated (i32.const 1))
    (global.set $active_hwnd (local.get $main))

    (local.set $secondary (global.get $next_hwnd))
    (global.set $next_hwnd (i32.add (global.get $next_hwnd) (i32.const 1)))
    (call $wnd_table_set (local.get $secondary) (local.get $wndproc))
    ;; WS_OVERLAPPEDWINDOW-style top-level, hidden (Unreal's 0x00CB0000).
    (drop (call $wnd_set_style (local.get $secondary) (i32.const 0x00CB0000)))
    (i64.or (i64.extend_i32_u (local.get $main))
      (i64.shl (i64.extend_i32_u (local.get $secondary)) (i64.const 32))))

  (func (export "test_create_child") (param $parent i32) (result i32)
    (local $child i32)
    (local.set $child (global.get $next_hwnd))
    (global.set $next_hwnd (i32.add (global.get $next_hwnd) (i32.const 1)))
    (call $wnd_table_set (local.get $child) (global.get $WNDPROC_BUILTIN))
    (call $wnd_set_parent (local.get $child) (local.get $parent))
    (drop (call $wnd_set_style (local.get $child) (i32.const 0x40000000)))
    (local.get $child))

  ;; Model the imported ShowWindow frame's return slot: zero is the nested
  ;; test run's stop sentinel.
  (func (export "test_show_window") (param $hwnd i32) (param $cmd i32)
    (call $gs32 (i32.load offset=16 (global.get $reg_base)) (i32.const 0))
    (call $handle_ShowWindow
      (local.get $hwnd) (local.get $cmd)
      (i32.const 0) (i32.const 0) (i32.const 0) (i32.const 0)))

  (func (export "test_main_hwnd") (result i32) (global.get $main_hwnd))
`;

const u32 = value => [value, value >>> 8, value >>> 16, value >>> 24].map(v => v & 0xff);

(async () => {
  let testMemory;
  let mainHwnd = 0;
  let secondaryHwnd = 0;
  const harness = await bootRenderHarness({
    extraWat,
    fonts: 'none',
    extraHostOverrides: {
      show_window: () => packedSize,
      get_window_rect: (hwnd, ptr) => {
        const view = new DataView(testMemory.buffer);
        const rect = (hwnd >>> 0) === secondaryHwnd ? [20, 30, 538, 459]
          : (hwnd >>> 0) === mainHwnd ? [0, 0, 640, 480] : [0, 0, 0, 0];
        rect.forEach((value, index) => view.setInt32(ptr + index * 4, value, true));
      },
    },
  });
  const { exports: e, memory } = harness;
  testMemory = memory;
  const fixture = fs.readFileSync(path.join(ROOT, 'test', 'binaries', 'calc.exe'));
  new Uint8Array(memory.buffer).set(fixture, e.get_staging());
  assert(checkLoadPeEntry(e.load_pe(fixture.length)), 'fixture PE initializes x86 callback support');

  const imageBase = e.get_image_base() >>> 0;
  const guestBase = e.get_guest_base() >>> 0;
  const toWasm = guest => (guest - imageBase + guestBase) >>> 0;
  const bytes = new Uint8Array(memory.buffer);
  const view = new DataView(memory.buffer);
  const count = e.guest_alloc(4) >>> 0;
  const messages = e.guest_alloc(256) >>> 0;
  const lparams = e.guest_alloc(256) >>> 0;
  const proc = e.guest_alloc(64) >>> 0;

  // WNDPROC: messages[count] = msg; lparams[count] = lParam; count++; return 0.
  bytes.set(Uint8Array.from([
    0x8b, 0x0d, ...u32(count),
    0x8b, 0x44, 0x24, 0x08,
    0x89, 0x04, 0x8d, ...u32(messages),
    0x8b, 0x44, 0x24, 0x10,
    0x89, 0x04, 0x8d, ...u32(lparams),
    0x41,
    0x89, 0x0d, ...u32(count),
    0x31, 0xc0,
    0xc2, 0x10, 0x00,
  ]), toWasm(proc));
  const records = () => Array.from({ length: view.getUint32(toWasm(count), true) }, (_, i) => [
    view.getUint32(toWasm(messages + i * 4), true),
    view.getUint32(toWasm(lparams + i * 4), true),
  ]);
  const queued = () => Array.from({ length: e.post_queue_depth() }, (_, i) =>
    [0, 1].map(field => e.post_queue_peek(i, field) >>> 0));

  const pair = BigInt.asUintN(64, e.test_create_windows(proc));
  mainHwnd = Number(pair & 0xffffffffn) >>> 0;
  secondaryHwnd = Number(pair >> 32n) >>> 0;
  assert.notStrictEqual(secondaryHwnd, mainHwnd);

  e.set_post_queue_count(0);
  const initialEsp = e.get_esp() >>> 0;
  e.test_show_window(secondaryHwnd, 5);
  e.run(1000000);
  assert.strictEqual(e.get_eip(), 0, 'ShowWindow resumes its original caller');
  assert.strictEqual(e.get_esp() >>> 0, initialEsp + 12, 'ShowWindow keeps stdcall cleanup');
  assert.strictEqual(e.test_main_hwnd() >>> 0, mainHwnd, 'a visible main window stays main');

  const seen = records();
  const msgs = seen.map(([msg]) => msg);
  assert.strictEqual(msgs[0], 0x18, `WM_SHOWWINDOW comes first: ${JSON.stringify(seen)}`);
  const sizeAt = msgs.indexOf(0x05);
  assert(sizeAt > 0, `first show SENDS WM_SIZE before ShowWindow returns: ${JSON.stringify(seen)}`);
  assert.strictEqual(seen[sizeAt][1], packedSize, 'WM_SIZE carries the client size');
  assert.deepStrictEqual(seen[sizeAt + 1], [0x03, (20 | (30 << 16)) >>> 0],
    'WM_MOVE follows WM_SIZE with the window position');
  assert.strictEqual(msgs.filter(msg => msg === 0x05).length, 1, 'exactly one WM_SIZE');
  assert(!queued().some(([hwnd, msg]) => hwnd === secondaryHwnd && msg === 0x05),
    `no second, queued WM_SIZE: ${JSON.stringify(queued())}`);

  view.setUint32(toWasm(count), 0, true);
  e.set_post_queue_count(0);
  e.test_show_window(secondaryHwnd, 5);
  e.run(1000000);
  assert(!records().some(([msg]) => msg === 0x05 || msg === 0x18),
    'showing an already-visible top-level sends neither WM_SIZE nor WM_SHOWWINDOW');
  assert.strictEqual(e.post_queue_depth(), 0, 'and queues nothing');

  const child = e.test_create_child(mainHwnd) >>> 0;
  e.set_post_queue_count(0);
  e.test_show_window(child, 5);
  e.run(1000000);
  assert.deepStrictEqual(queued().filter(([hwnd, msg]) => hwnd === child && msg === 0x05),
    [[child, 0x05]], 'a child keeps the queued first-show WM_SIZE');

  console.log('PASS ShowWindow sends a hidden secondary top-level WM_SIZE + WM_MOVE on first show');
})().catch(error => {
  console.error(error && error.stack || error);
  process.exit(1);
});
