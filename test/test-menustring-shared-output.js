#!/usr/bin/env node
'use strict';

const { checkLoadPeEntry } = require('../lib/process-boot');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const crypto = require('node:crypto');
const { bootRenderHarness } = require('./render-helper');
const { makeFixture, iat } = require('../tools/kernel32-native-fixture');

// Guest game menu compatibility through public compiled-x86 USER32 exports.
// Actual allocated HEAP_SHARED versus linear GetMenuStringA/W output; no handler injection.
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
    const texts = [alloc(80), sharedAlloc(80)];
    assert(texts[0] < 0x80000000);
    const decoy = sharedAlloc(73); fill(decoy, 73, 0xe3);
    const decoyBefore = read(decoy, 73);
    menu = api('CreatePopupMenu'); assert(menu);
    assert.equal(api('IsMenu', menu), 1);
    assert.equal(api('GetMenuItemCount', menu), 0);
    assert.equal(api('AppendMenuA', menu, 0, 0x3471, string('RuN-7!qZ')), 1);
    assert.equal(api('GetMenuItemCount', menu), 1);
    assert.equal(api('GetMenuItemID', menu, 0), 0x3471);
    assert.equal(api('GetSubMenu', menu, 0), 0);
    // Microsoft GetMenuStringA/W: cchMax includes NUL; return excludes NUL.
    // NULL or zero capacity measures length. Exact fit = nine characters.
    // https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-getmenustringa
    for (const wide of [false, true]) {
      if (process.env.MENUSTRING_ENCODING && process.env.MENUSTRING_ENCODING !== (wide ? 'W' : 'A')) continue;
      for (const capacity of [1, 5, 8, 9, 16, null, 0]) for (const ti of [0, 1]) {
        const tb = texts[ti];
        fill(tb, 80, 0x71);
        const expected = read(tb, 80), inactive = read(texts[1 - ti], 80);
        const count = capacity === null || capacity === 0 ? 8 : Math.min(8, capacity - 1);
        if (capacity > 0) Buffer.from('RuN-7!qZ'.slice(0, count) + '\0', wide ? 'utf16le' : 'latin1').copy(expected, 16);
        for (const byPosition of [false, true]) {
          const label = (wide ? 'W' : 'A') + ' heap=' + ti + ' capacity=' + capacity + ' byPosition=' + byPosition;
          assert.equal(api(wide ? 'GetMenuStringW' : 'GetMenuStringA', menu,
            byPosition ? 0 : 0x3471, capacity === null ? 0 : tb + 16, capacity || 0,
            byPosition ? 0x400 : 0), count, label + ' count excludes NUL');
          assert.deepEqual(read(tb, 80), expected, label + ' exact bytes/NUL and full allocation guards');
          assert.deepEqual(read(texts[1 - ti], 80), inactive, label + ' inactive output');
          assert.deepEqual(read(decoy, 73), decoyBefore, label + ' unrelated shared allocation');
          queries++; console.log('PASS', label);
        }
      }
    }
    // End the allocation exactly at the last required NUL. The oversized
    // capacity must still gather only the label's possible output span.
    for (const wide of [false, true]) {
      if (process.env.MENUSTRING_ENCODING && process.env.MENUSTRING_ENCODING !== (wide ? 'W' : 'A')) continue;
      for (const [capacity, literal, count] of [[5, 'RuN-\0', 4], [9, 'RuN-7!qZ\0', 8], [16, 'RuN-7!qZ\0', 8]]) {
        const output = Buffer.from(literal, wide ? 'utf16le' : 'latin1');
        const size = 32 + output.length;
        for (const shared of [false, true]) {
          const base = shared ? sharedAlloc(size) : alloc(size);
          for (const byPosition of [false, true]) {
            fill(base, size, 0x43);
            const expected = read(base, size);
            output.copy(expected, 32);
            const inactive = texts.map(p => read(p, 80));
            const label = `${wide ? 'W' : 'A'} allocation-tail shared=${shared} capacity=${capacity} byPosition=${byPosition}`;
            assert.equal(api(wide ? 'GetMenuStringW' : 'GetMenuStringA', menu,
              byPosition ? 0 : 0x3471, base + 32, capacity, byPosition ? 0x400 : 0), count, label);
            assert.deepEqual(read(base, size), expected, label + ' literal output and entire prefix guard');
            texts.forEach((p, i) => assert.deepEqual(read(p, 80), inactive[i], label + ' inactive output'));
            assert.deepEqual(read(decoy, 73), decoyBefore, label + ' unrelated shared allocation');
            queries++; console.log('PASS', label);
          }
        }
      }
    }
    for (const p of sharedAllocations) assert.equal(api('HeapValidate', heap, 0, p), 1);
    assert.equal(api('DestroyMenu', menu), 1);
    const destroyed = menu; menu = 0;
    assert.equal(api('IsMenu', destroyed), 0);
    console.log(JSON.stringify({ passed: true, queries, calls, literalId: 0x3471,
      literalText: 'RuN-7!qZ', cch: 8, completeGuards: true,
      stdcall: true, nonvolatileRegisters: true }));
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
