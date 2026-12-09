#!/usr/bin/env node
'use strict';

const { checkLoadPeEntry } = require('../lib/process-boot');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const crypto = require('node:crypto');
const { bootRenderHarness } = require('./render-helper');
const { makeFixture, iat } = require('../tools/kernel32-native-fixture');

// Emulated Windows game font/API compatibility. Reuse original CC0 fixture;
// public compiled-x86 calls and actual allocated HEAP_SHARED output.
async function main() {
  const wasm = fs.readFileSync(process.argv[2] || require('node:path').join(__dirname, '../build/wine-assembly.wasm'));
  console.log('module sha256', crypto.createHash('sha256').update(wasm).digest('hex'));
  const { exports: e, memory, hostCtx } = await bootRenderHarness({
    fonts: 'none', prebuiltModule: new WebAssembly.Module(wasm),
  });
  const fontBytes = fs.readFileSync(require('node:path').join(__dirname, 'fixtures/ttc-ebdt/bitmap.ttf'));
  assert.equal(crypto.createHash('sha256').update(fontBytes).digest('hex'),
    'd3592211c34594d3bb37e72c987dd05cd01f2c47210f508639ad43d4f1ebc81d');
  hostCtx.vfs.files.set('c:\\windows\\fonts\\bitmap.ttf', { data: new Uint8Array(fontBytes), attrs: 0x20 });
  const pe = makeFixture();
  new Uint8Array(memory.buffer).set(pe, e.get_staging());
  assert(checkLoadPeEntry(e.load_pe(pe.length))); e.set_api_log(0);
  const allocations = [];
  const alloc = n => { const p = e.guest_alloc(n) >>> 0; assert(p); allocations.push(p); return p; };
  const w = (p, v) => e.guest_write32(p, v), r = p => e.guest_read32(p) >>> 0;
  const string = s => {
    const b = Buffer.from(s + '\0', 'latin1'), p = alloc(b.length);
    b.forEach((v, i) => e.guest_write8(p + i, v)); return p;
  };
  const stackArea = alloc(4096), stack = stackArea + 2048, entries = {};
  const read = (p, n) => Buffer.from(Array.from({ length: n }, (_, i) => e.guest_read8(p + i)));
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
    for (let i = 0; i < 4096; i++) e.guest_write8(stackArea + i, 0xa5);
    w(lowGuard, 0x1234abcd); w(stack, 0); w(stack + 4, 0xabcd1234);
    const stackBefore = read(stackArea, 4096);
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
    assert.equal(e.get_eip(), 0, 'bounded guest return');
    assert.equal(e.get_esp() >>> 0, stack + 4, 'stdcall stack cleanup');
    assert.deepEqual(read(stackArea, argBase - 4 - stackArea), stackBefore.subarray(0, argBase - 4 - stackArea), 'entire lower stack guard');
    assert.deepEqual(read(stack, stackArea + 4096 - stack), stackBefore.subarray(stack - stackArea), 'entire upper stack guard');
    assert.equal(r(lowGuard), 0x1234abcd); assert.equal(r(stack + 4), 0xabcd1234);
    assert.deepEqual(args.map((_, i) => r(argBase + i * 4)), args.map(v => v >>> 0));
    for (const [reg, value] of Object.entries(saved)) assert.equal(e[`get_${reg}`]() >>> 0, value, reg);
    assert.equal(e.guest_span_cursor_bytes(), 0, 'every public return releases spans');
    assert.equal(e.guest_span_overflow_count(), 0, 'no span overflow');
    calls++; return e.get_eax() >>> 0;
  }
  let dll = 0, kernel = 0, heap = 0, shared = 0, sharedCrossing = 0, decoy = 0, font = 0, dc = 0, oldFont = null;
  function api(name, ...args) {
    if (!entries[name]) {
      entries[name] = call(r(iat('GetProcAddress')), [/^Heap/.test(name) ? kernel : dll, string(name)]);
      assert(entries[name], name + ' public export');
    }
    return call(entries[name], args);
  }
  try {
    dll = call(r(iat('LoadLibraryA')), [string('gdi32.dll')]); assert(dll);
    kernel = call(r(iat('GetModuleHandleA')), [string('kernel32.dll')]); assert(kernel);
    heap = api('HeapCreate', 0x04000000, 4096, 0); assert(heap);
    shared = api('HeapAlloc', heap, 8, 48); assert(shared);
    assert(shared >= 0x80000000 && shared < 0x81000000, 'allocated HEAP_SHARED authority address');
    assert.equal(api('HeapSize', heap, 0, shared), 48);
    assert.equal(api('HeapValidate', heap, 0, shared), 1);
    decoy = api('HeapAlloc', heap, 8, 73); assert(decoy && decoy !== shared);
    assert.equal(api('HeapSize', heap, 0, decoy), 73);
    assert.equal(api('HeapValidate', heap, 0, decoy), 1);
    for (let i = 0; i < 73; i++) e.guest_write8(decoy + i, (0xe3 + i * 7) & 255);
    const decoyBefore = read(decoy, 73);
    const linear = alloc(48); assert(linear < 0x80000000);
    sharedCrossing = api('HeapAlloc', heap, 8, 8192); assert(sharedCrossing);
    assert(sharedCrossing >= 0x80000000 && sharedCrossing < 0x81000000);
    assert.equal(api('HeapSize', heap, 0, sharedCrossing), 8192);
    assert.equal(api('HeapValidate', heap, 0, sharedCrossing), 1);
    const linearCrossing = alloc(8192); assert(linearCrossing < 0x80000000);
    // Leave six output bytes on each side of a guest page boundary, while
    // keeping guards inside both real allocations regardless of alignment.
    const crossingOffset = p => {
      let offset = 4096 - (p & 4095) - 6;
      if (offset < 16) offset += 4096;
      assert(offset >= 16 && offset + 12 + 16 <= 8192);
      assert.equal((p + offset) & 4095, 4090);
      return offset;
    };
    const destinations = [
      ['linear', linear, 48, 16],
      ['allocated HEAP_SHARED', shared, 48, 16],
      ['page-crossing linear', linearCrossing, 8192, crossingOffset(linearCrossing)],
      ['page-crossing allocated HEAP_SHARED', sharedCrossing, 8192, crossingOffset(sharedCrossing)],
    ];
    dc = api('CreateCompatibleDC', 0); assert(dc);
    font = api('CreateFontA', -12, 0, 0, 0, 400, 0, 0, 0, 0, 0, 0, 0, 0, string('Fixture Bitmap')); assert(font);
    oldFont = api('SelectObject', dc, font); assert(oldFont);
    assert.equal(api('GetCurrentObject', dc, 6), font);
    // head table starts at file byte 204; offset12 is magicNumber, flags,
    // unitsPerEm and the first four created-timestamp bytes. Literal oracle.
    const literal = Buffer.from('5f0f3cf5000303e800000000', 'hex'), results = [];
    const headRow = Array.from({ length: fontBytes.readUInt16BE(4) }, (_, i) => 12 + i * 16)
      .find(p => fontBytes.toString('ascii', p, p + 4) === 'head');
    assert.notEqual(headRow, undefined);
    assert.equal(fontBytes.readUInt32BE(headRow + 8), 204);
    assert.equal(fontBytes.readUInt32BE(headRow + 12), 54);
    assert.deepEqual(fontBytes.subarray(216, 228), literal, 'retained authored font oracle');
    for (const [, p, size] of destinations) {
      for (let i = 0; i < size; i++) e.guest_write8(p + i, (0x53 + i * 17) & 255);
    }
    for (const [label, p, size, offset] of destinations) {
      const inactive = destinations.filter(row => row[1] !== p)
        .map(([name, other, count]) => [name, other, read(other, count)]);
      const expected = read(p, size); literal.copy(expected, offset);
      assert.equal(api('GetFontData', dc, 0x64616568, 12, p + offset, 12), 12, label + ' byte count');
      assert.deepEqual(read(p, size), expected, label + ' literal table bytes and complete allocation guards');
      for (const [name, other, before] of inactive) {
        assert.deepEqual(read(other, before.length), before, name + ' entire inactive destination unchanged');
      }
      assert.deepEqual(read(decoy, 73), decoyBefore, 'entire unrelated shared allocation unchanged');
      assert.equal(api('GetCurrentObject', dc, 6), font, 'selected font preserved');
      results.push(read(p + offset, 12)); console.log(label, 'PASS', literal.toString('hex'));
    }
    assert.deepEqual(results[0], results[1], 'linear/shared agreement after independent literal checks');
    assert.deepEqual(results[2], results[3], 'page-crossing linear/shared agreement after literal checks');
    assert.equal(api('HeapValidate', heap, 0, shared), 1);
    assert.equal(api('HeapValidate', heap, 0, sharedCrossing), 1);
    assert.equal(api('HeapValidate', heap, 0, decoy), 1);
    console.log(JSON.stringify({ payloadPassed: true, calls, readbacks: 4, pageCrossingReadbacks: 2, table: 'head', offset: 12, bytes: 12,
      literalHex: literal.toString('hex'), fullAllocationGuards: true, inactiveAllocation: true,
      unrelatedAllocation: true, fullStackGuards: true, stdcall: true, nonvolatileRegisters: true }));
  } finally {
    const failures = [];
    const close = fn => { try { fn(); } catch (error) { failures.push(error); } };
    if (dc && oldFont !== null) close(() => assert.equal(api('SelectObject', dc, oldFont), font, 'restore selected font'));
    if (font) close(() => {
      assert.equal(api('DeleteObject', font), 1, 'delete authored font');
      assert.equal(api('GetObjectType', font), 0, 'font handle retired');
    });
    if (dc) close(() => assert.equal(api('DeleteDC', dc), 1));
    if (decoy) close(() => assert.equal(api('HeapFree', heap, 0, decoy), 1));
    if (shared) close(() => assert.equal(api('HeapFree', heap, 0, shared), 1));
    if (sharedCrossing) close(() => assert.equal(api('HeapFree', heap, 0, sharedCrossing), 1));
    if (heap) close(() => assert.equal(api('HeapDestroy', heap), 1));
    if (dll) close(() => assert.equal(call(r(iat('FreeLibrary')), [dll]), 1));
    for (const p of allocations.reverse()) close(() => e.guest_free(p));
    assert.equal(e.guest_span_cursor_bytes(), 0, 'final guest span closure');
    assert.equal(e.guest_span_overflow_count(), 0, 'final guest span overflow');
    if (failures.length) throw new AggregateError(failures, 'resource cleanup failed');
    console.log(JSON.stringify({ cleanupPassed: true, calls, fontDeleted: true, dcDeleted: true, sharedHeapClosed: true,
      dllClosed: true, guestAllocationsFreed: allocations.length, guestSpans: e.guest_span_cursor_bytes() }));
  }
}
main().catch(error => { console.error(error.stack || error); process.exitCode = 1; });
