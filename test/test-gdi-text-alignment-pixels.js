#!/usr/bin/env node
'use strict';

const { checkLoadPeEntry } = require('../lib/process-boot');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { bootRenderHarness } = require('./render-helper');
const { compileSrcWasm } = require('./compile-src');
const { makeFixture, iat } = require('../tools/kernel32-native-fixture');

// One ordinary x86 public GDI draw. No private DC setters or rendering oracle.
async function main() {
  const wasm = process.env.GDI_ALIGNMENT_MODULE
    ? fs.readFileSync(process.env.GDI_ALIGNMENT_MODULE) : compileSrcWasm();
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
    assert.equal(e.get_eip(), 0);
    assert.equal(e.get_esp() >>> 0, stack + 4 + args.length * 4);
    assert.equal(r(stack - 4), 0x1234abcd);
    assert.equal(r(stack + 4 + args.length * 4), 0xabcd1234);
    assert.deepEqual(args.map((_, i) => r(stack + 4 + i * 4)), args.map(v => v >>> 0));
    calls++; return e.get_eax() >>> 0;
  }
  const dll = call(r(iat('LoadLibraryA')), [str('gdi32.dll')]); assert(dll);
  function api(name, ...args) {
    if (!entries[name]) {
      entries[name] = call(r(iat('GetProcAddress')), [dll, str(name)]); assert(entries[name], name);
    }
    return call(entries[name], args);
  }
  const width = 16, height = 18, bmi = alloc(40), out = alloc(4);
  for (let i = 0; i < 40; i += 4) w(bmi + i, 0);
  w(bmi, 40); w(bmi + 4, width); w(bmi + 8, -height); w(bmi + 12, 1 | (32 << 16));
  const dc = api('CreateCompatibleDC', 0); assert(dc);
  const bitmap = api('CreateDIBSection', dc, bmi, 0, out, 0, 0); assert(bitmap);
  const oldBitmap = api('SelectObject', dc, bitmap); assert(oldBitmap);
  const font = api('GetStockObject', 10); assert(font); // OEM_FIXED_FONT: Terminal 8x12
  const oldFont = api('SelectObject', dc, font); assert(oldFont);
  const bits = r(out); assert(bits);
  for (let i = 0; i < width * height; i++) w(bits + i * 4, 0x7b395173);
  assert.equal(api('SetTextColor', dc, 0x00563412), 0);
  assert.equal(api('SetBkMode', dc, 1), 2); // TRANSPARENT
  const alignment = 2 | 24; // TA_RIGHT | TA_BASELINE, TA_NOUPDATECP
  assert.equal(api('GetTextAlign', dc), 0, 'default TA_LEFT | TA_TOP');
  assert.equal(api('SetTextAlign', dc, alignment), 0, 'returns previous alignment');
  assert.equal(api('GetTextAlign', dc), alignment, 'public alignment round trip');
  assert.equal(api('TextOutA', dc, 12, 13, str('A'), 1), 1);

  // docs/bitmap-font-review.md: Terminal cell 8x12, ascent 10, descent 2.
  // Right edge 12 minus advance 8 gives cell x=4; baseline 13 minus ascent
  // 10 gives cell y=3. ANAKRON-v0.3.3.bdf U+0041: BBX 6 7 1 0,
  // rows 10 28 4C FC CC CC CC. Ink occupies y=6..12 and x=5..10.
  // Literal WHOLE image, independent of production measurement/rasterization.
  const mask = [
    '................', '................', '................',
    '................', '................', '................',
    '........#.......',
    '.......#.#......',
    '......#..##.....',
    '.....######.....',
    '.....##..##.....',
    '.....##..##.....',
    '.....##..##.....',
    '................', '................', '................',
    '................', '................',
  ];
  assert.equal(mask.length, height);
  mask.forEach(row => assert.equal(row.length, width));
  let ink = 0;
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    const p = bits + (y * width + x) * 4;
    const actual = Buffer.from(Array.from({ length: 4 }, (_, j) => e.guest_read8(p + j)));
    if (mask[y][x] === '#') {
      // BI_RGB ink's unused high byte is unspecified; visible BGR is exact.
      assert.deepEqual(actual.subarray(0, 3), Buffer.from([0x56, 0x34, 0x12]), `ink (${x},${y})`);
      ink++;
    } else {
      assert.deepEqual(actual, Buffer.from([0x73, 0x51, 0x39, 0x7b]), `preserved (${x},${y})`);
    }
  }
  assert.equal(ink, 24);
  assert(api('SelectObject', dc, oldFont)); assert(api('SelectObject', dc, oldBitmap));
  assert.equal(api('DeleteObject', bitmap), 1); assert.equal(api('DeleteDC', dc), 1);
  console.log(JSON.stringify({ passed: true, cases: 1, calls, alignment,
    reference: [12, 13], cellOrigin: [4, 3], width, height, dibBytes: width * height * 4,
    inkPixels: ink, preservedPixels: width * height - ink, inkHighByte: 'unconstrained' }));
}

main().catch(error => { console.error(error.stack || error); process.exitCode = 1; });
