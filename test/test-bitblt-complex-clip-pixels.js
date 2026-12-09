'use strict';

// One ordinary SRCCOPY through a destination region made of two islands.
// All GDI operations enter the compiled public x86 thunks; no private DC or
// region exports, and no region-derived expected pixels.
const { checkLoadPeEntry } = require('../lib/process-boot');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const crypto = require('node:crypto');
const { bootRenderHarness } = require('./render-helper');
const { compileSrcWasm } = require('./compile-src');
const { makeFixture, iat } = require('../tools/kernel32-native-fixture');

async function main() {
  const bytes = process.env.BITBLT_TEST_MODULE
    ? fs.readFileSync(process.env.BITBLT_TEST_MODULE) : compileSrcWasm();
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
  const width = 7, height = 5, byteLength = width * height * 4;
  const bmi = alloc(40), out = alloc(4);
  function dib() {
    const dc = api('CreateCompatibleDC', 0); assert(dc);
    for (let i = 0; i < 40; i += 4) w(bmi + i, 0);
    w(bmi, 40); w(bmi + 4, width); w(bmi + 8, -height);
    w(bmi + 12, 1 | (32 << 16));
    const bitmap = api('CreateDIBSection', dc, bmi, 0, out, 0, 0); assert(bitmap);
    const bits = r(out); assert(bits);
    const old = api('SelectObject', dc, bitmap); assert(old);
    return { dc, bitmap, bits, old };
  }
  const source = dib(), destination = dib();
  const sourceRGB = [
    0x102345, 0x213456, 0x324567, 0x435678, 0x546789, 0x65789a, 0x7689ab,
    0x879abc, 0x98abcd, 0xa9bcde, 0xbacdef, 0xcbde10, 0xdcef21, 0xed1032,
    0xfe2143, 0x1f3254, 0x204365, 0x315476, 0x426587, 0x537698, 0x6487a9,
    0x7598ba, 0x86a9cb, 0x97badc, 0xa8cbed, 0xb9dcfe, 0xcaed1f, 0xdbfe20,
    0xec1f31, 0xfd2042, 0x1e3153, 0x2f4264, 0x305375, 0x416486, 0x527597,
  ];
  sourceRGB.forEach((rgb, i) => w(source.bits + i * 4, rgb));
  for (let i = 0; i < width * height; i++) w(destination.bits + i * 4, 0x6d2b91);
  const raw = d => Buffer.from(Array.from({ length: byteLength },
    (_, i) => e.guest_read8(d.bits + i)));
  const sourceBefore = raw(source);
  const left = api('CreateRectRgn', 1, 1, 3, 3);
  const right = api('CreateRectRgn', 4, 2, 6, 4);
  assert(left && right);
  assert.equal(api('CombineRgn', left, left, right, 2), 3, 'RGN_OR is COMPLEXREGION');
  assert.equal(api('SelectClipRgn', destination.dc, left), 3);
  assert.equal(api('BitBlt', destination.dc, 0, 0, width, height,
    source.dc, 0, 0, 0x00cc0020), 1, 'single SRCCOPY succeeds');

  // Independent, literal RGB grid: both islands, their gap and full perimeter.
  // The unused fourth byte of 32bpp BI_RGB has no asserted alpha contract.
  const expectedRGB = [
    0x6d2b91, 0x6d2b91, 0x6d2b91, 0x6d2b91, 0x6d2b91, 0x6d2b91, 0x6d2b91,
    0x6d2b91, 0x98abcd, 0xa9bcde, 0x6d2b91, 0x6d2b91, 0x6d2b91, 0x6d2b91,
    0x6d2b91, 0x1f3254, 0x204365, 0x6d2b91, 0x426587, 0x537698, 0x6d2b91,
    0x6d2b91, 0x6d2b91, 0x6d2b91, 0x6d2b91, 0xb9dcfe, 0xcaed1f, 0x6d2b91,
    0x6d2b91, 0x6d2b91, 0x6d2b91, 0x6d2b91, 0x6d2b91, 0x6d2b91, 0x6d2b91,
  ];
  const actualRGB = Array.from({ length: width * height },
    (_, i) => r(destination.bits + i * 4) & 0xffffff);
  assert.deepEqual(actualRGB, expectedRGB, 'all 35 destination RGB pixels');
  assert.deepEqual(raw(source), sourceBefore, 'all 140 source bytes unchanged');
  assert.equal(api('SelectClipRgn', destination.dc, 0), 1);
  for (const region of [left, right]) assert.equal(api('DeleteObject', region), 1);
  for (const d of [source, destination]) {
    assert(api('SelectObject', d.dc, d.old));
    assert.equal(api('DeleteObject', d.bitmap), 1);
    assert.equal(api('DeleteDC', d.dc), 1);
  }
  console.log(JSON.stringify({ passed: true, moduleSha256, calls, bitBlts: 1,
    destinationPixels: 35, copiedPixels: 8, preservedPixels: 27,
    sourceBytesUnchanged: byteLength, actualRGB }));
}
if (require.main === module) main().catch(error => {
  console.error(error.stack); process.exitCode = 1;
});
module.exports = { main };
