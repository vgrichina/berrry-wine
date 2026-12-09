#!/usr/bin/env node
'use strict';

// Guest initialization compatibility: actual x86 CALLs to public Kernel32
// exports, using the shipped module and an allocated HEAP_SHARED destination.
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
  const allocations = [], entries = {};
  let heap = 0, shared = 0, calls = 0, kernel;
  const put = (p, b) => b.forEach((v, i) => e.guest_write8(p + i, v));
  const bytes = (p, n) => Buffer.from(Array.from({ length: n }, (_, i) => e.guest_read8(p + i)));
  const alloc = n => { const p = e.guest_alloc(n) >>> 0; assert(p); allocations.push(p); return p; };
  const str = s => { const b = Buffer.from(s + '\0'); const p = alloc(b.length); put(p, b); return p; };
  try {
    const pe = makeFixture();
    new Uint8Array(memory.buffer).set(pe, e.get_staging());
    assert(checkLoadPeEntry(e.load_pe(pe.length)), 'initialize actual x86 PE process'); e.set_api_log(0);
    const stackBase = alloc(4096), stack = stackBase + 2048, pc = alloc(128);
    function call(entry, args) {
      const body = [], word = v => { const b = Buffer.alloc(4); b.writeUInt32LE(v >>> 0); body.push(...b); };
      for (const v of args.slice().reverse()) { body.push(0x68); word(v); }
      // EDX holds the target so EAX can carry an independent return seed.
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
        e.run(64); assert.equal(e.get_yield_reason(), 0, 'synchronous public call');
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
        entries[name] = call(e.guest_read32(iat('GetProcAddress')) >>> 0, [kernel, str(name)]);
        assert(entries[name], name + ' public export');
      }
      return call(entries[name], args);
    }
    try {
      kernel = call(e.guest_read32(iat('GetModuleHandleA')) >>> 0, [str('kernel32.dll')]); assert(kernel);
      heap = api('HeapCreate', 0x04000000, 4096, 0); assert(heap);
      shared = api('HeapAlloc', heap, 8, 96); assert(shared);
      assert(shared >= 0x80000000 && shared < 0x81000000, 'actual allocated HEAP_SHARED address');
      assert.equal(api('HeapSize', heap, 0, shared), 96);
      assert.equal(api('HeapValidate', heap, 0, shared), 1);
      const linear = alloc(96); assert(linear < 0x80000000);
      // PC is the emulator-configured name, independent of the host hostname.
      // Keep buffer and size cell in disjoint guarded ranges, crossing storage
      // classes independently before exercising both shared together.
      for (const name of ['GetComputerNameA', 'GetComputerNameW']) {
        for (const [label, bufferBase, cellBase] of [
          ['linear/linear', linear, linear],
          ['shared/linear', shared, linear],
          ['linear/shared', linear, shared],
          ['shared/shared', shared, shared],
        ]) {
          for (const capacity of [3, 16, 2, 0]) {
            const tag = name + ' ' + label + ' capacity=' + capacity;
            const expected = new Map([[linear, Buffer.alloc(96, 0xa7)],
              [shared, Buffer.alloc(96, 0x59)]]);
            for (const [p, data] of expected) put(p, data);
            const buffer = bufferBase + 17, cell = cellBase + 65;
            e.guest_write32(cell, capacity);
            expected.get(cellBase).writeUInt32LE(capacity, 65);
            const success = capacity >= 3;
            if (success) Buffer.from(name.endsWith('W')
              ? [80, 0, 67, 0, 0, 0] : [80, 67, 0]).copy(expected.get(bufferBase), 17);
            expected.get(cellBase).writeUInt32LE(success ? 2 : 3, 65);
            api('SetLastError', 0x87654321);
            assert.equal(api(name, buffer, cell), Number(success), tag + ' BOOL');
            assert.equal(api('GetLastError'), success ? 0 : 111, tag + ' last error');
            for (const [p, data] of expected)
              assert.deepEqual(bytes(p, 96), data, tag + ' entire buffer/cell allocations and guards');
            console.log(tag + ' PASS count=' + (success ? 2 : 3));
          }
        }
      }
    } finally {
      try {
        if (shared) { assert.equal(api('HeapFree', heap, 0, shared), 1); shared = 0; }
        if (heap) { assert.equal(api('HeapDestroy', heap), 1); heap = 0; }
      } finally {
        for (const p of allocations.reverse()) e.guest_free(p);
      }
      console.log('cleanup PASS shared allocation, heap and all guest allocations');
    }
    console.log(JSON.stringify({ passed: true, calls, queries: 32, configuredName: 'PC', fullGuards: true,
      boolReturn: true, stdcall: true, nonvolatiles: true, resourcesClosed: true,
      moduleSHA256: crypto.createHash('sha256').update(wasm).digest('hex') }));
  } finally { if (hostCtx.stopAudio) hostCtx.stopAudio(); }
}
main().catch(error => { console.error(error.stack || error); process.exitCode = 1; });
