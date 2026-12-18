'use strict';
const assert = require('node:assert/strict');
const { bootRenderHarness } = require('./render-helper');
const { compileSrcWasm } = require('./compile-src');

// Real x86 Pascal FAR import calls, including a continuation that saves AX.
// Occupancy is seeded at the canonical table seam to cover exact saturation
// without creating thousands of renderer windows. No guest/run assets required.
const extraWat = `
  (func (export "fsr_init")
    (global.set $is_win16 (i32.const 1))
    (global.set $code16 (i32.const 1))
    (global.set $WIN16_THUNK_SEL (i32.const 31))
    (call $win16_seg_set (i32.const 1) (i32.const 0x100000) (i32.const 65536) (i32.const 0) (i32.const 1))
    (call $win16_seg_set (i32.const 2) (i32.const 0x110000) (i32.const 65536) (i32.const 1) (i32.const 2))
    (call $win16_seg_set (i32.const 3) (i32.const 0x120000) (i32.const 65536) (i32.const 0) (i32.const 3))
    (call $win16_set_sreg (i32.const 1) (i32.const 15))
    (call $win16_set_sreg (i32.const 2) (i32.const 23))
    (call $win16_set_sreg (i32.const 3) (i32.const 23)))
  (func (export "fsr_thunk") (param $ord i32) (result i32)
    (call $win16_thunk_for (i32.const 2) (local.get $ord) (i32.const 0)))
  (func (export "fsr_seed") (param $gdi i32) (param $user i32)
    (local $i i32)
    (loop $g
      (i32.store (i32.add (global.get $GDI_OBJECT_TABLE)
        (i32.mul (local.get $i) (global.get $GDI_OBJECT_STRIDE)))
        (i32.lt_u (local.get $i) (local.get $gdi)))
      (local.set $i (i32.add (local.get $i) (i32.const 1)))
      (br_if $g (i32.lt_u (local.get $i) (global.get $GDI_OBJECT_COUNT))))
    (local.set $i (i32.const 0))
    (loop $u
      (i32.store (call $wnd_record_addr (local.get $i))
        (select (i32.add (i32.const 0x10001) (local.get $i)) (i32.const 0)
          (i32.lt_u (local.get $i) (local.get $user))))
      (local.set $i (i32.add (local.get $i) (i32.const 1)))
      (br_if $u (i32.lt_u (local.get $i) (global.get $MAX_WINDOWS)))))
  (func (export "fsr_gdi_count") (result i32) (global.get $GDI_OBJECT_COUNT))
  (func (export "fsr_user_count") (result i32) (global.get $MAX_WINDOWS))
`;
const word = n => [n & 255, n >>> 8 & 255];
(async () => {
  const bytes = compileSrcWasm((f, s) => f === '13-exports.wat' ? s + extraWat : s);
  const { exports: e, memory } = await bootRenderHarness({
    fonts: 'none', prebuiltModule: await WebAssembly.compile(bytes) });
  e.fsr_init();
  const thunk = e.fsr_thunk(240), g = e.fsr_gdi_count(), u = e.fsr_user_count();
  const write = (address, bytes) => new Uint8Array(memory.buffer).set(bytes, e.guest_to_wasm(address));
  let slot = 0;
  const query = kind => {
    // Distinct code sites avoid changing previously compiled guest code.
    const off = 0x100 + slot++ * 32;
    write(0x100000 + off, [0x68, ...word(kind), 0x9a, ...word(thunk), 31, 0,
      0xa3, 0, 9, 0xeb, 0xfe]);
    write(0x110900, [0xff, 0xff]);
    e.set_esp(0x110800); e.set_eax(0xdeadbeef); e.set_eip(0x100000 + off);
    e.run(100);
    assert.equal(e.get_eip(), 0x100000 + off + 11, 'executes continuation after FAR call');
    assert.equal(e.get_esp(), 0x110800, 'callee pops one WORD plus FAR return');
    return new DataView(memory.buffer).getUint16(e.guest_to_wasm(0x110900), true);
  };
  for (const [usedG, usedU] of [[0, 0], [Math.floor(g / 4), Math.floor(u / 2)],
    [Math.floor(g * 3 / 4), Math.floor(u / 4)], [g, 0], [0, u], [g, u], [0, 0]]) {
    e.fsr_seed(usedG, usedU);
    const gp = Math.floor((g - usedG) * 100 / g), up = Math.floor((u - usedU) * 100 / u);
    assert.equal(query(1), gp, 'GFSR_GDIRESOURCES tracks object capacity');
    assert.equal(query(2), up, 'GFSR_USERRESOURCES tracks window capacity');
    assert.equal(query(0), Math.min(gp, up), 'SYSTEM is minimum, including exhaustion and recovery');
  }
  e.fsr_seed(0, 0);
  e.set_esp(0x110800);
  // Unrelated unsupported ordinals retain the dispatch trap.
  assert.throws(() => e.win16_dispatch(e.fsr_thunk(0x7fff), 0x100900), WebAssembly.RuntimeError);
  console.log('PASS Win16 USER.240 x86 FAR/Pascal ABI, independent resource pressure, exhaustion/recovery, unknown fail-fast');
})().catch(error => { console.error(error); process.exitCode = 1; });
