#!/usr/bin/env node
'use strict';

// Authored guest GDI compatibility fixture, no game or reference binary.
// https://learn.microsoft.com/en-us/windows/win32/api/wingdi/nf-wingdi-polypolyline
// PolyPolyline neither uses nor changes the current position.
const { checkLoadPeEntry } = require('../lib/process-boot');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const crypto = require('node:crypto');
const { bootRenderHarness } = require('./render-helper');
const { makeFixture, iat } = require('../tools/kernel32-native-fixture');

async function main() {
  const wasm = fs.readFileSync(process.argv[2] || 'build/wine-assembly.wasm');
  const moduleSha256 = crypto.createHash('sha256').update(wasm).digest('hex');
  const { exports: e, memory } = await bootRenderHarness({
    fonts: 'none', prebuiltModule: new WebAssembly.Module(wasm),
  });
  const pe = makeFixture();
  new Uint8Array(memory.buffer).set(pe, e.get_staging());
  assert(checkLoadPeEntry(e.load_pe(pe.length))); e.set_api_log(0);
  assert.equal(memory.buffer.byteLength, 512 * 1024 * 1024);
  const allocations = [];
  const alloc = n => { const p = e.guest_alloc(n) >>> 0; assert(p); allocations.push(p); return p; };
  const w = (p, v) => e.guest_write32(p, v), r = p => e.guest_read32(p) >>> 0;
  const string = s => {
    const b = Buffer.from(s + '\0'), p = alloc(b.length);
    b.forEach((v, i) => e.guest_write8(p + i, v)); return p;
  };
  const stack = alloc(4096) + 2048, entries = {};
  let calls = 0;
  function call(entry, args) {
    const body = [], dword = v => {
      const b = Buffer.alloc(4); b.writeUInt32LE(v >>> 0); body.push(...b);
    };
    for (const arg of args.slice().reverse()) { body.push(0x68); dword(arg); }
    body.push(0xb8); dword(entry); body.push(0xff, 0xd0, 0xc3);
    const code = alloc(body.length);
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
    assert.equal(e.get_eip(), 0, 'public thunk returns');
    assert.equal(e.get_esp() >>> 0, stack + 4, 'stdcall ESP');
    assert.equal(r(lowGuard), 0x1234abcd); assert.equal(r(stack + 4), 0xabcd1234);
    assert.deepEqual(args.map((_, i) => r(argBase + i * 4)), args.map(v => v >>> 0));
    for (const [reg, value] of Object.entries(saved)) assert.equal(e[`get_${reg}`]() >>> 0, value);
    assert.equal(e.guest_span_cursor_bytes(), 0, 'public call releases spans');
    calls++; return e.get_eax() >>> 0;
  }
  const dll = call(r(iat('LoadLibraryA')), [string('gdi32.dll')]); assert(dll);
  function api(name, ...args) {
    if (!entries[name]) {
      entries[name] = call(r(iat('GetProcAddress')), [dll, string(name)]); assert(entries[name], name);
    }
    return call(entries[name], args);
  }
  // Resolve the target before allocating drawing resources.
  entries.PolyPolyline = call(r(iat('GetProcAddress')), [dll, string('PolyPolyline')]);
  assert(entries.PolyPolyline, 'public PolyPolyline export');
  const dc = api('CreateCompatibleDC', 0); assert(dc);
  const bmi = alloc(40), bitsOut = alloc(12), width = 8, height = 6;
  for (let i = 0; i < 40; i += 4) w(bmi + i, 0);
  w(bmi, 40); w(bmi + 4, width); w(bmi + 8, -height); w(bmi + 12, 1 | (32 << 16));
  w(bitsOut, 0x1234abcd); w(bitsOut + 4, 0); w(bitsOut + 8, 0xabcd1234);
  const bitmap = api('CreateDIBSection', dc, bmi, 0, bitsOut + 4, 0, 0); assert(bitmap);
  assert.equal(r(bitsOut), 0x1234abcd); assert.equal(r(bitsOut + 8), 0xabcd1234);
  const bits = r(bitsOut + 4); assert(bits);
  const oldBitmap = api('SelectObject', dc, bitmap); assert(oldBitmap);
  const pen = api('CreatePen', 0, 1, 0x003c2b1a); assert(pen);
  const oldPen = api('SelectObject', dc, pen); assert(oldPen);
  assert.equal(api('MoveToEx', dc, 6, 2, 0), 1);
  const position = alloc(16);
  function checkPosition() {
    [0x1234abcd, 0xcccccccc, 0xcccccccc, 0xabcd1234].forEach((v,i) => w(position+i*4,v));
    assert.equal(api('GetCurrentPositionEx', dc, position + 4), 1);
    assert.deepEqual([0,4,8,12].map(i => r(position+i)),
      [0x1234abcd, 6, 2, 0xabcd1234], 'complete POINT and surrounding guards');
  }
  checkPosition();
  const B = 0x00765432, F = 0x001a2b3c;
  for (let i = 0; i < width * height; i++) w(bits + i * 4, B);
  const pointsBlock = alloc(40), points = pointsBlock + 4, countsBlock = alloc(16), counts = countsBlock + 4;
  const pointWords = [0x1234abcd, 1,1, 4,1, 2,4, 6,4, 0xabcd1234];
  pointWords.forEach((v,i) => w(pointsBlock+i*4,v));
  const countWords = [0x1234abcd, 2,2, 0xabcd1234];
  countWords.forEach((v,i) => w(countsBlock+i*4,v));
  const net = e.heap_stat(0) - e.heap_stat(1) - BigInt(allocations.length);
  assert.equal(api('PolyPolyline', dc, points, counts, 2), 1);
  assert.equal(e.heap_stat(0) - e.heap_stat(1) - BigInt(allocations.length), net, 'draw temporaries balanced');
  assert.deepEqual(pointWords.map((_,i) => r(pointsBlock+i*4)), pointWords, 'POINTs and guards unchanged');
  assert.deepEqual(countWords.map((_,i) => r(countsBlock+i*4)), countWords, 'DWORD counts and guards unchanged');
  // Endpoints are excluded. Both the inter-group bridge and a path from CP
  // (6,2) to the first vertex would change background entries in this literal.
  const expected = [
    B,B,B,B,B,B,B,B,
    B,F,F,F,B,B,B,B,
    B,B,B,B,B,B,B,B,
    B,B,B,B,B,B,B,B,
    B,B,F,F,F,F,B,B,
    B,B,B,B,B,B,B,B,
  ];
  assert.equal(expected.length, width * height);
  assert.deepEqual(expected.map((_,i) => r(bits+i*4)), expected, 'all 192 DIB bytes, no bridge or CP lead-in');
  checkPosition();
  assert.equal(api('SelectObject', dc, oldPen), pen);
  assert.equal(api('DeleteObject', pen), 1);
  assert.equal(api('SelectObject', dc, oldBitmap), bitmap);
  assert.equal(api('DeleteObject', bitmap), 1);
  assert.equal(api('DeleteDC', dc), 1);
  assert.equal(call(r(iat('FreeLibrary')), [dll]), 1);
  for (const p of allocations.reverse()) e.guest_free(p);
  console.log(JSON.stringify({ passed: true, moduleSha256, calls, draws: 1, pixels: 48,
    paintedPixels: 7, fullDibBytes: 192, currentPosition: [6,2], stdcall: true,
    nonvolatileRegisters: true, resourcesClosed: true }));
}
main().catch(error => { console.error(error.stack || error); process.exitCode = 1; });
