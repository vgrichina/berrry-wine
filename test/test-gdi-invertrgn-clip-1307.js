#!/usr/bin/env node
'use strict';

const { checkLoadPeEntry } = require('../lib/process-boot');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const crypto = require('node:crypto');
const { bootRenderHarness } = require('./render-helper');
const { compileSrcWasm } = require('./compile-src');
const { makeFixture, iat } = require('../tools/kernel32-native-fixture');

// Windows 98 emulator GDI compatibility: one clipped region on an authored DIB.
// https://learn.microsoft.com/en-us/windows/win32/api/wingdi/nf-wingdi-invertrgn
// https://learn.microsoft.com/en-us/windows/win32/api/wingdi/nf-wingdi-intersectcliprect
async function main() {
  const wasm = process.argv[2] ? fs.readFileSync(process.argv[2]) : compileSrcWasm();
  console.log('module sha256', crypto.createHash('sha256').update(wasm).digest('hex'));
  const { exports: e, memory } = await bootRenderHarness({
    fonts: 'none', prebuiltModule: new WebAssembly.Module(wasm),
  });
  const pe = makeFixture();
  new Uint8Array(memory.buffer).set(pe, e.get_staging());
  assert(checkLoadPeEntry(e.load_pe(pe.length))); e.set_api_log(0);
  const allocations = [];
  const alloc = n => { const p = e.guest_alloc(n) >>> 0; assert(p); allocations.push(p); return p; };
  const w = (p, v) => e.guest_write32(p, v), r = p => e.guest_read32(p) >>> 0;
  const read = (p, n) => Buffer.from(Array.from({ length: n }, (_, i) => e.guest_read8(p + i)));
  const string = s => {
    const b = Buffer.from(s + '\0', 'latin1'), p = alloc(b.length);
    b.forEach((v, i) => e.guest_write8(p + i, v)); return p;
  };
  const stackArea = alloc(4096), stack = stackArea + 2048, unrelated = alloc(64);
  for (let i = 0; i < 64; i++) e.guest_write8(unrelated + i, (17 * i + 83) & 255);
  const unrelatedBefore = read(unrelated, 64), entries = {};
  let calls = 0;
  function call(entry, args) {
    const body = [], dword = v => {
      const b = Buffer.alloc(4); b.writeUInt32LE(v >>> 0); body.push(...b);
    };
    for (const arg of args.slice().reverse()) { body.push(0x68); dword(arg); }
    body.push(0xb8); dword(entry); body.push(0xff, 0xd0, 0xc3);
    const code = alloc(body.length);
    body.forEach((v, i) => e.guest_write8(code + i, v));
    for (let i = 0; i < 4096; i++) e.guest_write8(stackArea + i, 0xa5);
    const argBase = stack - args.length * 4;
    w(stack, 0);
    const expectedStack = read(stackArea, 4096);
    args.forEach((v, i) => expectedStack.writeUInt32LE(v >>> 0, argBase - stackArea + i * 4));
    expectedStack.writeUInt32LE(code + body.length - 1, argBase - stackArea - 4);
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
    assert.equal(e.get_eip(), 0, 'bounded compiled x86 return');
    assert.equal(e.get_esp() >>> 0, stack + 4, 'stdcall cleanup');
    assert.deepEqual(read(stackArea, 4096), expectedStack, 'entire stack: only x86 pushes and CALL return address');
    assert.deepEqual(read(unrelated, 64), unrelatedBefore, 'entire unrelated allocation preserved');
    for (const [reg, value] of Object.entries(saved)) assert.equal(e[`get_${reg}`]() >>> 0, value, reg);
    assert.equal(e.guest_span_cursor_bytes(), 0);
    calls++; return e.get_eax() >>> 0;
  }
  const dll = call(r(iat('LoadLibraryA')), [string('gdi32.dll')]); assert(dll);
  function api(name, ...args) {
    if (!entries[name]) {
      entries[name] = call(r(iat('GetProcAddress')), [dll, string(name)]);
      assert(entries[name], name + ' public resolution');
    }
    return call(entries[name], args);
  }
  let dc = 0, bitmap = 0, region = 0, oldBitmap = 0;
  try {
    dc = api('CreateCompatibleDC', 0); assert(dc);
    const bmiArea = alloc(56), bmi = bmiArea + 8, outArea = alloc(20), out = outArea + 8;
    const put = (p, b) => b.forEach((v, i) => e.guest_write8(p + i, v));
    const header = Buffer.alloc(56, 0xa5);
    header.fill(0, 8, 48);
    header.writeUInt32LE(40, 8); header.writeInt32LE(5, 12); header.writeInt32LE(-4, 16);
    header.writeUInt32LE(1 | (24 << 16), 20);
    put(bmiArea, header); put(outArea, Buffer.alloc(20, 0xa5));
    bitmap = api('CreateDIBSection', dc, bmi, 0, out, 0, 0); assert(bitmap);
    const bits = r(out); assert(bits);
    const expectedOut = Buffer.alloc(20, 0xa5); expectedOut.writeUInt32LE(bits, 8);
    assert.deepEqual(read(outArea, 20), expectedOut, 'entire pointer output and guards');
    assert.deepEqual(read(bmiArea, 56), header, 'entire input header and guards');
    oldBitmap = api('SelectObject', dc, bitmap); assert(oldBitmap);
    // 5 BGR pixels (15 bytes) plus one authored padding byte in every row.
    const authored = Buffer.alloc(64, 0x7d);
    for (let y = 0; y < 4; y++) for (let x = 0; x < 5; x++)
      authored.set([0x33, 0x22, 0x11], y * 16 + x * 3);
    put(bits, authored);
    region = api('CreateRectRgn', 0, 1, 4, 4); assert(region);
    assert.equal(api('IntersectClipRect', dc, 2, 0, 5, 3), 2);
    const regionArea = alloc(64), regionOut = regionArea + 8;
    function regionData() {
      put(regionArea, Buffer.alloc(64, 0xa5));
      assert.equal(api('GetRegionData', region, 0, 0), 48);
      assert.equal(api('GetRegionData', region, 48, regionOut), 48);
      const expected = Buffer.alloc(64, 0xa5);
      [32, 1, 1, 16, 0, 1, 4, 4, 0, 1, 4, 4].forEach((v, i) => expected.writeInt32LE(v, 8 + i * 4));
      assert.deepEqual(read(regionArea, 64), expected, 'full region header, bounds, rectangle and guards');
      return read(regionOut, 48);
    }
    const before = regionData();
    assert.notEqual(api('InvertRgn', dc, region), 0);
    const expected = Buffer.from(authored);
    for (const y of [1, 2]) for (const x of [2, 3])
      expected.set([0xcc, 0xdd, 0xee], y * 16 + x * 3);
    assert.deepEqual(read(bits, 64), expected, 'only four intersection pixels complemented; all other bytes and row padding unchanged');
    assert.deepEqual(regionData(), before, 'InvertRgn preserves the region');
    assert.deepEqual(read(bmiArea, 56), header, 'input remains unchanged after drawing');
    assert.deepEqual(read(outArea, 20), expectedOut, 'pointer output remains unchanged after drawing');
  } finally {
    if (region) assert.equal(api('DeleteObject', region), 1);
    if (oldBitmap) assert.equal(api('SelectObject', dc, oldBitmap), bitmap);
    if (bitmap) assert.equal(api('DeleteObject', bitmap), 1);
    if (dc) assert.equal(api('DeleteDC', dc), 1);
    assert.equal(call(r(iat('FreeLibrary')), [dll]), 1);
    assert.equal(e.guest_span_cursor_bytes(), 0);
    assert.equal(e.guest_span_overflow_count(), 0);
    for (const p of allocations.reverse()) e.guest_free(p);
    console.log(JSON.stringify({ resourcesClosed: true, calls }));
  }
  console.log(JSON.stringify({ passed: true, invertCalls: 1, complementedPixels: 4,
    checkedDibBytes: 64, unchangedPaddingBytes: 4, regionUnchanged: true,
    fullStackGuards: true, stdcall: true, nonvolatiles: true }));
}
main().catch(error => { console.error(error.stack || error); process.exitCode = 1; });
