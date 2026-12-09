#!/usr/bin/env node
'use strict';
// Windows 98 game/API compatibility in the emulator; no real user input.
// https://learn.microsoft.com/en-us/windows/win32/api/stringapiset/nf-stringapiset-getstringtypew
// https://learn.microsoft.com/en-us/windows/win32/api/winnls/nf-winnls-getstringtypea
// Independent ASCII oracle: A = UPPER | XDIGIT | ALPHA; 1 = DIGIT | XDIGIT.
// Explicit count 2 excludes the NUL; GetStringTypeW has no LCID argument.
const { checkLoadPeEntry } = require('../lib/process-boot');
const WORDS = Object.freeze([0x0181, 0x0084]);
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
  const allocations = [], heapAllocations = [], sizes = new Map(), entries = {};
  let dll = 0, heap = 0, linearHeap = 0, calls = 0, queries = 0, api, call, savedLastError;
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
    linearHeap = api('HeapCreate', 0, 4096, 0); assert(linearHeap);
    const heapAlloc = (shared, n) => {
      const owner = shared ? heap : linearHeap;
      const p = api('HeapAlloc', owner, 8, n); assert(p); heapAllocations.push({ p, owner });
      assert.equal(p >= 0x80000000 && p < 0x81000000, shared,
        'actual HeapCreate/HeapAlloc address class');
      const size = api('HeapSize', owner, 0, p);
      assert(size >= n && size <= n + 64, 'bounded complete allocation size'); sizes.set(p, size);
      assert.equal(api('HeapValidate', owner, 0, p), 1); return p;
    };
    const linear = heapAlloc(false, 48), shared = heapAlloc(true, 48), unrelated = heapAlloc(true, 73);
    const decoy = Buffer.from(Array.from({ length: sizes.get(unrelated) }, (_, i) => (0xe3 + i * 7) & 255));
    put(unrelated, decoy);
    const sources = [];
    for (const wide of [false, true]) for (const shared of [false, true]) {
      const p = heapAlloc(shared, 48), expected = Buffer.alloc(sizes.get(p), wide ? 0xb3 : 0x97);
      Buffer.from(wide ? [0x41, 0, 0x31, 0, 0, 0] : [0x41, 0x31, 0]).copy(expected, 16);
      put(p, expected); sources.push({ p, expected, wide, shared });
    }
    assert.equal(new Set([linear, shared, unrelated, ...sources.map(s => s.p)]).size, 7);
    const failures = [], observed = [];
    for (const name of ['GetStringTypeA', 'GetStringTypeW']) {
      for (const source of sources.filter(s => s.wide === name.endsWith('W'))) {
        for (const [label, p, inactive] of [['linear', linear, shared], ['shared', shared, linear]]) {
          const expected = Buffer.from(Array.from({ length: sizes.get(p) }, (_, i) => (0x53 + i * 17 + queries * 29) & 255));
          expected.fill(0xa7, 16, 20); put(p, expected);
          const inactiveBefore = bytes(inactive, sizes.get(inactive));
          WORDS.forEach((v, i) => expected.writeUInt16LE(v, 16 + i * 2));
          const args = name.endsWith('A') ? [0x0409, 1, source.p + 16, 2, p + 16]
            : [1, source.p + 16, 2, p + 16];
          const result = api(name, ...args);
          const actual = bytes(p, sizes.get(p));
          console.log(JSON.stringify({ name, source: source.shared ? 'shared' : 'linear', destination: label, result, wordsHex: actual.subarray(16, 20).toString('hex'),
            expectedHex: '81018400', allocationBytes: sizes.get(p), outputBytes: 4 }));
          // Accumulate value mismatches so both address classes are observed;
          // any runtime exception immediately ends the guest and enters cleanup.
          try {
            assert.equal(result, 1, name + ' ' + label + ' public BOOL success');
            assert.deepEqual(actual, expected, name + ' ' + label + ' full allocation and literal WORDs');
          } catch (error) { failures.push(error.message); }
          assert.deepEqual(bytes(inactive, sizes.get(inactive)), inactiveBefore, 'full inactive output unchanged');
          assert.deepEqual(bytes(unrelated, sizes.get(unrelated)), decoy, 'full unrelated shared allocation unchanged');
          for (const s of sources) assert.deepEqual(bytes(s.p, sizes.get(s.p)), s.expected,
            'full active/inactive source allocation unchanged');
          observed.push(actual.subarray(16, 20)); queries++;
        }
      }
    }
    for (const { p, owner } of heapAllocations) assert.equal(api('HeapValidate', owner, 0, p), 1);
    assert.equal(queries, 8);
    assert.deepEqual(failures, [], 'all independent C1 oracles');
    observed.forEach(b => assert.deepEqual(b, observed[0], 'all A/W linear/shared results agree'));

  } finally {
    try {
      const errors = [], clean = f => { try { f(); } catch (error) { errors.push(error); } };
      for (const { p, owner } of heapAllocations.reverse()) clean(() => assert.equal(api('HeapFree', owner, 0, p), 1));
      if (linearHeap) clean(() => assert.equal(api('HeapDestroy', linearHeap), 1));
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
  console.log(JSON.stringify({ passed: true, calls, queries, words: WORDS, fullGuards: true,
    stdcall: true, nonvolatiles: true, resourcesClosed: true,
    moduleSHA256: crypto.createHash('sha256').update(wasm).digest('hex') }));
}
main().catch(error => { console.error(error.stack || error); process.exitCode = 1; });
