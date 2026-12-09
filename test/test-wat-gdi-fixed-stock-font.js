#!/usr/bin/env node

'use strict';

const { checkLoadPeEntry } = require('../lib/process-boot');
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const { bootRenderHarness } = require('./render-helper');
// $GUEST_BASE, from the map declared in src/00-regions.wat.
const RegionMap = require('../lib/region-map.generated.js');

// One ordinary draw through the shipped x86 API thunks, with no DC-field
// setters. The oracle below is transcribed from the authored Terminal BDF.
async function publicTransparentGlyph() {
  const { compileSrcWasm } = require('./compile-src');
  const { makeFixture, iat } = require('../tools/kernel32-native-fixture');
  const wasm = process.env.GDI_TRANSPARENT_MODULE
    ? fs.readFileSync(process.env.GDI_TRANSPARENT_MODULE) : compileSrcWasm();
  const { exports: e, memory } = await bootRenderHarness({
    fonts: 'bitmap', prebuiltModule: new WebAssembly.Module(wasm),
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
  const bmi = alloc(40), out = alloc(4);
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
  assert.strictEqual(api('SetBkMode', dc, 1), 2); // TRANSPARENT, previously OPAQUE
  assert.strictEqual(api('TextOutA', dc, 1, 1, str('A'), 1), 1);

  // fonts/anakron/ANAKRON-v0.3.3.bdf U+0041: BBX 6 7 1 0,
  // rows 10 28 4C FC CC CC CC, ascent 10, cell 8x12. Thus three
  // empty cell rows, seven ink rows, two empty rows; one DIB pixel border.
  // This is a literal spatial oracle, independent of WAT glyph decoding.
  const mask = [
    '..........', '..........', '..........', '..........',
    '.....#....', '....#.#...', '...#..##..', '..######..',
    '..##..##..', '..##..##..', '..##..##..',
    '..........', '..........', '..........',
  ].join('');
  assert.strictEqual(mask.length, 140);
  let ink = 0;
  for (let i = 0; i < mask.length; i++) {
    const actual = Buffer.from(Array.from({ length: 4 }, (_, j) => e.guest_read8(bits + i * 4 + j)));
    if (mask[i] === '#') {
      // BI_RGB's unused high byte is deliberately unconstrained for ink.
      assert.deepStrictEqual(actual.subarray(0, 3), Buffer.from([0x56, 0x34, 0x12]), `ink pixel ${i}`);
      ink++;
    } else {
      assert.deepStrictEqual(actual, Buffer.from([0x73, 0x51, 0x39, 0x7b]), `preserved pixel ${i}`);
    }
  }
  assert(api('SelectObject', dc, oldFont)); assert(api('SelectObject', dc, oldBitmap));
  assert.strictEqual(api('DeleteObject', bitmap), 1); assert.strictEqual(api('DeleteDC', dc), 1);
  console.log(JSON.stringify({ passed: true, control: 'transparent-glyph-public', cases: 1,
    calls, dibBytes: 560, inkPixels: ink, preservedPixels: 140 - ink, inkHighByte: 'unconstrained' }));
}

(async () => {
  await publicTransparentGlyph();
  if (process.argv.includes('--transparent-glyph-only')) return;
  const calls = { bind: 0, mask: 0, measure: 0, metrics: 0 };
  const harness = await bootRenderHarness({
    extraHostOverrides: {
      gdi_text_bind: () => { calls.bind++; return 1; },
      gdi_text_mask: () => { calls.mask++; return 0; },
      measure_text: () => { calls.measure++; return 99; },
      get_text_metrics: () => { calls.metrics++; return 16 | (8 << 16); },
    },
  });
  const { exports: wat, memory, hostCtx } = harness;
  const root = path.join(__dirname, '..');
  hostCtx.vfs.dirs.add('c:\\windows');
  hostCtx.vfs.dirs.add('c:\\windows\\fonts');
  for (const name of [
    'System.fon', 'MSSansSerif.fon', 'Fixedsys.fon', 'Courier.fon', 'Terminal.fon',
  ]) {
    hostCtx.vfs.files.set(`c:\\windows\\fonts\\${name.toLowerCase()}`, {
      data: new Uint8Array(fs.readFileSync(path.join(root, 'fonts', name))),
      attrs: 0x20,
    });
  }

  const bytes = new Uint8Array(memory.buffer);
  const view = new DataView(memory.buffer);
  const imageBase = wat.get_image_base() >>> 0;
  const wa = guest => RegionMap.g2w(guest, imageBase);
  const allocZero = size => {
    const pointer = wat.guest_alloc(size) >>> 0;
    bytes.fill(0, wa(pointer), wa(pointer) + size);
    return pointer;
  };
  const writeWide = value => {
    const pointer = allocZero((value.length + 1) * 2);
    [...value].forEach((character, index) =>
      wat.guest_write16(pointer + index * 2, character.charCodeAt(0)));
    return pointer;
  };
  const assertNoCanvasText = label => assert.deepStrictEqual(calls, {
    bind: 0, mask: 0, measure: 0, metrics: 0,
  }, label);

  const bmi = allocZero(40);
  wat.guest_write32(bmi, 40);
  wat.guest_write32(bmi + 4, 128);
  wat.guest_write32(bmi + 8, -64);
  wat.guest_write16(bmi + 12, 1);
  wat.guest_write16(bmi + 14, 32);
  const bitsOut = allocZero(4);
  const bitmap = wat.test_call_CreateDIBSection(0, bmi, 0, bitsOut, 0, 0) >>> 0;
  const hdc = wat.test_call_CreateCompatibleDC(0) >>> 0;
  assert(bitmap && hdc);
  wat.test_call_SelectObject(hdc, bitmap);

  const text = allocZero(8);
  bytes.set(Buffer.from('MWii\0', 'latin1'), wa(text));
  const size = allocZero(8);
  const stockLogfont = allocZero(60);
  assert.strictEqual(wat.test_call_GetObjectA(0x3001a, 60, stockLogfont), 60);
  assert.strictEqual(wat.guest_read32(stockLogfont), 12,
    'OEM_FIXED_FONT must expose the native Terminal LOGFONT height');
  const fixedStocks = [
    { handle: 0x3001a, height: 12, face: 'Terminal', note: 'OEM fixed' },
    { handle: 0x3001b, height: 13, face: 'Courier', note: 'ANSI fixed' },
    { handle: 0x30020, height: 15, face: 'Fixedsys', note: 'system fixed' },
  ];
  const strikeFace = strike => {
    const source = view.getUint32(strike + 8, true);
    const faceOffset = view.getUint32(strike + 56, true);
    let value = '';
    for (let p = source + faceOffset; bytes[p]; p++) value += String.fromCharCode(bytes[p]);
    return value;
  };
  for (const { handle, height, face, note } of fixedStocks) {
    wat.test_call_SelectObject(hdc, handle);
    const strike = wat.test_gdi_bitmap_font_selected(hdc) >>> 0;
    assert(strike, `stock font ${handle.toString(16)} should select a Wine bitmap`);
    assert.strictEqual(strikeFace(strike), face, note);
    assert.strictEqual(wat.test_call_GetTextExtentExPointA(
      hdc, text, 4, 0x7fffffff, 0, 0, size), 1);
    assert.strictEqual(wat.guest_read32(size), 32, 'four fixed cells should be 32px');
    assert.strictEqual(wat.guest_read32(size + 4), height, `${note} cell height`);
    assert.strictEqual(wat.test_call_TextOutA(hdc, 2, 2, text, 4), 1);
  }
  assertNoCanvasText('all fixed stock font rendering and measurement must stay in WAT');
  assert.strictEqual(wat.test_gdi_bitmap_font_count(), 3,
    'fixed stock selection should load only Terminal, Fixedsys, and Courier');

  const terminal = wat.test_call_CreateFontW(-12, 0, 0, 0, 400, 0, 0, 0, 0, 0, 0, 0, 0, writeWide('Terminal')) >>> 0;
  assert(terminal && wat.test_gdi_bitmap_font_bound(terminal),
    'an explicit Terminal LOGFONT should bind to ANAKRON');
  wat.test_call_SelectObject(hdc, terminal);
  assert.strictEqual(wat.test_call_TextOutA(hdc, 2, 18, text, 4), 1);
  assertNoCanvasText('explicit Terminal rendering must stay in WAT');

  const dibBits = wat.guest_read32(bitsOut) >>> 0;
  const pixel = (x, y) => wat.guest_read32(dibBits + (y * 128 + x) * 4) & 0xffffff;
  const boxDrawing = allocZero(2);
  bytes[wa(boxDrawing)] = 0xb3;
  assert.strictEqual(wat.test_call_PatBlt(hdc, 80, 0, 8, 12, 0x00f00021), 1);
  wat.test_gdi_dc_set_field(hdc, 28, 1, 2); // TRANSPARENT
  wat.test_gdi_dc_set_field(hdc, 20, 0x000000, 0); // black
  assert.strictEqual(wat.test_call_TextOutA(hdc, 80, 0, boxDrawing, 1), 1);
  assert.deepStrictEqual(Array.from({ length: 12 }, (_, y) =>
    Array.from({ length: 8 }, (_, x) => pixel(80 + x, y) === 0 ? x : -1)
      .filter(x => x >= 0)), Array.from({ length: 12 }, () => [4]),
  'CP437 0xb3 must render as one uninterrupted WAT-surface column');
  assertNoCanvasText('CP437 box drawing must stay in WAT');

  const created = wat.test_call_CreateFontW(-16, 0, 0, 0, 400, 0, 0, 0, 0, 0, 0, 0, 0, writeWide('Fixedsys')) >>> 0;
  assert(created && wat.test_gdi_bitmap_font_bound(created),
    'an explicit Fixedsys LOGFONT should bind to the bundled strike');
  wat.test_call_SelectObject(hdc, created);
  assert.strictEqual(wat.test_call_TextOutA(hdc, 2, 24, text, 4), 1);
  assertNoCanvasText('explicit Fixedsys rendering must stay in WAT');

  const nativeSizes = [
    { request: 16, width: 32, height: 15 },
    { request: 18, width: 32, height: 15 },
    { request: 21, width: 64, height: 30 },
    { request: 24, width: 64, height: 30 },
    { request: 32, width: 64, height: 30 },
    { request: 48, width: 128, height: 60 },
    { request: 64, width: 160, height: 75 },
    { request: 80, width: 160, height: 90 },
  ];
  const selected = [];
  for (const { request, width, height } of nativeSizes) {
    const font = wat.test_call_CreateFontW(-request, 0, 0, 0, 400, 0, 0, 0, 0, 0, 0, 0, 0, writeWide('Fixedsys')) >>> 0;
    const strike = wat.test_gdi_bitmap_font_bound(font) >>> 0;
    assert(font && strike, `${request}px Fixedsys should bind to Wine's base strike`);
    assert.strictEqual(view.getUint32(strike + 20, true), 15,
      'Wine Fixedsys source remains one pre-rendered 8x15 strike');
    wat.test_call_SelectObject(hdc, font);
    assert.strictEqual(wat.test_call_GetTextExtentExPointA(
      hdc, text, 4, 0x7fffffff, 0, 0, size), 1);
    assert.strictEqual(wat.guest_read32(size), width, `${request}px request width`);
    assert.strictEqual(wat.guest_read32(size + 4), height, `${request}px request cell`);
    selected.push(strike);
  }
  assert.strictEqual(new Set(selected).size, 1,
    'all native sizes scale the same authentic 8x15 bitmap strike');
  assertNoCanvasText('multi-strike Fixedsys selection must stay in WAT');

  console.log('PASS  fixed stocks use ANAKRON Terminal and Wine Courier/Fixedsys bitmaps');
})().catch(error => {
  console.error(error.stack || error);
  process.exit(1);
});
