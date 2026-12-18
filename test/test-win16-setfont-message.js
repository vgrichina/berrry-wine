'use strict';
const assert = require('node:assert/strict');
const { bootRenderHarness } = require('./render-helper');
const { compileSrcWasm } = require('./compile-src');

// The queue holds native handles; GetMessage/PeekMessage and the modal pump
// deliver narrow handles, which DefWindowProc/SendMessage widen again. Small
// native font IDs can overlap the narrow map without naming an allocated slot.
const extraWat = `
  (func (export "sf_narrow") (param i32) (result i32)
    (call $win16_h16 (local.get 0)))
  (func (export "sf_out") (param i32 i32) (result i32)
    (call $win16_msg_wparam16 (local.get 0) (local.get 1)))
  (func (export "sf_back") (param i32 i32) (result i32)
    (call $win16_msg_wparam32 (local.get 0) (local.get 1)))
`;
(async () => {
  const bytes = compileSrcWasm((f, s) => f === '13-exports.wat' ? s + extraWat : s);
  const { exports: e } = await bootRenderHarness({ fonts: 'none',
    prebuiltModule: await WebAssembly.compile(bytes) });
  for (const native of [0x1a6, 0x12345678, 0x8000000d | 0, 0]) {
    const narrow = e.sf_narrow(native);
    for (let n = 0; n < 100; n++) {
      assert.equal(e.sf_out(0x30, native), narrow, 'WM_SETFONT delivers the existing narrow HFONT');
      assert.equal(e.sf_back(0x30, e.sf_out(0x30, native)), native,
        'DefWindowProc receives the exact original native HFONT');
    }
  }
  assert.equal(e.sf_out(0x100, 0x1a6), 0x1a6, 'ordinary numeric wParam is unchanged');
  assert.equal(e.sf_back(0x100, 0x1a6), 0x1a6, 'ordinary numeric wParam returns unchanged');
  console.log('PASS queued Win16 WM_SETFONT handle identity, repeated delivery, stock/null and numeric messages');
})().catch(error => { console.error(error); process.exitCode = 1; });
