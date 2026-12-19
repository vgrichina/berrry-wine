'use strict';
const assert = require('node:assert/strict');
const { bootRenderHarness } = require('./render-helper');
const { compileSrcWasm } = require('./compile-src');
const extraWat = `
  (func (export "mf_init")
    (global.set $is_win16 (i32.const 1))
    (global.set $code16 (i32.const 1))
    (global.set $WIN16_THUNK_SEL (i32.const 31))
    (call $win16_seg_set (i32.const 1) (i32.const 0x100000) (i32.const 65536) (i32.const 0) (i32.const 1))
    (call $win16_seg_set (i32.const 2) (i32.const 0x110000) (i32.const 65536) (i32.const 1) (i32.const 2))
    (call $win16_seg_set (i32.const 3) (i32.const 0x120000) (i32.const 65536) (i32.const 0) (i32.const 3))
    ;; Match loader ownership: slots 1..3 above are live, not free scratch.
    (call $win16_next_seg_set (i32.const 4))
    (call $win16_set_sreg (i32.const 1) (i32.const 15))
    (call $win16_set_sreg (i32.const 2) (i32.const 23))
    (call $win16_set_sreg (i32.const 3) (i32.const 23)))
  (func (export "mf_thunk") (param $ord i32) (result i32)
    (call $win16_thunk_for (i32.const 3) (local.get $ord) (i32.const 0)))
  (func (export "mf_raw") (param $h i32) (result i32)
    (i32.load (i32.add (call $win16_handle_table) (i32.shl (i32.sub (local.get $h) (global.get $WIN16_HANDLE_BASE)) (i32.const 2)))))
  (func (export "mf_bitmap") (param $h i32) (result i32)
    (local $meta i32)
    (local.set $meta (call $gdi_dc_meta_entry (local.get $h) (i32.const 0)))
    (if (result i32) (local.get $meta) (then (i32.load offset=44 (local.get $meta))) (else (i32.const 0))))
`;
const word = n => [n & 255, n >>> 8 & 255];
(async () => {
  const bytes = compileSrcWasm((f, s) => f === '13-exports.wat' ? s + extraWat : s);
  const { exports: e, memory } = await bootRenderHarness({ fonts: 'none', prebuiltModule: await WebAssembly.compile(bytes) });
  e.mf_init();
  let slot = 0;
  const call = (ord, args) => {
    const off = 0x100 + slot++ * 64;
    const code = [...args.flatMap(n => [0x68, ...word(n)]), 0x9a, ...word(e.mf_thunk(ord)), 31, 0, 0xa3, 0, 9, 0x89, 0x16, 2, 9, 0xeb, 0xfe];
    new Uint8Array(memory.buffer).set(code, e.guest_to_wasm(0x100000 + off));
    e.set_esp(0x110800); e.set_eax(0xdeadbeef); e.set_eip(0x100000 + off); e.run(100);
    assert.deepEqual(Buffer.from(memory.buffer, e.guest_to_wasm(0x100000 + off), code.length),
      Buffer.from(code), 'API must preserve the live guest code segment ordinal ' + ord);
    assert.equal(e.get_eip(), 0x100000 + off + code.length - 2, 'guest x86 FAR continuation ordinal ' + ord);
    assert.equal(e.get_esp(), 0x110800, 'Pascal WORD/far-pointer frame ordinal ' + ord);
    const view = new DataView(memory.buffer), p = e.guest_to_wasm(0x110900);
    return { ax: view.getUint16(p, true), dx: view.getUint16(p + 2, true) };
  };
  const ax = (ord, args) => call(ord, args).ax;
  const create = () => ax(125, [0, 0]);
  const dc = create(), second = create();
  assert(dc > 0x100 && dc < 0xffff); assert.notEqual(dc, second);
  const raw = e.mf_raw(dc), stream = e.mf_bitmap(raw);
  assert(stream, 'real owned WMF stream');
  assert.equal(ax(31, [dc, 7, 9, 0, 0x1234]), 1);
  const mf = ax(126, [dc]);
  assert(mf > 0x100 && mf < 0xffff);
  assert.equal(e.mf_bitmap(raw), 0, 'close retires recording DC and owned stream');
  assert.equal(ax(126, [mf]), 0, 'metafile is not a recording DC');
  const target = ax(52, [0]), bitmap = ax(51, [target, 32, 32]);
  assert(target && bitmap);
  const stockBitmap = ax(45, [target, bitmap]);
  assert(stockBitmap, 'memory DC starts with a mapped stock bitmap');
  const peer = ax(52, [target]); assert(peer && peer !== target);
  assert.equal(ax(45, [peer, bitmap]), 0, 'bitmap cannot be selected in two memory DCs');
  assert.equal(ax(69, [bitmap]), 0, 'selected bitmap deletion refuses and keeps its mapping');
  ax(31, [target, 6, 9, 0, 0x5678]);
  assert.equal(ax(123, [target, mf]), 1, 'play into drawable DC');
  const pixel = call(83, [target, 7, 9]);
  assert.equal(pixel.ax, 0x1234, 'recorded pixels actually replay'); assert.equal(pixel.dx, 0);
  assert.equal(call(83, [target, 6, 9]).ax, 0x5678, 'untouched pixels stay intact');
  assert.equal(ax(127, [second]), 0, 'delete refuses a DC');
  const attributes = ax(126, [second]); assert(attributes);
  assert.equal(ax(123, [target, attributes]), 1);
  assert.equal(call(83, [target, 7, 9]).ax, 0x1234, 'empty metafile must not paint white');
  assert.equal(ax(127, [attributes]), 1);
  assert.equal(ax(127, [mf]), 1); assert.equal(ax(127, [mf]), 0, 'double delete fails');
  assert.equal(ax(123, [target, mf]), 0, 'deleted metafile cannot play');
  // Object data is copied when selected, and survives original-object deletion.
  const third = create(), pen = ax(61, [0, 1, 0, 0xff]), brush = ax(66, [0, 0x55]);
  assert(pen && brush);
  assert.equal(ax(45, [third, pen]), 1); assert.equal(ax(45, [third, brush]), 1);
  assert.equal(ax(1, [third, 0, 0x9988]), 1); assert.equal(ax(9, [third, 0, 0x2211]), 1);
  assert.equal(ax(2, [third, 2]), 1);
  assert.equal(ax(27, [third, 10, 10, 20, 20]), 1);
  ax(69, [pen]); ax(69, [brush]);
  const shapes = ax(126, [third]); assert(shapes);
  assert.equal(ax(123, [target, shapes]), 1);
  assert.equal(call(83, [target, 15, 15]).ax, 0x55, 'copied solid brush draws after original deletion');
  assert.equal(call(83, [target, 10, 10]).ax, 0xff, 'copied pen draws after original deletion');
  assert.equal(call(83, [target, 6, 9]).ax, 0x5678, 'attribute/shape WMF preserves outside pixels');
  assert.equal(ax(127, [shapes]), 1);
  for (const bad of [0, 1, 0x100, 0x7ffe, 0xffff]) {
    assert.equal(ax(126, [bad]), 0); assert.equal(ax(127, [bad]), 0);
    assert.equal(ax(123, [bad, bad]), 0);
  }
  assert.equal(ax(68, [bitmap]), 0, 'DeleteDC refuses a bitmap and preserves its mapping');
  assert.equal(ax(45, [target, stockBitmap]), bitmap, 'restore stock bitmap');
  assert.equal(ax(45, [peer, bitmap]), stockBitmap, 'deselected bitmap transfers to another DC');
  assert.equal(call(83, [peer, 7, 9]).ax, 0x1234, 'transferred bitmap retains replayed pixels');
  assert.equal(ax(68, [peer]), 1);
  assert.equal(ax(68, [peer]), 0, 'double DeleteDC fails');
  assert.equal(ax(45, [target, bitmap]), stockBitmap, 'DeleteDC releases selection without deleting caller bitmap');
  assert.equal(call(83, [target, 6, 9]).ax, 0x5678, 'DeleteDC preserves caller-owned surface');
  assert.equal(ax(45, [target, stockBitmap]), bitmap);
  assert.equal(ax(69, [bitmap]), 1); assert.equal(ax(69, [bitmap]), 0);
  assert.equal(ax(69, [stockBitmap]), 1, 'stock bitmap deletion is a successful no-op');
  assert.equal(ax(45, [target, stockBitmap]), stockBitmap, 'stock mapping survives deletion');
  assert.equal(ax(68, [target]), 1); assert.equal(ax(68, [target]), 0);
  const unsupported = create();
  assert.throws(() => ax(20, [unsupported, 3, 4]), WebAssembly.RuntimeError,
    'unimplemented recording form must fail, never silently mutate a DC');
  e.set_esp(0x110800);
  assert(ax(126, [unsupported]), 'a rejected operation did not discard the stream');
  // A non-NULL selector:offset must never fall through to memory recording.
  assert.throws(() => ax(125, [23, 0x900]), WebAssembly.RuntimeError, 'disk filename remains explicitly unsupported');
  e.set_esp(0x110800);
  assert.throws(() => e.win16_dispatch(e.mf_thunk(0x7fff), 0x100900), WebAssembly.RuntimeError);
  console.log('PASS Win16 memory metafile real x86 create/draw/close/play/delete, recorded pixels/copied objects/lifetimes, WORD handles, far filename, invalid handles, Pascal frames, unknown fail-fast');
})().catch(error => { console.error(error); process.exitCode = 1; });
