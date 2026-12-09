#!/usr/bin/env node
'use strict';
// Emulated Windows UI/input for guest games, never real-user capture.
// Authored compiled x86 calls public exports; no test-only handler wrappers.
const { checkLoadPeEntry } = require('../lib/process-boot');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { bootRenderHarness } = require('./render-helper');
const { makeFixture, iat } = require('../tools/kernel32-native-fixture');

async function main() {
  const wasm = fs.readFileSync(process.argv[2] || path.join(__dirname, '../build/wine-assembly.wasm'));
  const { exports: e, memory, renderer, hostCtx } = await bootRenderHarness({
    fonts: 'none', prebuiltModule: new WebAssembly.Module(wasm),
  });
  const allocations = [], sharedAllocations = [], entries = {};
  let dll = 0, heap = 0, hwnd = 0, registered = false, caret = false, calls = 0, queries = 0;
  let api, cls, call;
  const put = (p, b) => b.forEach((v, i) => e.guest_write8(p + i, v));
  const bytes = (p, n) => Buffer.from(Array.from({ length: n }, (_, i) => e.guest_read8(p + i)));
  const alloc = n => { const p = e.guest_alloc(n) >>> 0; assert(p); allocations.push(p); return p; };
  const str = s => { const b = Buffer.from(s + '\0'); const p = alloc(b.length); put(p, b); return p; };
  try {
    const pe = makeFixture();
    new Uint8Array(memory.buffer).set(pe, e.get_staging());
    assert(checkLoadPeEntry(e.load_pe(pe.length)), 'authored PE process'); e.set_api_log(0);
    const stackBase = alloc(4096), stack = stackBase + 2048, pc = alloc(128);
    call = (entry, args, callback = false) => {
      const body = [], word = v => { const b = Buffer.alloc(4); b.writeUInt32LE(v >>> 0); body.push(...b); };
      for (const v of args.slice().reverse()) { body.push(0x68); word(v); }
      body.push(0xba); word(entry); body.push(0xff, 0xd2, 0xc3);
      assert(body.length <= 128); put(pc, body);
      const expected = Buffer.alloc(4096, 0x6d);
      put(stackBase, expected); expected.writeUInt32LE(0, 2048);
      args.forEach((v, i) => expected.writeUInt32LE(v >>> 0, 2048 - args.length * 4 + i * 4));
      expected.writeUInt32LE(pc + body.length - 1, 2048 - args.length * 4 - 4);
      e.guest_write32(stack, 0);
      const saved = { ebx: 0x12345678, ebp: 0x456789ab, esi: 0x23456789, edi: 0x3456789a };
      for (const [reg, value] of Object.entries(saved)) e['set_' + reg](value);
      e.set_eax(0x81234567); e.set_esp(stack); e.clear_yield(); e.set_eip(pc);
      for (let n = 0; n < 64 && e.get_eip(); n++) {
        e.run(64);
        if (e.get_yield_reason()) {
          assert.equal(e.get_yield_reason(), 5, 'only DLL unload yield');
          const outcome = require('../lib/dll-loader').serviceDllUnload({ exports: e, memoryBuffer: memory.buffer });
          assert(outcome && !outcome.terminal, 'DLL unload serviced');
        }
      }
      assert.equal(e.get_eip(), 0, 'finite x86 return');
      assert.equal(e.get_esp() >>> 0, stack + 4, 'stdcall removes exactly all arguments');
      // Window callbacks legitimately use the stack below the original frame.
      if (callback) assert.deepEqual(bytes(stack, 2048), expected.subarray(2048), 'upper stack guards');
      else assert.deepEqual(bytes(stackBase, 4096), expected, 'complete call stack guards');
      for (const [reg, value] of Object.entries(saved)) assert.equal(e['get_' + reg]() >>> 0, value, reg);
      assert.equal(e.guest_span_cursor_bytes(), 0, 'no retained spans');
      assert.equal(e.guest_span_overflow_count(), 0, 'no span overflow');
      calls++; return e.get_eax() >>> 0;
    };
    const kernel = call(e.guest_read32(iat('GetModuleHandleA')), [str('kernel32.dll')]); assert(kernel);
    dll = call(e.guest_read32(iat('LoadLibraryA')), [str('user32.dll')]); assert(dll);
    api = (name, ...args) => {
      if (!entries[name]) {
        entries[name] = call(e.guest_read32(iat('GetProcAddress')),
          [/^Heap/.test(name) ? kernel : dll, str(name)]);
        assert(entries[name], name + ' public export');
      }
      return call(entries[name], args, /^(CreateWindowExA|DestroyWindow)$/.test(name));
    };
    cls = str('CaretSharedOutput_47'); const wc = alloc(40), wndproc = alloc(7);
    entries.DefWindowProcA = call(e.guest_read32(iat('GetProcAddress')), [dll, str('DefWindowProcA')]);
    assert(entries.DefWindowProcA);
    const jump = Buffer.from([0xb8, 0, 0, 0, 0, 0xff, 0xe0]);
    jump.writeUInt32LE(entries.DefWindowProcA, 1); put(wndproc, jump);
    put(wc, Buffer.alloc(40)); e.guest_write32(wc + 4, wndproc);
    e.guest_write32(wc + 16, 0x400000); e.guest_write32(wc + 36, cls);
    assert(api('RegisterClassA', wc)); registered = true;
    hwnd = api('CreateWindowExA', 0, cls, str('Guest caret output fixture'), 0x80000000,
      31, 47, 237, 139, 0, 0, 0x400000, 0); assert(hwnd);
    assert.equal(api('IsWindow', hwnd), 1);
    heap = api('HeapCreate', 0x04000000, 4096, 0); assert(heap);
    const sharedAlloc = n => {
      const p = api('HeapAlloc', heap, 8, n); assert(p); sharedAllocations.push(p);
      assert(p >= 0x80000000 && p < 0x81000000, 'actual allocated HEAP_SHARED address');
      assert.equal(api('HeapSize', heap, 0, p), n);
      assert.equal(api('HeapValidate', heap, 0, p), 1); return p;
    };
    const linear = alloc(40), shared = sharedAlloc(40), unrelated = sharedAlloc(73);
    assert(linear < 0x80000000, 'linear control'); assert.notEqual(shared, unrelated);
    const unrelatedBytes = Buffer.from(Array.from({ length: 73 }, (_, i) => (0xe3 + i * 7) & 255));
    put(unrelated, unrelatedBytes);
    assert.equal(api('CreateCaret', hwnd, 0, 2, 13), 1); caret = true;
    assert.equal(e.get_caret_hwnd() >>> 0, hwnd, 'ordinary window owns authored caret');
    assert.equal(e.get_caret_visible(), 0, 'new caret is hidden');
    assert.equal(api('SetCaretPos', -12345, 67890), 1, 'author asymmetric signed client position');
    // Independent literal LONG x=-12345, y=67890, little endian, x then y.
    const literal = Buffer.from('c7cfffff32090100', 'hex');
    const caretState = () => [e.get_caret_hwnd() >>> 0, e.get_caret_visible()];
    const beforeCaret = caretState();
    for (let repeat = 0; repeat < 2; repeat++) {
      const results = [];
      for (const [label, p, other] of [['linear', linear, shared], ['shared', shared, linear]]) {
        const expected = Buffer.from(Array.from({ length: 40 }, (_, i) => (0x53 + i * 17 + queries * 29) & 255));
        put(p, expected); const otherBefore = bytes(other, 40); literal.copy(expected, 16);
        assert.equal(api('GetCaretPos', p + 16), 1, label + ' BOOL success');
        assert.deepEqual(bytes(p, 40), expected, label + ' literal POINT and all 32 outer guard bytes');
        assert.deepEqual(bytes(other, 40), otherBefore, 'inactive destination unchanged');
        assert.deepEqual(bytes(unrelated, 73), unrelatedBytes, 'entire unrelated allocation unchanged');
        assert.deepEqual(caretState(), beforeCaret, 'query preserves caret owner and visibility');
        results.push(bytes(p + 16, 8)); queries++;
        console.log(JSON.stringify({ label, repeat, literalHex: literal.toString('hex'), all40Bytes: true }));
      }
      assert.deepEqual(results[0], results[1], 'linear/shared agreement');
    }
    for (const p of sharedAllocations) assert.equal(api('HeapValidate', heap, 0, p), 1);
    assert.equal(queries, 4);
  } finally {
    try {
      const errors = [], clean = f => { try { f(); } catch (error) { errors.push(error); } };
      if (caret) clean(() => {
        assert.equal(api('DestroyCaret'), 1);
        assert.equal(e.get_caret_hwnd(), 0); assert.equal(e.get_caret_visible(), 0);
      });
      if (hwnd) clean(() => {
        assert.equal(api('DestroyWindow', hwnd), 1); assert.equal(api('IsWindow', hwnd), 0);
        assert(!renderer.windows[hwnd], 'renderer window retired');
      });
      if (registered) clean(() => assert.equal(api('UnregisterClassA', cls, 0x400000), 1));
      for (const p of sharedAllocations.reverse()) clean(() => assert.equal(api('HeapFree', heap, 0, p), 1));
      if (heap) clean(() => assert.equal(api('HeapDestroy', heap), 1));
      if (dll) clean(() => assert.equal(call(e.guest_read32(iat('FreeLibrary')), [dll]), 1));
      for (const p of allocations.reverse()) clean(() => e.guest_free(p));
      assert.deepEqual(errors, [], 'all cleanup operations succeeded');
      assert.equal(e.guest_span_cursor_bytes(), 0, 'final spans closed');
      console.log('cleanup PASS caret/window/class/shared allocations/heap/DLL/guest allocations');
    } finally { if (hostCtx.stopAudio) hostCtx.stopAudio(); }
  }
  console.log(JSON.stringify({ passed: true, calls, queries, fullGuards: true,
    stdcall: true, nonvolatiles: true, resourcesClosed: true,
    moduleSHA256: crypto.createHash('sha256').update(wasm).digest('hex') }));
}
main().catch(error => { console.error(error.stack || error); process.exitCode = 1; });
