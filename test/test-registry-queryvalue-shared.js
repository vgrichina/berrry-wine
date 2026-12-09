#!/usr/bin/env node
'use strict';

const { checkLoadPeEntry } = require('../lib/process-boot');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const crypto = require('node:crypto');
const { bootRenderHarness } = require('./render-helper');
const { makeFixture, iat } = require('../tools/kernel32-native-fixture');

// Emulator guest registry compatibility. One authored REG_SZ, linear controls and allocated shared outputs.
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
  let calls = 0, kernel, advapi, heap = 0;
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
      entries[name] = call(e.guest_read32(iat('GetProcAddress')) >>> 0, [name.startsWith('Reg') ? advapi : kernel, str(name)]);
      assert(entries[name], name);
    }
    return call(entries[name], args);
  }
  const subkeyText = 'Software\\WineAssemblyQueryValueShared20261204';
  const subkey = str(subkeyText), valueName = str('MapName'), wideName = str('MapName', 'utf16le'), valueData = str('Cove');
  const keyCell = alloc(4), disposition = alloc(4), rows = [];
  let key = 0, created = false;
  try {
    kernel = call(e.guest_read32(iat('GetModuleHandleA')) >>> 0, [str('kernel32.dll')]); assert(kernel);
    advapi = call(e.guest_read32(iat('GetModuleHandleA')) >>> 0, [str('advapi32.dll')]); assert(advapi);
    assert.equal(api('RegCreateKeyExA', 0x80000001, subkey, 0, 0, 0, 0x2001f, 0, keyCell, disposition), 0);
    key = e.guest_read32(keyCell) >>> 0; assert(key); created = true;
    assert.equal(e.guest_read32(disposition), 1, 'new task-owned key');
    assert.equal(api('RegSetValueExA', key, valueName, 0, 1, valueData, 5), 0);
    heap = api('HeapCreate', 0x04000000, 4096, 0); assert(heap);
    const shared = n => {
      const p = api('HeapAlloc', heap, 8, n); assert(p); sharedAllocations.push(p);
      assert(p >= 0x80000000 && p < 0x81000000, 'allocated HEAP_SHARED guest address');
      assert.equal(api('HeapSize', heap, 0, p), n);
      assert.equal(api('HeapValidate', heap, 0, p), 1); return p;
    };
    const linearData = alloc(64), linearCells = alloc(64);
    const sharedData = shared(64), sharedCells = shared(64);
    for (const [kind, data, cells] of [
      ['linear', linearData, linearCells], ['shared', sharedData, sharedCells],
    ]) {
      for (const [suffix, name, literal, size] of [
        ['A', valueName, [67,111,118,101,0], 5],
        ['W', wideName, [67,0,111,0,118,0,101,0,0,0], 10],
      ]) {
        const label = suffix + '/' + kind;
        // Exact capacity, in bytes including NUL. Metadata is separately guarded.
        const cellsBefore = Buffer.alloc(64, 0x5b), dataBefore = Buffer.alloc(64, 0xc3);
        cellsBefore.writeUInt32LE(size, 48);
        put(cells, cellsBefore); put(data, dataBefore);
        const expectedCells = Buffer.from(cellsBefore), expectedData = Buffer.from(dataBefore);
        expectedCells.writeUInt32LE(1, 16); // REG_SZ
        expectedCells.writeUInt32LE(size, 48);
        Buffer.from(literal).copy(expectedData, 16);
        assert.equal(api('RegQueryValueEx' + suffix, key, name, 0, cells + 16, data + 16, cells + 48), 0, label + ' ERROR_SUCCESS');
        assert.deepEqual(bytes(cells, 64), expectedCells, label + ' type/byte size and every guard');
        assert.deepEqual(bytes(data, 64), expectedData, label + ' literal encoding and every guard');
        assert.deepEqual(bytes(valueName, 8), Buffer.from([77,97,112,78,97,109,101,0]), 'ANSI input name unchanged');
        assert.deepEqual(bytes(wideName, 16), Buffer.from([77,0,97,0,112,0,78,0,97,0,109,0,101,0,0,0]), 'wide input name unchanged');
        assert.deepEqual(bytes(valueData, 5), Buffer.from([67,111,118,101,0]), 'authored input data unchanged');
        rows.push({ label, status: 0, type: 1, capacity: size, dataLength: size });
        console.log('PASS', label);
      }
    }
  } catch (error) {
    console.error('query scope failure:', error.stack || error); throw error;
  } finally {
    try {
      if (key) { assert.equal(api('RegDeleteValueA', key, valueName), 0); assert.equal(api('RegCloseKey', key), 0); key = 0; }
      if (created) assert.equal(api('RegDeleteKeyA', 0x80000001, subkey), 0);
    } finally {
      try {
        for (const p of sharedAllocations.reverse()) assert.equal(api('HeapFree', heap, 0, p), 1);
        if (heap) assert.equal(api('HeapDestroy', heap), 1);
      } finally {
        for (const p of allocations.reverse()) e.guest_free(p);
      }
    }
  }
  console.log(JSON.stringify({ passed: true, calls, rows, guards: true, stdcall: true,
    nonvolatileRegisters: true, resourcesClosed: true }));
}
main().catch(error => { console.error(error.stack || error); process.exitCode = 1; });

