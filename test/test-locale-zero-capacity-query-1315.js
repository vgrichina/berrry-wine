#!/usr/bin/env node
'use strict';

// Guest Windows compatibility: non-null cchData=0 must ignore lpLCData.
// Official A/W contracts: cchData=0 returns the character count including NUL.
// https://learn.microsoft.com/en-us/windows/win32/api/winnls/nf-winnls-getlocaleinfoa
// https://learn.microsoft.com/en-us/windows/win32/api/winnls/nf-winnls-getlocaleinfow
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
  let heap = 0, shared = 0, kernel, calls = 0, queries = 0;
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
      body.push(0xba); word(entry); body.push(0xff, 0xd2, 0xc3);
      assert(body.length <= 128);
      const code = Buffer.alloc(128, 0xcc); Buffer.from(body).copy(code); put(pc, code);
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
      assert.deepEqual(bytes(pc, 128), code, 'complete code allocation untouched');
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
      assert(shared >= 0x80000000 && shared < 0x81000000, 'allocated HEAP_SHARED address');
      assert.equal(api('HeapSize', heap, 0, shared), 96);
      assert.equal(api('HeapValidate', heap, 0, shared), 1);
      const linear = alloc(96); assert(linear < 0x80000000);
      // One supported LCID and mutable scalar. Explicitly configure an unusual
      // string so neither host locale nor a default-value agreement is an oracle.
      const input = alloc(32), inputExpected = Buffer.alloc(32, 0xb3);
      Buffer.from([0x3a, 0x3a, 0]).copy(inputExpected, 11); put(input, inputExpected);
      assert.equal(api('SetLocaleInfoA', 0x0409, 0x0e, input + 11), 1);
      const failures = [];
      for (const name of ['GetLocaleInfoA', 'GetLocaleInfoW']) {
        for (const [label, destination] of [['linear', linear], ['shared', shared]]) {
          const expected = new Map([
            [linear, Buffer.from(Array.from({ length: 96 }, (_, i) => (0xa7 + i * 19) & 255))],
            [shared, Buffer.from(Array.from({ length: 96 }, (_, i) => (0x59 + i * 23) & 255))],
          ]);
          for (const [p, data] of expected) put(p, data);
          const result = api(name, 0x0409, 0x0e, destination + 17, 0);
          // Check every byte even when the size is wrong, and observe all four
          // public cases before failing the fixture.
          for (const [p, data] of expected) assert.deepEqual(bytes(p, 96), data,
            name + ' ' + label + ' complete active and inactive allocations untouched');
          assert.deepEqual(bytes(input, 32), inputExpected, 'complete setter input unchanged');
          assert.equal(api('HeapValidate', heap, 0, shared), 1);
          if (result !== 3) failures.push({ name, label, actual: result, expected: 3 });
          queries++;
          console.log(JSON.stringify({ name, label, capacity: 0, result, expected: 3,
            fullOutputUntouched: true, inputGuards: true, abi: true }));
        }
      }
      assert.equal(queries, 4);
      assert.deepEqual(failures, [], 'non-null zero-capacity count includes NUL');

      // Independent documented oracle: the setter above supplies two ASCII
      // colons, so both APIs require exactly 3 characters including NUL.
      // W counts WCHARs, not bytes: its exact write is six literal bytes.
      // A NULL destination is valid only for a zero-capacity size query;
      // positive capacity with NULL fails with ERROR_INSUFFICIENT_BUFFER.
      for (const name of ['GetLocaleInfoA', 'GetLocaleInfoW']) {
        for (const [label, destination, capacity, wanted, error, payload] of [
          ['null-size', 0, 0, 3, null, null],
          ['null-positive', 0, 3, 0, 122, null],
          ['negative-count', linear + 17, -1, 0, 87, null],
          ['exact-linear', linear + 17, 3, 3, null,
            name.endsWith('W') ? [0x3a, 0, 0x3a, 0, 0, 0] : [0x3a, 0x3a, 0]],
          ['exact-shared', shared + 17, 3, 3, null,
            name.endsWith('W') ? [0x3a, 0, 0x3a, 0, 0, 0] : [0x3a, 0x3a, 0]],
        ]) {
          const expected = new Map([
            [linear, Buffer.alloc(96, 0xa7)], [shared, Buffer.alloc(96, 0x59)],
          ]);
          for (const [p, data] of expected) put(p, data);
          const result = api(name, 0x0409, 0x0e, destination, capacity);
          if (error !== null) assert.equal(api('GetLastError'), error, name + ' ' + label + ' error');
          assert.equal(result, wanted, name + ' ' + label + ' documented count');
          if (payload) Buffer.from(payload).copy(expected.get(label === 'exact-shared' ? shared : linear), 17);
          for (const [p, data] of expected) assert.deepEqual(bytes(p, 96), data,
            name + ' ' + label + ' complete active and inactive output guards');
          assert.deepEqual(bytes(input, 32), inputExpected, 'setter input unchanged');
          assert.equal(api('HeapValidate', heap, 0, shared), 1);
          queries++;
          console.log(JSON.stringify({ name, label, capacity, result, expected: wanted,
            error, fullOutputGuards: true, abi: true }));
        }
      }
      assert.equal(queries, 14);

    } finally {
      try {
        const errors = [], clean = f => { try { f(); } catch (error) { errors.push(error); } };
        if (shared) clean(() => { assert.equal(api('HeapFree', heap, 0, shared), 1); shared = 0; });
        if (heap) clean(() => { assert.equal(api('HeapDestroy', heap), 1); heap = 0; });
        assert.deepEqual(errors, [], 'shared allocation and heap cleanup');
      } finally { for (const p of allocations.reverse()) e.guest_free(p); }
      console.log('cleanup PASS shared allocation, heap and all guest allocations; process-local registry ends with fixture process');
    }
    console.log(JSON.stringify({ passed: true, calls, queries, lcid: '0x0409', lcType: 'SDECIMAL',
      configuredValue: '::', fullGuards: true, stdcall: true, nonvolatiles: true, resourcesClosed: true,
      moduleSHA256: crypto.createHash('sha256').update(wasm).digest('hex') }));
  } finally { if (hostCtx.stopAudio) hostCtx.stopAudio(); }
}
main().catch(error => { console.error(error.stack || error); process.exitCode = 1; });

