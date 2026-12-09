#!/usr/bin/env node
'use strict';

// Windows 98 emulator game/API compatibility. These public x86 calls use
// emulated guest memory only; no real-user input or host environment changes.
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
  let dll = 0, heap = 0, calls = 0, queries = 0, api, call;
  let name = 0, environmentChanged = false, savedError, originalEnvironment, environment;
  const put = (p, b) => b.forEach((v, i) => e.guest_write8(p + i, v));
  const bytes = (p, n) => Buffer.from(Array.from({ length: n }, (_, i) => e.guest_read8(p + i)));
  const alloc = n => { const p = e.guest_alloc(n) >>> 0; assert(p); allocations.push(p); return p; };
  const str = s => { const b = Buffer.from(s + '\0', 'latin1'); const p = alloc(b.length); put(p, b); return p; };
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
    api = (entry, ...args) => {
      if (!entries[entry]) {
        entries[entry] = call(e.guest_read32(iat('GetProcAddress')), [dll, str(entry)]);
        assert(entries[entry], entry + ' public export');
      }
      return call(entries[entry], args);
    };
    savedError = api('GetLastError');
    environment = () => {
      const p = api('GetEnvironmentStringsA'); assert(p);
      try {
        const out = [];
        for (let i = 0; i < 4096; i++) {
          out.push(e.guest_read8(p + i));
          if (i && out[i] === 0 && out[i - 1] === 0) return Buffer.from(out);
        }
        throw Error('bounded environment block termination');
      } finally { assert.equal(api('FreeEnvironmentStringsA', p), 1); }
    };
    // Keep an exact copy of the complete initial guest environment, including
    // its double NUL. The isolated fixture has no launch environment override.
    originalEnvironment = environment();
    assert(!originalEnvironment.toString('latin1').split('\0').some(entry => /^WA_SHARED_EXPAND=/i.test(entry)),
      'unique authored variable absent from complete environment block');
    name = str('WA_SHARED_EXPAND');
    assert.equal(api('GetEnvironmentVariableA', name, 0, 0), 0, 'unique authored variable initially absent');
    assert.equal(api('SetEnvironmentVariableA', name, str('Az7_qP')), 1);
    environmentChanged = true;
    heap = api('HeapCreate', 0x04000000, 4096, 0); assert(heap);
    const sharedAlloc = n => {
      const p = api('HeapAlloc', heap, 8, n); assert(p); sharedAllocations.push(p);
      assert(p >= 0x80000000 && p < 0x81000000, 'actual allocated HEAP_SHARED address');
      assert.equal(api('HeapSize', heap, 0, p), n);
      assert.equal(api('HeapValidate', heap, 0, p), 1); return p;
    };
    const linear = alloc(80), shared = sharedAlloc(80), unrelated = sharedAlloc(73);
    assert(linear < 0x80000000, 'process-linear control'); assert.notEqual(shared, unrelated);
    const decoy = Buffer.from(Array.from({ length: 73 }, (_, i) => (0xe3 + i * 7) & 255));
    put(unrelated, decoy);
    const sources = ['latin1', 'utf16le'].map(enc => {
      const p = alloc(96), expected = Buffer.alloc(96, 0xb9);
      Buffer.from('pre%WA_SHARED_EXPAND%post\0', enc).copy(expected, 8);
      put(p, expected); return { p, expected, enc };
    });
    const checkInputs = () => {
      for (const source of sources) assert.deepEqual(bytes(source.p, 96), source.expected, 'full source allocation unchanged');
      assert.deepEqual(bytes(unrelated, 73), decoy, 'entire unrelated allocation unchanged');
    };
    for (const [label, p, inactive] of [['linear', linear, shared], ['shared', shared, linear]]) {
      for (const [i, suffix] of ['A', 'W'].entries()) {
        const source = sources[i], entry = 'ExpandEnvironmentStrings' + suffix;
        const expected = Buffer.from(Array.from({ length: 80 }, (_, j) => (0x53 + j * 17 + queries * 29) & 255));
        put(p, expected);
        const inactiveBefore = bytes(inactive, 80);
        assert.equal(api(entry, source.p + 8, 0, 0), 14, entry + ' required TCHARs including NUL');
        assert.deepEqual(bytes(p, 80), expected, 'size query leaves full output allocation intact');
        // Independent literal oracle: thirteen TCHARs followed by one NUL.
        Buffer.from('preAz7_qPpost\0', source.enc).copy(expected, 16);
        const count = api(entry, source.p + 8, p + 16, 14);
        assert.equal(count, 14, entry + ' ' + label + ' required count includes NUL');
        assert.deepEqual(bytes(p, 80), expected, entry + ' ' + label + ' literal output/NUL and full guards');
        assert.deepEqual(bytes(inactive, 80), inactiveBefore, 'entire inactive output unchanged');
        checkInputs(); queries++;
        console.log(JSON.stringify({ entry, label, count, outputHex: Buffer.from('preAz7_qPpost\0', source.enc).toString('hex') }));
      }
    }
    for (const p of sharedAllocations) assert.equal(api('HeapValidate', heap, 0, p), 1);
    assert.equal(queries, 4);
  } finally {
    try {
      const errors = [], clean = f => { try { f(); } catch (error) { errors.push(error); } };
      if (environmentChanged) clean(() => {
        assert.equal(api('SetEnvironmentVariableA', name, 0), 1, 'remove temporary variable');
        assert.equal(api('GetEnvironmentVariableA', name, 0, 0), 0);
        assert.deepEqual(environment(), originalEnvironment, 'complete environment restored byte for byte');
      });
      for (const p of sharedAllocations.reverse()) clean(() => assert.equal(api('HeapFree', heap, 0, p), 1));
      if (heap) clean(() => assert.equal(api('HeapDestroy', heap), 1));
      if (savedError !== undefined) clean(() => api('SetLastError', savedError));
      if (dll) clean(() => assert.equal(call(e.guest_read32(iat('FreeLibrary')), [dll]), 1));
      for (const p of allocations.reverse()) clean(() => e.guest_free(p));
      assert.deepEqual(errors, [], 'all cleanup operations succeeded');
      assert.equal(e.guest_span_cursor_bytes(), 0, 'final spans closed');
      console.log('cleanup PASS environment/lastError/shared allocations/heap/DLL/guest allocations');
    } finally { if (hostCtx.stopAudio) hostCtx.stopAudio(); }
  }
  console.log(JSON.stringify({ passed: true, calls, queries, fullGuards: true,
    stdcall: true, nonvolatiles: true, resourcesClosed: true, environmentRestored: true,
    moduleSHA256: crypto.createHash('sha256').update(wasm).digest('hex') }));
}
main().catch(error => { console.error(error.stack || error); process.exitCode = 1; });
