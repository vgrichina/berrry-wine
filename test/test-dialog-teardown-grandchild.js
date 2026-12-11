#!/usr/bin/env node
'use strict';

// Ending a dialog tears its window tree down through $wnd_destroy_tree, and
// every window it removes has to leave the renderer too. A wizard page is a
// grandchild: dialog -> frame control (a WAT-native child the renderer never
// registered) -> page created with CreateDialog (a renderer window). The
// caller's single host_destroy_window on the dialog cannot reach the page
// through the renderer's parent links, so the page used to survive the
// wizard. Unreal Tournament's last setup-wizard page then sat over the game
// window and won every hit test, and no click ever reached the game.

const { checkLoadPeEntry } = require('../lib/process-boot');
const assert = require('assert');
const { bootRenderHarness } = require('./render-helper');
const { MiniPe } = require('./helpers/mini-pe');

const extraWat = String.raw`
  (func (export "test_tg_make") (param $parent i32) (param $proc i32) (result i32)
    (local $hwnd i32)
    (local.set $hwnd (global.get $next_hwnd))
    (global.set $next_hwnd (i32.add (global.get $next_hwnd) (i32.const 1)))
    (call $wnd_table_set (local.get $hwnd) (local.get $proc))
    (if (local.get $parent)
      (then (call $wnd_set_parent (local.get $hwnd) (local.get $parent))))
    (local.get $hwnd))
  (func (export "test_tg_alive") (param $hwnd i32) (result i32)
    (i32.ne (call $wnd_table_get (local.get $hwnd)) (i32.const 0)))
  (func (export "test_tg_teardown") (param $dlg i32)
    (call $wnd_destroy_tree (local.get $dlg))
    (call $host_destroy_window (local.get $dlg)))
`;

// Every synthetic window still runs a real guest WNDPROC. The former calc.exe
// setup never installed code at its hardcoded procedure address. MiniPe owns
// the code/data addresses and initializes the normal PE callback machinery,
// without an external game binary or a native-procedure bypass.
function makeGuest() {
  const pe = new MiniPe({ imports: {} });
  const procAddress = pe.data('proc', 4);
  const count = pe.data('count', 4);
  const records = pe.data('records', Buffer.alloc(3 * 32 + 32, 0xa5));
  const overflow = pe.data('overflow', 4);
  pe.dataLabel('proc', 0, 'wndproc');
  pe.label('entry'); pe.ret(); // Loading initializes the guest; entry is not run.
  pe.label('wndproc');
  pe._b(0x55, 0x89, 0xe5); // push ebp; mov ebp, esp
  pe.loadEax('count'); pe.cmpEax(3); pe.jz('overflow');
  // ECX = &records[count], eight DWORDs per callback.
  pe._b(0x89, 0xc1, 0xc1, 0xe1, 5, 0x81, 0xc1); pe._d(records);
  for (const [src, dst] of [[8, 0], [12, 4], [16, 8], [20, 12], [4, 20], [0, 28]]) {
    pe._b(0x8b, 0x45, src, 0x89, 0x41, dst); // mov eax,[ebp+src]; mov [ecx+dst],eax
  }
  pe._b(0x8d, 0x45, 4, 0x89, 0x41, 16); // callback entry ESP
  pe._b(0x89, 0x59, 24); // nonvolatile EBX as seen by guest
  pe.incMem('count'); pe.jmp('done');
  pe.label('overflow'); pe.incMem('overflow');
  pe.label('done'); pe.movEax(0); pe._b(0xc9); pe.ret(16); // leave; stdcall
  return { fixture: pe.build('entry'), procAddress, count, records, overflow };
}

