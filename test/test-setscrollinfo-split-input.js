#!/usr/bin/env node
'use strict';
const { checkLoadPeEntry } = require('../lib/process-boot');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const crypto = require('node:crypto');
const { bootRenderHarness } = require('./render-helper');
const { makeFixture, iat } = require('../tools/kernel32-native-fixture');

// Guest USER compatibility: valid noncontiguous SCROLLINFO input only.
// https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-setscrollinfo
// Literal expectations are independent of implementation and physical decoys.
// Normal mask 7 readback avoids the inherited mask-zero BOOL assertion.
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
    return call(entries[name], args, /^(CreateWindowExA|DestroyWindow|SetScrollInfo)$/.test(name));
  }
  try {
    const pe = makeFixture(); new Uint8Array(memory.buffer).set(pe, e.get_staging());
    assert(checkLoadPeEntry(e.load_pe(pe.length))); e.set_api_log(0);
    stackArea = alloc(4096); stack = stackArea + 2048;
    dll = call(r(iat('LoadLibraryA')), [str('user32.dll')]); assert(dll);
    kernel = call(r(iat('GetModuleHandleA')), [str('kernel32.dll')]); assert(kernel);
    entries.DefWindowProcA = call(r(iat('GetProcAddress')), [dll, str('DefWindowProcA')]); assert(entries.DefWindowProcA);
    cls = str('ScrollSplitInput_20261211');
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
    const targets = [0, 1].map(bar => ({ hwnd, bar, vert: bar, label: 'standard-' + bar }));
    for (const vert of [0, 1]) {
      const child = api('CreateWindowExA', 0, str('SCROLLBAR'), str(''), 0x40000000 | vert,
        0, 0, 120, 20, hwnd, 101 + vert, 0x400000, 0);
      assert(child); children.push(child);
      targets.push({ hwnd: child, bar: 2, vert, label: 'control-' + vert });
    }
    const reserve = p => {
      assert.equal(api('VirtualAlloc', p, 65536, 0x3000, 4), p);
      virtual.push(p); return p;
    };
    const first = reserve(0x30000000), spacer = reserve(0x28000000), second = reserve(0x30010000);
    const phys = p => e.guest_to_wasm(p) >>> 0;
    assert.equal(phys(spacer), phys(first) + 65536, 'independent physical spacer');
    assert.notEqual(phys(second), phys(first) + 65536, 'disjoint adjacent guest mappings');
    const backing = [first, spacer, second].map(p => Buffer.from(memory.buffer, phys(p), 65536));
    const destinations = [['linear', linear], ['allocated HEAP_SHARED', shared],
      ...Array.from({ length: 27 }, (_, i) => ['split-' + (i + 1), second - (i + 1) - 16])];
    const seed = [-17, 123, 13, 39], peer = [100, 200, 5, 125];
    const cases = [
      { mask: 1, input: [-29, 456, 31, 84], want: [-29, 456, 13, 39], arrows: 0 },
      { mask: 2, input: [-29, 456, 31, 84], want: [-17, 123, 31, 39], arrows: 0 },
      { mask: 4, input: [-29, 456, 31, 84], want: [-17, 123, 13, 84], arrows: 0 },
      { mask: 7, input: [-29, 456, 31, 999], want: [-29, 456, 31, 426], arrows: 0 },
      { mask: 7, input: [10, 19, 11, 30], want: [10, 19, 10, 10], arrows: 0, hidden: true },
      { mask: 15, input: [-7, 2, 0xffffffff, 30], want: [-7, 2, 10, -7], arrows: 3 },
      { mask: 7, input: [10, 19, 0, -99], want: [10, 19, 0, 10], arrows: 0 },
      { mask: 23, input: [-29, 456, 31, 84], want: [-29, 456, 31, 84], arrows: 0 },
    ];
    const counts = {}, banks = {};
    function check(ok, kind, context) {
      if (ok) return;
      counts[kind] = (counts[kind] || 0) + 1;
      if (failures.length < 12) failures.push({ kind, ...context });
    }
    function words(p, mask, values) {
      w(p, 28); w(p + 4, mask);
      [...values, 0x13572468].forEach((v, i) => w(p + 8 + i * 4, v));
    }
    function state(h, axis) {
      return [e.standard_scroll_min(h, axis), e.standard_scroll_max(h, axis),
        e.standard_scroll_page(h, axis) >>> 0, e.standard_scroll_pos(h, axis)];
    }
    const output = alloc(60);
    function get(target, values, context) {
      put(output, Buffer.alloc(60, 0x93)); words(output + 16, 7, [777, 888, 999, 666]);
      const expected = read(output, 60);
      values.forEach((v, i) => expected.writeUInt32LE(v >>> 0, 24 + i * 4));
      assert.equal(api('GetScrollInfo', target.hwnd, target.bar, output + 16), 1, 'normal mask BOOL');
      check(read(output, 60).equals(expected), 'literal-public-readback', context);
    }
    for (const target of targets) for (const [label, p] of destinations)
      for (const decoyByte of [0, 0xb9]) for (const [index, c] of cases.entries()) {
        // Reset both axes to literal states; no expectation is derived from a
        // baseline module, a physical spacer or the setter result.
        const opposite = target.bar === 2 ? [0, 0, 0, 0] : peer;
        if (target.bar !== 2) {
          words(setup + 16, 15, peer);
          assert.equal(api('SetScrollInfo', target.hwnd, 1 - target.vert, setup + 16, 0), 125);
        }
        words(setup + 16, 15, seed);
        assert.equal(api('SetScrollInfo', target.hwnd, target.bar, setup + 16, 0), 39);
        api('ValidateRect', target.hwnd, 0);
        const styleBefore = api('GetWindowLongA', target.hwnd, -16);
        const visibleBefore = renderer.windows[target.hwnd].visible;
        const redraw = index & 1;
        backing.forEach((b, i) => b.fill(i === 1 ? decoyByte : 0x61 + i));
        put(p, Buffer.from(Array.from({ length: 60 }, (_, i) => (0x53 + i * 17) & 255)));
        words(p + 16, c.mask, c.input);
        const input = read(p, 60), allBacking = backing.map(b => Buffer.from(b));
        const context = { target: target.label, label, mask: c.mask, index, decoyByte, redraw };
        const actual = api('SetScrollInfo', target.hwnd, target.bar, p + 16, redraw);
        check(actual === (c.want[3] >>> 0), 'literal-return', { ...context, actual, expected: c.want[3] });
        check(JSON.stringify(state(target.hwnd, target.vert)) === JSON.stringify(c.want), 'actual-axis-state', context);
        check(JSON.stringify(state(target.hwnd, 1 - target.vert)) === JSON.stringify(opposite), 'opposite-axis', context);
        get(target, c.want, context);
        if (c.mask & 16) {
          put(output, Buffer.alloc(60, 0x93)); words(output + 16, 16, [777, 888, 999, 666]);
          assert.equal(api('GetScrollInfo', target.hwnd, target.bar, output + 16), 1);
          check(r(output + 40) === 0x13572468, 'existing-track-compatibility', context);
        }
        check(e.standard_scroll_arrows(target.hwnd, target.vert) === c.arrows, 'arrow-state', context);
        const style = api('GetWindowLongA', target.hwnd, -16);
        const bit = target.vert ? 0x00200000 : 0x00100000;
        const expectedStyle = target.bar === 2 ? styleBefore :
          c.hidden ? (styleBefore & ~bit) >>> 0 : (styleBefore | bit) >>> 0;
        check(style === expectedStyle, 'visibility-style', context);
        check(renderer.windows[target.hwnd].visible === visibleBefore, 'window-visibility-preserved', context);
        if (target.bar === 2) check((style & 0x00300000) === 0, 'control-no-standard-bar-styles', context);
        const dirty = target.bar === 2 ? e.paint_flag_test(target.hwnd) : e.nc_flags_test(target.hwnd);
        if (redraw || (c.hidden && target.bar !== 2) || c.arrows)
          check(dirty !== 0, 'requested-or-state-change-paint', context);
        else if (target.bar === 2) check(dirty === 0, 'no-redraw-control-stays-clean', context);
        check(read(p, 60).equals(input), 'whole-input-unchanged', context);
        backing.forEach((b, i) => check(b.equals(allBacking[i]), ['first-backing', 'physical-spacer', 'second-backing'][i], context));
        assert.deepEqual(read(decoy, 73), decoyBefore, 'unrelated shared allocation');
        banks[label] = (banks[label] || 0) + 1;
        queries++;
      }
    console.log(JSON.stringify({ queries, banks, mismatchCounts: counts, firstFailures: failures }));
    assert.deepEqual(counts, {}, 'selected guest fields, public state/effects and immutable physical canaries');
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
