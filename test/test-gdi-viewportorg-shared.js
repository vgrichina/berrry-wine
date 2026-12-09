#!/usr/bin/env node
'use strict';

const { checkLoadPeEntry } = require('../lib/process-boot');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const crypto = require('node:crypto');
const { bootRenderHarness } = require('./render-helper');
const { makeFixture, iat } = require('../tools/kernel32-native-fixture');

// Original-game rendering compatibility: execute public APIs as compiled x86.
// Literal signed POINTs distinguish the viewport from the window origin.
async function main() {
  const wasm = fs.readFileSync(process.argv[2] || require('node:path').join(__dirname, '../build/wine-assembly.wasm'));
  console.log('module sha256', crypto.createHash('sha256').update(wasm).digest('hex'));
  const { exports: e, memory } = await bootRenderHarness({
    fonts: 'none', prebuiltModule: new WebAssembly.Module(wasm),
  });
  const allocations = [];
  const alloc = n => { const p = e.guest_alloc(n) >>> 0; assert(p); allocations.push(p); return p; };
  const read = (p, n) => Buffer.from(Array.from({ length: n }, (_, i) => e.guest_read8(p + i)));
  const put = (p, bytes) => bytes.forEach((v, i) => e.guest_write8(p + i, v));
  const w = (p, v) => e.guest_write32(p, v), r = p => e.guest_read32(p) >>> 0;
  const string = s => { const b = Buffer.from(s + '\0', 'latin1'), p = alloc(b.length); put(p, b); return p; };
  let stackArea, stack, calls = 0, queries = 0;
  const entries = {};
  function call(entry, args) {
    const body = [], dword = v => {
      const b = Buffer.alloc(4); b.writeUInt32LE(v >>> 0); body.push(...b);
    };
    for (const arg of args.slice().reverse()) { body.push(0x68); dword(arg); }
    body.push(0xb8); dword(entry); body.push(0xff, 0xd0, 0xc3);
    const code = alloc(body.length); put(code, body);
    put(stackArea, Buffer.alloc(4096, 0x5a)); w(stack, 0);
    const expectedStack = read(stackArea, 4096);
    args.slice().reverse().forEach((arg, i) => expectedStack.writeUInt32LE(arg >>> 0, 2048 - (i + 1) * 4));
    // CALL leaves its return address directly below the pushed arguments.
    expectedStack.writeUInt32LE((code + body.length - 1) >>> 0, 2048 - args.length * 4 - 4);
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
    assert.deepEqual(read(stackArea, 4096), expectedStack, 'full stack, arguments and return addresses');
    assert.deepEqual(read(code, body.length), Buffer.from(body), 'authored x86 unchanged');
    for (const [reg, value] of Object.entries(saved)) assert.equal(e[`get_${reg}`]() >>> 0, value, reg);
    assert.equal(e.guest_span_cursor_bytes(), 0, 'every public return releases spans');
    assert.equal(e.guest_span_overflow_count(), 0, 'no guest span overflow');
    calls++; return e.get_eax() >>> 0;
  }
  let dll = 0, kernel = 0, heap = 0, shared = 0, decoy = 0, dc = 0;
  const initialDCs = e.gdi_dc_state_used();
  function api(name, ...args) {
    if (!entries[name]) {
      entries[name] = call(r(iat('GetProcAddress')), [/^Heap/.test(name) ? kernel : dll, string(name)]);
      assert(entries[name], name + ' public export');
    }
    return call(entries[name], args);
  }
  try {
    const pe = makeFixture();
    new Uint8Array(memory.buffer).set(pe, e.get_staging());
    assert(checkLoadPeEntry(e.load_pe(pe.length))); e.set_api_log(0);
    stackArea = alloc(4096); stack = stackArea + 2048;
    dll = call(r(iat('LoadLibraryA')), [string('gdi32.dll')]); assert(dll);
    kernel = call(r(iat('GetModuleHandleA')), [string('kernel32.dll')]); assert(kernel);
    heap = api('HeapCreate', 0x04000000, 4096, 0); assert(heap);
    shared = api('HeapAlloc', heap, 8, 40); assert(shared);
    decoy = api('HeapAlloc', heap, 8, 73); assert(decoy);
    for (const [p, size] of [[shared, 40], [decoy, 73]]) {
      assert(p >= 0x80000000 && p < 0x81000000, 'allocated HEAP_SHARED authority address');
      assert.equal(api('HeapSize', heap, 0, p), size);
      assert.equal(api('HeapValidate', heap, 0, p), 1);
    }
    put(decoy, Buffer.from(Array.from({ length: 73 }, (_, i) => (0xc1 + i * 29) & 255)));
    const decoyBefore = read(decoy, 73), linear = alloc(40); assert(linear < 0x80000000);
    dc = api('CreateCompatibleDC', 0); assert(dc);
    assert.equal(api('SetWindowOrgEx', dc, 37, -91, 0), 1, 'independent window origin');
    assert.equal(api('SetViewportOrgEx', dc, -12345, 67890, 0), 1, 'authored viewport origin');
    for (const [phase, hex] of [['authored', 'c7cfffff32090100'], ['offset', 'eccfffff13a80000']]) {
      // +37,-24863 yields POINT(-12308,43027), independently authored below.
      if (phase === 'offset') assert.equal(api('OffsetViewportOrgEx', dc, 37, -24863, 0), 1);
      const literal = Buffer.from(hex, 'hex'), results = [];
      for (const [label, p, other] of [['linear', linear, shared], ['allocated HEAP_SHARED', shared, linear]]) {
        put(p, Buffer.from(Array.from({ length: 40 }, (_, i) => (0x53 + i * 17) & 255)));
        const expected = read(p, 40), otherBefore = read(other, 40); literal.copy(expected, 16);
        assert.equal(api('GetViewportOrgEx', dc, p + 16), 1, phase + '/' + label + ' BOOL');
        assert.deepEqual(read(p, 40), expected, 'literal eight POINT bytes and all 32 guards');
        assert.deepEqual(read(other, 40), otherBefore, 'inactive destination unchanged');
        assert.deepEqual(read(decoy, 73), decoyBefore, 'unrelated shared allocation unchanged');
        results.push(read(p + 16, 8)); queries++;
        console.log(JSON.stringify({ phase, label, literalHex: hex, passed: true }));
      }
      assert.deepEqual(results[0], results[1], 'linear/shared agreement');
    }
    console.log(JSON.stringify({ passed: true, calls, queries, guards: true, stdcall: true, nonvolatileRegisters: true }));
  } finally {
    const failures = [], close = fn => { try { fn(); } catch (error) { failures.push(error); } };
    if (dc) close(() => assert.equal(api('DeleteDC', dc), 1));
    for (const p of [decoy, shared]) if (p) {
      close(() => assert.equal(api('HeapValidate', heap, 0, p), 1));
      close(() => assert.equal(api('HeapFree', heap, 0, p), 1));
    }
    if (heap) close(() => assert.equal(api('HeapDestroy', heap), 1));
    if (dll) close(() => assert.equal(call(r(iat('FreeLibrary')), [dll]), 1));
    for (const p of allocations.reverse()) close(() => e.guest_free(p));
    close(() => assert.equal(e.gdi_dc_state_used(), initialDCs, 'DC resource count restored'));
    close(() => assert.equal(e.guest_span_cursor_bytes(), 0, 'final guest span closure'));
    close(() => assert.equal(e.guest_span_overflow_count(), 0));
    if (failures.length) throw new AggregateError(failures, 'resource cleanup failed');
    console.log(JSON.stringify({ cleanupPassed: true, calls, dcClosed: true, sharedAllocationsFreed: [decoy, shared].filter(Boolean).length,
      heapClosed: true, dllClosed: true, guestAllocationsFreed: allocations.length, guestSpans: 0 }));
  }
}
main().catch(error => { console.error(error.stack || error); process.exitCode = 1; });
