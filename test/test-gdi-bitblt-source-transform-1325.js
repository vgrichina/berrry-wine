#!/usr/bin/env node
'use strict';

const { checkLoadPeEntry } = require('../lib/process-boot');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const crypto = require('node:crypto');
const { bootRenderHarness } = require('./render-helper');
const { compileSrcWasm } = require('./compile-src');
const { makeFixture, iat } = require('../tools/kernel32-native-fixture');

// Windows 98 emulator compatibility: one positive-to-reflected source transition.
// Separate 4x3 DIBs; positive destination; literal in-bounds SRCCOPY pixels.
// https://learn.microsoft.com/en-us/windows/win32/api/wingdi/nf-wingdi-bitblt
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
    assert.deepEqual(read(code, body.length), Buffer.from(body), 'entire guest caller code unchanged');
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
  const surfaces = [], put = (p, b) => b.forEach((v, i) => e.guest_write8(p + i, v));
  try {
    function dib() {
      const dc = api('CreateCompatibleDC', 0); assert(dc);
      const s = { dc, bitmap: 0, old: 0 }; surfaces.push(s);
      const header = Buffer.alloc(56, 0xa5), bmiArea = alloc(56), outArea = alloc(20);
      header.fill(0, 8, 48);
      header.writeUInt32LE(40, 8); header.writeInt32LE(4, 12); header.writeInt32LE(-3, 16);
      header.writeUInt32LE(1 | (32 << 16), 20);
      put(bmiArea, header); put(outArea, Buffer.alloc(20, 0xa5));
      s.bitmap = api('CreateDIBSection', dc, bmiArea + 8, 0, outArea + 8, 0, 0); assert(s.bitmap);
      s.bits = r(outArea + 8); assert(s.bits);
      const expectedOut = Buffer.alloc(20, 0xa5); expectedOut.writeUInt32LE(s.bits, 8);
      s.old = api('SelectObject', dc, s.bitmap); assert(s.old);
      s.check = () => {
        assert.deepEqual(read(bmiArea, 56), header, 'full immutable BITMAPINFO and guards');
        assert.deepEqual(read(outArea, 20), expectedOut, 'full pointer output and guards');
      };
      s.check(); return s;
    }
    const src = dib(), dst = dib();
    assert.notEqual(src.bits, dst.bits, 'separate nonoverlapping bitmaps');
    assert(Math.abs(src.bits - dst.bits) >= 4096, 'guard pages do not overlap');
    const source = Buffer.alloc(4096, 0x7d), before = Buffer.alloc(4096, 0x6b);
    // Row 1: A B C D. Origin (2,1) maps logical (0,0) onto C.
    // Positive width 2 samples C,D. Reflected width -2 samples C,B.
    // All four samples are in the legal 4x3 bitmap; no clipping or overlap.
    [0x00112233, 0x00445566, 0x00778899, 0x00aabbcc]
      .forEach((v, i) => source.writeUInt32LE(v, 16 + i * 4));
    put(src.bits, source); put(dst.bits, before);
    assert.equal(api('GetMapMode', dst.dc), 1, 'positive MM_TEXT destination');
    assert.equal(api('SetMapMode', src.dc, 8), 1);
    assert.equal(api('SetWindowExtEx', src.dc, 1, 1, 0), 1);
    assert.equal(api('SetViewportExtEx', src.dc, 1, 1, 0), 1);
    assert.equal(api('SetViewportOrgEx', src.dc, 2, 1, 0), 1);
    assert(api('SetStretchBltMode', dst.dc, 3));
    function copy(label, second) {
      assert.equal(api('BitBlt', dst.dc, 1, 1, 2, 1, src.dc, 0, 0, 0x00cc0020), 1);
      const expected = Buffer.from(before);
      expected.writeUInt32LE(0x00778899, 20);
      expected.writeUInt32LE(second, 24);
      console.log(JSON.stringify({ transition: label, actual: [r(dst.bits + 20), r(dst.bits + 24)],
        expected: [0x00778899, second], sourceUnchanged: read(src.bits, 4096).equals(source) }));
      assert.deepEqual(read(src.bits, 4096), source, 'entire source page unchanged');
      for (const s of surfaces) s.check();
      assert.deepEqual(read(dst.bits, 4096), expected,
        label + ': two literal pixels; all other DIB bytes and owned page tail unchanged');
    }
    copy('positive-source control', 0x00aabbcc);
    assert.equal(api('SetViewportExtEx', src.dc, -1, 1, 0), 1);
    copy('reflected-source transition', 0x00445566);
  } finally {
    for (const s of surfaces.reverse()) {
      if (s.old) assert.equal(api('SelectObject', s.dc, s.old), s.bitmap);
      if (s.bitmap) assert.equal(api('DeleteObject', s.bitmap), 1);
      assert.equal(api('DeleteDC', s.dc), 1);
    }
    assert.equal(call(r(iat('FreeLibrary')), [dll]), 1);
    assert.equal(e.guest_span_cursor_bytes(), 0);
    assert.equal(e.guest_span_overflow_count(), 0);
    for (const p of allocations.reverse()) e.guest_free(p);
    console.log(JSON.stringify({ resourcesClosed: true, calls }));
  }
  console.log(JSON.stringify({ passed: true, bitBltCalls: 2, checkedSourceBytes: 4096,
    checkedDestinationBytes: 4096, literalPixels: 2, fullStackGuards: true,
    stdcall: true, nonvolatiles: true }));
}
main().catch(error => { console.error(error.stack || error); process.exitCode = 1; });
