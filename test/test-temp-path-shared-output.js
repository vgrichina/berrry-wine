#!/usr/bin/env node
'use strict';

const { checkLoadPeEntry } = require('../lib/process-boot');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const crypto = require('node:crypto');
const { bootRenderHarness } = require('./render-helper');
const { makeFixture, iat } = require('../tools/kernel32-native-fixture');
const { systemOperation } = require('../lib/shared-heap');

// Guest resource-path compatibility: no game or host filesystem access.
// Actual compiled x86 CALLs resolve public Kernel32 exports. Only the VFS
// temp-path provider is configured; host imports and guest API dispatch are real.
async function main() {
  const wasm = fs.readFileSync(process.argv[2] || require('node:path').join(__dirname, '../build/wine-assembly.wasm'));
  console.log('module sha256', crypto.createHash('sha256').update(wasm).digest('hex'));
  const { exports: e, memory, hostCtx } = await bootRenderHarness({
    fonts: 'none', prebuiltModule: new WebAssembly.Module(wasm),
    beforeInstantiate: ctx => { ctx.sharedHeapOperation = systemOperation; },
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
  const originalProvider = Object.getOwnPropertyDescriptor(hostCtx.vfs, 'getTempPath'), rows = [];
  try {
    kernel = call(e.guest_read32(iat('GetModuleHandleA')) >>> 0, [str('kernel32.dll')]); assert(kernel);
    // Isolated authored temporary directory, independent of host env/filesystem.
    hostCtx.vfs.getTempPath = () => 'C:\\TaskTemp\\Odd_47\\';
    heap = api('HeapCreate', 0x04000000, 4096, 0); assert(heap);
    const shared = n => {
      const p = api('HeapAlloc', heap, 8, n); assert(p); sharedAllocations.push(p);
      assert(p >= 0x80000000 && p < 0x81000000, 'allocated HEAP_SHARED guest address');
      assert.equal(api('HeapSize', heap, 0, p), n);
      assert.equal(api('HeapValidate', heap, 0, p), 1); return p;
    };
    const outputs = [['linear', alloc(160)], ['shared', shared(160)]];
    const unrelated = shared(160), unrelatedBytes = Buffer.alloc(160, 0x3c);
    put(unrelated, unrelatedBytes);
    assert(outputs[0][1] < 0x80000000, 'linear control allocation');
    for (const [kind, out] of outputs) {
      for (const [suffix, enc] of [['A', 'latin1'], ['W', 'utf16le']]) {
        const label = suffix + '/' + kind;
        const expected = Buffer.alloc(160, 0xa7);
        put(out, expected);
        // Independent literal oracle: 19 TCHARs, then one NUL.
        // Capacity is exactly 20 TCHARs; success returns 19, excluding NUL.
        Buffer.from('C:\\TaskTemp\\Odd_47\\\0', enc).copy(expected, 32);
        const value = api('GetTempPath' + suffix, 20, out + 32);
        assert.equal(value, 19, label + ' length excludes NUL');
        assert.deepEqual(bytes(out, 160), expected, label + ' literal path/NUL and full guards');
        assert.deepEqual(bytes(unrelated, 160), unrelatedBytes, label + ' unrelated allocation');
        rows.push({ label, value, capacity: 20 });
        console.log(JSON.stringify(rows[rows.length - 1]));
      }
    }
  } finally {
    if (originalProvider) Object.defineProperty(hostCtx.vfs, 'getTempPath', originalProvider);
    else delete hostCtx.vfs.getTempPath;
    try {
      for (const p of sharedAllocations.reverse()) assert.equal(api('HeapFree', heap, 0, p), 1);
      if (heap) assert.equal(api('HeapDestroy', heap), 1);
    } finally {
      for (const p of allocations.reverse()) e.guest_free(p);
      assert.deepEqual(Object.getOwnPropertyDescriptor(hostCtx.vfs, 'getTempPath'), originalProvider);
      console.log(JSON.stringify({ cleanup: true, sharedAllocationsFreed: sharedAllocations.length,
        heapDestroyed: !!heap, guestAllocationsFreed: allocations.length, providerRestored: true }));
    }
  }
  console.log(JSON.stringify({ passed: true, calls, rows, guards: true, stdcall: true,
    nonvolatileRegisters: true, resourcesClosed: true, providerRestored: Object.getOwnPropertyDescriptor(hostCtx.vfs, 'getTempPath') === originalProvider }));
}
main().catch(error => { console.error(error.stack || error); process.exitCode = 1; });
