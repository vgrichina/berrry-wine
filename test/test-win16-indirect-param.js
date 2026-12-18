'use strict';
const assert = require('node:assert/strict');
const { bootRenderHarness } = require('./render-helper');
const { compileSrcWasm } = require('./compile-src');

// Exercise the actual ordinal import and x86 Pascal FAR continuation. A
// nonzero, full-width init parameter distinguishes it from resource queries
// and the non-Param dialog entry points. No original-game assets are needed.
const extraWat = `
  (func (export "ip_init")
    (global.set $is_win16 (i32.const 1))
    (global.set $code16 (i32.const 1))
    (global.set $WIN16_THUNK_SEL (i32.const 31))
    (call $win16_seg_set (i32.const 1) (i32.const 0x100000) (i32.const 65536) (i32.const 0) (i32.const 1))
    (call $win16_seg_set (i32.const 2) (i32.const 0x110000) (i32.const 65536) (i32.const 1) (i32.const 2))
    (call $win16_seg_set (i32.const 3) (i32.const 0x120000) (i32.const 65536) (i32.const 0) (i32.const 3))
    (call $win16_next_seg_set (i32.const 4))
    (call $win16_set_sreg (i32.const 1) (i32.const 15))
    (call $win16_set_sreg (i32.const 2) (i32.const 23))
    (call $win16_set_sreg (i32.const 3) (i32.const 23)))
  (func (export "ip_thunk") (param $ord i32) (result i32)
    (call $win16_thunk_for (i32.const 2) (local.get $ord) (i32.const 0)))
  (func (export "ip_template") (result i32)
    (local $sel i32) (local $p i32)
    (local.set $sel (call $win16_global_alloc (i32.const 32)))
    (local.set $p (call $win16_far_to_guest (local.get $sel) (i32.const 0)))
    (call $zero_memory (call $g2w (local.get $p)) (i32.const 32))
    (call $gs32 (local.get $p) (i32.const 0x80000000))
    (call $gs16 (i32.add (local.get $p) (i32.const 9)) (i32.const 80))
    (call $gs16 (i32.add (local.get $p) (i32.const 11)) (i32.const 40))
    (local.get $sel))
`;
const word = n => [n & 255, n >>> 8 & 255];
(async () => {
  const bytes = compileSrcWasm((f, s) => f === '13-exports.wat' ? s + extraWat : s);
  const { exports: e, memory } = await bootRenderHarness({
    fonts: 'none', prebuiltModule: await WebAssembly.compile(bytes) });
  e.ip_init();
  const write = (address, bytes) => new Uint8Array(memory.buffer).set(bytes, e.guest_to_wasm(address));
  const get = offset => new DataView(memory.buffer).getUint16(e.guest_to_wasm(0x110000 + offset), true);
  const end = e.ip_thunk(88), template = e.ip_template();
  for (const [i, ordinal, valid] of [[0, 240, true], [1, 240, false], [2, 242, true], [3, 242, false]]) {
    const proc = 0x2000 + i * 0x100, off = 0x100 + i * 0x100;
    // DLGPROC(HWND, UINT, WPARAM, LPARAM): after PUSH BP, lParam is at BP+6.
    // End the modal dialog during WM_INITDIALOG; modeless returns its HWND.
    const finish = ordinal === 240 ? [0xff, 0x76, 0x0e, 0x68, 0x34, 0x12,
      0x9a, ...word(end), 31, 0] : [];
    write(0x100000 + proc, [0x55, 0x8b, 0xec,
      0x81, 0x7e, 0x0c, 0x10, 0x01, 0x75, 16 + finish.length,
      0x8b, 0x46, 0x06, 0xa3, 0x10, 0x09,
      0x8b, 0x46, 0x08, 0xa3, 0x12, 0x09,
      0xff, 0x06, 0x14, 0x09, ...finish,
      0x5d, 0xb8, 1, 0, 0x31, 0xd2, 0xca, 10, 0]);
    write(0x110900, Array(24).fill(0));
    // HINSTANCE, HGLOBAL (modal) / far template pointer (modeless), HWND,
    // FARPROC, LPARAM, then caller saves AX and its continuation marker.
    const tpl = valid ? template : 0;
    const args = [0x68, 0, 0, 0x68, ...word(tpl),
      ...(ordinal === 242 ? [0x68, 0, 0] : []),
      0x68, 0, 0, 0x68, 15, 0, 0x68, ...word(proc),
      0x68, 0xcd, 0xab, 0x68, 0x78, 0x56];
    const code = [...args, 0x9a, ...word(e.ip_thunk(ordinal)), 31, 0,
      0xa3, 0, 9, 0xc7, 0x06, 2, 9, 0xef, 0xbe, 0xeb, 0xfe];
    write(0x100000 + off, code);
    write(0x110800, [0x5a, 0xa5]);
    e.set_esp(0x110800); e.set_eip(0x100000 + off);
    for (let n = 0; n < 100 && get(0x902) !== 0xbeef; n++) e.run(100);
    assert.equal(get(0x902), 0xbeef, `${ordinal}: returns to FAR caller`);
    assert.equal(e.get_esp(), 0x110800, `${ordinal}: complete Pascal frame popped`);
    assert.equal(get(0x800), 0xa55a, 'caller stack canary preserved');
    assert.equal(get(0x914), valid ? 1 : 0, 'only a valid template invokes WM_INITDIALOG once');
    if (valid) {
      assert.deepEqual([get(0x910), get(0x912)], [0x5678, 0xabcd], 'full LPARAM preserved');
      if (ordinal === 240) assert.equal(get(0x900), 0x1234, 'actual EndDialog result returned');
      else assert.notEqual(get(0x900), 0, 'modeless HWND returned');
    } else assert.equal(get(0x900), 0xffff, 'invalid template returns failure');
  }
  console.log('PASS Win16 USER.240/.242 indirect Param dialog imports, LPARAM, WM_INITDIALOG, EndDialog, failure and Pascal stack');
})().catch(error => { console.error(error); process.exitCode = 1; });
