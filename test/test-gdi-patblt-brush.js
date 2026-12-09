#!/usr/bin/env node

// PatBlt(PATCOPY) fills with the DC's currently selected brush. FreeCell 16-bit
// builds its empty-cell image exactly that way -- compatible DC, compatible
// bitmap, solid brush, one PATCOPY over the whole bitmap -- and then blits the
// result into each cell. When the fill loses the brush the cells come out
// black, which is indistinguishable from "nothing was drawn" on screen.

'use strict';

const { checkLoadPeEntry } = require('../lib/process-boot');
const assert = require('assert');
const { bootRenderHarness } = require('./render-helper');
// $GDI_LINE_DESC, from the map declared in src/00-regions.wat.
const RegionMap = require('../lib/region-map.generated.js');

// One ordinary colored bitmap brush through the production x86 public thunks.
// Keep the expected positions literal: no copy of the rasterizer's phase math.
async function publicPatternOrigin() {
  const fs = require('node:fs');
  const { compileSrcWasm } = require('./compile-src');
  const { makeFixture, iat } = require('../tools/kernel32-native-fixture');
  const wasm = process.env.PATTERN_BRUSH_MODULE
    ? fs.readFileSync(process.env.PATTERN_BRUSH_MODULE) : compileSrcWasm();
  const { exports: e, memory } = await bootRenderHarness({
    prebuiltModule: new WebAssembly.Module(wasm), fonts: 'none', width: 8, height: 8,
  });
  const pe = makeFixture();
  new Uint8Array(memory.buffer).set(pe, e.get_staging());
  assert(checkLoadPeEntry(e.load_pe(pe.length))); e.set_api_log(0);
  const alloc = n => { const p = e.guest_alloc(n) >>> 0; assert(p); return p; };
  const w = (p, v) => e.guest_write32(p, v), r = p => e.guest_read32(p) >>> 0;
  const str = s => {
    const p = alloc(s.length + 1);
    Buffer.from(s + '\0').forEach((v, i) => e.guest_write8(p + i, v)); return p;
  };
  const stack = alloc(4096) + 2048, entries = {};
  let calls = 0;
  function call(entry, args) {
    w(stack - 4, 0x1234abcd); w(stack, 0);
    args.forEach((v, i) => w(stack + 4 + i * 4, v));
    w(stack + 4 + args.length * 4, 0xabcd1234);
    e.set_esp(stack); e.clear_yield(); e.set_eip(entry);
    for (let i = 0; i < 64 && e.get_eip(); i++) e.run(64);
    assert.strictEqual(e.get_eip(), 0);
    assert.strictEqual(e.get_esp() >>> 0, stack + 4 + args.length * 4);
    assert.strictEqual(r(stack - 4), 0x1234abcd);
    assert.strictEqual(r(stack + 4 + args.length * 4), 0xabcd1234);
    assert.deepStrictEqual(args.map((_, i) => r(stack + 4 + i * 4)), args.map(v => v >>> 0));
    calls++; return e.get_eax() >>> 0;
  }
  const dll = call(r(iat('LoadLibraryA')), [str('gdi32.dll')]); assert(dll);
  function api(name, ...args) {
    if (!entries[name]) {
      entries[name] = call(r(iat('GetProcAddress')), [dll, str(name)]); assert(entries[name], name);
    }
    return call(entries[name], args);
  }
  const bmi = alloc(40), out = alloc(4), patternBits = alloc(24);
  for (let i = 0; i < 40; i += 4) w(bmi + i, 0);
  w(bmi, 40); w(bmi + 4, 7); w(bmi + 8, -5); w(bmi + 12, 1 | (32 << 16));
  const dc = api('CreateCompatibleDC', 0); assert(dc);
  const bitmap = api('CreateDIBSection', dc, bmi, 0, out, 0, 0); assert(bitmap);
  const oldBitmap = api('SelectObject', dc, bitmap); assert(oldBitmap);
  const bits = r(out); assert(bits);
  // CreateBitmap input is top-down BGRX. All six colors differ in every channel.
  const A = 0x00112233, B = 0x00445566, C = 0x00778899;
  const D = 0x00aabbcc, E = 0x00ddee11, F = 0x00244668, U = 0x7b395173;
  [A, B, C, D, E, F].forEach((v, i) => w(patternBits + i * 4, v));
  const pattern = api('CreateBitmap', 3, 2, 1, 32, patternBits); assert(pattern);
  const brush = api('CreatePatternBrush', pattern); assert(brush);
  const oldBrush = api('SelectObject', dc, brush); assert(oldBrush);
  for (let i = 0; i < 35; i++) w(bits + i * 4, U);
  assert.strictEqual(api('SetBrushOrgEx', dc, 2, 1, 0), 1);
  assert.strictEqual(api('PatBlt', dc, 1, 1, 5, 3, 0x00f00021), 1);
  const expected = Buffer.alloc(140);
  [U, U, U, U, U, U, U,
   U, C, A, B, C, A, U,
   U, F, D, E, F, D, U,
   U, C, A, B, C, A, U,
   U, U, U, U, U, U, U].forEach((v, i) => expected.writeUInt32LE(v, i * 4));
  const actual = Buffer.from(Array.from({ length: 140 }, (_, i) => e.guest_read8(bits + i)));
  assert.deepStrictEqual(actual, expected, 'literal asymmetric origin phase and every outside byte');
  assert(api('SelectObject', dc, oldBrush)); assert(api('SelectObject', dc, oldBitmap));
  for (const object of [brush, pattern, bitmap]) assert.strictEqual(api('DeleteObject', object), 1);
  assert.strictEqual(api('DeleteDC', dc), 1);
  console.log(JSON.stringify({ passed: true, control: 'pattern-origin-public', cases: 1, calls,
    origin: [2, 1], fill: [1, 1, 5, 3], dibBytes: 140, filledPixels: 15, preservedPixels: 20,
    actualBgrx: actual.toString('hex') }));
}

