#!/usr/bin/env node
'use strict';

// Windows 98 emulator compatibility: one authored public CPU surface fill.
// https://learn.microsoft.com/en-us/windows/win32/api/wingdi/nf-wingdi-extfloodfill
const { checkLoadPeEntry } = require('../lib/process-boot');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const crypto = require('node:crypto');
const { bootRenderHarness } = require('./render-helper');
const { makeFixture, iat } = require('../tools/kernel32-native-fixture');

async function main() {
  const wasm = fs.readFileSync(process.argv[2] || 'build/wine-assembly.wasm');
  const moduleSha256 = crypto.createHash('sha256').update(wasm).digest('hex');
  const { exports: e, memory, hostCtx } = await bootRenderHarness({
    fonts: 'none', prebuiltModule: new WebAssembly.Module(wasm),
  });
  assert.equal(memory.buffer.byteLength, 512 * 1024 * 1024);
  const pe = makeFixture();
  new Uint8Array(memory.buffer).set(pe, e.get_staging());
  assert(checkLoadPeEntry(e.load_pe(pe.length))); e.set_api_log(0);
  const allocations = [];
  const alloc = n => { const p = e.guest_alloc(n) >>> 0; assert(p); allocations.push(p); return p; };
  const w = (p, v) => e.guest_write32(p, v), r = p => e.guest_read32(p) >>> 0;
  const string = s => {
    const b = Buffer.from(s + '\0'), p = alloc(b.length);
    b.forEach((v, i) => e.guest_write8(p + i, v)); return p;
  };
  const stack = alloc(4096) + 2048, code = alloc(128), entries = {};
  let calls = 0;
  function call(entry, args) {
    const body = [], dword = v => {
      const b = Buffer.alloc(4); b.writeUInt32LE(v >>> 0); body.push(...b);
    };
    for (const arg of args.slice().reverse()) { body.push(0x68); dword(arg); }
    body.push(0xb8); dword(entry); body.push(0xff, 0xd0, 0xc3);
    assert(body.length <= 128);
    body.forEach((v, i) => e.guest_write8(code + i, v));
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
        assert(outcome && !outcome.terminal);
      }
    }
    assert.equal(e.get_eip(), 0, 'public x86 call returns within fixed budget');
    assert.equal(e.get_esp() >>> 0, stack + 4, 'stdcall ESP');
    assert.equal(r(lowGuard), 0x1234abcd); assert.equal(r(stack + 4), 0xabcd1234);
    assert.deepEqual(args.map((_, i) => r(argBase + i * 4)), args.map(v => v >>> 0));
    for (const [reg, value] of Object.entries(saved)) assert.equal(e[`get_${reg}`]() >>> 0, value);
    assert.equal(e.guest_span_cursor_bytes(), 0, 'no retained guest spans');
    calls++; return e.get_eax() >>> 0;
  }
  const dll = call(r(iat('LoadLibraryA')), [string('gdi32.dll')]); assert(dll);
  function api(name, ...args) {
    if (!entries[name]) {
      entries[name] = call(r(iat('GetProcAddress')), [dll, string(name)]); assert(entries[name], name);
    }
    return call(entries[name], args);
  }
  entries.ExtFloodFill = call(r(iat('GetProcAddress')), [dll, string('ExtFloodFill')]);
  assert(entries.ExtFloodFill, 'public ExtFloodFill export');
  const dc = api('CreateCompatibleDC', 0); assert(dc);
  const bmi = alloc(48), out = alloc(12), width = 7, height = 6;
  const bmiWords = [0x1234abcd, 40, width, (-height) >>> 0, 1 | (32 << 16), 0, 0, 0, 0, 0, 0, 0xabcd1234];
  bmiWords.forEach((v, i) => w(bmi + i * 4, v));
  [0x1234abcd, 0xcccccccc, 0xabcd1234].forEach((v, i) => w(out + i * 4, v));
  const bitmap = api('CreateDIBSection', dc, bmi + 4, 0, out + 4, 0, 0); assert(bitmap);
  assert.equal(r(out), 0x1234abcd); assert.equal(r(out + 8), 0xabcd1234);
  const bits = r(out + 4); assert(bits);
  const oldBitmap = api('SelectObject', dc, bitmap); assert(oldBitmap);
  const brush = api('CreateSolidBrush', 0x00912bd7); assert(brush);
  const oldBrush = api('SelectObject', dc, brush); assert(oldBrush);
  // Two initial RGB colors, with repeated target color behind solid barriers.
  // DIB pixels use 0xRRGGBB; the public API takes COLORREF 0x00BBGGRR.
  const colors = { A: 0x153759, B: 0x2864b0, F: 0xd72b91 };
  const initial = ['BBBBBBB', 'BAABAAB', 'BABBAAB', 'BAAABAB', 'BBBBBBB', 'AABAABA'].join('');
  const expected = ['BBBBBBB', 'BFFBAAB', 'BFBBAAB', 'BFFFBAB', 'BBBBBBB', 'AABAABA'].join('');
  assert.equal(initial.length, width * height); assert.equal(expected.length, initial.length);
  const before = Array.from(initial, c => (0x7d000000 | colors[c]) >>> 0);
  before.forEach((v, i) => w(bits + i * 4, v));
  const net = e.heap_stat(0) - e.heap_stat(1);
  assert.notEqual(api('ExtFloodFill', dc, 1, 1, 0x00593715, 1), 0, 'FLOODFILLSURFACE succeeds');
  assert.equal(e.heap_stat(0) - e.heap_stat(1), net, 'flood-fill temporaries freed');
  const actual = Array.from(expected, (_, i) => r(bits + i * 4));
  assert.deepEqual(actual.map(v => v & 0xffffff), Array.from(expected, c => colors[c]), 'all 42 RGB pixels');
  let painted = 0;
  for (let i = 0; i < expected.length; i++) {
    if (expected[i] === 'F') painted++;
    else assert.equal(actual[i], before[i], 'all four barrier/disconnected bytes at pixel ' + i);
  }
  assert.equal(painted, 6);
  assert.deepEqual(bmiWords.map((_, i) => r(bmi + i * 4)), bmiWords, 'complete BITMAPINFO and guards unchanged');
  assert.deepEqual([r(out), r(out + 4), r(out + 8)], [0x1234abcd, bits, 0xabcd1234], 'output pointer and guards preserved');
  assert.equal(api('SelectObject', dc, oldBrush), brush);
  assert.equal(api('DeleteObject', brush), 1);
  assert.equal(api('SelectObject', dc, oldBitmap), bitmap);
  assert.equal(api('DeleteObject', bitmap), 1);
  assert.equal(api('DeleteDC', dc), 1);
  assert.equal(call(r(iat('FreeLibrary')), [dll]), 1);
  for (const p of allocations.reverse()) e.guest_free(p);
  hostCtx.vfs?.closeAllDiskHandles();
  hostCtx.stopAudio?.();
  console.log(JSON.stringify({ passed: true, moduleSha256, calls, floodFills: 1,
    width, height, rgbPixels: 42, paintedPixels: painted, unchangedBytes: 144,
    stdcall: true, nonvolatileRegisters: true, resourcesClosed: true }));
}
main().catch(error => { console.error(error.stack || error); process.exitCode = 1; });
