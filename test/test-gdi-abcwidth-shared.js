#!/usr/bin/env node
'use strict';
const { checkLoadPeEntry } = require('../lib/process-boot');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const crypto = require('node:crypto');
const { bootRenderHarness } = require('./render-helper');
const { makeFixture, iat } = require('../tools/kernel32-native-fixture');

// Original-game rendering compatibility through shipped compiled x86 calls.
// The emulator's authored OEM_FIXED_FONT contract is an 8-pixel cell, with
// ABC=(signed 0, unsigned 8, signed 0) for each ASCII character below. This is
// independent of queried results and native platform font metrics; see also
// test-wat-gdi-fixed-stock-font.js and test-char-abc-mapping.cjs.
async function main() {
  const wasm = fs.readFileSync(process.argv[2] || require('node:path').join(__dirname, '../build/wine-assembly.wasm'));
  console.log('module sha256', crypto.createHash('sha256').update(wasm).digest('hex'));
  const { exports: e, memory } = await bootRenderHarness({
    fonts: 'bitmap', prebuiltModule: new WebAssembly.Module(wasm),
  });
  const pe = makeFixture();
  new Uint8Array(memory.buffer).set(pe, e.get_staging());
  assert(checkLoadPeEntry(e.load_pe(pe.length))); e.set_api_log(0);
  const allocations = [];
  const alloc = n => { const p = e.guest_alloc(n) >>> 0; assert(p); allocations.push(p); return p; };
  const w = (p, v) => e.guest_write32(p, v), r = p => e.guest_read32(p) >>> 0;
  const bytes = (p, n) => Buffer.from(Array.from({ length: n }, (_, i) => e.guest_read8(p + i)));
  const put = (p, b) => b.forEach((v, i) => e.guest_write8(p + i, v));
  const string = s => { const b = Buffer.from(s + '\0', 'latin1'), p = alloc(b.length); put(p, b); return p; };
  const stackArea = alloc(4096), stack = stackArea + 2048, entries = {};
  let calls = 0;
  function call(entry, args) {
    const body = [], dword = v => { const b = Buffer.alloc(4); b.writeUInt32LE(v >>> 0); body.push(...b); };
    for (const arg of args.slice().reverse()) { body.push(0x68); dword(arg); }
    body.push(0xb8); dword(entry); body.push(0xff, 0xd0, 0xc3);
    const code = alloc(body.length); put(code, body);
    put(stackArea, Buffer.alloc(4096, 0x5a)); w(stack, 0);
    // PUSH arguments and CALL overwrite only this known part of the stack.
    const expectedStack = bytes(stackArea, 4096);
    args.forEach((v, i) => expectedStack.writeUInt32LE(v >>> 0, 2048 - args.length * 4 + i * 4));
    expectedStack.writeUInt32LE(code + body.length - 1, 2048 - args.length * 4 - 4);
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
    assert.deepEqual(bytes(stackArea, 4096), expectedStack, 'complete stack, arguments and guards');
    for (const [reg, value] of Object.entries(saved)) assert.equal(e[`get_${reg}`]() >>> 0, value, reg);
    assert.equal(e.guest_span_cursor_bytes(), 0, 'every public return releases spans');
    assert.equal(e.guest_span_overflow_count(), 0, 'no span overflow');
    calls++; return e.get_eax() >>> 0;
  }
  let dll = 0, kernel = 0, heap = 0, shared = 0, decoy = 0, dc = 0, oldFont = 0;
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
    // 36 output bytes, with 16-byte guards on both sides; no synthetic map.
    shared = api('HeapAlloc', heap, 8, 68); assert(shared);
    decoy = api('HeapAlloc', heap, 8, 97); assert(decoy);
    assert.notEqual(shared, decoy);
    for (const [p, n] of [[shared, 68], [decoy, 97]]) {
      assert(p >= 0x80000000 && p < 0x81000000, 'actual HEAP_SHARED address');
      assert.equal(api('HeapSize', heap, 0, p), n);
      assert.equal(api('HeapValidate', heap, 0, p), 1);
    }
    const linear = alloc(68); assert(linear < 0x80000000);
    dc = api('CreateCompatibleDC', 0); assert(dc);
    const font = api('GetStockObject', 10); assert(font, 'OEM_FIXED_FONT');
    oldFont = api('SelectObject', dc, font); assert(oldFont);
    const triples = [[0, 8, 0], [0, 8, 0], [0, 8, 0]];
    const literal = Buffer.from('000000000800000000000000000000000800000000000000000000000800000000000000', 'hex');
    assert.equal(literal.length, 36);
    let queries = 0;
    for (const name of ['GetCharABCWidthsA', 'GetCharABCWidthsW']) {
      for (const [label, p, other] of [['linear', linear, shared], ['allocated HEAP_SHARED', shared, linear]]) {
        for (const [index, [address, n]] of [[linear, 68], [shared, 68], [decoy, 97]].entries())
          put(address, Buffer.from(Array.from({ length: n }, (_, i) => (0x53 + index * 39 + i * 17) & 255)));
        const expected = bytes(p, 68), otherBefore = bytes(other, 68), decoyBefore = bytes(decoy, 97);
        literal.copy(expected, 16);
        assert.equal(api(name, dc, 65, 67, p + 16), 1, name + ' BOOL');
        const actual = bytes(p, 68);
        const abc = [0, 1, 2].map(i => [actual.readInt32LE(16 + i * 12), actual.readUInt32LE(20 + i * 12), actual.readInt32LE(24 + i * 12)]);
        assert.deepEqual(abc, triples, 'independently literal signed A / unsigned B / signed C');
        assert.deepEqual(actual, expected, 'all output bytes and all allocation guard bytes');
        assert.deepEqual(bytes(other, 68), otherBefore, 'other destination allocation untouched');
        assert.deepEqual(bytes(decoy, 97), decoyBefore, 'unrelated shared allocation untouched');
        console.log(JSON.stringify({ name, label, first: 65, last: 67, abc, hex: actual.subarray(16, 52).toString('hex') }));
        queries++;
      }
    }
    console.log(JSON.stringify({ passed: true, queries, calls, fullAllocationGuards: true, stdcall: true, nonvolatileRegisters: true }));
  } finally {
    const failures = [], close = fn => { try { fn(); } catch (error) { failures.push(error); } };
    if (dc && oldFont) close(() => assert(api('SelectObject', dc, oldFont)));
    if (dc) close(() => assert.equal(api('DeleteDC', dc), 1));
    // Stock objects are borrowed; restore selection, never delete the stock font.
    for (const p of [decoy, shared]) if (p) close(() => {
      assert.equal(api('HeapValidate', heap, 0, p), 1);
      assert.equal(api('HeapFree', heap, 0, p), 1);
    });
    if (heap) close(() => assert.equal(api('HeapDestroy', heap), 1));
    if (dll) close(() => assert.equal(call(r(iat('FreeLibrary')), [dll]), 1));
    for (const p of allocations.reverse()) close(() => e.guest_free(p));
    assert.equal(e.guest_span_cursor_bytes(), 0, 'final guest span closure');
    assert.equal(e.guest_span_overflow_count(), 0);
    if (failures.length) throw new AggregateError(failures, 'resource cleanup failed');
    console.log(JSON.stringify({ cleanupPassed: true, calls, dcClosed: true, sharedHeapClosed: true,
      dllClosed: true, guestAllocationsFreed: allocations.length, guestSpans: e.guest_span_cursor_bytes() }));
  }
}
main().catch(error => { console.error(error.stack || error); process.exitCode = 1; });
