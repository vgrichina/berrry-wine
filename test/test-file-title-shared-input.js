#!/usr/bin/env node
'use strict';
// Emulated Windows API compatibility for games; no real user input capture.
// Contract: https://learn.microsoft.com/en-us/windows/win32/api/commdlg/nf-commdlg-getfiletitlea
// Extends the published shared-output fixture with independent source/output placement.
// One ordinary authored path; no dialog, files, media or API overrides.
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
  const allocations = [], sharedAllocations = [], linearAllocations = [], entries = {};
  const allocationSizes = new Map();
  let dll = 0, comdlg = 0, heap = 0, linearHeap = 0, calls = 0, queries = 0, api, call;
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
    dll = call(e.guest_read32(iat('LoadLibraryA')), [str('kernel32.dll')]); assert(dll);
    comdlg = call(e.guest_read32(iat('LoadLibraryA')), [str('comdlg32.dll')]); assert(comdlg);
    api = (name, ...args) => {
      if (!entries[name]) {
        entries[name] = call(e.guest_read32(iat('GetProcAddress')),
          [name === 'GetFileTitleA' ? comdlg : dll, str(name)]);
        assert(entries[name], name + ' public export');
      }
      return call(entries[name], args);
    };
    heap = api('HeapCreate', 0x04000000, 4096, 0); assert(heap);
    linearHeap = api('HeapCreate', 0, 4096, 0); assert(linearHeap);
    assert.notEqual(heap, linearHeap, 'distinct shared and process-private heaps');
    const sharedAlloc = n => {
      const p = api('HeapAlloc', heap, 8, n); assert(p); sharedAllocations.push(p);
      assert(p >= 0x80000000 && p < 0x81000000, 'actual allocated HEAP_SHARED address');
      assert.equal(api('HeapSize', heap, 0, p), n);
      allocationSizes.set(p, n);
      assert.equal(api('HeapValidate', heap, 0, p), 1); return p;
    };
    const linearAlloc = n => {
      const p = api('HeapAlloc', linearHeap, 8, n); assert(p); linearAllocations.push(p);
      assert(p < 0x80000000, 'actual process-linear HeapAlloc address');
      const size = api('HeapSize', linearHeap, 0, p);
      assert(size >= n && size <= 4096, 'bounded private allocation includes requested bytes');
      allocationSizes.set(p, size);
      assert.equal(api('HeapValidate', linearHeap, 0, p), 1); return p;
    };
    const linear = linearAlloc(64), shared = sharedAlloc(64), unrelated = sharedAlloc(73);
    const sources = [['linear', linearAlloc(64)], ['shared', sharedAlloc(64)]];
    assert(sources[0][1] < 0x80000000, 'process-linear source control');
    assert.equal(new Set([linear, shared, unrelated, ...sources.map(([, p]) => p)]).size, 5, 'distinct live allocations');
    assert(linear < 0x80000000, 'process-linear control'); assert.notEqual(shared, unrelated);
    put(linear, Buffer.alloc(allocationSizes.get(linear), 0xc3)); put(shared, Buffer.alloc(64, 0x97));
    const decoy = Buffer.from(Array.from({ length: 73 }, (_, i) => (0xe3 + i * 7) & 255));
    put(unrelated, decoy);
    const sourceExpected = new Map();
    for (const [, p] of sources) {
      const expected = Buffer.alloc(allocationSizes.get(p), 0xb9);
      Buffer.from('C:\\SAVE\\ONE.DAT\0', 'ascii').copy(expected, 16);
      sourceExpected.set(p, expected); put(p, expected);
    }
    const literal = Buffer.from([0x4f, 0x4e, 0x45, 0x2e, 0x44, 0x41, 0x54, 0]);
    const readbacks = [];
    for (const [sourceLabel, source] of sources) {
      for (const [outputLabel, p, inactive] of [['linear', linear, shared], ['shared', shared, linear]]) {
        for (const capacity of [8, 16]) {
          const label = sourceLabel + '-source/' + outputLabel + '-output/capacity-' + capacity;
          const expected = Buffer.from(Array.from({ length: allocationSizes.get(p) }, (_, i) => (0x53 + i * 17 + queries * 29) & 255));
          put(p, expected);
          const inactiveBefore = bytes(inactive, allocationSizes.get(inactive));
          literal.copy(expected, 24);
          const value = api('GetFileTitleA', source + 16, p + 24, capacity);
          // The public ABI returns SHORT; the upper half of EAX is unspecified.
          assert.equal((value << 16) >> 16, 0, label + ' documented success SHORT');
          assert.deepEqual(bytes(p, expected.length), expected, label + ' complete allocation, exact text/NUL, spare capacity and guards');
          assert.deepEqual(bytes(inactive, inactiveBefore.length), inactiveBefore, label + ' full inactive output unchanged');
          assert.deepEqual(bytes(unrelated, 73), decoy, label + ' full unrelated shared allocation unchanged');
          for (const [name, address] of sources) {
            assert.deepEqual(bytes(address, sourceExpected.get(address).length), sourceExpected.get(address), label + ' full ' + name + ' source allocation unchanged');
          }
          readbacks.push(bytes(p + 24, 8)); queries++;
          console.log(JSON.stringify({ source: sourceLabel, output: outputLabel, shortReturn: 0,
            literal: 'ONE.DAT', nul: true, capacity, fullAllocation: true }));
        }
      }
    }
    for (const value of readbacks) assert.deepEqual(value, literal, 'each placement independently matches literal');
    for (const p of sharedAllocations) assert.equal(api('HeapValidate', heap, 0, p), 1);
    for (const p of linearAllocations) assert.equal(api('HeapValidate', linearHeap, 0, p), 1);
    assert.equal(queries, 8);
  } finally {
    try {
      const errors = [], clean = f => { try { f(); } catch (error) { errors.push(error); } };
      for (const p of sharedAllocations.reverse()) clean(() => assert.equal(api('HeapFree', heap, 0, p), 1));
      for (const p of linearAllocations.reverse()) clean(() => assert.equal(api('HeapFree', linearHeap, 0, p), 1));
      if (heap) clean(() => assert.equal(api('HeapDestroy', heap), 1));
      if (linearHeap) clean(() => assert.equal(api('HeapDestroy', linearHeap), 1));
      if (comdlg) clean(() => assert.equal(call(e.guest_read32(iat('FreeLibrary')), [comdlg]), 1));
      if (dll) clean(() => assert.equal(call(e.guest_read32(iat('FreeLibrary')), [dll]), 1));
      for (const p of allocations.reverse()) clean(() => e.guest_free(p));
      assert.deepEqual(errors, [], 'all cleanup operations succeeded');
      assert.equal(e.guest_span_cursor_bytes(), 0, 'final spans closed');
      console.log('cleanup PASS shared and linear allocations/heaps/DLL/guest allocations');
    } finally { if (hostCtx.stopAudio) hostCtx.stopAudio(); }
  }
  console.log(JSON.stringify({ passed: true, calls, queries, fullGuards: true,
    stdcall: true, nonvolatiles: true, resourcesClosed: true,
    moduleSHA256: crypto.createHash('sha256').update(wasm).digest('hex') }));
}
main().catch(error => { console.error(error.stack || error); process.exitCode = 1; });


