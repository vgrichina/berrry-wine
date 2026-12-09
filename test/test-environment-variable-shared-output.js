#!/usr/bin/env node
'use strict';

const { checkLoadPeEntry } = require('../lib/process-boot');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const crypto = require('node:crypto');
const { bootRenderHarness } = require('./render-helper');
const { makeFixture, iat } = require('../tools/kernel32-native-fixture');

// Emulated game configuration compatibility; authored value, no host environment access.
// Actual compiled x86 CALLs resolve public Kernel32 exports; no API overrides.
async function main() {
  const wasm = fs.readFileSync(process.argv[2] || require('node:path').join(__dirname, '../build/wine-assembly.wasm'));
  console.log('module sha256', crypto.createHash('sha256').update(wasm).digest('hex'));
  const { exports: e, memory } = await bootRenderHarness({
    fonts: 'none', prebuiltModule: new WebAssembly.Module(wasm),
  });
  const pe = makeFixture();
  new Uint8Array(memory.buffer).set(pe, e.get_staging());
  assert(checkLoadPeEntry(e.load_pe(pe.length))); e.set_api_log(0);
  const allocations = [], sharedAllocations = [], entries = {};
  const alloc = n => { const p = e.guest_alloc(n) >>> 0; assert(p); allocations.push(p); return p; };
  const put = (p, b) => b.forEach((v, i) => e.guest_write8(p + i, v));
  const bytes = (p, n) => Buffer.from(Array.from({ length: n }, (_, i) => e.guest_read8(p + i)));
  const str = (s, enc = 'latin1') => {
    const b = Buffer.from(s + '\0', enc), p = alloc(b.length); put(p, b); return p;
  };
  const stackBase = alloc(4096), stack = stackBase + 2048;
  let calls = 0, kernel, heap = 0;
  function call(entry, args) {
    const body = [], dword = v => {
      const b = Buffer.alloc(4); b.writeUInt32LE(v >>> 0); body.push(...b);
    };
    for (const arg of args.slice().reverse()) { body.push(0x68); dword(arg); }
    body.push(0xb8); dword(entry); body.push(0xff, 0xd0, 0xc3);
    const code = alloc(body.length); put(code, body);
    const expected = Buffer.alloc(4096, 0x6d);
    put(stackBase, expected);
    expected.writeUInt32LE(0, 2048);
    args.forEach((v, i) => expected.writeUInt32LE(v >>> 0, 2048 - args.length * 4 + i * 4));
    expected.writeUInt32LE(code + body.length - 1, 2048 - args.length * 4 - 4);
    e.guest_write32(stack, 0);
    const saved = { ebx: 0x12345678, esi: 0x23456789, edi: 0x3456789a, ebp: 0x456789ab };
    for (const [reg, value] of Object.entries(saved)) e[`set_${reg}`](value);
    e.set_esp(stack); e.clear_yield(); e.set_eip(code);
    for (let i = 0; i < 32 && e.get_eip(); i++) {
      e.run(64); assert.equal(e.get_yield_reason(), 0, 'synchronous public call');
    }
    assert.equal(e.get_eip(), 0, 'bounded x86 return');
    assert.equal(e.get_esp() >>> 0, stack + 4, 'stdcall removes all API arguments');
    assert.deepEqual(bytes(stackBase, 4096), expected, 'entire stack, arguments and exact CALL return address');
    for (const [reg, value] of Object.entries(saved)) assert.equal(e[`get_${reg}`]() >>> 0, value, reg);
    assert.equal(e.guest_span_cursor_bytes(), 0, 'public return releases spans');
    assert.equal(e.guest_span_overflow_count(), 0);
    calls++; return e.get_eax() >>> 0;
  }
  function api(name, ...args) {
    if (!entries[name]) {
      entries[name] = call(e.guest_read32(iat('GetProcAddress')) >>> 0, [kernel, str(name)]);
      assert(entries[name], name);
    }
    return call(entries[name], args);
  }
  const rows = [];
  let nameA, nameW, original = 0, originalSize = 0, installed = false, restored = false;
  try {
    kernel = call(e.guest_read32(iat('GetModuleHandleA')) >>> 0, [str('kernel32.dll')]); assert(kernel);
    nameA = str('WA_SHARED_OUTPUT_20261204');
    nameW = str('WA_SHARED_OUTPUT_20261204', 'utf16le');
    originalSize = api('GetEnvironmentVariableA', nameA, 0, 0);
    if (originalSize) {
      original = alloc(originalSize);
      assert.equal(api('GetEnvironmentVariableA', nameA, original, originalSize), originalSize - 1);
    }
    const originalBytes = original ? bytes(original, originalSize) : null;
    assert.equal(api('SetEnvironmentVariableA', nameA,
      str('Mode=fast_7;Music=on;Data=cfg%X%!')), 1);
    installed = true;
    heap = api('HeapCreate', 0x04000000, 4096, 0); assert(heap);
    const shared = n => {
      const p = api('HeapAlloc', heap, 8, n); assert(p); sharedAllocations.push(p);
      assert(p >= 0x80000000 && p < 0x81000000, 'allocated HEAP_SHARED guest address');
      assert.equal(api('HeapSize', heap, 0, p), n);
      assert.equal(api('HeapValidate', heap, 0, p), 1); return p;
    };
    const outputs = [['linear', alloc(160)], ['shared', shared(160)]];
    const unrelated = shared(80), unrelatedBytes = Buffer.alloc(80, 0x39);
    put(unrelated, unrelatedBytes);
    assert(outputs[0][1] < 0x80000000, 'linear control allocation');
    // Independent literal ASCII and UTF-16LE oracles; 33 characters + NUL.
    const literals = [
      ['A', nameA, Buffer.from('Mode=fast_7;Music=on;Data=cfg%X%!\0', 'latin1')],
      ['W', nameW, Buffer.from('Mode=fast_7;Music=on;Data=cfg%X%!\0', 'utf16le')],
    ];
    for (const [kind, out] of outputs) {
      for (const [suffix, name, literal] of literals) {
        assert.equal(literal.length, suffix === 'A' ? 34 : 68, 'oracle length');
        for (const capacity of [34, 42, 33]) {
          const label = suffix + '/' + kind + '/' + capacity;
          const expected = Buffer.alloc(160, 0xa7);
          put(out, expected);
          if (capacity >= 34) literal.copy(expected, 32);
          const value = api('GetEnvironmentVariable' + suffix, name, out + 32, capacity);
          assert.equal(value, capacity >= 34 ? 33 : 34, label + ' documented TCHAR count');
          assert.deepEqual(bytes(out, 160), expected, label + ' literal bytes/NUL, guards and tail');
          assert.deepEqual(bytes(unrelated, 80), unrelatedBytes, 'unrelated shared allocation unchanged');
          rows.push({ label, value, capacity });
        }
        assert.equal(api('GetEnvironmentVariable' + suffix, name, 0, 0), 34,
          suffix + ' size query includes NUL');
      }
    }
    // Restoration is verified through the same public APIs before freeing buffers.
    assert.equal(api('SetEnvironmentVariableA', nameA, original), 1);
    installed = false;
    assert.equal(api('GetEnvironmentVariableA', nameA, 0, 0), originalSize);
    if (originalSize) {
      const check = alloc(originalSize);
      assert.equal(api('GetEnvironmentVariableA', nameA, check, originalSize), originalSize - 1);
      assert.deepEqual(bytes(check, originalSize), originalBytes);
    }
    restored = true;
  } finally {
    try {
      if (installed) {
        assert.equal(api('SetEnvironmentVariableA', nameA, original), 1);
        assert.equal(api('GetEnvironmentVariableA', nameA, 0, 0), originalSize);
        restored = true;
      }
    } finally {
      try {
        while (sharedAllocations.length) {
          assert.equal(api('HeapFree', heap, 0, sharedAllocations.pop()), 1);
        }
        if (heap) { assert.equal(api('HeapDestroy', heap), 1); heap = 0; }
      } finally {
        while (allocations.length) e.guest_free(allocations.pop());
        console.log(JSON.stringify({ cleanup: true, heap, sharedAllocations: sharedAllocations.length,
          guestAllocations: allocations.length, variableRestored: restored }));
      }
    }
  }
  console.log(JSON.stringify({ passed: true, calls, rows, guards: true, stdcall: true,
    nonvolatileRegisters: true, resourcesClosed: true, variableRestored: restored }));
}
main().catch(error => { console.error(error.stack || error); process.exitCode = 1; });
