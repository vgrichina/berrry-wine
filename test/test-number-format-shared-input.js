#!/usr/bin/env node
'use strict';
// Windows 98 game/API compatibility in the emulator; no real user input.
// Independent actual HEAP_SHARED placement for each explicit positive input and output.
// Adopts the existing formatter; literal oracle, no host number formatting.
// https://learn.microsoft.com/en-us/windows/win32/api/winnls/ns-winnls-numberfmta
// https://learn.microsoft.com/en-us/windows/win32/api/winnls/nf-winnls-getnumberformata
const { checkLoadPeEntry } = require('../lib/process-boot');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { bootRenderHarness } = require('./render-helper');
const { makeFixture, iat } = require('../tools/kernel32-native-fixture');

async function main() {
  const wasm = fs.readFileSync(process.argv[2] || path.join(__dirname, '../build/wine-assembly.wasm'));
  const { exports: e, memory, hostCtx } = await bootRenderHarness({
    fonts: 'none', prebuiltModule: new WebAssembly.Module(wasm),
  });
  const allocations = [], sharedAllocations = [], entries = {};
  let dll = 0, heap = 0, calls = 0, queries = 0, api, call, savedLastError;
  const put = (p, b) => b.forEach((v, i) => e.guest_write8(p + i, v));
  const bytes = (p, n) => Buffer.from(Array.from({ length: n }, (_, i) => e.guest_read8(p + i)));
  const alloc = n => { const p = e.guest_alloc(n) >>> 0; assert(p); allocations.push(p); return p; };
  const str = s => { const b = Buffer.from(s + '\0'); const p = alloc(b.length); put(p, b); return p; };
  try {
    const pe = makeFixture();
    new Uint8Array(memory.buffer).set(pe, e.get_staging());
    assert(checkLoadPeEntry(e.load_pe(pe.length)), 'authored PE process'); e.set_api_log(0);
    const stackBase = alloc(4096), stack = stackBase + 2048, pc = alloc(128);
    call = (entry, args) => {
      const body = [], word = v => { const b = Buffer.alloc(4); b.writeUInt32LE(v >>> 0); body.push(...b); };
      for (const v of args.slice().reverse()) { body.push(0x68); word(v); }
      body.push(0xba); word(entry); body.push(0xff, 0xd2, 0xc3);
      assert(body.length <= 128); put(pc, body);
      const expected = Buffer.alloc(4096, 0x6d);
      put(stackBase, expected); expected.writeUInt32LE(0, 2048);
      args.forEach((v, i) => expected.writeUInt32LE(v >>> 0, 2048 - args.length * 4 + i * 4));
      expected.writeUInt32LE(pc + body.length - 1, 2048 - args.length * 4 - 4);
      e.guest_write32(stack, 0);
      const saved = { ebx: 0x12345678, ebp: 0x456789ab, esi: 0x23456789, edi: 0x3456789a };
      for (const [reg, value] of Object.entries(saved)) e['set_' + reg](value);
      e.set_eax(0x81234567); e.set_esp(stack); e.clear_yield(); e.set_eip(pc);
      for (let n = 0; n < 64 && e.get_eip(); n++) {
        e.run(64);
        if (e.get_yield_reason()) {
          assert.equal(e.get_yield_reason(), 5, 'only DLL unload yield');
          const outcome = require('../lib/dll-loader').serviceDllUnload({ exports: e, memoryBuffer: memory.buffer });
          assert(outcome && !outcome.terminal, 'DLL unload serviced');
        }
      }
      assert.equal(e.get_eip(), 0, 'finite compiled x86 return');
      assert.equal(e.get_esp() >>> 0, stack + 4, 'stdcall removes exactly all arguments');
      assert.deepEqual(bytes(stackBase, 4096), expected, 'complete call stack guards');
      for (const [reg, value] of Object.entries(saved)) assert.equal(e['get_' + reg]() >>> 0, value, reg);
      assert.equal(e.guest_span_cursor_bytes(), 0, 'no retained spans');
      assert.equal(e.guest_span_overflow_count(), 0, 'no span overflow');
      calls++; return e.get_eax() >>> 0;
    };
    savedLastError = call(e.guest_read32(iat('GetLastError')), []);
    dll = call(e.guest_read32(iat('LoadLibraryA')), [str('kernel32.dll')]); assert(dll);
    api = (name, ...args) => {
      if (!entries[name]) {
        entries[name] = call(e.guest_read32(iat('GetProcAddress')), [dll, str(name)]);
        assert(entries[name], name + ' public export');
      }
      return call(entries[name], args);
    };
    heap = api('HeapCreate', 0x04000000, 4096, 0); assert(heap);
    const sharedAlloc = n => {
      const p = api('HeapAlloc', heap, 8, n); assert(p); sharedAllocations.push(p);
      assert(p >= 0x80000000 && p < 0x81000000, 'actual allocated HEAP_SHARED address');
      assert.equal(api('HeapSize', heap, 0, p), n);
      assert.equal(api('HeapValidate', heap, 0, p), 1); return p;
    };
    const linear = alloc(64), shared = sharedAlloc(64), unrelated = sharedAlloc(73);
    assert(linear < 0x80000000, 'process-linear output');
    const decoy = Buffer.from(Array.from({ length: 73 }, (_, i) => (0xe3 + i * 7) & 255));
    put(unrelated, decoy);
    const inputs = [];
    const pair = (size, fill, contents) => [false, true].map(isShared => {
      const p = isShared ? sharedAlloc(size) : alloc(size);
      assert.equal(p >= 0x80000000, isShared, 'independent input placement');
      const expected = Buffer.alloc(size, fill); contents.copy(expected, 16);
      put(p, expected); inputs.push({ p, expected }); return p + 16;
    });
    const values = pair(64, 0xa7, Buffer.from('1234.5\0'));
    const decimals = pair(48, 0xb9, Buffer.from('.\0'));
    const thousands = pair(48, 0xc3, Buffer.from(',\0'));
    // Each separator combination has its own linear/shared NUMBERFMTA pair.
    const formats = [];
    for (let d = 0; d < 2; d++) for (let t = 0; t < 2; t++) {
      const fields = Buffer.alloc(24);
      [2, 1, 3, decimals[d], thousands[t], 1].forEach((v, i) => fields.writeUInt32LE(v, i * 4));
      formats[d * 2 + t] = pair(64, 0xd5, fields);
    }
    assert.equal(new Set([linear, shared, unrelated, ...inputs.map(x => x.p)]).size,
      3 + inputs.length, 'all allocations distinct');
    const literal = Buffer.from('1,234.50\0', 'ascii');
    assert.equal(literal.length, 9);
    for (let mask = 0; mask < 32; mask++) {
      const v = mask & 1, f = (mask >> 1) & 1, d = (mask >> 2) & 1;
      const t = (mask >> 3) & 1, o = (mask >> 4) & 1;
      const p = o ? shared : linear, inactive = o ? linear : shared;
      for (const capacity of [0, 9, 13]) {
        const before = Buffer.from(Array.from({ length: 64 }, (_, i) => (0x53 + i * 17 + queries * 29) & 255));
        put(p, before);
        const inactiveBefore = bytes(inactive, 64), expected = Buffer.from(before);
        if (capacity) literal.copy(expected, 24);
        const result = api('GetNumberFormatA', 0x0409, 0, values[v], formats[d * 2 + t][f], p + 24, capacity);
        assert.equal(result, 9, 'mask ' + mask + ' capacity ' + capacity + ' count');
        assert.deepEqual(bytes(p, 64), expected, 'complete active output allocation including capacity tail');
        assert.deepEqual(bytes(inactive, 64), inactiveBefore, 'complete inactive output');
        assert.deepEqual(bytes(unrelated, 73), decoy, 'complete unrelated HEAP_SHARED decoy');
        for (const input of inputs) assert.deepEqual(bytes(input.p, input.expected.length), input.expected,
          'complete guarded active/inactive input allocation');
        queries++;
        console.log(JSON.stringify({ mask, valueShared: !!v, formatShared: !!f,
          decimalShared: !!d, thousandsShared: !!t, outputShared: !!o, capacity, result, passed: true }));
      }
    }
    for (const p of sharedAllocations) assert.equal(api('HeapValidate', heap, 0, p), 1);
    assert.equal(queries, 96);

  } finally {
    try {
      const errors = [], clean = f => { try { f(); } catch (error) { errors.push(error); } };
      for (const p of sharedAllocations.reverse()) clean(() => assert.equal(api('HeapFree', heap, 0, p), 1));
      if (heap) clean(() => assert.equal(api('HeapDestroy', heap), 1));
      if (dll) clean(() => assert.equal(call(e.guest_read32(iat('FreeLibrary')), [dll]), 1));
      if (savedLastError !== undefined) clean(() => {
        call(e.guest_read32(iat('SetLastError')), [savedLastError]);
        assert.equal(call(e.guest_read32(iat('GetLastError')), []), savedLastError, 'restore caller last error');
      });
      for (const p of allocations.reverse()) clean(() => e.guest_free(p));
      assert.deepEqual(errors, [], 'all cleanup operations succeeded');
      assert.equal(e.guest_span_cursor_bytes(), 0, 'final spans closed');
      assert.equal(e.guest_span_overflow_count(), 0, 'final span overflow zero');
      console.log('cleanup PASS shared allocations/heap/DLL/guest allocations/last error');
      console.log(JSON.stringify({ cleanup: true, calls, queries,
        stdcall: true, nonvolatiles: true, fullStackBytes: 4096,
        spanCursor: 0, spanOverflow: 0,
        moduleSHA256: crypto.createHash('sha256').update(wasm).digest('hex') }));
    } finally { if (hostCtx.stopAudio) hostCtx.stopAudio(); }
  }
  console.log(JSON.stringify({ passed: true, calls, queries, fullGuards: true,
    stdcall: true, nonvolatiles: true, resourcesClosed: true,
    moduleSHA256: crypto.createHash('sha256').update(wasm).digest('hex') }));
}
main().catch(error => { console.error(error.stack || error); process.exitCode = 1; });