async function run({ prebuiltModule = null } = {}) {
  const { exports: e, renderer, memory } = await bootRenderHarness({
    ...(prebuiltModule ? { prebuiltModule } : { extraWat }), fonts: 'none',
  });
  const { fixture, procAddress, count, records, overflow } = makeGuest();
  new Uint8Array(memory.buffer).set(fixture, e.get_staging());
  assert(checkLoadPeEntry(e.load_pe(fixture.length)), 'fixture PE loads');
  e.set_api_log(0);
  const rd = p => e.guest_read32(p) >>> 0;
  const raw = (p, n) => new Uint8Array(memory.buffer, e.guest_to_wasm(p) >>> 0, n);
  const proc = rd(procAddress);
  assert(proc, 'PE fixup supplies the executable guest procedure');
  const codeBefore = Buffer.from(raw(proc, 128));
  const stackBase = e.guest_alloc(16384) >>> 0;
  assert(stackBase, 'guest callback stack allocated');
  const stack = stackBase + 12288;
  raw(stackBase, 16384).fill(0xa5);
  e.set_esp(stack);
  e.set_eip(0);
  const saved = { eax: 0x12345678, ecx: 0x23456789, edx: 0x3456789a,
    ebx: 0x456789ab, ebp: 0x56789abc, esi: 0x6789abcd, edi: 0x789abcde };
  for (const [r, value] of Object.entries(saved)) e['set_' + r](value);

  const dialog = e.test_tg_make(0, proc) >>> 0;
  const frame = e.test_tg_make(dialog, proc) >>> 0;
  const page = e.test_tg_make(frame, proc) >>> 0;
  // The renderer knows the dialog and the page, not the frame control.
  renderer.createWindow(dialog, 0x90c80000, 0, 0, 400, 300, 'Wizard', 0);
  renderer.createWindow(page, 0x40000000, 10, 10, 300, 200, '', 0);
  renderer.windows[page].parentHwnd = frame;
  renderer.windows[page].isChild = true;
  assert(renderer.windows[dialog] && renderer.windows[page], 'fixture windows registered');
  assert(!renderer.windows[frame], 'frame control is WAT-only');

  e.test_tg_teardown(dialog);

  assert.strictEqual(rd(count), 3, 'all three real guest WM_DESTROY callbacks returned');
  assert.strictEqual(rd(overflow), 0, 'no duplicate or unexpected callbacks');
  const notifications = [0, 1, 2].map(i =>
    Array.from({ length: 8 }, (_, j) => rd(records + i * 32 + j * 4)));
  const returnThunk = notifications[0][5];
  assert(returnThunk, 'callbacks use a real synchronous return thunk');
  assert.deepStrictEqual(notifications, [page, frame, dialog].map(h =>
    [h, 2, 0, 0, stack - 20, returnThunk, saved.ebx, saved.ebp]),
  'depth-first WM_DESTROY arguments, stdcall frame, and preserved nonvolatile registers');
  assert.strictEqual(e.get_esp() >>> 0, stack, 'stdcall callbacks consume their full frames');
  assert.strictEqual(e.get_eip(), 0, 'caller EIP restored');
  assert.strictEqual(e.get_sync_msg_depth(), 0, 'callback invocations unwound');
  for (const [r, value] of Object.entries(saved))
    assert.strictEqual(e['get_' + r]() >>> 0, value, 'caller ' + r + ' restored');
  assert(raw(stackBase, 4096).every(b => b === 0xa5), 'lower stack guard intact');
  assert(raw(stack, 4096).every(b => b === 0xa5), 'caller stack and upper guard intact');
  assert(raw(records + 96, 32).every(b => b === 0xa5), 'notification output guard intact');
  assert.deepStrictEqual(Buffer.from(raw(proc, 128)), codeBefore, 'guest code unchanged');
  e.guest_free(stackBase);

  assert.strictEqual(e.test_tg_alive(dialog), 0, 'dialog left the window table');
  assert.strictEqual(e.test_tg_alive(frame), 0, 'frame left the window table');
  assert.strictEqual(e.test_tg_alive(page), 0, 'page left the window table');
  console.log('PASS  three guest WM_DESTROY callbacks, stdcall ABI/guards, and guest tree removal');
  assert(!renderer.windows[dialog], 'dialog left the renderer');
  assert(!renderer.windows[page],
    'grandchild page left the renderer (it used to stay and swallow input)');

  console.log('PASS  dialog teardown removes renderer grandchildren');
}

module.exports = { extraWat, makeGuest, run };
if (require.main === module) run().catch(err => {
  console.error(err);
  process.exit(1);
});
