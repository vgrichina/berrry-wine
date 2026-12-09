#!/usr/bin/env node
'use strict';
// Windows 98 game save/resource API compatibility; all guest input is emulated.
// Public compiled x86; one configured console buffer and two 22-byte queries.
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
  let dll = 0, heap = 0, handle = 0, calls = 0, queries = 0, api, call;
  const vfs = hostCtx.vfs;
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
      assert(body.length <= 128);
      const codeExpected = Buffer.alloc(128, 0x9b); Buffer.from(body).copy(codeExpected); put(pc, codeExpected);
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
      assert.deepEqual(bytes(pc, 128), codeExpected, 'entire compiled call allocation unchanged');
      calls++; return e.get_eax() >>> 0;
    };
    dll = call(e.guest_read32(iat('LoadLibraryA')), [str('kernel32.dll')]); assert(dll);
    api = (name, ...args) => {
      if (!entries[name]) {
        entries[name] = call(e.guest_read32(iat('GetProcAddress')),
          [dll, str(name)]);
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
    assert(linear < 0x80000000, 'process-linear control');
    const decoy = Buffer.from(Array.from({ length: 73 }, (_, i) => (0xe3 + i * 7) & 255));
    put(unrelated, decoy);
    handle = api('CreateConsoleScreenBuffer', 0xc0000000, 3, 0, 1, 0);
    assert(handle && handle !== 0xffffffff, 'owned console buffer');
    const coord = (x, y) => (x | (y << 16)) >>> 0;
    assert.equal(api('SetConsoleScreenBufferSize', handle, coord(113, 47)), 1);
    assert.equal(api('SetConsoleCursorPosition', handle, coord(17, 9)), 1);
    assert.equal(api('SetConsoleTextAttribute', handle, 0x2e), 1);
    // Authored dimensions 113x47, cursor (17,9), literal attributes 0x2e.
    // Viewport and display-dependent maximum remain agreement-only.
    const literal = Buffer.from('71002f00110009002e00', 'hex');
    let control;
    for (const [label, active, inactive] of [['linear', linear, shared], ['shared', shared, linear]]) {
      const before = Buffer.from(Array.from({ length: 64 }, (_, i) => (0x53 + i * 17 + queries * 29) & 255));
      const idle = Buffer.from(Array.from({ length: 64 }, (_, i) => (0x81 + i * 13 + queries * 19) & 255));
      put(active, before); put(inactive, idle);
      assert.equal(api('GetConsoleScreenBufferInfo', handle, active + 16), 1, label + ' BOOL');
      const actual = bytes(active + 16, 22);
      assert.deepEqual(actual.subarray(0, 10), literal, label + ' independently authored fields');
      if (control) assert.deepEqual(actual, control, 'all 22 bytes agree');
      else control = actual;
      const expected = Buffer.from(before); actual.copy(expected, 16);
      assert.deepEqual(bytes(active, 64), expected, label + ' entire allocation and guards');
      assert.deepEqual(bytes(inactive, 64), idle, 'entire inactive allocation');
      assert.deepEqual(bytes(unrelated, 73), decoy, 'entire unrelated shared allocation');
      queries++;
      console.log(JSON.stringify({ label, outputHex: actual.toString('hex'), literalFieldsHex: literal.toString('hex'), remainingFieldsAgreementOnly: true }));
    }
    for (const p of sharedAllocations) assert.equal(api('HeapValidate', heap, 0, p), 1);
    assert.equal(queries, 2);
  } finally {
    try {
      const errors = [], clean = f => { try { f(); } catch (error) { errors.push(error); } };
      if (handle && handle !== 0xffffffff) clean(() => {
        assert.equal(api('CloseHandle', handle), 1);
      });
      for (const p of sharedAllocations.reverse()) clean(() => assert.equal(api('HeapFree', heap, 0, p), 1));
      if (heap) clean(() => assert.equal(api('HeapDestroy', heap), 1));
      if (dll) clean(() => assert.equal(call(e.guest_read32(iat('FreeLibrary')), [dll]), 1));
      for (const p of allocations.reverse()) clean(() => e.guest_free(p));
      assert.deepEqual(errors, [], 'all cleanup operations succeeded');
      assert.equal(e.guest_span_cursor_bytes(), 0, 'final spans closed');
      console.log('cleanup PASS console handle/shared allocations/heap/DLL/guest allocations');
    } finally { vfs.closeAllDiskHandles(); if (hostCtx.stopAudio) hostCtx.stopAudio(); }
  }
  console.log(JSON.stringify({ passed: true, calls, queries, fullGuards: true,
    stdcall: true, nonvolatiles: true, resourcesClosed: true,
    moduleSHA256: crypto.createHash('sha256').update(wasm).digest('hex') }));
}
main().catch(error => { console.error(error.stack || error); process.exitCode = 1; });
