'use strict';

// One public x86 FillPath with two nested closed axis-aligned figures.
// DIB bytes are caller-owned; no private DC mutation or test_call adapters.
const { checkLoadPeEntry } = require('../lib/process-boot');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const crypto = require('node:crypto');
const { bootRenderHarness } = require('./render-helper');
const { compileSrcWasm } = require('./compile-src');
const { makeFixture, iat } = require('../tools/kernel32-native-fixture');

async function main() {
  const bytes = process.env.GDI_FILLPATH_NESTED_HOLE_TEST_MODULE
    ? fs.readFileSync(process.env.GDI_FILLPATH_NESTED_HOLE_TEST_MODULE) : compileSrcWasm();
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
  const width = 8, height = 7, pixels = width * height;
  const dc = api('CreateCompatibleDC', 0); assert(dc);
  const bmi = alloc(40), out = alloc(4);
  for (let i = 0; i < 40; i += 4) w(bmi + i, 0);
  w(bmi, 40); w(bmi + 4, width); w(bmi + 8, -height);
  w(bmi + 12, 1 | (32 << 16));
  const bitmap = api('CreateDIBSection', dc, bmi, 0, out, 0, 0); assert(bitmap);
  const bits = r(out); assert(bits);
  const oldBitmap = api('SelectObject', dc, bitmap); assert(oldBitmap);
  const A = 0x153759, B = 0x8ac246, C = 0xe6a13c, F = 0xd72b91;
  const initialRGB = [
    A,B,C,A,B,C,A,B,
    B,C,A,B,C,A,B,C,
    C,A,B,C,A,B,C,A,
    A,B,C,A,B,C,A,B,
    B,C,A,B,C,A,B,C,
    C,A,B,C,A,B,C,A,
    A,B,C,A,B,C,A,B,
  ];
  assert.equal(initialRGB.length, pixels);
  initialRGB.forEach((rgb, i) => w(bits + i * 4, ((0x40 + i) << 24) | rgb));
  const before = Array.from({ length: pixels }, (_, i) => r(bits + i * 4));
  const brush = api('CreateSolidBrush', 0x00912bd7); assert(brush); // COLORREF
  const oldBrush = api('SelectObject', dc, brush); assert(oldBrush);
  assert.equal(api('SetPolyFillMode', dc, 1), 1); // ALTERNATE
  assert.equal(api('BeginPath', dc), 1);
  // Same traversal direction: parity must leave the inner figure empty.
  for (const [left, top, right, bottom] of [[1,1,7,6], [3,2,5,5]]) {
    assert.equal(api('MoveToEx', dc, left, top, 0), 1);
    assert.equal(api('LineTo', dc, right, top), 1);
    assert.equal(api('LineTo', dc, right, bottom), 1);
    assert.equal(api('LineTo', dc, left, bottom), 1);
    assert.equal(api('CloseFigure', dc), 1);
  }
  assert.equal(api('EndPath', dc), 1);
  assert.deepEqual(Array.from({ length: pixels }, (_, i) => r(bits + i * 4)),
    before, 'recording touches no DIB bytes');
  assert.equal(api('GetPath', dc, 0, 0, 0), 8, 'two retained four-point figures');
  assert.equal(api('FillPath', dc), 1);
  assert.equal(api('GetPath', dc, 0, 0, 0) | 0, -1, 'successful FillPath consumes path');

  // Literal independent image under half-open axis-aligned scan rules:
  // outer [1,7)x[1,6), hole [3,5)x[2,5). No relative rendering oracle.
  const expectedRGB = [
    A,B,C,A,B,C,A,B,
    B,F,F,F,F,F,F,C,
    C,F,F,C,A,F,F,A,
    A,F,F,A,B,F,F,B,
    B,F,F,B,C,F,F,C,
    C,F,F,F,F,F,F,A,
    A,B,C,A,B,C,A,B,
  ];
  const actualRGB = Array.from({ length: pixels }, (_, i) => r(bits + i * 4) & 0xffffff);
  assert.deepEqual(actualRGB, expectedRGB, 'literal whole-image RGB');
  let unchanged = 0;
  for (let i = 0; i < pixels; i++) {
    if (expectedRGB[i] !== F) {
      assert.equal(r(bits + i * 4), before[i], 'all hole/exterior bytes at pixel ' + i);
      unchanged++;
    }
  }
  assert.equal(unchanged, 32); // 6 hole + 26 exterior pixels
  // Painted BI_RGB alpha is unspecified; unchanged alpha remains checked.
  assert.equal(api('SelectObject', dc, oldBrush), brush);
  assert.equal(api('DeleteObject', brush), 1);
  assert.equal(api('SelectObject', dc, oldBitmap), bitmap);
  assert.equal(api('DeleteObject', bitmap), 1);
  assert.equal(api('DeleteDC', dc), 1);
  console.log(JSON.stringify({ passed: true, moduleSha256, calls, fills: 1,
    width, height, rgbPixels: pixels, paintedPixels: 24, holePixels: 6,
    exteriorPixels: 26, unchangedBytes: 128, consumed: true, actualRGB }));
}
if (require.main === module) main().catch(error => {
  console.error(error.stack); process.exitCode = 1;
});
module.exports = { main };
