#!/usr/bin/env node
'use strict';

const { checkLoadPeEntry } = require('../lib/process-boot');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const crypto = require('node:crypto');
const { bootRenderHarness } = require('./render-helper');
const { makeFixture, iat } = require('../tools/kernel32-native-fixture');

// Guest game menu compatibility through public compiled-x86 USER32 exports.
// Independent allocated HEAP_SHARED MENUITEMINFO and text outputs; no handler injection.
async function main() {
  const wasm = fs.readFileSync(process.argv[2] || require('node:path').join(__dirname, '../build/wine-assembly.wasm'));
  console.log('module sha256', crypto.createHash('sha256').update(wasm).digest('hex'));
  const { exports: e, memory } = await bootRenderHarness({
    fonts: 'none', prebuiltModule: new WebAssembly.Module(wasm),
  });
  const pe = makeFixture();
  new Uint8Array(memory.buffer).set(pe, e.get_staging());
  assert(checkLoadPeEntry(e.load_pe(pe.length))); e.set_api_log(0);
  const allocations = [];
  const alloc = n => { const p = e.guest_alloc(n) >>> 0; assert(p); allocations.push(p); return p; };
  const w = (p, v) => e.guest_write32(p, v), r = p => e.guest_read32(p) >>> 0;
  const string = s => {
    const b = Buffer.from(s + '\0', 'latin1'), p = alloc(b.length);
    b.forEach((v, i) => e.guest_write8(p + i, v)); return p;
  };
  const stackArea = alloc(4096), stack = stackArea + 2048, entries = {};
  const read = (p, n) => Buffer.from(Array.from({ length: n }, (_, i) => e.guest_read8(p + i)));
  let calls = 0;
  function call(entry, args) {
    const body = [], dword = v => {
      const b = Buffer.alloc(4); b.writeUInt32LE(v >>> 0); body.push(...b);
    };
    for (const arg of args.slice().reverse()) { body.push(0x68); dword(arg); }
    body.push(0xb8); dword(entry); body.push(0xff, 0xd0, 0xc3);
    const code = alloc(body.length);
    body.forEach((v, i) => e.guest_write8(code + i, v));
    const argBase = stack - args.length * 4, lowGuard = argBase - 8;
    for (let i = 0; i < 4096; i++) e.guest_write8(stackArea + i, 0xa5);
    w(lowGuard, 0x1234abcd); w(stack, 0); w(stack + 4, 0xabcd1234);
    const stackBefore = read(stackArea, 4096);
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
    assert.equal(e.get_esp() >>> 0, stack + 4, 'stdcall stack cleanup');
    assert.deepEqual(read(stackArea, argBase - 4 - stackArea), stackBefore.subarray(0, argBase - 4 - stackArea), 'entire lower stack guard');
    assert.deepEqual(read(stack, stackArea + 4096 - stack), stackBefore.subarray(stack - stackArea), 'entire upper stack guard');
    assert.equal(r(lowGuard), 0x1234abcd); assert.equal(r(stack + 4), 0xabcd1234);
    assert.deepEqual(args.map((_, i) => r(argBase + i * 4)), args.map(v => v >>> 0));
    for (const [reg, value] of Object.entries(saved)) assert.equal(e[`get_${reg}`]() >>> 0, value, reg);
    assert.equal(e.guest_span_cursor_bytes(), 0, 'every public return releases spans');
    calls++; return e.get_eax() >>> 0;
  }
  let dll = 0, kernel = 0, heap = 0, menu = 0, queries = 0;
  const sharedAllocations = [];
  function api(name, ...args) {
    if (!entries[name]) {
      entries[name] = call(r(iat('GetProcAddress')), [/^Heap/.test(name) ? kernel : dll, string(name)]);
      assert(entries[name], name + ' public export');
    }
    return call(entries[name], args);
  }
  function sharedAlloc(size) {
    const p = api('HeapAlloc', heap, 8, size); assert(p);
    sharedAllocations.push(p);
    assert(p >= 0x80000000 && p < 0x81000000, 'actual allocated HEAP_SHARED address');
    assert.equal(api('HeapSize', heap, 0, p), size);
    assert.equal(api('HeapValidate', heap, 0, p), 1);
    return p;
  }
  const fill = (p, n, seed) => {
    for (let i = 0; i < n; i++) e.guest_write8(p + i, (seed + i * 17) & 255);
  };
  try {
    dll = call(r(iat('LoadLibraryA')), [string('user32.dll')]); assert(dll);
    assert.equal(call(r(iat('GetModuleHandleA')), [string('user32.dll')]), dll, 'opaque DLL identity');
    kernel = call(r(iat('GetModuleHandleA')), [string('kernel32.dll')]); assert(kernel);
    heap = api('HeapCreate', 0x04000000, 4096, 0); assert(heap);
    const structs = [alloc(76), sharedAlloc(76)];
    const texts = [alloc(80), sharedAlloc(80)];
    assert(structs[0] < 0x80000000 && texts[0] < 0x80000000);
    assert.notEqual(structs[1], texts[1], 'independent shared allocations');
    const decoy = sharedAlloc(73); fill(decoy, 73, 0xe3);
    const decoyBefore = read(decoy, 73);
    menu = api('CreatePopupMenu'); assert(menu);
    assert.equal(api('IsMenu', menu), 1, 'opaque live menu validated through public API');
    assert.equal(api('GetMenuItemCount', menu), 0);
    assert.equal(api('AppendMenuA', menu, 0x0b, 0x3471, string('&Launch\tCtrl+L')), 1);
    assert.equal(api('GetMenuItemCount', menu), 1);
    assert.equal(api('GetMenuItemID', menu, 0), 0x3471);
    assert.equal(api('GetSubMenu', menu, 0), 0, 'ordinary command has no submenu');
    const author = alloc(44); fill(author, 44, 0);
    w(author, 44); w(author + 4, 0x20); w(author + 32, 0x1234cafe);
    assert.equal(api('SetMenuItemInfoA', menu, 0x3471, 0, author), 1);
    // Win98's 44-byte structure; unrequested bitmap slots must stay untouched.
    // cch is a character count excluding NUL, including when measuring via NULL.
    for (const wide of [false, true]) {
      for (const si of [0, 1]) for (const ti of [0, 1]) {
        for (const capacity of [null, 0, 1, 5, 15, 20]) {
          const sb = structs[si], tb = texts[ti], mii = sb + 16;
          fill(sb, 76, 0x53); fill(tb, 80, 0x71);
          const dst = capacity === null ? 0 : tb + 16;
          w(mii, 44); w(mii + 4, 0x167); w(mii + 36, dst); w(mii + 40, capacity || 0);
          const expectedStruct = read(sb, 76), expectedText = read(tb, 80);
          for (const [offset, value] of [[8, 0], [12, 0x0b], [16, 0x3471], [20, 0], [32, 0x1234cafe], [40, 14]]) {
            expectedStruct.writeUInt32LE(value, 16 + offset);
          }
          if (capacity > 0) {
            const label = '&Launch\tCtrl+L';
            const output = Buffer.from(label.slice(0, capacity - 1) + '\0', wide ? 'utf16le' : 'latin1');
            output.copy(expectedText, 16);
          }
          const inactiveStruct = read(structs[1 - si], 76), inactiveText = read(texts[1 - ti], 80);
          const label = `${wide ? 'W' : 'A'} struct=${si} text=${ti} capacity=${capacity}`;
          assert.equal(api(wide ? 'GetMenuItemInfoW' : 'GetMenuItemInfoA', menu,
            queries % 2 ? 0x3471 : 0, queries % 2 ? 0 : 1, mii), 1, label + ' BOOL');
          assert.deepEqual(read(sb, 76), expectedStruct, label + ' all structure fields and 32 guard bytes');
          assert.deepEqual(read(tb, 80), expectedText, label + ' exact text/NUL and all remaining bytes');
          assert.deepEqual(read(structs[1 - si], 76), inactiveStruct, 'inactive structure allocation');
          assert.deepEqual(read(texts[1 - ti], 80), inactiveText, 'inactive text allocation');
          assert.deepEqual(read(decoy, 73), decoyBefore, 'unrelated shared allocation');
          queries++; console.log('PASS', label);
        }
      }
    }
    for (const p of sharedAllocations) assert.equal(api('HeapValidate', heap, 0, p), 1);
    assert.equal(api('DestroyMenu', menu), 1);
    const destroyed = menu; menu = 0;
    assert.equal(api('IsMenu', destroyed), 0, 'destroyed opaque handle invalidated');
    console.log(JSON.stringify({ passed: true, queries, calls, literalId: 0x3471, literalState: 11,
      literalText: '&Launch\tCtrl+L', cch: 14, structureBytes: 44, independentOutputs: true,
      completeGuards: true, stdcall: true, nonvolatileRegisters: true }));
  } finally {
    const failures = [];
    const close = fn => { try { fn(); } catch (error) { failures.push(error); } };
    if (menu) close(() => assert.equal(api('DestroyMenu', menu), 1));
    for (const p of sharedAllocations.reverse()) close(() => assert.equal(api('HeapFree', heap, 0, p), 1));
    if (heap) close(() => assert.equal(api('HeapDestroy', heap), 1));
    if (dll) close(() => assert.equal(call(r(iat('FreeLibrary')), [dll]), 1));
    for (const p of allocations.reverse()) close(() => e.guest_free(p));
    assert.equal(e.guest_span_cursor_bytes(), 0, 'final guest span closure');
    if (failures.length) throw new AggregateError(failures, 'resource cleanup failed');
    console.log(JSON.stringify({ cleanupPassed: true, calls, queries, menuClosed: true, sharedHeapClosed: true,
      dllClosed: true, guestAllocationsFreed: allocations.length, guestSpans: e.guest_span_cursor_bytes() }));
  }
}
main().catch(error => { console.error(error.stack || error); process.exitCode = 1; });
