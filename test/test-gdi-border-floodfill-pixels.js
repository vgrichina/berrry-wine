'use strict';

// One public x86 FLOODFILLBORDER over an enclosed multicolor region.
// DIB bytes are caller-owned; no private DC mutation or test_call adapters.
const { checkLoadPeEntry } = require('../lib/process-boot');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const crypto = require('node:crypto');
const { bootRenderHarness } = require('./render-helper');
const { compileSrcWasm } = require('./compile-src');
const { makeFixture, iat } = require('../tools/kernel32-native-fixture');

async function main() {
  const bytes = process.env.GDI_BORDER_FLOODFILL_TEST_MODULE
    ? fs.readFileSync(process.env.GDI_BORDER_FLOODFILL_TEST_MODULE) : compileSrcWasm();
  const moduleSha256 = crypto.createHash('sha256').update(bytes).digest('hex');
  const { exports: e, memory } = await bootRenderHarness({
    fonts: 'none', prebuiltModule: new WebAssembly.Module(bytes),
  });
  const pe = makeFixture();
  new Uint8Array(memory.buffer).set(pe, e.get_staging());
  assert(checkLoadPeEntry(e.load_pe(pe.length)));
  e.set_api_log(0);
  const alloc = n => { const p = e.guest_alloc(n) >>> 0; assert(p); return p; };
  const w = (p, v) => e.guest_write32(p, v);
  const r = p => e.guest_read32(p) >>> 0;
  const str = s => {
    const p = alloc(s.length + 1);
    Buffer.from(s + '\0').forEach((v, i) => e.guest_write8(p + i, v));
    return p;
  };
  const stack = alloc(4096) + 2048;
  let calls = 0;
  function call(entry, args) {
    w(stack - 4, 0x1234abcd);
    w(stack, 0);
    args.forEach((v, i) => w(stack + 4 + i * 4, v));
    w(stack + 4 + args.length * 4, 0xabcd1234);
    e.set_esp(stack); e.clear_yield(); e.set_eip(entry);
    for (let i = 0; i < 64 && e.get_eip(); i++) e.run(64);
    assert.equal(e.get_eip(), 0, 'public thunk returns');
    assert.equal(e.get_esp() >>> 0, stack + 4 + args.length * 4, 'stdcall ESP');
    assert.equal(r(stack - 4), 0x1234abcd);
    assert.equal(r(stack + 4 + args.length * 4), 0xabcd1234);
    assert.deepEqual(args.map((_, i) => r(stack + 4 + i * 4)),
      args.map(v => v >>> 0), 'arguments preserved');
    calls++;
    return e.get_eax() >>> 0;
  }
  const dll = call(r(iat('LoadLibraryA')), [str('gdi32.dll')]);
  assert(dll);
  const entries = {};
  function api(name, ...args) {
    if (!entries[name]) {
      entries[name] = call(r(iat('GetProcAddress')), [dll, str(name)]);
      assert(entries[name], name);
    }
    return call(entries[name], args);
  }
  const width = 7, height = 6, pixels = width * height;
  const dc = api('CreateCompatibleDC', 0); assert(dc);
  const bmi = alloc(40), out = alloc(4);
  for (let i = 0; i < 40; i += 4) w(bmi + i, 0);
  w(bmi, 40); w(bmi + 4, width); w(bmi + 8, -height);
  w(bmi + 12, 1 | (32 << 16));
  const bitmap = api('CreateDIBSection', dc, bmi, 0, out, 0, 0); assert(bitmap);
  const bits = r(out); assert(bits);
  const oldBitmap = api('SelectObject', dc, bitmap); assert(oldBitmap);
  // Packed DIB RGB (0xRRGGBB), not COLORREF. Border x=1..5, y=1..4;
  // six interior pixels contain three colors, including a connected path
  // of non-seed colors. Exterior repeats those colors across the border.
  const initialRGB = [
    0x153759, 0x153759, 0x8ac246, 0x153759, 0xe6a13c, 0x153759, 0x153759,
    0x153759, 0x2864b0, 0x2864b0, 0x2864b0, 0x2864b0, 0x2864b0, 0x8ac246,
    0x8ac246, 0x2864b0, 0x153759, 0x8ac246, 0xe6a13c, 0x2864b0, 0x153759,
    0xe6a13c, 0x2864b0, 0xe6a13c, 0x153759, 0x8ac246, 0x2864b0, 0xe6a13c,
    0x153759, 0x2864b0, 0x2864b0, 0x2864b0, 0x2864b0, 0x2864b0, 0x153759,
    0x153759, 0xe6a13c, 0x153759, 0x8ac246, 0x153759, 0x153759, 0x8ac246,
  ];
  assert.equal(initialRGB.length, pixels);
  initialRGB.forEach((rgb, i) => w(bits + i * 4, 0x7d000000 | rgb));
  const before = Array.from({ length: pixels }, (_, i) => r(bits + i * 4));
  // Public APIs accept COLORREF = 0x00BBGGRR.
  const brush = api('CreateSolidBrush', 0x00912bd7); assert(brush);
  const oldBrush = api('SelectObject', dc, brush); assert(oldBrush);
  assert.equal(api('ExtFloodFill', dc, 2, 2, 0x00b06428, 0), 1,
    'one FLOODFILLBORDER succeeds');

  // Independent literal whole-image oracle, never derived from flood-fill
  // output, private regions, or a second rendering implementation.
  const expectedRGB = [
    0x153759, 0x153759, 0x8ac246, 0x153759, 0xe6a13c, 0x153759, 0x153759,
    0x153759, 0x2864b0, 0x2864b0, 0x2864b0, 0x2864b0, 0x2864b0, 0x8ac246,
    0x8ac246, 0x2864b0, 0xd72b91, 0xd72b91, 0xd72b91, 0x2864b0, 0x153759,
    0xe6a13c, 0x2864b0, 0xd72b91, 0xd72b91, 0xd72b91, 0x2864b0, 0xe6a13c,
    0x153759, 0x2864b0, 0x2864b0, 0x2864b0, 0x2864b0, 0x2864b0, 0x153759,
    0x153759, 0xe6a13c, 0x153759, 0x8ac246, 0x153759, 0x153759, 0x8ac246,
  ];
  const actualRGB = Array.from({ length: pixels }, (_, i) => r(bits + i * 4) & 0xffffff);
  assert.deepEqual(actualRGB, expectedRGB, 'all 42 RGB pixels');
  const paintedIndices = [16, 17, 18, 23, 24, 25];
  for (let i = 0; i < pixels; i++) {
    if (!paintedIndices.includes(i)) {
      assert.equal(r(bits + i * 4), before[i], 'all four border/exterior bytes at pixel ' + i);
    }
  }
  // BI_RGB alpha is unconstrained only for the six painted pixels.
  assert.equal(api('SelectObject', dc, oldBrush), brush, 'restore original brush');
  assert.equal(api('DeleteObject', brush), 1);
  assert.equal(api('SelectObject', dc, oldBitmap), bitmap, 'restore original bitmap');
  assert.equal(api('DeleteObject', bitmap), 1);
  assert.equal(api('DeleteDC', dc), 1);
  console.log(JSON.stringify({ passed: true, moduleSha256, calls, floodFills: 1,
    width, height, rgbPixels: pixels, paintedPixels: 6, unchangedPixels: 36,
    unchangedBytes: 144, actualRGB }));
}
if (require.main === module) main().catch(error => {
  console.error(error.stack); process.exitCode = 1;
});
module.exports = { main };
