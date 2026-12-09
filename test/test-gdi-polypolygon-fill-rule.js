#!/usr/bin/env node
'use strict';

// One public x86 PolyPolygon: separate island plus same-direction nested hole.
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
    calls++; return e.get_eax() >>> 0;
  }
  const dll = call(r(iat('LoadLibraryA')), [string('gdi32.dll')]); assert(dll);
  const poly = call(r(iat('GetProcAddress')), [dll, string('PolyPolygon')]);
  if (!poly) {
    assert.equal(call(r(iat('FreeLibrary')), [dll]), 1);
    for (const p of allocations.reverse()) e.guest_free(p);
    console.log(JSON.stringify({ moduleSha256, missingPublicExport: 'PolyPolygon', calls, resourcesClosed: true }));
    assert(poly, 'GDI32 public PolyPolygon must resolve');
  }
  entries.PolyPolygon = poly;
  function api(name, ...args) {
    if (!entries[name]) {
      entries[name] = call(r(iat('GetProcAddress')), [dll, string(name)]); assert(entries[name], name);
    }
    const value = call(entries[name], args);
    assert.equal(e.guest_span_cursor_bytes(), 0, 'public call releases spans');
    return value;
  }
  const dc = api('CreateCompatibleDC', 0); assert(dc);
  const bmi = alloc(40), out = alloc(4), width = 12, height = 8;
  for (let i = 0; i < 40; i += 4) w(bmi + i, 0);
  w(bmi, 40); w(bmi + 4, width); w(bmi + 8, -height); w(bmi + 12, 1 | (32 << 16));
  const bitmap = api('CreateDIBSection', dc, bmi, 0, out, 0, 0); assert(bitmap);
  const bits = r(out); assert(bits);
  const oldBitmap = api('SelectObject', dc, bitmap); assert(oldBitmap);
  assert.equal(api('DeleteObject', bitmap), 0, 'selected bitmap guard stays active');
  const brush = api('CreateSolidBrush', 0x00912bd7); assert(brush);
  const oldBrush = api('SelectObject', dc, brush); assert(oldBrush);
  const oldPen = api('SelectObject', dc, api('GetStockObject', 8)); assert(oldPen); // NULL_PEN
  assert.equal(api('SetPolyFillMode', dc, 1), 1); // ALTERNATE
  assert.equal(api('MoveToEx', dc, 17, -9, 0), 1);
  // An unrelated closed path must survive this immediate draw.
  assert.equal(api('BeginPath', dc), 1);
  assert.equal(api('MoveToEx', dc, 17, -9, 0), 1);
  assert.equal(api('LineTo', dc, 19, -6), 1);
  assert.equal(api('EndPath', dc), 1);
  const pathPoints = alloc(16), pathTypes = alloc(4);
  assert.equal(api('GetPath', dc, pathPoints, pathTypes, 2), 2);
  const savedPath = Array.from({length:16}, (_,i) => e.guest_read8(pathPoints+i));
  const savedTypes = Array.from({length:2}, (_,i) => e.guest_read8(pathTypes+i));
  const A = 0x153759, B = 0x8ac246, C = 0xe6a13c, F = 0xd72b91;
  const initial = [
    A,B,C,A,B,C,A,B,C,A,B,C,
    B,C,A,B,C,A,B,C,A,B,C,A,
    C,A,B,C,A,B,C,A,B,C,A,B,
    A,B,C,A,B,C,A,B,C,A,B,C,
    B,C,A,B,C,A,B,C,A,B,C,A,
    C,A,B,C,A,B,C,A,B,C,A,B,
    A,B,C,A,B,C,A,B,C,A,B,C,
    B,C,A,B,C,A,B,C,A,B,C,A,
  ];
  initial.forEach((rgb, i) => w(bits + i * 4, ((0x40 + i) << 24) | rgb));
  const before = initial.map((_, i) => r(bits + i * 4));
  const points = alloc(96), counts = alloc(12);
  const vertices = [[1,1],[8,1],[8,7],[1,7], [3,2],[6,2],[6,5],[3,5], [9,4],[11,4],[11,6],[9,6]];
  vertices.forEach(([x,y], i) => { w(points + i * 8, x); w(points + i * 8 + 4, y); });
  [4,4,4].forEach((n,i) => w(counts + i * 4, n));
  const input = Array.from({length:24}, (_,i) => r(points+i*4));
  // call() retains its generated x86 stub until fixture teardown. Exclude
  // these explicitly owned guest allocations when checking API temporaries.
  const net = e.heap_stat(0) - e.heap_stat(1) - BigInt(allocations.length);
  assert.equal(api('PolyPolygon', dc, points, counts, 3), 1);
  assert.equal(e.heap_stat(0) - e.heap_stat(1) - BigInt(allocations.length), net, 'temporary allocations balanced');
  assert.deepEqual(Array.from({length:24}, (_,i) => r(points+i*4)), input, 'POINT input immutable');
  assert.deepEqual([r(counts),r(counts+4),r(counts+8)], [4,4,4], 'counts immutable');
  const expected = [
    A,B,C,A,B,C,A,B,C,A,B,C,
    B,F,F,F,F,F,F,F,A,B,C,A,
    C,F,F,C,A,B,F,F,B,C,A,B,
    A,F,F,A,B,C,F,F,C,A,B,C,
    B,F,F,B,C,A,F,F,A,F,F,A,
    C,F,F,F,F,F,F,F,B,F,F,B,
    A,F,F,F,F,F,F,F,C,A,B,C,
    B,C,A,B,C,A,B,C,A,B,C,A,
  ];
  assert.equal(expected.length, width * height);
  const actual = expected.map((_, i) => r(bits + i * 4) & 0xffffff);
  assert.deepEqual(actual, expected, '96 asymmetric literal RGB pixels, separate island and parity hole');
  let unchanged = 0;
  expected.forEach((rgb, i) => {
    if (rgb !== F) { assert.equal(r(bits + i * 4), before[i], 'all unchanged pixel bytes ' + i); unchanged++; }
  });
  assert.equal(unchanged, 59); // Nine hole pixels, fifty exterior pixels.
  const position = alloc(8);
  assert.equal(api('GetCurrentPositionEx', dc, position), 1);
  assert.deepEqual([r(position),r(position+4)], [19,(-6)>>>0], 'current position unchanged');
  assert.equal(api('GetPath', dc, pathPoints, pathTypes, 2), 2);
  assert.deepEqual(Array.from({length:16}, (_,i) => e.guest_read8(pathPoints+i)), savedPath);
  assert.deepEqual(Array.from({length:2}, (_,i) => e.guest_read8(pathTypes+i)), savedTypes);
  assert.equal(api('AbortPath', dc), 1);
  assert.equal(api('SelectObject', dc, oldPen), api('GetStockObject', 8));
  assert.equal(api('SelectObject', dc, oldBrush), brush);
  assert.equal(api('DeleteObject', brush), 1);
  assert.equal(api('SelectObject', dc, oldBitmap), bitmap);
  assert.equal(api('DeleteObject', bitmap), 1);
  assert.equal(api('DeleteDC', dc), 1);
  assert.equal(call(r(iat('FreeLibrary')), [dll]), 1);
  for (const p of allocations.reverse()) e.guest_free(p);
  console.log(JSON.stringify({ passed:true,moduleSha256,calls,draws:1,rgbPixels:96,paintedPixels:37,
    holePixels:9,exteriorPixels:50,unchangedBytes:236,stdcall:true,nonvolatileRegisters:true,
    selectedBitmapGuard:true,resourcesClosed:true,actual }));
}
main().catch(error => { console.error(error.stack || error); process.exitCode = 1; });