(async () => {
  await publicPatternOrigin();
  if (process.argv.includes('--pattern-origin-only')) return;
  const harness = await bootRenderHarness();
  const { exports: wat, memory } = harness;
  const bytes = new Uint8Array(memory.buffer);
  const dv = new DataView(memory.buffer);
  const descriptor = RegionMap.BASE.GDI_LINE_DESC;
  const PATCOPY = 0x00F00021;
  const W = 71, H = 96;                 // FreeCell's card metrics
  const GREEN = 0x00007F00;             // its table colour, COLORREF 0x00BBGGRR

  const bitmap = wat.test_call_CreateCompatibleBitmap(0, W, H) >>> 0;
  assert(bitmap, 'CreateCompatibleBitmap should allocate a handle');
  const hdc = wat.test_call_CreateCompatibleDC(0) >>> 0;
  assert(hdc, 'CreateCompatibleDC should allocate a handle');
  wat.test_call_SelectObject(hdc, bitmap);

  const brush = wat.test_call_CreateSolidBrush(GREEN) >>> 0;
  assert(brush, 'CreateSolidBrush should allocate a handle');
  const previous = wat.test_call_SelectObject(hdc, brush) >>> 0;
  assert(previous, 'selecting a brush should return the one it replaced');

  assert.strictEqual(wat.test_call_PatBlt(hdc, 0, 0, W, H, PATCOPY), 1,
    'PatBlt over a memory DC should report success');

  assert.strictEqual(wat.test_gdi_surface_descriptor(hdc, descriptor), 1);
  const storage = dv.getUint32(descriptor, true);
  assert(storage, 'the selected bitmap should expose private storage');
  const colors = new Set();
  for (let i = 0; i < W * H; i++) {
    const p = storage + i * 4;
    colors.add(bytes[p] | (bytes[p + 1] << 8) | (bytes[p + 2] << 16));
  }
  // Stored BGR, so the COLORREF's own byte order.
  assert.deepStrictEqual([...colors], [GREEN],
    `PATCOPY should leave only the brush colour; got ${[...colors].map(c => '0x' + c.toString(16))}`);
  console.log(`PASS  PATCOPY into a memory DC fills with the selected brush (${W}x${H})`);

  // The same fill through GetPixel, which is the path an app uses to sample
  // what it just drew -- Solitaire reads back four corners per card.
  const pixel = wat.test_call_GetPixel(hdc, W >> 1, H >> 1) >>> 0;
  assert.strictEqual(pixel, GREEN,
    `GetPixel after PATCOPY should read the brush colour, got 0x${pixel.toString(16)}`);
  console.log('PASS  GetPixel reads the filled colour back');

  console.log('\n2 passed, 0 failed');
})().catch(error => {
  console.error(error.stack || error);
  process.exit(1);
});
