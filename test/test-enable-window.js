#!/usr/bin/env node
'use strict';

// Win32 EnableWindow returns whether the target was disabled before the call.
// COMCTL32 uses that result to decide whether its modal property sheet owns the
// corresponding re-enable. DestroyWindow itself must not guess from ownership.

const { checkLoadPeEntry } = require('../lib/process-boot');
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const { bootRenderHarness } = require('./render-helper');

const extraWat = String.raw`
  (func (export "test_capture") (param $h i32)
    (drop (call $capture_replace (local.get $h))))
  (func (export "test_proc") (param $h i32) (param $proc i32)
    (call $wnd_table_set (local.get $h) (local.get $proc)))
  (func (export "test_cancel_default") (param $h i32)
    (local $esp i32)
    (local.set $esp (i32.load offset=16 (global.get $reg_base)))
    (call $handle_DefWindowProcA (local.get $h) (i32.const 0x1f)
      (i32.const 0) (i32.const 0) (i32.const 0) (i32.const 0))
    (i32.store offset=16 (global.get $reg_base) (local.get $esp)))
  (func (export "test_clear_damage") (param $h i32)
    (call $update_clear_hwnd (local.get $h))
    (call $paint_flag_clear_hwnd (local.get $h)))
  (func (export "test_damage") (param $h i32) (result i32)
    (call $update_get_rect (local.get $h) (i32.const 0)))
  (func (export "test_button_class") (param $h i32)
    (call $ctrl_table_set (call $wnd_table_find (local.get $h)) (i32.const 1) (i32.const 1)))
  (func (export "test_create_dialog") (param $owner i32) (result i32)
    (local $hwnd i32)
    (local.set $hwnd (global.get $next_hwnd))
    (global.set $next_hwnd (i32.add (local.get $hwnd) (i32.const 1)))
    (call $wnd_table_set (local.get $hwnd) (global.get $WNDPROC_DIALOG))
    (call $wnd_set_owner (local.get $hwnd) (local.get $owner))
    (drop (call $wnd_set_style (local.get $hwnd) (i32.const 0x90000000)))
    (local.get $hwnd))

  (func (export "test_call_EnableWindow") (param $hwnd i32) (param $enable i32) (result i32)
    (local $saved_esp i32)
    (local.set $saved_esp (i32.load offset=16 (global.get $reg_base)))
    (call $handle_EnableWindow
      (local.get $hwnd) (local.get $enable)
      (i32.const 0) (i32.const 0) (i32.const 0) (i32.const 0))
    (i32.store offset=16 (global.get $reg_base) (local.get $saved_esp))
    (i32.load offset=0 (global.get $reg_base)))

  (func (export "test_call_DestroyWindow") (param $hwnd i32) (result i32)
    (local $saved_esp i32)
    (local.set $saved_esp (i32.load offset=16 (global.get $reg_base)))
    (call $handle_DestroyWindow
      (local.get $hwnd) (i32.const 0)
      (i32.const 0) (i32.const 0) (i32.const 0) (i32.const 0))
    (i32.store offset=16 (global.get $reg_base) (local.get $saved_esp))
    (i32.load offset=0 (global.get $reg_base)))
`;

