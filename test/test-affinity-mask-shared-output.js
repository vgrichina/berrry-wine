#!/usr/bin/env node
'use strict';
// Windows 98 game/API compatibility in the emulator; no real user input.
// https://learn.microsoft.com/en-us/windows/win32/api/winbase/nf-winbase-getprocessaffinitymask
// Explicit guest machine contract: one logical CPU (CPU 0), current process
// runnable on that CPU. This is the emulator's fixed configuration, independent
// of the physical host's CPU count. Do not change process or thread affinity.
const { checkLoadPeEntry } = require('../lib/process-boot');
const CPU = Object.freeze({ count: 1, systemMask: 1, processMask: 1 });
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
    const process = api('GetCurrentProcess'); assert.equal(process, 0xffffffff);
    const processID = api('GetCurrentProcessId'); assert(processID);
    const info = alloc(64);
    const topology = () => {
      const expected = Buffer.alloc(64, 0x93); put(info, expected);
      api('GetSystemInfo', info + 12);
      assert.equal(e.guest_read32(info + 12 + 16) >>> 0, CPU.systemMask, 'configured CPU 0 active');
      assert.equal(e.guest_read32(info + 12 + 20) >>> 0, CPU.count, 'configured one logical CPU');
      assert.deepEqual(bytes(info, 12), expected.subarray(0, 12));
      assert.deepEqual(bytes(info + 48, 16), expected.subarray(48));
      return bytes(info + 12, 36);
    };
    const initialTopology = topology();
    heap = api('HeapCreate', 0x04000000, 4096, 0); assert(heap);
    const sharedAlloc = n => {
      const p = api('HeapAlloc', heap, 8, n); assert(p); sharedAllocations.push(p);
      assert(p >= 0x80000000 && p < 0x81000000, 'actual allocated HEAP_SHARED address');
      assert.equal(api('HeapSize', heap, 0, p), n);
      assert.equal(api('HeapValidate', heap, 0, p), 1); return p;
    };
    // Independent output allocations catch pointer swaps and accidental bulk
    // writes. Neither output's expected value is learned from the other call.
    const linear = [alloc(48), alloc(48)], shared = [sharedAlloc(48), sharedAlloc(48)];
    assert(linear.every(p => p < 0x80000000), 'process-linear controls');
    const all = [...linear, ...shared]; assert.equal(new Set(all).size, 4);
    const unrelated = sharedAlloc(73);
    const decoy = Buffer.from(Array.from({ length: 73 }, (_, i) => (0xe3 + i * 7) & 255));
    put(unrelated, decoy);
    for (const [label, active, inactive] of [['linear', linear, shared], ['shared', shared, linear]]) {
      const expected = all.map((p, index) => {
        const b = Buffer.from(Array.from({ length: 48 }, (_, i) => (0x53 + i * 17 + index * 29 + queries * 11) & 255));
        put(p, b); return b;
      });
      expected[all.indexOf(active[0])].writeUInt32LE(CPU.processMask, 16);
      expected[all.indexOf(active[1])].writeUInt32LE(CPU.systemMask, 28);
      assert.notEqual(api('GetProcessAffinityMask', process, active[0] + 16, active[1] + 28), 0,
        label + ' public affinity query succeeds');
      all.forEach((p, i) => assert.deepEqual(bytes(p, 48), expected[i], label + ' full allocation ' + i));
      assert.deepEqual(bytes(unrelated, 73), decoy, 'complete unrelated shared allocation unchanged');
      assert.equal(e.guest_read32(active[0] + 16) >>> 0, CPU.processMask, 'independent process mask');
      assert.equal(e.guest_read32(active[1] + 28) >>> 0, CPU.systemMask, 'independent system mask');
      assert.equal((CPU.processMask & ~CPU.systemMask) >>> 0, 0, 'documented subset relationship');
      queries++;
      console.log(JSON.stringify({ label, processMask: CPU.processMask, systemMask: CPU.systemMask,
        allocationBytes: 48, outputBytesPerCell: 4, inactiveAllocations: inactive.length, fullGuards: true }));
    }
    assert.deepEqual(topology(), initialTopology, 'query preserves guest machine topology');
    assert.equal(api('GetCurrentProcessId'), processID, 'same guest process');
    assert.equal(api('GetCurrentProcess'), process, 'same current process pseudo-handle');
    for (const p of sharedAllocations) assert.equal(api('HeapValidate', heap, 0, p), 1);
    assert.equal(queries, 2);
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
    } finally { if (hostCtx.stopAudio) hostCtx.stopAudio(); }
  }
  console.log(JSON.stringify({ passed: true, calls, queries, cpu: CPU, fullGuards: true,
    stdcall: true, nonvolatiles: true, resourcesClosed: true,
    moduleSHA256: crypto.createHash('sha256').update(wasm).digest('hex') }));
}
main().catch(error => { console.error(error.stack || error); process.exitCode = 1; });
