#!/usr/bin/env node
'use strict';

// Windows 98 emulator compatibility: public compiled-x86 API and allocated
// HEAP_SHARED memory. No game binary or real Windows installation is needed.
const { checkLoadPeEntry } = require('../lib/process-boot');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const crypto = require('node:crypto');
const { bootRenderHarness } = require('./render-helper');
const { makeFixture, iat } = require('../tools/kernel32-native-fixture');

async function main() {
  const wasm = fs.readFileSync(process.argv[2] || require('node:path').join(__dirname, '../build/wine-assembly.wasm'));
  console.log('module sha256', crypto.createHash('sha256').update(wasm).digest('hex'));
  const { exports: e, memory } = await bootRenderHarness({ fonts: 'none', prebuiltModule: new WebAssembly.Module(wasm) });
  const pe = makeFixture();
  new Uint8Array(memory.buffer).set(pe, e.get_staging());
  assert(checkLoadPeEntry(e.load_pe(pe.length))); e.set_api_log(0);
  const allocations = [], entries = {};
  const alloc = n => { const p = e.guest_alloc(n) >>> 0; assert(p); allocations.push(p); return p; };
  const w = (p, v) => e.guest_write32(p, v), r = p => e.guest_read32(p) >>> 0;
  const read = (p, n) => Buffer.from(Array.from({ length: n }, (_, i) => e.guest_read8(p + i)));
  const string = s => {
    const b = Buffer.from(s + '\0', 'latin1'), p = alloc(b.length);
    b.forEach((v, i) => e.guest_write8(p + i, v)); return p;
  };
  const stackArea = alloc(4096), stack = stackArea + 2048;
  let calls = 0;
  function call(entry, args) {
    const body = [], dword = v => {
      const b = Buffer.alloc(4); b.writeUInt32LE(v >>> 0); body.push(...b);
    };
    for (const arg of args.slice().reverse()) { body.push(0x68); dword(arg); }
    body.push(0xb8); dword(entry); body.push(0xff, 0xd0, 0xc3);
    const code = alloc(body.length);
    body.forEach((v, i) => e.guest_write8(code + i, v));
    const argBase = stack - args.length * 4;
    for (let i = 0; i < 4096; i++) e.guest_write8(stackArea + i, 0xa5);
    w(stack, 0);
    const before = read(stackArea, 4096);
    const saved = { ebx: 0x12345678, esi: 0x23456789, edi: 0x3456789a, ebp: 0x456789ab };
    for (const [reg, value] of Object.entries(saved)) e[`set_${reg}`](value);
    e.set_esp(stack); e.clear_yield(); e.set_eip(code);
    for (let i = 0; i < 64 && e.get_eip(); i++) {
      e.run(64);
      if (e.get_yield_reason()) {
        assert.equal(e.get_yield_reason(), 5, 'only expected DLL unload yield');
        const outcome = require('../lib/dll-loader').serviceDllUnload({ exports: e, memoryBuffer: memory.buffer });
        assert(outcome && !outcome.terminal, 'public DLL unload completed');
      }
    }
    assert.equal(e.get_eip(), 0, 'bounded guest return');
    assert.equal(e.get_esp() >>> 0, stack + 4, 'stdcall cleanup');
    // Only the pushed arguments and CALL return address may change.
    assert.deepEqual(read(stackArea, argBase - 4 - stackArea), before.subarray(0, argBase - 4 - stackArea), 'entire lower stack guard');
    assert.deepEqual(read(stack, stackArea + 4096 - stack), before.subarray(stack - stackArea), 'entire upper stack guard');
    assert.deepEqual(args.map((_, i) => r(argBase + i * 4)), args.map(v => v >>> 0), 'arguments preserved');
    for (const [reg, value] of Object.entries(saved)) assert.equal(e[`get_${reg}`]() >>> 0, value, reg);
    assert.equal(e.guest_span_cursor_bytes(), 0, 'public return releases spans');
    calls++; return e.get_eax() >>> 0;
  }
  let dll = 0, kernel = 0, heap = 0, shared = 0, decoy = 0;
  function api(name, ...args) {
    if (!entries[name]) {
      entries[name] = call(r(iat('GetProcAddress')), [/^Heap/.test(name) ? kernel : dll, string(name)]);
      assert(entries[name], name + ' public export');
    }
    return call(entries[name], args);
  }
  try {
    dll = call(r(iat('LoadLibraryA')), [string('user32.dll')]); assert(dll);
    kernel = call(r(iat('GetModuleHandleA')), [string('kernel32.dll')]); assert(kernel);
    heap = api('HeapCreate', 0x04000000, 4096, 0); assert(heap);
    shared = api('HeapAlloc', heap, 8, 48); assert(shared);
    assert(shared >= 0x80000000 && shared < 0x81000000, 'actual HEAP_SHARED authority address');
    assert.equal(api('HeapSize', heap, 0, shared), 48);
    assert.equal(api('HeapValidate', heap, 0, shared), 1);
    decoy = api('HeapAlloc', heap, 8, 73); assert(decoy && decoy !== shared);
    assert.equal(api('HeapSize', heap, 0, decoy), 73);
    assert.equal(api('HeapValidate', heap, 0, decoy), 1);
    for (let i = 0; i < 73; i++) e.guest_write8(decoy + i, (0xe3 + i * 7) & 255);
    const decoyBefore = read(decoy, 73), linear = alloc(48);
    assert(linear < 0x80000000, 'linear control');
    // Independent existing Win98 contract: test-system-metrics.js asserts
    // SM_CXFRAME=SM_CYFRAME=4. test-wat-window-frame.js records real Win98
    // reference evidence for a four-pixel WS_THICKFRAME on every side.
    // Use positive WS_THICKFRAME (0x40000), with/without WS_VISIBLE.
    // https://learn.microsoft.com/en-us/windows/win32/winmsg/window-styles
    // WS_VISIBLE affects visibility, not the sizing frame; no caption/menu/exstyle.
    // Public metrics are checked against literals; they do not generate output.
    assert.equal(api('GetSystemMetrics', 32), 4, 'Win98 SM_CXFRAME contract');
    assert.equal(api('GetSystemMetrics', 33), 4, 'Win98 SM_CYFRAME contract');
    const input = Buffer.from('250000003b00000065020000af010000', 'hex'); // 37,59,613,431
    const output = Buffer.from('210000003700000069020000b3010000', 'hex'); // 33,55,617,435
    const results = [];
    for (const name of ['AdjustWindowRectEx', 'AdjustWindowRect']) {
      for (const style of [0x00040000, 0x10040000]) {
        for (const [label, p, other] of [['linear', linear, shared], ['allocated HEAP_SHARED', shared, linear]]) {
          for (let i = 0; i < 48; i++) e.guest_write8(p + i, (0x53 + i * 17) & 255);
          input.forEach((v, i) => e.guest_write8(p + 16 + i, v));
          const expected = read(p, 48), inactive = read(other, 48); output.copy(expected, 16);
          assert.equal(api(name, p + 16, style, 0, ...(name === 'AdjustWindowRectEx' ? [0] : [])), 1, label + ' BOOL');
          assert.deepEqual(read(p, 48), expected, label + ' literal RECT and all allocation guards');
          assert.deepEqual(read(other, 48), inactive, 'entire inactive allocation unchanged');
          assert.deepEqual(read(decoy, 73), decoyBefore, 'unrelated shared allocation unchanged');
          results.push(read(p + 16, 16)); console.log(name, style.toString(16), label, 'PASS', output.toString('hex'));
        }
        assert.deepEqual(results[results.length - 2], results[results.length - 1], name + ' linear/shared agreement');
      }
    }
    assert.equal(api('HeapValidate', heap, 0, shared), 1);
    assert.equal(api('HeapValidate', heap, 0, decoy), 1);
    console.log(JSON.stringify({ passed: true, calls, queries: 8, styles: ['WS_THICKFRAME', 'WS_THICKFRAME|WS_VISIBLE'],
      input: [37, 59, 613, 431], expected: [33, 55, 617, 435], margins: [4, 4, 4, 4], guards: true, stdcall: true, nonvolatiles: true }));
  } finally {
    const failures = [];
    const close = fn => { try { fn(); } catch (error) { failures.push(error); } };
    if (decoy) close(() => assert.equal(api('HeapFree', heap, 0, decoy), 1));
    if (shared) close(() => assert.equal(api('HeapFree', heap, 0, shared), 1));
    if (heap) close(() => assert.equal(api('HeapDestroy', heap), 1));
    if (dll) close(() => assert.equal(call(r(iat('FreeLibrary')), [dll]), 1));
    for (const p of allocations.reverse()) close(() => e.guest_free(p));
    close(() => assert.equal(e.guest_span_cursor_bytes(), 0, 'final span closure'));
    if (failures.length) throw new AggregateError(failures, 'resource cleanup failed');
    console.log(JSON.stringify({ cleanupPassed: true, calls, sharedHeapClosed: true, dllClosed: true,
      guestAllocationsFreed: allocations.length, guestSpans: e.guest_span_cursor_bytes() }));
  }
}
main().catch(error => { console.error(error.stack || error); process.exitCode = 1; });
