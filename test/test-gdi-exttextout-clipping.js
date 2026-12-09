#!/usr/bin/env node

'use strict';

const { checkLoadPeEntry } = require('../lib/process-boot');
const assert = require('assert');
const { bootRenderHarness } = require('./render-helper');
// $GUEST_BASE and $DIB_BACKING_BASE, from the map declared in
// src/00-regions.wat.
const RegionMap = require('../lib/region-map.generated.js');

// Ordinary controls through the shipped module's public x86 API dispatch.
// No internal DC setters or copied raster implementation.
async function publicTextControl(control) {
  const fs = require('node:fs');
  const { compileSrcWasm } = require('./compile-src');
  const { makeFixture, iat } = require('../tools/kernel32-native-fixture');
  const wasm = process.env.EXTTEXT_OPAQUE_MODULE
    ? fs.readFileSync(process.env.EXTTEXT_OPAQUE_MODULE) : compileSrcWasm();
  const { exports: e, memory } = await bootRenderHarness({
    fonts: 'bitmap',
    prebuiltModule: new WebAssembly.Module(wasm),
    extraHostOverrides: Object.fromEntries(
      ['gdi_text_bind', 'gdi_text_mask', 'measure_text', 'get_text_metrics']
        .map(name => [name, () => { throw Error(`unexpected host text import: ${name}`); }])),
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
  if (control === 'clipped-glyph') {
    const bmi = alloc(40), out = alloc(4), rect = alloc(16);
    for (let i = 0; i < 40; i += 4) w(bmi + i, 0);
    w(bmi, 40); w(bmi + 4, 10); w(bmi + 8, -14); w(bmi + 12, 1 | (32 << 16));
    const dc = api('CreateCompatibleDC', 0); assert(dc);
    const bitmap = api('CreateDIBSection', dc, bmi, 0, out, 0, 0); assert(bitmap);
    const oldBitmap = api('SelectObject', dc, bitmap); assert(oldBitmap);
    const font = api('GetStockObject', 10); assert(font); // OEM_FIXED_FONT: Terminal 8x12
    const oldFont = api('SelectObject', dc, font); assert(oldFont);
    const bits = r(out); assert(bits);
    for (let i = 0; i < 140; i++) w(bits + i * 4, 0x7b395173);
    assert.strictEqual(api('SetTextColor', dc, 0x00563412), 0);
    assert.strictEqual(api('SetBkColor', dc, 0x00c3b2a1), 0x00ffffff);
    assert.strictEqual(api('SetBkMode', dc, 1), 2); // TRANSPARENT
    [3, 6, 7, 9].forEach((v, i) => w(rect + i * 4, v));
    assert.strictEqual(api('ExtTextOutA', dc, 1, 1, 4, rect, str('A'), 1, 0), 1);

    // Independent Terminal A literal reused from test-wat-gdi-fixed-stock-font.js:
    // ANAKRON-v0.3.3.bdf U+0041, BBX 6 7 1 0, rows 10 28 4C FC CC CC CC,
    // ascent 10, cell 8x12, origin (1,1). RECT [3,6,7,9) cuts actual ink
    // on all four sides; x=7 and y=9 are excluded, x=6 and y=8 included.
    const mask = [
      '..........', '..........', '..........', '..........',
      '.....#....', '....#.#...', '...#..##..', '..######..',
      '..##..##..', '..##..##..', '..##..##..',
      '..........', '..........', '..........',
    ].join('');
    assert.strictEqual(mask.length, 140);
    let ink = 0, clippedInk = 0, clearInside = 0;
    for (let i = 0; i < mask.length; i++) {
      const x = i % 10, y = Math.floor(i / 10);
      const inside = x >= 3 && x < 7 && y >= 6 && y < 9;
      const actual = Buffer.from(Array.from({ length: 4 }, (_, j) => e.guest_read8(bits + i * 4 + j)));
      if (inside && mask[i] === '#') {
        // BI_RGB's unused high byte is unspecified for glyph ink.
        assert.deepStrictEqual(actual.subarray(0, 3), Buffer.from([0x56, 0x34, 0x12]), `ink (${x},${y})`);
        ink++;
      } else {
        assert.deepStrictEqual(actual, Buffer.from([0x73, 0x51, 0x39, 0x7b]), `preserved (${x},${y})`);
        if (mask[i] === '#') clippedInk++;
        if (inside) clearInside++;
      }
    }
    assert.deepStrictEqual([ink, clippedInk, clearInside], [8, 16, 4]);
    assert(api('SelectObject', dc, oldFont)); assert(api('SelectObject', dc, oldBitmap));
    assert.strictEqual(api('DeleteObject', bitmap), 1); assert.strictEqual(api('DeleteDC', dc), 1);
    console.log(JSON.stringify({ passed: true, control: 'clipped-glyph-public', cases: 1,
      calls, dibBytes: 560, rect: [3, 6, 7, 9], inkPixels: ink, clippedInkPixels: clippedInk,
      clearInsidePixels: clearInside, preservedPixels: 140 - ink, inkHighByte: 'unconstrained' }));
    return;
  }
  const bmi = alloc(40), out = alloc(4), rect = alloc(16);
  for (let i = 0; i < 40; i += 4) w(bmi + i, 0);
  w(bmi, 40); w(bmi + 4, 5); w(bmi + 8, -4); w(bmi + 12, 1 | (32 << 16));
  const dc = api('CreateCompatibleDC', 0); assert(dc);
  const bitmap = api('CreateDIBSection', dc, bmi, 0, out, 0, 0); assert(bitmap);
  const old = api('SelectObject', dc, bitmap); assert(old);
  const bits = r(out); assert(bits);
  const U = 0x7b395173, F = 0x00123456;
  for (let i = 0; i < 20; i++) w(bits + i * 4, U);
  [1, 1, 4, 3].forEach((v, i) => w(rect + i * 4, v));
  // COLORREF 0x00BBGGRR -> 32bpp BI_RGB bytes B,G,R,0.
  assert.strictEqual(api('SetBkColor', dc, 0x00563412), 0x00ffffff);
  assert.strictEqual(api('ExtTextOutA', dc, 0, 0, 2, rect, 0, 0, 0), 1);
  const expected = Buffer.alloc(80);
  [U, U, U, U, U,
   U, F, F, F, U,
   U, F, F, F, U,
   U, U, U, U, U].forEach((v, i) => expected.writeUInt32LE(v, i * 4));
  const actual = Buffer.from(Array.from({ length: 80 }, (_, i) => e.guest_read8(bits + i)));
  assert.deepStrictEqual(actual, expected, 'exact RECT fill and every surrounding byte preserved');
  assert(api('SelectObject', dc, old));
  assert.strictEqual(api('DeleteObject', bitmap), 1); assert.strictEqual(api('DeleteDC', dc), 1);
  console.log(JSON.stringify({ passed: true, control: 'opaque-empty-public', cases: 1, calls, dibBytes: 80, filledPixels: 6, preservedPixels: 14 }));
}

(async () => {
  if (process.argv.includes('--clipped-glyph-only')) {
    await publicTextControl('clipped-glyph');
    return;
  }
  await publicTextControl('opaque-empty');
  if (process.argv.includes('--opaque-empty-only')) return;
  await publicTextControl('clipped-glyph');
  const { exports: wat, memory } = await bootRenderHarness();
  const width = 96;
  const height = 32;
  const bmi = wat.guest_alloc(40) >>> 0;
  const bitsOut = wat.guest_alloc(4) >>> 0;
  wat.guest_write32(bmi, 40);
  wat.guest_write32(bmi + 4, width);
  wat.guest_write32(bmi + 8, -height);
  wat.guest_write16(bmi + 12, 1);
  wat.guest_write16(bmi + 14, 32);
  const bitmap = wat.test_call_CreateDIBSection(0, bmi, 0, bitsOut, 0, 0) >>> 0;
  const hdc = wat.test_call_CreateCompatibleDC(0) >>> 0;
  assert(bitmap && hdc);
  assert.strictEqual(wat.test_call_SelectObject(hdc, bitmap) >>> 0, 0x30007);
  assert.strictEqual(wat.test_call_PatBlt(hdc, 0, 0, width, height, 0x00F00021), 1);

  const text = 'MMMMMMMMMMMM';
  const textGa = wat.guest_alloc(text.length + 1) >>> 0;
  const imageBase = wat.get_image_base() >>> 0;
  const textWa = RegionMap.g2w(textGa, imageBase);
  const bytes = new Uint8Array(memory.buffer);
  for (let i = 0; i < text.length; i++) bytes[textWa + i] = text.charCodeAt(i);
  bytes[textWa + text.length] = 0;
  const clipRect = wat.guest_alloc(16) >>> 0;
  const opaqueRect = wat.guest_alloc(16) >>> 0;
  const writeRect = (p, l, t, r, b) => {
    wat.guest_write32(p, l); wat.guest_write32(p + 4, t);
    wat.guest_write32(p + 8, r); wat.guest_write32(p + 12, b);
  };
  writeRect(clipRect, 0, 0, 18, 24);
  writeRect(opaqueRect, 30, 2, 42, 12);

  wat.test_gdi_dc_set_field(hdc, 28, 1, 2); // TRANSPARENT
  wat.test_gdi_dc_set_field(hdc, 20, 0x000000, 0); // black
  assert.strictEqual(
    wat.test_call_ExtTextOutA(hdc, 0, 5, 0x4, clipRect, textGa, text.length, 0), 1);
  wat.test_gdi_dc_set_field(hdc, 24, 0x000000FF, 0xFFFFFF); // red COLORREF
  assert.strictEqual(
    wat.test_call_ExtTextOutA(hdc, 0, 0, 0x2, opaqueRect, 0, 0, 0), 1);
  wat.test_gdi_dc_set_field(hdc, 28, 2, 2); // OPAQUE
  wat.test_gdi_dc_set_field(hdc, 20, 0x000000FF, 0); // red COLORREF
  wat.test_gdi_dc_set_field(hdc, 24, 0x0000FF00, 0xFFFFFF); // green COLORREF
  assert.strictEqual(wat.test_call_TextOutA(hdc, 50, 5, textGa, 1), 1);

  const bitsGa = wat.guest_read32(bitsOut) >>> 0;
  const bitsWa = RegionMap.BASE.DIB_BACKING_BASE + (bitsGa - 0x50000000);
  const rgb = (x, y) => {
    const p = bitsWa + (y * width + x) * 4;
    return [bytes[p + 2], bytes[p + 1], bytes[p]];
  };
  let insideClipDark = 0;
  let outsideClipDark = 0;
  for (let y = 0; y < 24; y++) {
    for (let x = 0; x < 18; x++) {
      if (rgb(x, y).every(c => c < 100)) insideClipDark++;
    }
    for (let x = 40; x < 70; x++) {
      if (rgb(x, y).every(c => c < 100)) outsideClipDark++;
    }
  }
  assert(insideClipDark > 0, 'ETO_CLIPPED must draw glyph pixels inside its rect');
  assert.strictEqual(outsideClipDark, 0, 'ETO_CLIPPED must reject glyph pixels outside its rect');
  assert.deepStrictEqual(rgb(35, 6), [255, 0, 0],
    'ETO_OPAQUE must fill its rect when text is null');
  let redGlyphPixels = 0;
  let greenBackgroundPixels = 0;
  for (let y = 5; y < 20; y++) {
    for (let x = 50; x < 70; x++) {
      const color = rgb(x, y);
      if (color[0] === 255 && color[1] === 0 && color[2] === 0) redGlyphPixels++;
      if (color[0] === 0 && color[1] === 255 && color[2] === 0) greenBackgroundPixels++;
    }
  }
  assert(redGlyphPixels > 0, 'WAT must apply COLORREF text color to glyph-mask pixels');
  assert(greenBackgroundPixels > 0,
    'WAT must apply OPAQUE background color around glyph-mask pixels');

  // Native Win98 oracle: gdi-exttextout-glyph, cases0..3. A missing optional
  // rectangle does not suppress text or its TA_UPDATECP advance.
  const beforeNullRect=new Uint8Array(bytes.slice(bitsWa,bitsWa+width*height*4));
  wat.test_gdi_dc_set_field(hdc,32,1,0); // TA_UPDATECP
  wat.test_gdi_dc_set_field(hdc,12,2,0);
  wat.test_gdi_dc_set_field(hdc,16,2,0);
  assert.strictEqual(wat.test_call_ExtTextOutA(hdc,0,0,0,0,textGa,1, 0),1);
  const expectedAdvance=wat.test_gdi_dc_get_field(hdc,12,0);
  const expectedPixels=bytes.slice(bitsWa,bitsWa+width*height*4);
  assert(expectedAdvance>2,'ordinary text advances current position');
  for(const options of [2,4,6]) {
    bytes.set(beforeNullRect,bitsWa);
    wat.test_gdi_dc_set_field(hdc,12,2,0);
    wat.test_gdi_dc_set_field(hdc,16,2,0);
    assert.strictEqual(wat.test_call_ExtTextOutA(hdc,0,0,options,0,textGa,1, 0),1);
    assert.strictEqual(wat.test_gdi_dc_get_field(hdc,12,0),expectedAdvance);
    assert.deepStrictEqual(bytes.slice(bitsWa,bitsWa+width*height*4),expectedPixels);
  }

  console.log('PASS  WAT text composition owns clipping, colors, opaque backgrounds and optional opaque rectangle');
})().catch(error => {
  console.error(error);
  process.exit(1);
});
