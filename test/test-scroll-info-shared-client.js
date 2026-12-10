#!/usr/bin/env node
'use strict';
const { checkLoadPeEntry } = require('../lib/process-boot');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const crypto = require('node:crypto');
const { bootRenderHarness } = require('./render-helper');
const { makeFixture, iat } = require('../tools/kernel32-native-fixture');

// Guest Win98 display API compatibility through public exports and authored x86.
// Literal controls for actual HeapCreate(HEAP_SHARED) allocations. In addition
// to ordinary SCROLLINFO values, preserve existing emulator policy: cbSize is
// ignored, empty/unknown getter masks succeed, and setter SIF_TRACKPOS stores
// nTrackPos. These compatibility controls do not assert Windows parity.
async function main() {
  const modulePath = process.argv.slice(2).find(v => !v.startsWith('--'));
  const probe = process.argv.find(v => v.startsWith('--probe='))?.split('=')[1];
  assert(!probe || ['setter', 'getter'].includes(probe));
  const linearOnly = process.argv.includes('--linear-only');
  const wasm = fs.readFileSync(modulePath || require('node:path').join(__dirname, '../build/wine-assembly.wasm'));
  console.log('module sha256', crypto.createHash('sha256').update(wasm).digest('hex'));
  const { exports: e, memory } = await bootRenderHarness({ fonts: 'none', prebuiltModule: new WebAssembly.Module(wasm) });
  const allocations = [], entries = {};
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
  const windows = [];
  function api(name, ...args) {
    if (!entries[name]) {
      entries[name] = call(r(iat('GetProcAddress')), [/^(Heap|SetLastError|GetLastError)/.test(name) ? kernel : dll, str(name)]);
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
    cls = str('ScrollSharedClient_20261210');
    const wc = alloc(40), wndproc = alloc(7), jump = Buffer.from([0xb8, 0, 0, 0, 0, 0xff, 0xe0]);
    jump.writeUInt32LE(entries.DefWindowProcA, 1); put(wndproc, jump);
    put(wc, Buffer.alloc(40)); w(wc + 4, wndproc); w(wc + 16, 0x400000); w(wc + 36, cls);
    assert(api('RegisterClassA', wc)); registered = true;
    hwnd = api('CreateWindowExA', 0, cls, str('Ordinary scrollbar UI'), 0x80300000,
      31, 47, 237, 139, 0, 0, 0x400000, 0); assert(hwnd);
    windows.push(hwnd);
    assert.equal(api('IsWindow', hwnd), 1);
    heap = api('HeapCreate', 0x04000000, 4096, 0); assert(heap);
    shared = api('HeapAlloc', heap, 8, 64); assert(shared);
    decoy = api('HeapAlloc', heap, 8, 73); assert(decoy);
    for (const [p, n] of [[shared, 64], [decoy, 73]]) {
      assert(p >= 0x80000000 && p < 0x81000000, 'actual allocated HEAP_SHARED address');
      assert.equal(api('HeapSize', heap, 0, p), n);
      assert.equal(api('HeapValidate', heap, 0, p), 1);
    }
    const linear = alloc(64), setup = alloc(64); assert(linear < 0x80000000);
    put(decoy, Buffer.from(Array.from({ length: 73 }, (_, i) => (0xc1 + i * 29) & 255)));
    const decoyBefore = read(decoy, 73);

    const kinds = [{ name: 'SB_HORZ', h: hwnd, bar: 0, vert: 0 },
      { name: 'SB_VERT', h: hwnd, bar: 1, vert: 1 }];
    for (const vert of [0, 1]) {
      const h = api('CreateWindowExA', 0, str('SCROLLBAR'), str('control'),
        0x40000000 | vert, 3, 5, 120, 80, hwnd, 101 + vert, 0x400000, 0);
      assert(h); windows.push(h); kinds.push({ name: 'SB_CTL:' + vert, h, bar: 2, vert });
    }
    const seed = [-17, 123, 13, 39, 70123], changed = [-29, 456, 31, 84, -31007];
    const peer = [100, 200, 5, 125, 9001];
    const words = (p, mask, values, cb = 28) => {
      w(p, cb); w(p + 4, mask); values.forEach((v, i) => w(p + 8 + i * 4, v));
    };
    function checked(name, args, expected) {
      api('SetLastError', 0x1234abcd);
      assert.equal(api(name, ...args), expected >>> 0, name + ' return');
      assert.equal(api('GetLastError'), 0x1234abcd, name + ' LastError preserved');
    }
    function set(k, base, align, mask, values, want, cb = 28, redraw = 0, h = k.h) {
      put(base, Buffer.from(Array.from({ length: 64 }, (_, i) => (0x81 + i * 23) & 255)));
      const p = base + 16 + align; words(p, mask, values, cb);
      const before = read(base, 64), other = base === shared ? linear : shared, inactive = read(other, 64);
      checked('SetScrollInfo', [h, k.bar, p, redraw], want);
      assert.deepEqual(read(base, 64), before, 'setter whole input and guards immutable');
      assert.deepEqual(read(other, 64), inactive, 'inactive buffer preserved');
      assert.deepEqual(read(decoy, 73), decoyBefore, 'unrelated shared allocation');
      queries++;
    }
    function get(k, base, align, mask, values, cb = 28, h = k.h) {
      put(base, Buffer.from(Array.from({ length: 64 }, (_, i) => (0x53 + i * 17) & 255)));
      const p = base + 16 + align; w(p, cb); w(p + 4, mask);
      const want = read(base, 64), other = base === shared ? linear : shared, inactive = read(other, 64);
      if (h === k.h) for (const [bit, indices] of [[1, [0, 1]], [2, [2]], [4, [3]], [16, [4]]])
        if (mask & bit) for (const i of indices) want.writeUInt32LE(values[i] >>> 0, 24 + align + i * 4);
      for (let repeat = 0; repeat < 2; repeat++) {
        checked('GetScrollInfo', [h, k.bar, p], h === k.h ? 1 : 0);
        assert.deepEqual(read(base, 64), want, 'literal selected fields, header, unselected fields and all outer guards');
        assert.deepEqual(read(other, 64), inactive, 'inactive buffer preserved');
        assert.deepEqual(read(decoy, 73), decoyBefore, 'unrelated shared allocation');
        queries++;
      }
    }
    function reset(k) {
      // Opposite axis is deliberately distinct and checked through a public read.
      const other = { ...k, bar: 1 - k.vert };
      set(other, setup, 0, 23, peer, peer[3]);
      set(k, setup, 0, 23, seed, seed[3]);
    }
    const banks = linearOnly ? [['linear', linear]] : [['linear', linear], ['allocated HEAP_SHARED', shared]];
    for (const [label, base] of banks) {
      for (const k of kinds) {
        reset(k);
        for (let align = 0; align < 4; align++) {
          // Every mask 0..31, including empty and DISABLENOSCROLL-only masks.
          if (probe !== 'setter') for (const mask of [7, ...Array.from({ length: 32 }, (_, i) => i).filter(i => i !== 7)]) {
            console.log(JSON.stringify({ operation: 'getter', label, kind: k.name, align, mask }));
            get(k, base, align, mask, seed, [0, 24, 28, 0xffffffff][align]);
          }
          if (probe !== 'getter') for (const mask of [23, ...Array.from({ length: 32 }, (_, i) => i).filter(i => i !== 23)]) {
            reset(k);
            const want = seed.map((v, i) => mask & [1, 1, 2, 4, 16][i] ? changed[i] : v);
            console.log(JSON.stringify({ operation: 'setter', label, kind: k.name, align, mask }));
            set(k, base, align, mask, changed, want[3], [0, 24, 28, 0xffffffff][align], align & 1);
            get(k, linear, align, 23, want);
            get({ ...k, bar: 1 - k.vert }, linear, align, 23, peer);
          }
          // Independent literal page/range/position clamp controls.
          if (probe !== 'getter') for (const [input, want] of [
            [[10, 19, 11, 30, 73], [10, 19, 10, 10, 73]],
            [[-7, 2, 0xffffffff, 30, 74], [-7, 2, 10, -7, 74]],
            [[10, 19, 0, 30, 75], [10, 19, 0, 19, 75]],
            [[10, 19, 3, -99, 76], [10, 19, 3, 10, 76]],
            [[-2147483648, 2147483647, 0xffffffff, 0, 77],
              [-2147483648, 2147483647, 0xffffffff, -2147483647, 77]],
          ]) {
            set(k, base, align, 23, input, want[3]); get(k, linear, align, 23, want);
          }
          // Invalid HWND still reads a real structure, returns zero, writes none.
          set(k, base, align, 23, changed, 0, 28, 0, 0x12345678);
          get(k, base, align, 23, seed, 28, 0x12345678);
          reset(k);
        }
        // Unknown high mask bits select no additional fields.
        get(k, base, 0, 0x80000000, seed);
      }
      console.log(JSON.stringify({ bankPassed: label, queries, calls }));
    }
    // Preserve the historical translated NULL/missing-pointer sentinel offsets.
    // Direct linear inspection here is solely the documented NULL_SENTINEL ABI,
    // never a fabricated alias for a shared allocation.
    const d = new DataView(memory.buffer), nullBytes = () => Buffer.from(new Uint8Array(memory.buffer, 0xf0, 32));
    for (const pointer of [0, 0x7ffe0000]) for (const k of kinds) {
      assert.equal(e.guest_to_wasm(pointer) >>> 0, 0xf0);
      new Uint8Array(memory.buffer, 0xf0, 32).fill(0x69);
      d.setUint32(0xf4, 23, true); seed.forEach((v, i) => d.setUint32(0xf8 + i * 4, v >>> 0, true));
      const before = nullBytes();
      checked('SetScrollInfo', [k.h, k.bar, pointer, 0], seed[3]);
      assert.deepEqual(nullBytes().subarray(4), before.subarray(4), 'sentinel setter offsets unchanged');
      d.setUint32(0xf4, 23, true);
      checked('GetScrollInfo', [k.h, k.bar, pointer], 1);
      seed.forEach((v, i) => assert.equal(d.getUint32(0xf8 + i * 4, true), v >>> 0));
      queries += 2;
    }
    console.log(JSON.stringify({ passed: true, probe: probe || 'both', linearOnly, calls, queries,
      guards: true, fourAlignments: true, cbSizePolicy: 'existing ignored', tracking: 'existing emulator setter semantics',
      stdcall: true, nonvolatileRegisters: true }));
  } finally {
    const failures = [], close = fn => { try { fn(); } catch (error) { failures.push(error); } };
    for (const h of windows.reverse()) close(() => { assert.equal(api('DestroyWindow', h), 1); assert.equal(api('IsWindow', h), 0); });
    if (registered) close(() => assert.equal(api('UnregisterClassA', cls, 0x400000), 1));
    for (const p of [decoy, shared]) if (p) {
      close(() => assert.equal(api('HeapValidate', heap, 0, p), 1));
      close(() => assert.equal(api('HeapFree', heap, 0, p), 1));
    }
    if (heap) close(() => assert.equal(api('HeapDestroy', heap), 1));
    if (dll) close(() => assert.equal(call(r(iat('FreeLibrary')), [dll]), 1));
    for (const p of allocations.reverse()) close(() => e.guest_free(p));
    close(() => assert.equal(e.guest_span_cursor_bytes(), 0));
    close(() => assert.equal(e.guest_span_overflow_count(), 0));
    if (failures.length) throw new AggregateError(failures, 'resource cleanup failed');
    console.log(JSON.stringify({ cleanupPassed: true, calls, windowDestroyed: true, classUnregistered: true,
      sharedAllocationsFreed: [decoy, shared].filter(Boolean).length, heapClosed: true, dllClosed: true,
      guestAllocationsFreed: allocations.length, guestSpans: 0 }));
  }
}
main().catch(error => { console.error(error.stack || error); process.exitCode = 1; });
