#!/usr/bin/env node
'use strict';
// Guest UI coordinate compatibility for Windows 98 games.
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
  const allocations = [], sharedAllocations = [], windows = [], entries = {};
  let dll = 0, heap = 0, registered = false, calls = 0, queries = 0;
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
    cls = str('MapWindowPointsShared_47'); const wc = alloc(40), wndproc = alloc(7);
    entries.DefWindowProcA = call(e.guest_read32(iat('GetProcAddress')), [dll, str('DefWindowProcA')]);
    assert(entries.DefWindowProcA);
    const jump = Buffer.from([0xb8, 0, 0, 0, 0, 0xff, 0xe0]);
    jump.writeUInt32LE(entries.DefWindowProcA, 1); put(wndproc, jump);
    put(wc, Buffer.alloc(40)); e.guest_write32(wc + 4, wndproc);
    e.guest_write32(wc + 16, 0x400000); e.guest_write32(wc + 36, cls);
    assert(api('RegisterClassA', wc)); registered = true;
    // Ordinary WS_POPUP windows: no border, caption, parent, or RTL layout.
    for (const [label, x, y] of [['A', 31, 149], ['B', 104, 58]]) {
      const hwnd = api('CreateWindowExA', 0, cls, str(label), 0x80000000,
        x, y, 237, 139, 0, 0, 0x400000, 0); assert(hwnd); windows.push(hwnd);
      assert.equal(api('IsWindow', hwnd), 1);
    }
    const origin = alloc(8);
    for (const [index, literalHex] of [[0, '1f00000095000000'], [1, '680000003a000000']]) {
      put(origin, Buffer.alloc(8));
      assert.equal(api('ClientToScreen', windows[index], origin), 1);
      assert.equal(bytes(origin, 8).toString('hex'), literalHex, 'authored client origin');
    }
    heap = api('HeapCreate', 0x04000000, 4096, 0); assert(heap);
    const sharedAlloc = n => {
      const p = api('HeapAlloc', heap, 8, n); assert(p); sharedAllocations.push(p);
      assert(p >= 0x80000000 && p < 0x81000000, 'actual allocated HEAP_SHARED address');
      assert.equal(api('HeapSize', heap, 0, p), n);
      assert.equal(api('HeapValidate', heap, 0, p), 1); return p;
    };
    const linear = alloc(56), shared = sharedAlloc(56), unrelated = sharedAlloc(73);
    assert(linear < 0x80000000, 'linear control'); assert.notEqual(shared, unrelated);
    console.log(JSON.stringify({ heap, linear, shared, unrelated, sharedBytes: 56, unrelatedBytes: 73, actualHeapAllocation: true }));
    const unrelatedBytes = Buffer.from(Array.from({ length: 73 }, (_, i) => (0xe3 + i * 7) & 255));
    put(unrelated, unrelatedBytes);
    // Independent literals from authored origins, not another mapping implementation.
    // Input POINTs: (7,-11), (-123,456), (999,-777), each LONG x then LONG y.
    // A->B adds (-73,+91); B->A adds (+73,-91).
    // Exactly THREE points avoids the documented two-point RECT special case.
    const input = Buffer.from('07000000f5ffffff85ffffffc8010000e7030000f7fcffff', 'hex');
    const cases = [
      { name: 'A-to-B', from: windows[0], to: windows[1], packed: 0x005bffb7,
        hex: 'beffffff500000003cffffff230200009e03000052fdffff' },
      { name: 'B-to-A', from: windows[1], to: windows[0], packed: 0xffa50049,
        hex: '500000009affffffceffffff6d010000300400009cfcffff' },
    ];
    for (const c of cases) {
      const results = [];
      for (const [label, p, other] of [['linear', linear, shared], ['shared', shared, linear]]) {
        const expected = Buffer.from(Array.from({ length: 56 }, (_, i) => (0x53 + i * 17 + queries * 29) & 255));
        input.copy(expected, 16); put(p, expected);
        const otherBefore = bytes(other, 56);
        Buffer.from(c.hex, 'hex').copy(expected, 16);
        const packed = api('MapWindowPoints', c.from, c.to, p + 16, 3);
        assert.equal(packed, c.packed, c.name + ' ' + label + ' documented packed signed dx/dy');
        assert.deepEqual(bytes(p, 56), expected, label + ' literal three POINTs and all 32 outer guards');
        assert.deepEqual(bytes(other, 56), otherBefore, 'entire inactive allocation unchanged');
        assert.deepEqual(bytes(unrelated, 73), unrelatedBytes, 'entire unrelated allocation unchanged');
        results.push(bytes(p + 16, 24)); queries++;
        console.log(JSON.stringify({ case: c.name, label, points: 3, packed, literalHex: c.hex, all56Bytes: true }));
      }
      assert.deepEqual(results[0], results[1], 'linear/shared agreement in addition to independent literals');
    }
    for (const p of sharedAllocations) assert.equal(api('HeapValidate', heap, 0, p), 1);
    assert.equal(queries, 4);
  } finally {
    try {
      const errors = [], clean = f => { try { f(); } catch (error) { errors.push(error); } };
      for (const hwnd of windows.reverse()) clean(() => {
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
      console.log('cleanup PASS windows/class/shared allocations/heap/DLL/guest allocations');
    } finally { if (hostCtx.stopAudio) hostCtx.stopAudio(); }
  }
  console.log(JSON.stringify({ passed: true, calls, queries, fullGuards: true,
    stdcall: true, nonvolatiles: true, resourcesClosed: true,
    moduleSHA256: crypto.createHash('sha256').update(wasm).digest('hex') }));
}
main().catch(error => { console.error(error.stack || error); process.exitCode = 1; });
