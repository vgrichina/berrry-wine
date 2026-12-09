#!/usr/bin/env node
'use strict';

const { checkLoadPeEntry } = require('../lib/process-boot');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const { bootRenderHarness } = require('./render-helper');
const { compileSrcWasm } = require('./compile-src');
const { makeFixture, iat } = require('../tools/kernel32-native-fixture');
const table = require('../src/api_table.json');

// Public GDI compatibility on an authored DIB. Only a central interior sample
// and a straight top-edge sample are prescribed; no ellipse raster oracle.
// https://learn.microsoft.com/en-us/windows/win32/api/wingdi/nf-wingdi-roundrect
async function main() {
  const wasm = compileSrcWasm();
  console.log(JSON.stringify({ moduleSha256: crypto.createHash('sha256').update(wasm).digest('hex') }));
  const { exports: e, memory } = await bootRenderHarness({
    fonts: 'none', width: 12, height: 10, prebuiltModule: new WebAssembly.Module(wasm),
  });
  const pe = makeFixture();
  new Uint8Array(memory.buffer).set(pe, e.get_staging());
  assert(checkLoadPeEntry(e.load_pe(pe.length))); e.set_api_log(0);
  const alloc = n => { const p = e.guest_alloc(n) >>> 0; assert(p); return p; };
  const w = (p, v) => e.guest_write32(p, v);
  const r = p => e.guest_read32(p) >>> 0;
  const bytes = (p, n) => Buffer.from(Array.from({ length: n }, (_, i) => e.guest_read8(p + i)));
  const put = (p, b) => b.forEach((v, i) => e.guest_write8(p + i, v));
  const string = s => { const b = Buffer.from(s + '\0'), p = alloc(b.length); put(p, b); return p; };
  const stackFrame = alloc(256), stack = stackFrame + 128;
  let calls = 0;
  function call(entry, args) {
    const body = [], dword = v => {
      const b = Buffer.alloc(4); b.writeUInt32LE(v >>> 0); body.push(...b);
    };
    for (const arg of args.slice().reverse()) { body.push(0x68); dword(arg); }
    body.push(0xb8); dword(entry); body.push(0xff, 0xd0, 0xc3);
    const code = alloc(body.length); put(code, body);
    const expected = Buffer.alloc(256, 0x6d);
    expected.writeUInt32LE(0, 128);
    args.forEach((v, i) => expected.writeUInt32LE(v >>> 0, 128 - args.length * 4 + i * 4));
    expected.writeUInt32LE(code + body.length - 1, 128 - args.length * 4 - 4);
    put(stackFrame, Buffer.alloc(256, 0x6d)); w(stack, 0);
    const saved = { ebx: 0x12345678, esi: 0x23456789, edi: 0x3456789a, ebp: 0x456789ab };
    for (const [reg, value] of Object.entries(saved)) e[`set_${reg}`](value);
    e.set_esp(stack); e.clear_yield(); e.set_eip(code);
    for (let i = 0; i < 64 && e.get_eip(); i++) {
      e.run(64);
      if (e.get_yield_reason()) {
        assert.equal(e.get_yield_reason(), 5, 'only expected DLL unload yield');
        const outcome = require('../lib/dll-loader').serviceDllUnload({ exports: e, memoryBuffer: memory.buffer });
        assert(outcome && !outcome.terminal, 'public DLL unload completed');
      }
    }
    assert.equal(e.get_eip(), 0, 'bounded guest call returned');
    assert.equal(e.get_esp() >>> 0, stack + 4, 'stdcall stack cleanup');
    assert.deepEqual(bytes(stackFrame, 256), expected, 'entire authored stack frame');
    for (const [reg, value] of Object.entries(saved)) assert.equal(e[`get_${reg}`]() >>> 0, value);
    assert.equal(e.guest_span_cursor_bytes(), 0, 'public return releases spans');
    calls++; return e.get_eax() >>> 0;
  }
  const dll = call(r(iat('LoadLibraryA')), [string('gdi32.dll')]); assert(dll);
  const entries = {};
  function api(name, ...args) {
    const row = table.find(row => row.name === name);
    assert(row); assert.equal(row.convention, 'stdcall'); assert.equal(args.length, row.nargs);
    if (!entries[name]) {
      entries[name] = call(r(iat('GetProcAddress')), [dll, string(name)]);
      assert(entries[name], name); assert.equal(r(entries[name] + 4), row.id);
    }
    return call(entries[name], args);
  }
  const dc = api('CreateCompatibleDC', 0); assert(dc);
  const bmi = alloc(56), bitsOut = alloc(20), point = alloc(24);
  put(bmi, Buffer.alloc(56, 0x91)); put(bmi + 8, Buffer.alloc(40));
  [40, 12, -10, 0x00200001, 0, 480].forEach((v, i) => w(bmi + 8 + i * 4, v));
  const bmiBefore = bytes(bmi, 56);
  put(bitsOut, Buffer.alloc(20, 0xa5));
  const bitmap = api('CreateDIBSection', dc, bmi + 8, 0, bitsOut + 8, 0, 0); assert(bitmap);
  assert.deepEqual(bytes(bmi, 56), bmiBefore, 'full BITMAPINFO input and guards');
  const outExpected = Buffer.alloc(20, 0xa5); outExpected.writeUInt32LE(r(bitsOut + 8), 8);
  assert.deepEqual(bytes(bitsOut, 20), outExpected, 'full ppvBits output and guards');
  const bits = r(bitsOut + 8); assert(bits);
  const oldBitmap = api('SelectObject', dc, bitmap); assert(oldBitmap);
  const penColor = 0x003357d9, originalColor = 0x006a4521;
  const pen = api('CreatePen', 0, 1, penColor); assert(pen);
  const oldPen = api('SelectObject', dc, pen); assert(oldPen);
  const nullBrush = api('GetStockObject', 5); assert(nullBrush);
  const oldBrush = api('SelectObject', dc, nullBrush); assert(oldBrush);
  assert.equal(api('MoveToEx', dc, 3, 7, 0), 1);
  const initial = Buffer.alloc(480);
  for (let i = 0; i < 120; i++) initial.writeUInt32LE(0x0021456a, i * 4); // BGR DIB, COLORREF above
  put(bits, initial);
  function position() {
    put(point, Buffer.alloc(24, 0xb7));
    assert.equal(api('GetCurrentPositionEx', dc, point + 8), 1);
    const expected = Buffer.alloc(24, 0xb7);
    expected.writeInt32LE(3, 8); expected.writeInt32LE(7, 12);
    assert.deepEqual(bytes(point, 24), expected, 'full POINT output, guards and authored position');
  }
  position();
  assert.equal(api('GetPixel', dc, 6, 4), originalColor);
  assert.equal(api('GetPixel', dc, 6, 1), originalColor);
  assert(api('RoundRect', dc, 1, 1, 11, 9, 6, 6), 'RoundRect succeeds');
  assert.equal(api('GetPixel', dc, 6, 4), originalColor, 'independently authored interior color');
  assert.equal(api('GetPixel', dc, 6, 1), penColor, 'straight top perimeter uses authored pen');
  position();
  const actual = bytes(bits, 480);
  let changed = 0;
  for (let y = 0; y < 10; y++) for (let x = 0; x < 12; x++) {
    const offset = (y * 12 + x) * 4;
    const a = actual.subarray(offset, offset + 4), b = initial.subarray(offset, offset + 4);
    if (x < 1 || x >= 11 || y < 1 || y >= 9 || (x >= 4 && x <= 7 && y >= 3 && y <= 6))
      assert.deepEqual(a, b, `untouched exterior/central interior ${x},${y}`);
    // BI_RGB's reserved high byte is not a color component. Do not prescribe
    // its value on painted pixels; unchanged regions above compare all bytes.
    const color = a[0] << 16 | a[1] << 8 | a[2];
    assert([originalColor, penColor].includes(color), `allowed color ${x},${y}`);
    if (!a.equals(b)) changed++;
  }
  assert(changed > 0);
  assert.equal(api('SelectObject', dc, oldBrush), nullBrush);
  assert.equal(api('SelectObject', dc, oldPen), pen);
  assert.equal(api('SelectObject', dc, oldBitmap), bitmap);
  assert.equal(api('DeleteObject', pen), 1);
  assert.equal(api('DeleteObject', bitmap), 1);
  assert.equal(api('DeleteDC', dc), 1);
  assert.equal(call(r(iat('FreeLibrary')), [dll]), 1);
  console.log(JSON.stringify({ passed: true, calls, changed, interior: originalColor, perimeter: penColor }));
}
main().catch(error => { console.error(error.stack || error); process.exitCode = 1; });
