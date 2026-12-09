'use strict';

// Public StretchBlt into tiny DIBs: requested extents must not set loop cost.
const { checkLoadPeEntry } = require('../lib/process-boot');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const zlib = require('node:zlib');
const { bootRenderHarness } = require('./render-helper');
const { compileSrcWasm } = require('./compile-src');
const { makeFixture, iat } = require('../tools/kernel32-native-fixture');

(async () => {
  const wasm = process.env.STRETCH_BOUNDS_MODULE
    ? zlib.gunzipSync(fs.readFileSync(process.env.STRETCH_BOUNDS_MODULE)) : compileSrcWasm();
  const { exports: e, memory } = await bootRenderHarness({ fonts: 'none', prebuiltModule: new WebAssembly.Module(wasm) });
  const pe = makeFixture();
  new Uint8Array(memory.buffer).set(pe, e.get_staging());
  assert(checkLoadPeEntry(e.load_pe(pe.length))); e.set_api_log(0);
  const alloc = n => { const p = e.guest_alloc(n) >>> 0; assert(p); return p; };
  const w = (p, v) => e.guest_write32(p, v), r = p => e.guest_read32(p) >>> 0;
  const str = s => { const p = alloc(s.length + 1); Buffer.from(s + '\0').forEach((v, i) => e.guest_write8(p + i, v)); return p; };
  const stack = alloc(4096) + 2048, entries = {};
  let calls = 0, cases = 0;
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
    if (!entries[name]) { entries[name] = call(r(iat('GetProcAddress')), [dll, str(name)]); assert(entries[name], name); }
    return call(entries[name], args);
  }
  const W = 8, H = 6, MAX = 2147483647, MIN = -2147483648;
  const bmi = alloc(40), out = alloc(4);
  function dib(bpp, bottom, width = W, height = H) {
    const dc = api('CreateCompatibleDC', 0); assert(dc);
    for (let i = 0; i < 40; i += 4) w(bmi + i, 0);
    w(bmi, 40); w(bmi + 4, width); w(bmi + 8, bottom ? height : -height); w(bmi + 12, 1 | bpp << 16);
    const bitmap = api('CreateDIBSection', dc, bmi, 0, out, 0, 0); assert(bitmap);
    const old = api('SelectObject', dc, bitmap); assert(old);
    return { dc, bitmap, old, bits: r(out), bpp, bottom, height, stride: ((width * bpp + 31) >>> 5) * 4 };
  }
  const addr = (d, x, y) => d.bits + (d.bottom ? d.height - 1 - y : y) * d.stride + x * (d.bpp / 8);
  const color = (x, y) => 0x193751 + x * 0x0b1701 + y * 0x170301;
  const raw = d => Array.from({ length: 4096 }, (_, i) => e.guest_read8(d.bits + i));
  function fill(d, source) {
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const c = source ? color(x, y) : 0x395173;
      for (let k = 0; k < d.bpp / 8; k++) e.guest_write8(addr(d, x, y) + k, c >>> (8 * k));
    }
  }
  function close(d) {
    assert(api('SelectObject', d.dc, d.old));
    assert.equal(api('DeleteObject', d.bitmap), 1); assert.equal(api('DeleteDC', d.dc), 1);
  }
  // One ordinary public-dispatch control with a literal whole-image oracle.
  // 3x2 -> 5x4 at (1,1) leaves a one-pixel border in the 7x6 destination.
  // Deliberately spell out the noninteger horizontal repetitions: no JS
  // sampling model or internal raster export supplies the expected result.
  if (!process.argv.includes('--clipped-color-only')) {
    const source = dib(32, false, 3, 2), dest = dib(32, false, 7, 6);
    const A = 0x00112233, B = 0x00445566, C = 0x00778899;
    const D = 0x009abcde, E = 0x002468ac, F = 0x00e1b357, U = 0x7b395173;
    const sourceWords = [A, B, C, D, E, F];
    sourceWords.forEach((v, i) => w(source.bits + i * 4, v));
    for (let i = 0; i < 42; i++) w(dest.bits + i * 4, U);
    const expectedWords = [
      U, U, U, U, U, U, U,
      U, A, A, B, B, C, U,
      U, A, A, B, B, C, U,
      U, D, D, E, E, F, U,
      U, D, D, E, E, F, U,
      U, U, U, U, U, U, U,
    ];
    const encode = words => {
      const bytes = Buffer.alloc(words.length * 4);
      words.forEach((v, i) => bytes.writeUInt32LE(v, i * 4));
      return bytes;
    };
    const readBytes = (d, n) => Buffer.from(Array.from({ length: n }, (_, i) => e.guest_read8(d.bits + i)));
    assert(api('SetStretchBltMode', dest.dc, 3), 'COLORONCOLOR');
    assert.equal(api('GetStretchBltMode', dest.dc), 3);
    assert.equal(api('StretchBlt', dest.dc, 1, 1, 5, 4, source.dc, 0, 0, 3, 2, 0x00cc0020), 1);
    assert.deepEqual(readBytes(dest, 168), encode(expectedWords), 'all destination bytes, including untouched border');
    assert.deepEqual(readBytes(source, 24), encode(sourceWords), 'literal source bytes preserved');
    close(dest); close(source);
    console.log(JSON.stringify({ passed: true, control: 'valid-color-scaling', cases: 1, calls, destinationBytes: 168, sourceBytes: 24 }));
    if (process.argv.includes('--valid-color-only')) return;
  }
  // Clip away the requested rectangle's left two columns and top two rows.
  // Sampling still uses offsets from (1,1) in the ORIGINAL 5x4 rectangle:
  // x offsets 2,3,4 select source columns 1,1,2; y offsets 2,3 select row 1.
  // A clip-relative restart would begin at A instead of E.
  {
    const source = dib(32, false, 3, 2), dest = dib(32, false, 7, 6);
    const A = 0x00112233, B = 0x00445566, C = 0x00778899;
    const D = 0x009abcde, E = 0x002468ac, F = 0x00e1b357, U = 0x7b395173;
    const sourceWords = [A, B, C, D, E, F];
    sourceWords.forEach((v, i) => w(source.bits + i * 4, v));
    for (let i = 0; i < 42; i++) w(dest.bits + i * 4, U);
    const expectedWords = [
      U, U, U, U, U, U, U,
      U, U, U, U, U, U, U,
      U, U, U, U, U, U, U,
      U, U, U, E, E, F, U,
      U, U, U, E, E, F, U,
      U, U, U, U, U, U, U,
    ];
    const encode = words => {
      const bytes = Buffer.alloc(words.length * 4);
      words.forEach((v, i) => bytes.writeUInt32LE(v, i * 4));
      return bytes;
    };
    const readBytes = (d, n) => Buffer.from(Array.from({ length: n }, (_, i) => e.guest_read8(d.bits + i)));
    assert(api('SetStretchBltMode', dest.dc, 3), 'COLORONCOLOR');
    assert.equal(api('GetStretchBltMode', dest.dc), 3);
    const clip = api('CreateRectRgn', 3, 3, 6, 5); assert(clip);
    assert.equal(api('SelectClipRgn', dest.dc, clip), 2, 'SIMPLEREGION');
    assert.equal(api('StretchBlt', dest.dc, 1, 1, 5, 4, source.dc, 0, 0, 3, 2, 0x00cc0020), 1);
    assert.deepEqual(readBytes(dest, 168), encode(expectedWords), 'literal clipped mapping and all 36 outside pixels');
    assert.deepEqual(readBytes(source, 24), encode(sourceWords), 'literal source bytes preserved');
    assert(api('SelectClipRgn', dest.dc, 0));
    assert.equal(api('DeleteObject', clip), 1);
    close(dest); close(source);
    console.log(JSON.stringify({ passed: true, control: 'clipped-color-scaling', cases: 1, calls,
      destinationBytes: 168, sourceBytes: 24, writtenPixels: 6, preservedPixels: 36,
      destinationWords: expectedWords, sourceWords }));
    if (process.argv.includes('--clipped-color-only')) return;
  }
  const src = dib(24, true); fill(src, true);
  const a = dib(24, false);
  const state = dc => ['GetMapMode', 'GetTextColor', 'GetBkColor', 'GetBkMode', 'GetROP2', 'GetStretchBltMode']
    .map(name => api(name, dc));
  function exercise({ dx = 0, dy = 0, dw = MAX, dh = MAX, sx = 0, sy = 0, sw = W, sh = H,
    code = 0xcc, clipped = false, same = false, result = 1, sourceHandle } = {}) {
    fill(a, same); const before = raw(a), expected = before.slice(), source = same ? a : src, sourceBefore = raw(src);
    const beforeState = state(a.dc), sourceState = state(src.dc), saved = api('SaveDC', a.dc); assert(saved);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const ix = BigInt(dw < 0 ? dx - x : x - dx), iy = BigInt(dh < 0 ? dy - y : y - dy);
      if (ix < 0n || iy < 0n || ix >= BigInt(Math.abs(dw)) || iy >= BigInt(Math.abs(dh))) continue;
      if (clipped === 'empty' || (clipped && (x < 1 || x >= 7 || y < 1 || y >= 5 || (x >= 3 && x < 5 && y >= 2 && y < 4)))) continue;
      const xx = Number(BigInt(sx) + BigInt(sw < 0 ? -1 : 1) * (ix * BigInt(Math.abs(sw)) / BigInt(Math.abs(dw))));
      const yy = Number(BigInt(sy) + BigInt(sh < 0 ? -1 : 1) * (iy * BigInt(Math.abs(sh)) / BigInt(Math.abs(dh))));
      if (!result) continue;
      assert(xx >= 0 && xx < W && yy >= 0 && yy < H, 'fixture source in bounds');
      const s = color(xx, yy), d = same ? color(x, y) : 0x395173;
      const value = code === 0xcc ? s : code === 0x66 ? s ^ d : code === 0x33 ? ~s : code === 0xf0 ? 0x2478ac : 0;
      for (let k = 0; k < a.bpp / 8; k++) expected[addr(a, x, y) - a.bits + k] = k === 3 ? 0 : value >>> (8 * k) & 255;
    }
    console.log(JSON.stringify({ case: cases, dx, dy, dw, dh, sx, sy, sw, sh, code, clipped, same }));
    assert.equal(api('StretchBlt', a.dc, dx, dy, dw, dh, sourceHandle ?? source.dc, sx, sy, sw, sh, code << 16), result);
    assert.deepEqual(raw(a), expected, 'pixels, padding and allocation guard');
    assert.deepEqual(raw(src), sourceBefore, 'source preserved');
    assert.deepEqual(state(a.dc), beforeState); assert.deepEqual(state(src.dc), sourceState);
    assert(api('RestoreDC', a.dc, saved)); assert.deepEqual(state(a.dc), beforeState); cases++;
  }
  exercise({ dw: 13, dh: 11 });
  console.log('ordinary public StretchBlt control passed; entering huge valid extent');
  exercise();
  if (process.env.STRETCH_BOUNDS_BASELINE) return;
  for (const bpp of [24, 32]) for (const bottom of [false, true]) {
    close(a); Object.assign(a, dib(bpp, bottom));
    const clip = api('CreateRectRgn', 1, 1, 7, 5), hole = api('CreateRectRgn', 3, 2, 5, 4), empty = api('CreateRectRgn', 0, 0, 0, 0);
    assert(api('CombineRgn', clip, clip, hole, 4));
    const brush = api('CreateSolidBrush', 0xac7824), oldBrush = api('SelectObject', a.dc, brush); assert(oldBrush);
    for (const clipped of [false, true, 'empty']) {
      assert(api('SelectClipRgn', a.dc, clipped === 'empty' ? empty : clipped ? clip : 0));
      for (const code of [0xcc, 0x66, 0x33, 0xf0]) for (const spec of [
        {}, { dw: MAX, dh: 11 }, { dw: 13, dh: MAX }, { dw: MIN, dh: MIN, dx: 7, dy: 5 },
        { dx: -3, dy: -2, dw: 13, dh: 11 },
        { dx: 7, dy: 5, dw: -13, dh: -11 },
        { sx: 7, sy: 5, sw: -8, sh: -6 },
        { dw: 5, dh: 4, sw: 8, sh: 6 },
        { dx: -2, dy: -1, dw: 9, dh: 7, sx: 1, sy: 1, sw: 6, sh: 4 },
        { dx: -MAX + 8, dy: -MAX + 6, sx: -MAX + 8, sy: -MAX + 6, sw: MAX, sh: MAX },
        { dx: MAX - 4, dy: MAX - 3, dw: -MAX, dh: -MAX, sx: MAX - 4, sy: MAX - 3, sw: -MAX, sh: -MAX },
        { dx: MAX, dy: MAX, dw: MIN, dh: MIN, sx: MAX, sy: MAX, sw: MIN, sh: MIN },
        { dx: MIN, dy: MIN }, { dx: MAX, dy: MAX },
      ]) exercise({ ...spec, code, clipped });
      for (const spec of [{ dw: -13, dx: 7, dh: -11, dy: 5 }, { dw: MAX, dh: MAX }]) exercise({ ...spec, clipped, same: true });
    }
    assert(api('SelectClipRgn', a.dc, 0));
    exercise({ dw: 0, result: 0 }); exercise({ dh: 0, result: 0 });
    exercise({ sw: 0, result: 0 }); exercise({ sh: 0, result: 0 });
    exercise({ sourceHandle: 0xdead, result: 0 }); exercise({ sourceHandle: 0, result: 0 });
    exercise({ sourceHandle: 0, code: 0xf0 });
    // First visible source is mathematically outside the source; never wrap
    // extreme coordinates back into its allocation or write before failure.
    exercise({ dx: -MAX + 8, sx: MAX, sw: MAX, result: 0 });
    exercise({ dy: -MAX + 6, sy: MAX, sh: MAX, result: 0 });
    assert(api('SelectObject', a.dc, oldBrush));
    for (const h of [brush, clip, hole, empty]) assert.equal(api('DeleteObject', h), 1);
  }
  close(a); close(src);
  console.log(JSON.stringify({ passed: true, cases, calls }));
})().catch(err => { console.error(err.stack); process.exitCode = 1; });
