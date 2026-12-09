#!/usr/bin/env node
'use strict';
// Windows 98 game save/resource API compatibility; all guest input is emulated.
// Public compiled x86; one ASCII title, allocated shared versus linear outputs.
// Historical Win32 copied-count contract (including small buffers):
// https://techshelps.github.io/Win32/html/37nj_d7.htm
// Current Learn wording differs: this is not a native Windows title-length oracle.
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
  let dll = 0, heap = 0, savedTitle = null, calls = 0, queries = 0, api, call;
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
    assert.notEqual(shared, unrelated);
    const decoy = Buffer.from(Array.from({ length: 73 }, (_, i) => (0xe3 + i * 7) & 255));
    put(unrelated, decoy);
    // Save the complete title before mutation; this fixture starts with a short
    // ASCII default. Both full-width getters must agree before it can be restored.
    const savedA = alloc(96), savedW = alloc(160);
    const savedAExpected = Buffer.alloc(96, 0x9d), savedWExpected = Buffer.alloc(160, 0xa7);
    put(savedA, savedAExpected); put(savedW, savedWExpected);
    const originalLength = api('GetConsoleTitleA', savedA + 16, 64);
    assert(originalLength < 63, 'fixture title fits including terminator');
    assert.equal(api('GetConsoleTitleW', savedW + 16, 64), originalLength);
    const original = bytes(savedA + 16, originalLength + 1);
    assert.equal(original[originalLength], 0, 'saved ANSI terminator');
    assert(original.subarray(0, originalLength).every(v => v > 0 && v < 128),
      'fixture title is ASCII and losslessly restorable');
    const originalWide = Buffer.alloc((originalLength + 1) * 2);
    for (let i = 0; i < originalLength; i++) originalWide.writeUInt16LE(original[i], i * 2);
    assert.deepEqual(bytes(savedW + 16, originalWide.length), originalWide, 'saved A/W title agrees');
    original.copy(savedAExpected, 16); originalWide.copy(savedWExpected, 16);
    assert.deepEqual(bytes(savedA, 96), savedAExpected, 'complete saved ANSI allocation guards');
    assert.deepEqual(bytes(savedW, 160), savedWExpected, 'complete saved wide allocation guards');
    savedTitle = { pointer: savedA + 16, widePointer: savedW + 16,
      wideBase: savedW, original, originalWide, length: originalLength };
    const inputs = ['ascii', 'utf16le'].map(encoding => {
      const p = alloc(48), expected = Buffer.alloc(48, 0x7d);
      Buffer.from('WA1244\0', encoding).copy(expected, 16); put(p, expected);
      return { p, expected };
    });
    const verifyInputs = () => {
      for (const { p, expected } of inputs) assert.deepEqual(bytes(p, 48), expected, 'whole authored source unchanged');
      assert.deepEqual(bytes(savedA, 96), savedAExpected, 'whole saved original ANSI unchanged');
      assert.deepEqual(bytes(savedW, 160), savedWExpected, 'whole saved original wide unchanged');
    };
    // Fixed literal output strings and counts: neither derived from a getter.
    const cases = [
      { encoding: 'A', size: 16, count: 6, hex: '57413132343400' },
      { encoding: 'W', size: 16, count: 6, hex: '5700410031003200340034000000' },
      { encoding: 'A', size: 4, count: 3, hex: '57413100' },
      { encoding: 'W', size: 4, count: 3, hex: '5700410031000000' },
    ];
    for (const [index, setter] of ['A', 'W'].entries()) {
      assert.notEqual(api('SetConsoleTitle' + setter, inputs[index].p + 16), 0);
      verifyInputs();
      for (const { encoding, size, count, hex } of cases) {
        const literal = Buffer.from(hex, 'hex');
        let control;
        for (const [label, active, inactive] of [['linear', linear, shared], ['shared', shared, linear]]) {
          const before = Buffer.from(Array.from({ length: 64 }, (_, i) => (0x53 + i * 17 + queries * 29) & 255));
          const idle = Buffer.from(Array.from({ length: 64 }, (_, i) => (0x81 + i * 13 + queries * 19) & 255));
          put(active, before); put(inactive, idle);
          assert.equal(api('GetConsoleTitle' + encoding, active + 16, size), count,
            'historical copied length excludes terminator');
          const actual = bytes(active + 16, literal.length);
          assert.deepEqual(actual, literal, label + ' independent text and terminator');
          if (control) assert.deepEqual(actual, control, 'linear/shared agree'); else control = actual;
          const expected = Buffer.from(before); literal.copy(expected, 16);
          assert.deepEqual(bytes(active, 64), expected, label + ' entire allocation and guards');
          assert.deepEqual(bytes(inactive, 64), idle, 'entire inactive allocation');
          assert.deepEqual(bytes(unrelated, 73), decoy, 'entire unrelated shared allocation');
          verifyInputs(); queries++;
          console.log(JSON.stringify({ setter, encoding, size, label, count, outputHex: actual.toString('hex') }));
        }
      }
    }
    for (const p of sharedAllocations) assert.equal(api('HeapValidate', heap, 0, p), 1);
    assert.equal(queries, 16);
  } finally {
    try {
      const errors = [], clean = f => { try { f(); } catch (error) { errors.push(error); } };
      if (savedTitle) clean(() => {
        const { pointer, widePointer, wideBase, original, originalWide, length } = savedTitle;
        assert.notEqual(api('SetConsoleTitleA', pointer), 0, 'restore original title');
        const expected = Buffer.alloc(160, 0xb9); put(wideBase, expected);
        assert.equal(api('GetConsoleTitleA', widePointer, 64), length);
        original.copy(expected, 16);
        assert.deepEqual(bytes(wideBase, 160), expected, 'restored ANSI title and whole allocation');
        expected.fill(0xb9); put(wideBase, expected);
        assert.equal(api('GetConsoleTitleW', widePointer, 64), length);
        originalWide.copy(expected, 16);
        assert.deepEqual(bytes(wideBase, 160), expected, 'restored wide title and whole allocation');
      });
      for (const p of sharedAllocations.reverse()) clean(() => assert.equal(api('HeapFree', heap, 0, p), 1));
      if (heap) clean(() => assert.equal(api('HeapDestroy', heap), 1));
      if (dll) clean(() => assert.equal(call(e.guest_read32(iat('FreeLibrary')), [dll]), 1));
      for (const p of allocations.reverse()) clean(() => e.guest_free(p));
      assert.deepEqual(errors, [], 'all cleanup operations succeeded');
      assert.equal(e.guest_span_cursor_bytes(), 0, 'final spans closed');
      console.log('cleanup PASS restored title/shared allocations/heap/DLL/guest allocations');
    } finally { vfs.closeAllDiskHandles(); if (hostCtx.stopAudio) hostCtx.stopAudio(); }
  }
  console.log(JSON.stringify({ passed: true, calls, queries, fullGuards: true,
    stdcall: true, nonvolatiles: true, resourcesClosed: true,
    moduleSHA256: crypto.createHash('sha256').update(wasm).digest('hex') }));
}
main().catch(error => { console.error(error.stack || error); process.exitCode = 1; });
