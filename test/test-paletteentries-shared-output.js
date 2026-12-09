#!/usr/bin/env node
'use strict';

const { checkLoadPeEntry } = require('../lib/process-boot');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const crypto = require('node:crypto');
const { bootRenderHarness } = require('./render-helper');
const { makeFixture, iat } = require('../tools/kernel32-native-fixture');

// Emulated Windows game palette compatibility. Public compiled-x86 API exports,
// literal authored RGB/flags, actual allocated HEAP_SHARED output and linear control.
async function main() {
  const wasm = fs.readFileSync(process.argv[2] || require('node:path').join(__dirname, '../build/wine-assembly.wasm'));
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
    calls++; return e.get_eax() >>> 0;
  }
  let dll = 0, kernel = 0, heap = 0, shared = 0, decoy = 0, palette = 0;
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
    // LOGPALETTE v0x0300, five entries, deliberately distinct surrounding colors.
    // Requested entries 1..3: RGB 17/43/91 flags0, 127/19/233 RESERVED,
    // 201/83/37 NOCOLLAPSE. Bytes are red, green, blue, flags, not COLORREF.
    const authored = Buffer.from('00030500090b0d00112b5b007f13e901c9532504dfe3e500', 'hex');
    const input = alloc(authored.length);
    authored.forEach((v, i) => e.guest_write8(input + i, v));
    palette = api('CreatePalette', input); assert(palette, 'public authored palette');
    assert.equal(api('GetObjectType', palette), 5, 'OBJ_PAL');
    assert.deepEqual(read(input, authored.length), authored, 'CreatePalette preserves input');
    const literal = Buffer.from('112b5b007f13e901c9532504', 'hex'), results = [];
    for (const [label, p, other] of [['linear', linear, shared], ['allocated HEAP_SHARED', shared, linear]]) {
      for (let i = 0; i < 48; i++) e.guest_write8(p + i, (0x53 + i * 17) & 255);
      const expected = read(p, 48), otherBefore = read(other, 48); literal.copy(expected, 16);
      assert.equal(api('GetPaletteEntries', palette, 1, 3, p + 16), 3, label + ' entry count');
      assert.deepEqual(read(p, 48), expected, label + ' literal RGB/flags and complete 36 guard bytes');
      assert.deepEqual(read(other, 48), otherBefore, 'entire inactive destination unchanged');
      assert.deepEqual(read(decoy, 73), decoyBefore, 'entire unrelated shared allocation unchanged');
      assert.deepEqual(read(input, authored.length), authored, 'logical palette input unchanged');
      results.push(read(p + 16, 12)); console.log(label, 'PASS', literal.toString('hex'));
    }
    assert.deepEqual(results[0], results[1], 'linear/shared agreement after independent literal checks');
    assert.equal(api('HeapValidate', heap, 0, shared), 1);
    assert.equal(api('HeapValidate', heap, 0, decoy), 1);
    console.log(JSON.stringify({ passed: true, calls, readbacks: 2, start: 1, entries: 3,
      literalHex: literal.toString('hex'), fullAllocationGuards: true, inactiveAllocation: true,
      unrelatedAllocation: true, fullStackGuards: true, stdcall: true, nonvolatileRegisters: true }));
  } finally {
    const failures = [];
    const close = fn => { try { fn(); } catch (error) { failures.push(error); } };
    if (palette) close(() => {
      assert.equal(api('DeleteObject', palette), 1, 'delete authored palette');
      assert.equal(api('GetObjectType', palette), 0, 'palette handle retired');
    });
    if (decoy) close(() => assert.equal(api('HeapFree', heap, 0, decoy), 1));
    if (shared) close(() => assert.equal(api('HeapFree', heap, 0, shared), 1));
    if (heap) close(() => assert.equal(api('HeapDestroy', heap), 1));
    if (dll) close(() => assert.equal(call(r(iat('FreeLibrary')), [dll]), 1));
    for (const p of allocations.reverse()) close(() => e.guest_free(p));
    assert.equal(e.guest_span_cursor_bytes(), 0, 'final guest span closure');
    if (failures.length) throw new AggregateError(failures, 'resource cleanup failed');
    console.log(JSON.stringify({ cleanupPassed: true, calls, paletteDeleted: true, sharedHeapClosed: true,
      dllClosed: true, guestAllocationsFreed: allocations.length, guestSpans: e.guest_span_cursor_bytes() }));
  }
}
main().catch(error => { console.error(error.stack || error); process.exitCode = 1; });
