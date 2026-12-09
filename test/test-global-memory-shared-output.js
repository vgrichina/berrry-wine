#!/usr/bin/env node
'use strict';

// Emulator game display compatibility: public compiled-x86 MONITORINFO output
// into a live HEAP_SHARED allocation, independent of VirtualAlloc mapping tests.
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
    fonts: 'none', width: 800, height: 600, prebuiltModule: new WebAssembly.Module(wasm),
  });
  const allocations = [], entries = {};
  let heap = 0, shared = 0, decoy = 0, kernel = 0, calls = 0, queries = 0;
  const put = (p, b) => b.forEach((v, i) => e.guest_write8(p + i, v));
  const bytes = (p, n) => Buffer.from(Array.from({ length: n }, (_, i) => e.guest_read8(p + i)));
  const alloc = n => { const p = e.guest_alloc(n) >>> 0; assert(p); allocations.push(p); return p; };
  const str = s => { const b = Buffer.from(s + '\0'); const p = alloc(b.length); put(p, b); return p; };
  try {
    const pe = makeFixture();
    new Uint8Array(memory.buffer).set(pe, e.get_staging());
    assert(checkLoadPeEntry(e.load_pe(pe.length)), 'initialize authored x86 PE process'); e.set_api_log(0);
    const stackBase = alloc(4096), stack = stackBase + 2048, pc = alloc(128);
    function call(entry, args) {
      const body = [], word = v => { const b = Buffer.alloc(4); b.writeUInt32LE(v >>> 0); body.push(...b); };
      for (const v of args.slice().reverse()) { body.push(0x68); word(v); }
      // Real PUSH/CALL/RET instructions enter the public resolver/thunk path.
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
      for (let n = 0; n < 32 && e.get_eip(); n++) {
        e.run(64);
        if (e.get_yield_reason()) {
          assert.equal(e.get_yield_reason(), 5, 'only DLL unload may yield');
          const outcome = require('../lib/dll-loader').serviceDllUnload({ exports: e, memoryBuffer: memory.buffer });
          assert(outcome && !outcome.terminal, 'public DLL unload completed');
        }
      }
      assert.equal(e.get_eip(), 0, 'finite x86 return');
      assert.equal(e.get_esp() >>> 0, stack + 4, 'stdcall removes exactly all arguments');
      assert.deepEqual(bytes(stackBase, 4096), expected, 'complete caller stack guards');
      for (const [reg, value] of Object.entries(saved)) assert.equal(e['get_' + reg]() >>> 0, value, reg);
      assert.equal(e.guest_span_cursor_bytes(), 0); assert.equal(e.guest_span_overflow_count(), 0);
      calls++; return e.get_eax() >>> 0;
    }
    function api(name, ...args) {
      if (!entries[name]) {
        entries[name] = call(e.guest_read32(iat('GetProcAddress')) >>> 0,
          [kernel, str(name)]);
        assert(entries[name], name + ' public export');
      }
      return call(entries[name], args);
    }
    try {
      kernel = call(e.guest_read32(iat('GetModuleHandleA')) >>> 0, [str('kernel32.dll')]); assert(kernel);
      heap = api('HeapCreate', 0x04000000, 4096, 0); assert(heap);
      shared = api('HeapAlloc', heap, 8, 64); assert(shared);
      decoy = api('HeapAlloc', heap, 8, 64); assert(decoy);
      assert(shared >= 0x80000000 && shared < 0x81000000, 'actual allocated HEAP_SHARED address');
      assert.notEqual(decoy, shared);
      assert.equal(api('HeapSize', heap, 0, shared), 64);
      assert.equal(api('HeapValidate', heap, 0, shared), 1);
      const linear = alloc(64); assert(linear < 0x80000000);
      assert.equal(memory.buffer.byteLength, 512 * 1024 * 1024, 'fixed ordinary emulator memory');
      // Legacy MEMORYSTATUS is a fixed compatibility machine, unlike
      // GlobalMemoryStatusEx's backing-capacity accounting. Each field is an
      // independent authored value, never inferred from the other output.
      const fields = [32, 50, 64 * 1024 * 1024, 32 * 1024 * 1024,
        256 * 1024 * 1024, 128 * 1024 * 1024, 0x7ffe0000, 0x7ffc0000];
      const names = ['dwLength', 'dwMemoryLoad', 'dwTotalPhys', 'dwAvailPhys',
        'dwTotalPageFile', 'dwAvailPageFile', 'dwTotalVirtual', 'dwAvailVirtual'];
      const contract = Buffer.from('2000000032000000000000040000000200000010000000080000fe7f0000fc7f', 'hex');
      fields.forEach((v, i) => assert.equal(contract.readUInt32LE(4 * i), v));
      // Both normal initialized dwLength and poisoned input lengths must be
      // overwritten with sizeof(MEMORYSTATUS). No BOOL/HRESULT for this void API.
      for (const length of [32, 0, 31, 0xffffffff]) {
        for (const [label, p, poison] of [
          ['linear', linear, 0xa7], ['shared', shared, 0x59],
        ]) {
          const expected = Buffer.alloc(64, poison); expected.writeUInt32LE(length, 16); put(p, expected);
          const other = p === linear ? shared : linear, otherBefore = bytes(other, 64);
          put(decoy, Buffer.alloc(64, 0xce));
          api('GlobalMemoryStatus', p + 16);
          fields.forEach((v, i) => assert.equal(e.guest_read32(p + 16 + 4 * i) >>> 0,
            v, label + ' ' + names[i] + ' input length ' + length));
          contract.copy(expected, 16);
          assert.deepEqual(bytes(p, 64), expected, label + ' all32 MEMORYSTATUS bytes and all32 guard bytes');
          assert.deepEqual(bytes(other, 64), otherBefore, 'other output allocation unchanged');
          assert.deepEqual(bytes(decoy, 64), Buffer.alloc(64, 0xce), 'unrelated shared allocation unchanged');
          assert.equal(api('HeapValidate', heap, 0, shared), 1, 'live shared allocation remains valid');
          console.log(label + ' length=' + length + ' PASS ' + contract.toString('hex')); queries++;
        }
      }
      assert.equal(queries, 8);
    } finally {
      try {
        if (decoy) { assert.equal(api('HeapFree', heap, 0, decoy), 1); decoy = 0; }
        if (shared) { assert.equal(api('HeapFree', heap, 0, shared), 1); shared = 0; }
        if (heap) { assert.equal(api('HeapDestroy', heap), 1); heap = 0; }
      } finally {
        for (const p of allocations.reverse()) e.guest_free(p);
      }
      console.log('cleanup PASS both shared allocations, heap and all guest allocations');
    }
    console.log(JSON.stringify({ passed: true, calls, queries, configuration: { memoryMiB: 512, bigMemory: false },
      fields: [32, 50, 67108864, 33554432, 268435456, 134217728, 2147352576, 2147221504],
      dynamicFields: [], full32Bytes: true, fullGuards: true, stdcall: true,
      nonvolatiles: true, resourcesClosed: true,
      moduleSHA256: crypto.createHash('sha256').update(wasm).digest('hex') }));
  } finally { if (hostCtx.stopAudio) hostCtx.stopAudio(); }
}
main().catch(error => { console.error(error.stack || error); process.exitCode = 1; });