(async () => {
  const { exports: e, memory } = await bootRenderHarness({ extraWat, fonts: 'none' });
  const owner = e.test_create_dialog(0) >>> 0;

  assert.strictEqual(e.test_call_EnableWindow(owner, 0), 0,
    'disabling an enabled window reports that it was not previously disabled');
  assert(e.wnd_get_style_export(owner) & 0x08000000,
    'disabling sets WS_DISABLED');
  assert.strictEqual(e.test_call_EnableWindow(owner, 0), 1,
    'disabling an already-disabled window reports its previous disabled state');
  assert.strictEqual(e.test_call_EnableWindow(owner, 1), 1,
    'enabling a disabled window reports its previous disabled state');
  assert.strictEqual(e.wnd_get_style_export(owner) & 0x08000000, 0,
    'enabling clears WS_DISABLED');
  assert.strictEqual(e.test_call_EnableWindow(owner, 1), 0,
    'enabling an already-enabled window reports that it was not disabled');

  e.test_clear_damage(owner);
  e.test_call_EnableWindow(owner, 0);
  e.test_call_EnableWindow(owner, 1);
  assert.strictEqual(e.test_damage(owner), 0,
    'EnableWindow does not invent client damage for a window that does not request repaint');
  const button = e.test_create_dialog(0) >>> 0;
  e.test_button_class(button);
  e.test_clear_damage(button);
  e.control_wndproc_dispatch(button, 0x0a, 0, 0);
  assert.strictEqual(e.test_damage(button), 1,
    'native button WM_ENABLE owns disabled-appearance repaint');

  e.test_call_EnableWindow(owner, 0);
  const modeless = e.test_create_dialog(owner) >>> 0;
  assert.strictEqual(e.test_call_DestroyWindow(modeless), 1,
    'owned modeless dialog is destroyed');
  assert(e.wnd_get_style_export(owner) & 0x08000000,
    'destroying an owned dialog does not override an application-disabled owner');

  // Record real synchronous guest callbacks, including repeated disables.
  const fixture = fs.readFileSync(path.join(__dirname, 'binaries', 'calc.exe'));
  new Uint8Array(memory.buffer).set(fixture, e.get_staging());
  assert(checkLoadPeEntry(e.load_pe(fixture.length)));
  e.init_dx_com_thunks();
  const wa = p => (p - e.get_image_base() + e.get_guest_base()) >>> 0;
  const log = e.guest_alloc(256) >>> 0, proc = e.guest_alloc(128) >>> 0;
  const u32 = v => [v, v >>> 8, v >>> 16, v >>> 24].map(b => b & 255);
  // mov ecx,[count]; mov eax,[esp+8]; mov [log+4+ecx*4],eax;
  // inc ecx; mov [count],ecx; xor eax,eax; ret 16
  new Uint8Array(memory.buffer).set(Uint8Array.from([
    0x8b, 0x0d, ...u32(log), 0x8b, 0x44, 0x24, 8,
    0x89, 0x04, 0x8d, ...u32(log + 4), 0x41,
    0x89, 0x0d, ...u32(log), 0x31, 0xc0, 0xc2, 16, 0,
  ]), wa(proc));
  const target = e.test_create_dialog(0) >>> 0;
  e.test_proc(target, proc);
  const view = new DataView(memory.buffer);
  const messages = () => Array.from({length: view.getUint32(wa(log), true)},
    (_, i) => view.getUint32(wa(log + 4 + i * 4), true));
  e.test_call_EnableWindow(target, 0);
  assert.deepStrictEqual(messages(), [0x1f, 0x0a], 'cancel precedes disable notification');
  e.test_call_EnableWindow(target, 0);
  assert.deepStrictEqual(messages(), [0x1f, 0x0a, 0x1f], 'repeated disable still cancels modes');
  e.test_call_EnableWindow(target, 1);
  assert.deepStrictEqual(messages(), [0x1f, 0x0a, 0x1f, 0x0a], 'enable does not cancel modes');

  e.test_capture(target);
  e.test_cancel_default(owner);
  assert.strictEqual(e.get_authoritative_capture_hwnd() >>> 0, target,
    'default cancel on another window preserves capture');
  e.test_cancel_default(target);
  assert.strictEqual(e.get_authoritative_capture_hwnd(), 0,
    'default cancel releases target capture synchronously');
  assert.strictEqual(messages().at(-1), 0x215, 'release notifies the old capture owner');

  console.log('PASS  EnableWindow reports prior disabled state without owner heuristics');
})().catch(error => {
  console.error(error && error.stack || error);
  process.exit(1);
});
