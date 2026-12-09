#!/usr/bin/env node
'use strict';

const { checkLoadPeEntry } = require('../lib/process-boot');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const crypto = require('node:crypto');
const { bootRenderHarness } = require('./render-helper');
const { makeFixture, iat } = require('../tools/kernel32-native-fixture');

// Emulator pattern-brush rendering compatibility: public compiled-x86 POINT
// output after SetBrushOrgEx, with independent linear and allocated HEAP_SHARED
// destinations. This checks stored signed coordinates, not brush normalization.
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
        assert(outcome && !outcome.terminal, 'public DLL unload completed');
      }
    }
    assert.equal(e.get_eip(), 0, 'bounded guest return');
    assert.equal(e.get_esp() >>> 0, stack + 4, 'stdcall stack cleanup');
    assert.equal(r(lowGuard), 0x1234abcd); assert.equal(r(stack + 4), 0xabcd1234);
    assert.deepEqual(args.map((_, i) => r(argBase + i * 4)), args.map(v => v >>> 0));
    for (const [reg, value] of Object.entries(saved)) assert.equal(e[`get_${reg}`]() >>> 0, value, reg);
    assert.equal(e.guest_span_cursor_bytes(), 0, 'every public return releases spans');
    calls++; return e.get_eax() >>> 0;
  }
  const dll = call(r(iat('LoadLibraryA')), [string('gdi32.dll')]); assert(dll);
  const kernel = call(r(iat('GetModuleHandleA')), [string('kernel32.dll')]); assert(kernel);
  function api(name, ...args) {
    if (!entries[name]) {
      entries[name] = call(r(iat('GetProcAddress')), [/^Heap/.test(name) ? kernel : dll, string(name)]);
      assert(entries[name], name);
    }
    return call(entries[name], args);
  }
  let heap = 0, shared = 0, dc = 0;
  const observations = [];
  const bytes = p => Buffer.from(Array.from({ length: 40 }, (_, i) => e.guest_read8(p + i)));
  try {
    heap = api('HeapCreate', 0x04000000, 4096, 0); assert(heap);
    shared = api('HeapAlloc', heap, 8, 40); assert(shared);
    assert(shared >= 0x80000000 && shared < 0x81000000, 'allocated HEAP_SHARED authority address');
    assert.equal(api('HeapSize', heap, 0, shared), 40);
    assert.equal(api('HeapValidate', heap, 0, shared), 1);
    const linear = alloc(40);
    assert(linear < 0x80000000, 'independent process-linear control');
    dc = api('CreateCompatibleDC', 0); assert(dc);
    for (const [label, p] of [['linear', linear], ['shared', shared]]) {
      for (let i = 0; i < 40; i++) e.guest_write8(p + i, (i * 17 + (label === 'linear' ? 0x53 : 0xa7)) & 255);
    }
    const initial = [bytes(linear), bytes(shared)];
    assert.equal(api('SetBrushOrgEx', dc, -12345, 67890, 0), 1);
    assert.deepEqual(bytes(linear), initial[0], 'NULL previous POINT preserves linear allocation');
    assert.deepEqual(bytes(shared), initial[1], 'NULL previous POINT preserves shared allocation');
    const literal = Buffer.from('c7cfffff32090100', 'hex');
    for (const [label, p, other] of [['linear', linear, shared], ['shared', shared, linear]]) {
      const expected = bytes(p), otherBefore = bytes(other);
      literal.copy(expected, 16);
      const returned = api('GetBrushOrgEx', dc, p + 16);
      const actual = bytes(p), point = [actual.readInt32LE(16), actual.readInt32LE(20)];
      observations.push({ label, returned, point, hex: actual.subarray(16, 24).toString('hex'), exact: actual.equals(expected) });
      console.log(JSON.stringify(observations.at(-1)));
      assert.equal(returned, 1, 'BOOL success');
      assert.deepEqual(point, [-12345, 67890], 'literal signed POINT');
      assert.deepEqual(actual, expected, 'exact 8-byte POINT and all 32 surrounding guard bytes');
      assert.deepEqual(bytes(other), otherBefore, 'independent allocation untouched');
    }
  } finally {
    if (dc) assert.equal(api('DeleteDC', dc), 1);
    if (shared) {
      assert.equal(api('HeapValidate', heap, 0, shared), 1);
      assert.equal(api('HeapFree', heap, 0, shared), 1);
    }
    if (heap) assert.equal(api('HeapDestroy', heap), 1);
    assert.equal(call(r(iat('FreeLibrary')), [dll]), 1);
    assert.equal(e.guest_span_cursor_bytes(), 0);
    assert.equal(e.guest_span_overflow_count(), 0);
    for (const p of allocations.reverse()) e.guest_free(p);
    console.log(JSON.stringify({ resourcesClosed: true, calls }));
  }
  console.log(JSON.stringify({ passed: true, observations, guards: true, stdcall: true, nonvolatileRegisters: true }));
}
main().catch(error => { console.error(error.stack || error); process.exitCode = 1; });
