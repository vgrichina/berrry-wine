'use strict';
const assert = require('node:assert/strict');
const { bootRenderHarness } = require('./render-helper');
const { compileSrcWasm } = require('./compile-src');
const extraWat = `  (func (export "keyboard_init")
    (global.set $is_win16 (i32.const 1))
    (global.set $code16 (i32.const 1))
    (global.set $WIN16_THUNK_SEL (i32.const 31))
    (call $win16_seg_set (i32.const 1) (i32.const 0x100000) (i32.const 65536) (i32.const 0) (i32.const 1))
    (call $win16_seg_set (i32.const 2) (i32.const 0x110000) (i32.const 65536) (i32.const 1) (i32.const 2))
    (call $win16_seg_set (i32.const 3) (i32.const 0x120000) (i32.const 65536) (i32.const 0) (i32.const 3))
    (call $win16_set_sreg (i32.const 1) (i32.const 15))
    (call $win16_set_sreg (i32.const 2) (i32.const 23))
    (call $win16_set_sreg (i32.const 3) (i32.const 23)))
  (func (export "keyboard_thunk") (param $ord i32) (result i32)
    (call $win16_thunk_for (i32.const 4) (local.get $ord) (i32.const 0)))
`;
const word = n => [n & 255, n >>> 8 & 255];
(async () => {
  const bytes = compileSrcWasm((f, s) => f === '13-exports.wat' ? s + extraWat : s);
  const { exports: e, memory } = await bootRenderHarness({ fonts: 'none', prebuiltModule: await WebAssembly.compile(bytes) });
  e.keyboard_init(); const thunk = e.keyboard_thunk(130);
  const write = (address, bytes) => new Uint8Array(memory.buffer).set(bytes, e.guest_to_wasm(address));
  let slot = 0;
  for (const [kind, expected] of [[0, 4], [1, 0], [2, 12], [3, 0], [0xffff, 0], [0x8000, 0], [0x100, 0]]) {
    const off = 0x100 + slot++ * 32;
    write(0x100000 + off, [0x68, ...word(kind), 0x9a, ...word(thunk), 31, 0, 0xa3, 0, 9, 0xeb, 0xfe]);
    write(0x110900, [0xff, 0xff]);
    e.set_esp(0x110800); e.set_eax(0xdeadbeef); e.set_eip(0x100000 + off); e.run(100);
    assert.equal(e.get_eip(), 0x100000 + off + 11, 'x86 continuation after real ordinal call');
    assert.equal(e.get_esp(), 0x110800, 'one signed WORD plus FAR return popped');
    assert.equal(new DataView(memory.buffer).getUint16(e.guest_to_wasm(0x110900), true), expected, 'keyboard selector ' + kind);
  }
  e.set_esp(0x110800);
  assert.throws(() => e.win16_dispatch(e.keyboard_thunk(0x7fff), 0x100900), WebAssembly.RuntimeError);
  console.log('PASS Win16 KEYBOARD.130 type/subtype/function keys, invalid signed WORD selectors, x86 FAR continuation/stack, unknown fail-fast');
})().catch(error => { console.error(error); process.exitCode = 1; });
