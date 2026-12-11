#!/usr/bin/env node
'use strict';
const { checkLoadPeEntry } = require('../lib/process-boot');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const crypto = require('node:crypto');
const { bootRenderHarness } = require('./render-helper');
const { makeFixture, iat } = require('../tools/kernel32-native-fixture');

// Original-game UI compatibility through public exports and authored x86.
// https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-getscrollinfo
// https://learn.microsoft.com/en-us/windows/win32/api/winuser/ns-winuser-scrollinfo
// Nonzero masks isolate guest translation from the inherited mask-zero BOOL
// failure in test-scroll-info-shared-output.js. Tracking is queried on fresh
// bars (zero); SetScrollInfo cannot author a documented tracking position.
async function main() {
  const wasm = fs.readFileSync(process.argv[2] || require('node:path').join(__dirname, '../build/wine-assembly.wasm'));
  console.log('module sha256', crypto.createHash('sha256').update(wasm).digest('hex'));
  const { exports: e, memory, renderer, hostCtx } = await bootRenderHarness({ fonts: 'none', prebuiltModule: new WebAssembly.Module(wasm) });
  const allocations = [], virtual = [], children = [], entries = {}, failures = [];
  const alloc = n => { const p = e.guest_alloc(n) >>> 0; assert(p); allocations.push(p); return p; };
  const read = (p, n) => Buffer.from(Array.from({ length: n }, (_, i) => e.guest_read8(p + i)));
  const put = (p, bytes) => bytes.forEach((v, i) => e.guest_write8(p + i, v));
  const w = (p, v) => e.guest_write32(p, v), r = p => e.guest_read32(p) >>> 0;
  const str = s => { const b = Buffer.from(s + '\0', 'latin1'), p = alloc(b.length); put(p, b); return p; };
  let stackArea, stack, calls = 0, queries = 0;
  function call(entry, args, windowCall = false) {
    const body = [], dword = v => { const b = Buffer.alloc(4); b.writeUInt32LE(v >>> 0); body.push(...b); };
    for (const arg of args.slice().reverse()) { body.push(0x68); dword(arg); }
    body.push(0xb8); dword(entry); body.push(0xff, 0xd0, 0xc3);
    const code = alloc(body.length); put(code, body);
    put(stackArea, Buffer.alloc(4096, 0x5a)); w(stack, 0);
    const expectedStack = read(stackArea, 4096);
    args.slice().reverse().forEach((arg, i) => expectedStack.writeUInt32LE(arg >>> 0, 2048 - (i + 1) * 4));
    expectedStack.writeUInt32LE((code + body.length - 1) >>> 0, 2048 - args.length * 4 - 4);
    const saved = { ebx: 0x12345678, esi: 0x23456789, edi: 0x3456789a, ebp: 0x456789ab };
    for (const [reg, value] of Object.entries(saved)) e['set_' + reg](value);
    e.set_esp(stack); e.clear_yield(); e.set_eip(code);
    for (let i = 0; i < 128 && e.get_eip(); i++) {
      e.run(64);
      if (e.get_yield_reason()) {
        assert.equal(e.get_yield_reason(), 5, 'only expected DLL unload yield');
        const outcome = require('../lib/dll-loader').serviceDllUnload({ exports: e, memoryBuffer: memory.buffer });
        assert(outcome && !outcome.terminal, 'public DLL unload completed');
      }
    }
    assert.equal(e.get_eip(), 0, 'bounded guest return');
    assert.equal(e.get_esp() >>> 0, stack + 4, 'stdcall cleanup');
    if (windowCall) {
      // Window callbacks legitimately write below the caller frame. Protect
      // the outer stack guards and the caller's return slot in those calls.
      assert.deepEqual(read(stackArea, 512), expectedStack.subarray(0, 512));
      assert.deepEqual(read(stack, 2048), expectedStack.subarray(2048));
    } else assert.deepEqual(read(stackArea, 4096), expectedStack, 'complete stack guards');
    assert.deepEqual(read(code, body.length), Buffer.from(body), 'authored x86 unchanged');
    for (const [reg, value] of Object.entries(saved)) assert.equal(e['get_' + reg]() >>> 0, value, reg);
    assert.equal(e.guest_span_cursor_bytes(), 0, 'no retained spans');
    assert.equal(e.guest_span_overflow_count(), 0);
    calls++; return e.get_eax() >>> 0;
  }
  let dll = 0, kernel = 0, heap = 0, shared = 0, decoy = 0, hwnd = 0, registered = false, cls;
  function api(name, ...args) {
    if (!entries[name]) {
      entries[name] = call(r(iat('GetProcAddress')), [/^(Heap|Virtual)/.test(name) ? kernel : dll, str(name)]);
      assert(entries[name], name + ' public export');
    }
    return call(entries[name], args, /^(CreateWindowExA|DestroyWindow)$/.test(name));
  }
  try {
    const pe = makeFixture(); new Uint8Array(memory.buffer).set(pe, e.get_staging());
    assert(checkLoadPeEntry(e.load_pe(pe.length))); e.set_api_log(0);
    stackArea = alloc(4096); stack = stackArea + 2048;
    dll = call(r(iat('LoadLibraryA')), [str('user32.dll')]); assert(dll);
    kernel = call(r(iat('GetModuleHandleA')), [str('kernel32.dll')]); assert(kernel);
    entries.DefWindowProcA = call(r(iat('GetProcAddress')), [dll, str('DefWindowProcA')]); assert(entries.DefWindowProcA);
    cls = str('ScrollSplitOutput_20261211');
    const wc = alloc(40), wndproc = alloc(7), jump = Buffer.from([0xb8, 0, 0, 0, 0, 0xff, 0xe0]);
    jump.writeUInt32LE(entries.DefWindowProcA, 1); put(wndproc, jump);
    put(wc, Buffer.alloc(40)); w(wc + 4, wndproc); w(wc + 16, 0x400000); w(wc + 36, cls);
    assert(api('RegisterClassA', wc)); registered = true;
    hwnd = api('CreateWindowExA', 0, cls, str('Ordinary scrollbar UI'), 0x80300000,
      31, 47, 237, 139, 0, 0, 0x400000, 0); assert(hwnd);
    assert.equal(api('IsWindow', hwnd), 1);
    heap = api('HeapCreate', 0x04000000, 4096, 0); assert(heap);
    shared = api('HeapAlloc', heap, 8, 60); assert(shared);
    decoy = api('HeapAlloc', heap, 8, 73); assert(decoy);
    for (const [p, n] of [[shared, 60], [decoy, 73]]) {
      assert(p >= 0x80000000 && p < 0x81000000, 'actual allocated HEAP_SHARED address');
      assert.equal(api('HeapSize', heap, 0, p), n);
      assert.equal(api('HeapValidate', heap, 0, p), 1);
    }
    const linear = alloc(60), setup = alloc(60); assert(linear < 0x80000000);
    put(decoy, Buffer.from(Array.from({ length: 73 }, (_, i) => (0xc1 + i * 29) & 255)));
    const decoyBefore = read(decoy, 73);
    // Independent literal oracles, valid without clamping; distinct axes.
    const states = [
      { bar: 0, values: [-17, 123, 13, 39], hex: 'efffffff7b0000000d00000027000000' },
      { bar: 1, values: [-29, 456, 31, 84], hex: 'e3ffffffc80100001f00000054000000' },
    ];
    for (const { bar, values } of states) {
      put(setup, Buffer.alloc(60, 0x6d)); w(setup + 16, 28); w(setup + 20, 7);
      values.forEach((v, i) => w(setup + 24 + i * 4, v));
      const before = read(setup, 60);
      assert.equal(api('SetScrollInfo', hwnd, bar, setup + 16, 0), values[3]);
      assert.deepEqual(read(setup, 60), before, 'setter input and all guards unchanged');
    }
    const targets = states.map(s => ({ ...s, hwnd, label: 'standard-' + s.bar }));
    for (const s of states) {
      const child = api('CreateWindowExA', 0, str('SCROLLBAR'), str(''), 0x40000000 | s.bar,
        0, 0, 120, 20, hwnd, 101 + s.bar, 0x400000, 0);
      assert(child); children.push(child);
      put(setup, Buffer.alloc(60, 0x6d)); w(setup + 16, 28); w(setup + 20, 7);
      s.values.forEach((v, i) => w(setup + 24 + i * 4, v));
      assert.equal(api('SetScrollInfo', child, 2, setup + 16, 0), s.values[3]);
      targets.push({ ...s, hwnd: child, bar: 2, label: 'control-' + s.bar });
    }
    const setupBefore = read(setup, 60);
    const reserve = p => {
      assert.equal(api('VirtualAlloc', p, 65536, 0x3000, 4), p);
      virtual.push(p); return p;
    };
    const first = reserve(0x30000000), spacer = reserve(0x28000000), second = reserve(0x30010000);
    const phys = p => e.guest_to_wasm(p) >>> 0;
    assert.equal(phys(spacer), phys(first) + 65536, 'real spacer immediately follows first backing');
    assert.notEqual(phys(second), phys(first) + 65536, 'guest-adjacent mappings physically disjoint');
    const backing = [first, spacer, second].map(p => Buffer.from(memory.buffer, phys(p), 65536));
    const counts = {};
    function check(ok, kind, context) {
      if (ok) return;
      counts[kind] = (counts[kind] || 0) + 1;
      if (failures.length < 12) failures.push({ kind, ...context });
    }
    // Every DWORD can straddle the disjoint mapping boundary. In particular
    // splits 5..7 place fMask itself on two physical pages. Aligned splits
    // isolate fields entirely on the second mapping from intra-DWORD access.
    const destinations = [['linear', linear], ['allocated HEAP_SHARED', shared],
      ...Array.from({ length: 27 }, (_, i) => ['split-' + (i + 1), second - (i + 1) - 16])];
    for (const target of targets) for (const mask of [1, 2, 4, 16, 3, 5, 6, 23]) {
      const literal = Buffer.concat([Buffer.from(target.hex, 'hex'), Buffer.alloc(4)]);
      for (const [label, p] of destinations) {
        backing.forEach((b, i) => b.fill(0xc5 + i));
        put(p, Buffer.from(Array.from({ length: 60 }, (_, i) => (0x53 + i * 17) & 255)));
        w(p + 16, 28); w(p + 20, mask);
        const expected = read(p, 60);
        for (const [bit, offsets] of [[1, [0, 4]], [2, [8]], [4, [12]], [16, [16]]])
          if (mask & bit) for (const offset of offsets) literal.copy(expected, 24 + offset, offset, offset + 4);
        const expectedBacking = backing.map(b => Buffer.from(b));
        for (let i = 0; label.startsWith('split-') && i < 60; i++) {
          const at = phys(p + i);
          for (let j = 0; j < 3; j++) if (at >= phys(virtual[j]) && at < phys(virtual[j]) + 65536)
            expectedBacking[j][at - phys(virtual[j])] = expected[i];
        }
        const inactive = p === shared ? linear : shared, inactiveBefore = read(inactive, 60);
        for (let repeat = 0; repeat < 2; repeat++) {
          const context = { target: target.label, mask, label, repeat };
          assert.equal(api('GetScrollInfo', target.hwnd, target.bar, p + 16), 1, JSON.stringify(context) + ' BOOL');
          check(read(p, 60).equals(expected), 'selected/header/unselected/guards', context);
          backing.forEach((b, i) => check(b.equals(expectedBacking[i]), ['first-backing', 'physical-spacer', 'second-backing'][i], context));
          assert.deepEqual(read(inactive, 60), inactiveBefore, 'inactive destination');
          assert.deepEqual(read(setup, 60), setupBefore, 'setter buffer');
          assert.deepEqual(read(decoy, 73), decoyBefore, 'unrelated shared allocation');
          queries++;
        }
      }
    }
    console.log(JSON.stringify({ queries, mismatchCounts: counts, firstFailures: failures }));
    assert.deepEqual(counts, {}, 'all selected fields, fMask translation and full physical canaries');
    console.log(JSON.stringify({ passed: true, calls, queries, guards: true, stdcall: true, nonvolatileRegisters: true }));
  } finally {
    const failures = [], close = fn => { try { fn(); } catch (error) { failures.push(error); } };
    for (const child of children.reverse()) close(() => {
      assert.equal(api('DestroyWindow', child), 1); assert.equal(api('IsWindow', child), 0);
      assert(!renderer.windows[child], 'child renderer retired');
    });
    if (hwnd) close(() => { assert.equal(api('DestroyWindow', hwnd), 1); assert.equal(api('IsWindow', hwnd), 0); assert(!renderer.windows[hwnd]); });
    if (registered) close(() => assert.equal(api('UnregisterClassA', cls, 0x400000), 1));
    for (const p of [decoy, shared]) if (p) {
      close(() => assert.equal(api('HeapValidate', heap, 0, p), 1));
      close(() => assert.equal(api('HeapFree', heap, 0, p), 1));
    }
    if (heap) close(() => assert.equal(api('HeapDestroy', heap), 1));
    for (const p of virtual.reverse()) close(() => assert.equal(api('VirtualFree', p, 0, 0x8000), 1));
    if (dll) close(() => assert.equal(call(r(iat('FreeLibrary')), [dll]), 1));
    for (const p of allocations.reverse()) close(() => e.guest_free(p));
    close(() => assert.equal(e.guest_span_cursor_bytes(), 0));
    close(() => assert.equal(e.guest_span_overflow_count(), 0));
    close(() => { if (hostCtx.stopAudio) hostCtx.stopAudio(); });
    if (failures.length) throw new AggregateError(failures, 'resource cleanup failed');
    console.log(JSON.stringify({ cleanupPassed: true, calls, windowDestroyed: true, classUnregistered: true,
      sharedAllocationsFreed: [decoy, shared].filter(Boolean).length, heapClosed: true, dllClosed: true,
      guestAllocationsFreed: allocations.length, guestSpans: 0 }));
  }
}
main().catch(error => { console.error(error.stack || error); process.exitCode = 1; });
