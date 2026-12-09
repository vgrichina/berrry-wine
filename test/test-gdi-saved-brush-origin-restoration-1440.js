#!/usr/bin/env node
'use strict';

const { checkLoadPeEntry } = require('../lib/process-boot');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const crypto = require('node:crypto');
const { bootRenderHarness } = require('./render-helper');
const { makeFixture, iat } = require('../tools/kernel32-native-fixture');

// Missing nested temporal origin restoration through production x86 public APIs.
// Colors, brush, bitmap, clip and mapping stay fixed throughout the sequence.
// CreatePatternBrush: clear mono bits use text color, set bits use background.
// https://learn.microsoft.com/en-us/windows/win32/api/wingdi/nf-wingdi-createpatternbrush
// https://learn.microsoft.com/en-us/windows/win32/api/wingdi/nf-wingdi-restoredc
async function main() {
  const wasm = fs.readFileSync(process.argv[2] || require('node:path').join(__dirname, '../build/wine-assembly.wasm'));
  console.log('module sha256', crypto.createHash('sha256').update(wasm).digest('hex'));
  const { exports: e, memory } = await bootRenderHarness({
    fonts: 'none', width: 8, height: 8, prebuiltModule: new WebAssembly.Module(wasm),
  });
  const pe = makeFixture();
  new Uint8Array(memory.buffer).set(pe, e.get_staging());
  assert(checkLoadPeEntry(e.load_pe(pe.length))); e.set_api_log(0);
  const allocations = [];
  const alloc = n => { const p = e.guest_alloc(n) >>> 0; assert(p); allocations.push(p); return p; };
  const w = (p, v) => e.guest_write32(p, v), r = p => e.guest_read32(p) >>> 0;
  const read = (p, n) => Buffer.from(Array.from({ length: n }, (_, i) => e.guest_read8(p + i)));
  const put = (p, bytes) => bytes.forEach((v, i) => e.guest_write8(p + i, v));
  const string = s => { const b = Buffer.from(s + '\0'); const p = alloc(b.length); put(p, b); return p; };
  const stack = alloc(4096) + 2048, entries = {};
  let calls = 0;
  function call(entry, args) {
    const body = [], dword = v => {
      const b = Buffer.alloc(4); b.writeUInt32LE(v >>> 0); body.push(...b);
    };
    for (const arg of args.slice().reverse()) { body.push(0x68); dword(arg); }
    body.push(0xb8); dword(entry); body.push(0xff, 0xd0, 0xc3);
    const code = alloc(body.length); put(code, body);
    const argBase = stack - args.length * 4, lowGuard = argBase - 8;
    w(lowGuard, 0x1234abcd); w(stack, 0); w(stack + 4, 0xabcd1234);
    const saved = { ebx: 0x12345678, esi: 0x23456789, edi: 0x3456789a, ebp: 0x456789ab };
    for (const [reg, value] of Object.entries(saved)) e[`set_${reg}`](value);
    e.set_esp(stack); e.clear_yield(); e.set_eip(code);
    for (let i = 0; i < 64 && e.get_eip(); i++) {
      e.run(64);
      if (e.get_yield_reason()) {
        assert.equal(e.get_yield_reason(), 5, 'only expected DLL unload yield');
        const outcome = require('../lib/dll-loader').serviceDllUnload({ exports: e, memoryBuffer: memory.buffer });
        assert(outcome && !outcome.terminal, 'DLL unload serviced');
      }
    }
    assert.equal(e.get_eip(), 0, 'finite guest return');
    assert.equal(e.get_esp() >>> 0, stack + 4, 'stdcall argument cleanup');
    assert.equal(r(lowGuard), 0x1234abcd); assert.equal(r(stack + 4), 0xabcd1234);
    assert.deepEqual(args.map((_, i) => r(argBase + i * 4)), args.map(v => v >>> 0));
    for (const [reg, value] of Object.entries(saved)) assert.equal(e[`get_${reg}`]() >>> 0, value, reg);
    assert.equal(e.guest_span_cursor_bytes(), 0, 'public return releases spans');
    calls++; return e.get_eax() >>> 0;
  }
  let dll = 0, dc = 0, bitmap = 0, pattern = 0, brush = 0, oldBitmap = 0, oldBrush = 0, saved = 0;
  const observations = [];
  function api(name, ...args) {
    if (!entries[name]) {
      entries[name] = call(r(iat('GetProcAddress')), [dll, string(name)]); assert(entries[name], name);
    }
    return call(entries[name], args);
  }
  try {
    dll = call(r(iat('LoadLibraryA')), [string('gdi32.dll')]); assert(dll);
    dc = api('CreateCompatibleDC', 0); assert(dc);
    const bmiGuard = alloc(56), outGuard = alloc(20), sourceGuard = alloc(32), pointGuard = alloc(24);
    for (const [p, n] of [[bmiGuard,56], [outGuard,20], [sourceGuard,32], [pointGuard,24]])
      put(p, Buffer.from(Array.from({ length: n }, (_, i) => (0xa3 + i * 19) & 255)));
    const bmi = bmiGuard + 8, out = outGuard + 8, source = sourceGuard + 8, point = pointGuard + 8;
    put(bmi, Buffer.alloc(40));
    w(bmi, 40); w(bmi + 4, 7); w(bmi + 8, -5); w(bmi + 12, 1 | (32 << 16));
    // Eight top-down MSB-first rows, each padded to a WORD, not a DWORD.
    put(source, Buffer.from('4000b00088002000d0001800a4006800', 'hex'));
    const bmiBefore = read(bmiGuard,56), sourceBefore = read(sourceGuard,32), outExpected = read(outGuard,20);
    bitmap = api('CreateDIBSection', dc, bmi, 0, out, 0, 0); assert(bitmap);
    const bits = r(out); assert(bits); outExpected.writeUInt32LE(bits,8);
    assert.deepEqual(read(outGuard,20), outExpected, 'exact pointer output and all 16 guard bytes');
    oldBitmap = api('SelectObject', dc, bitmap); assert(oldBitmap);
    pattern = api('CreateBitmap', 8, 8, 1, 1, source); assert(pattern);
    brush = api('CreatePatternBrush', pattern); assert(brush);
    assert.equal(api('SetBrushOrgEx', dc, 2, 1, 0), 1);
    oldBrush = api('SelectObject', dc, brush); assert(oldBrush);
    assert.equal(api('SetTextColor', dc, 0x00332211), 0);
    assert.equal(api('SetBkColor', dc, 0x00665544), 0x00ffffff);
    const U = 0x7b395173, A = 0x00112233, B = 0x00445566;
    const expected = values => {
      const b = Buffer.alloc(140); values.forEach((v,i) => b.writeUInt32LE(v,i*4)); return b;
    };
    // Literal phase at (2,1): rows 0,1,2 and columns 7,0,1,2,3.
    const restored = expected([
      U,U,U,U,U,U,U,
      U,A,A,B,A,A,U,
      U,A,B,A,B,B,U,
      U,A,B,A,A,A,U,
      U,U,U,U,U,U,U,
    ]);
    // Literal phase at (1,2): rows 7,0,1 and columns 0,1,2,3,4.
    const middle = expected([
      U,U,U,U,U,U,U,
      U,A,B,B,A,B,U,
      U,A,B,A,A,A,U,
      U,B,A,B,B,A,U,
      U,U,U,U,U,U,U,
    ]);
    // Literal phase at (3,4): rows 5,6,7 and columns 6,7,0,1,2.
    const inner = expected([
      U,U,U,U,U,U,U,
      U,A,A,A,A,A,U,
      U,A,A,B,A,B,U,
      U,A,A,A,B,B,U,
      U,U,U,U,U,U,U,
    ]);
    function guards() {
      assert.deepEqual(read(bmiGuard,56), bmiBefore, 'whole BITMAPINFO input and guards');
      assert.deepEqual(read(sourceGuard,32), sourceBefore, 'whole monochrome source and guards');
      assert.deepEqual(read(outGuard,20), outExpected, 'pointer output remains unchanged');
    }
    function origin(x,y) {
      const before = read(pointGuard,24), want = Buffer.from(before); want.writeInt32LE(x,8); want.writeInt32LE(y,12);
      assert.equal(api('GetBrushOrgEx', dc, point), 1);
      assert.deepEqual(read(pointGuard,24), want, 'exact POINT output and all 16 surrounding guard bytes');
    }
    function draw(label, want) {
      assert.equal(api('PatBlt', dc, 1, 1, 5, 3, 0x00f00021), 1);
      const actual = read(bits,140);
      assert.deepEqual(actual, want, label + ': all 15 filled pixels and all 80 outside bytes');
      guards(); observations.push({ label, bgrx: actual.toString('hex') });
    }
    for (let i = 0; i < 35; i++) w(bits + i * 4,U);
    draw('before save', restored); origin(2,1);
    const outerLevel = api('SaveDC', dc); assert.equal(outerLevel,1); saved = 1;
    assert.equal(api('SetBrushOrgEx', dc, 1, 2, 0), 1);
    origin(1,2); draw('middle before nested save', middle);
    assert.equal(api('SaveDC', dc), 2); saved = 2;
    assert.equal(api('SetBrushOrgEx', dc, 3, 4, 0), 1);
    origin(3,4); draw('inner changed origin', inner);
    assert.equal(api('RestoreDC', dc, -1), 1); saved = 1;
    assert.deepEqual(read(bits,140), inner, 'inner restore does not repaint');
    origin(1,2);
    assert.equal(api('GetCurrentObject', dc, 2), brush);
    draw('nested relative restore to middle', middle);
    assert.equal(api('RestoreDC', dc, outerLevel), 1); saved = 0;
    assert.deepEqual(read(bits,140), middle, 'outer restore does not repaint');
    origin(2,1);
    assert.equal(api('GetCurrentObject', dc, 2), brush);
    draw('outer absolute restore to original', restored);
    assert.equal(api('RestoreDC', dc, -1), 0, 'both saved levels consumed');
    origin(2,1); guards();
    assert.deepEqual(read(bits,140), restored, 'failed empty restore preserves whole image');
    console.log(JSON.stringify({ observations, literalPixels: true, exactOutputsAndGuards: true }));
  } finally {
    const errors = [], close = fn => { try { fn(); } catch (error) { errors.push(error); } };
    while (saved) { saved--; close(() => assert.equal(api('RestoreDC', dc, -1), 1)); }
    if (oldBrush) close(() => assert.equal(api('SelectObject', dc, oldBrush), brush));
    if (oldBitmap) close(() => assert.equal(api('SelectObject', dc, oldBitmap), bitmap));
    for (const object of [brush,pattern,bitmap]) if (object) close(() => assert.equal(api('DeleteObject', object), 1));
    if (dc) close(() => assert.equal(api('DeleteDC', dc), 1));
    if (dll) close(() => assert.equal(call(r(iat('FreeLibrary')), [dll]), 1));
    close(() => assert.equal(e.guest_span_cursor_bytes(), 0));
    close(() => assert.equal(e.guest_span_overflow_count(), 0));
    for (const p of allocations.reverse()) close(() => e.guest_free(p));
    if (errors.length) throw new AggregateError(errors, 'resource cleanup failed');
    console.log(JSON.stringify({ resourcesClosed: true, calls, stdcall: true, nonvolatileRegisters: true }));
  }
  console.log('PASS nested public x86 SaveDC/RestoreDC restores two asymmetric brush origins with five literal whole images');
}
main().catch(error => { console.error(error.stack || error); process.exitCode = 1; });
