'use strict';
const assert = require('node:assert/strict');
const { bootRenderHarness } = require('./render-helper');
const { compileSrcWasm } = require('./compile-src');
const extraWat = `
  (func (export "boot_drive_init")
    (global.set $is_win16 (i32.const 1))
    (global.set $code16 (i32.const 1))
    (global.set $WIN16_THUNK_SEL (i32.const 31))
    (call $win16_seg_set (i32.const 1) (i32.const 0x100000) (i32.const 65536) (i32.const 0) (i32.const 1))
    (call $win16_seg_set (i32.const 2) (i32.const 0x110000) (i32.const 65536) (i32.const 1) (i32.const 2))
    (call $win16_seg_set (i32.const 3) (i32.const 0x120000) (i32.const 65536) (i32.const 0) (i32.const 3))
    (call $win16_set_sreg (i32.const 1) (i32.const 15))
    (call $win16_set_sreg (i32.const 2) (i32.const 23))
    (call $win16_set_sreg (i32.const 3) (i32.const 23)))
  (func (export "boot_drive_thunk") (result i32)
    (call $win16_thunk_for (i32.const 1) (i32.const 102) (i32.const 0)))
  (func (export "boot_drive_seed") (param $ax i32) (param $flags i32)
    (local $i i32)
    (loop $regs
      (i32.store (i32.add (global.get $reg_base) (i32.mul (local.get $i) (i32.const 4)))
        (i32.add (i32.const 0xa5a50000) (local.get $i)))
      (local.set $i (i32.add (local.get $i) (i32.const 1)))
      (br_if $regs (i32.lt_u (local.get $i) (i32.const 8))))
    (i32.store (global.get $reg_base) (local.get $ax))
    (call $load_eflags (local.get $flags)))
  (func (export "boot_drive_reg") (param $i i32) (result i32)
    (i32.load (i32.add (global.get $reg_base) (i32.mul (local.get $i) (i32.const 4)))))
`;
(async () => {
  const bytes = compileSrcWasm((f, s) => f === '13-exports.wat' ? s + extraWat : s);
  const { exports: e, memory } = await bootRenderHarness({ fonts: 'none', prebuiltModule: await WebAssembly.compile(bytes) });
  const write = (address, bytes) => new Uint8Array(memory.buffer).set(bytes, e.guest_to_wasm(address));
  e.boot_drive_init(); const t = e.boot_drive_thunk();
  let slot = 0;
  for (const far of [false, true]) for (const cf of [0, 1]) {
    const off = 0x100 + slot++ * 32, call = far ? [0x9a, t & 255, t >>> 8, 31, 0] : [0xcd, 0x21];
    write(0x100000 + off, [...call, 0xc7, 0x06, 0, 9, 0x34, 0x12, 0xeb, 0xfe]);
    write(0x110900, [0, 0]);
    e.boot_drive_seed(0xbeef3305, 0x202 | cf);
    e.set_esp(0x110800); e.set_eip(0x100000 + off); e.run(100);
    assert.equal(e.get_eip(), 0x100000 + off + call.length + 6, 'returned to x86 continuation');
    assert.equal(e.get_esp(), 0x110800, 'INT and FAR stack balanced');
    assert.equal(e.get_eax() >>> 0, 0xbeef3305, 'AX and high word preserved');
    assert.equal(e.get_edx() >>> 0, 0xa5a50003, 'only DL replaced with one-based C:');
    for (const i of [1, 3, 5, 6, 7]) assert.equal(e.boot_drive_reg(i) >>> 0, (0xa5a50000 + i) >>> 0);
    assert.equal(e.get_eflags() & 1, cf, 'carry preserved');
    assert.equal(new DataView(memory.buffer).getUint16(e.guest_to_wasm(0x110900), true), 0x1234);
  }
  e.boot_drive_seed(0x33ff, 0x202); e.set_esp(0x110800);
  assert.throws(() => e.win16_dispatch(t, 0x100900), WebAssembly.RuntimeError, 'unimplemented subfunction remains fail-fast');
  console.log('PASS DOS 3305 boot drive through x86 INT21 and KERNEL.102 FAR; register/CF/stack preservation, unknown subfunction trap');
})().catch(error => { console.error(error); process.exitCode = 1; });
