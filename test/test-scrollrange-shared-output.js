#!/usr/bin/env node
'use strict';
// Emulator game UI compatibility: independent public GetScrollRange outputs.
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
  let dll = 0, heap = 0, hwnd = 0, registered = false, calls = 0, queries = 0;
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
    try {
      cls = str('ScrollRangeSharedOutput_47'); const wc = alloc(40), wndproc = alloc(7);
      entries.DefWindowProcA = call(e.guest_read32(iat('GetProcAddress')), [dll, str('DefWindowProcA')]);
      assert(entries.DefWindowProcA);
      const jump = Buffer.from([0xb8, 0, 0, 0, 0, 0xff, 0xe0]);
      jump.writeUInt32LE(entries.DefWindowProcA, 1); put(wndproc, jump);
      put(wc, Buffer.alloc(40)); e.guest_write32(wc + 4, wndproc);
      e.guest_write32(wc + 16, 0x400000); e.guest_write32(wc + 36, cls);
      assert(api('RegisterClassA', wc)); registered = true;
      hwnd = api('CreateWindowExA', 0, cls, str('Guest scrollbar output fixture'), 0x80300000,
        31, 47, 237, 139, 0, 0, 0x400000, 0); assert(hwnd);
      assert.equal(api('IsWindow', hwnd), 1);
      heap = api('HeapCreate', 0x04000000, 4096, 0); assert(heap);
      const sharedAlloc = n => {
        const p = api('HeapAlloc', heap, 8, n); assert(p); sharedAllocations.push(p);
        assert(p >= 0x80000000 && p < 0x81000000, 'actual allocated HEAP_SHARED address');
        assert.equal(api('HeapSize', heap, 0, p), n);
        assert.equal(api('HeapValidate', heap, 0, p), 1); return p;
      };
      const linearMin = alloc(36), linearMax = alloc(36);
      const sharedMin = sharedAlloc(36), sharedMax = sharedAlloc(36), unrelated = sharedAlloc(73);
      const destinations = [linearMin, linearMax, sharedMin, sharedMax];
      assert(linearMin < 0x80000000 && linearMax < 0x80000000, 'linear controls');
      assert.equal(new Set([...destinations, unrelated]).size, 5, 'independent allocations');
      const unrelatedBytes = Buffer.from(Array.from({ length: 73 }, (_, i) => (0xe3 + i * 7) & 255));
      put(unrelated, unrelatedBytes);
      // Authored ordinary window bars; literals are independent of implementation/readback.
      assert.equal(api('SetScrollRange', hwnd, 0, -12345, 67890, 0), 1);
      assert.equal(api('SetScrollRange', hwnd, 1, -22222, 33333, 0), 1);
      for (const [bar, minHex, maxHex] of [[0, 'c7cfffff', '32090100'], [1, '32a9ffff', '35820000']]) {
        for (let repeat = 0; repeat < 2; repeat++) {
          const combinations = [
            ['linear/linear', linearMin, linearMax],
            ['shared/linear', sharedMin, linearMax],
            ['linear/shared', linearMin, sharedMax],
            ['shared/shared', sharedMin, sharedMax],
          ];
          // Optional isolated baseline reproducer, still an ordinary public call.
          for (const [label, min, max] of combinations.filter(c => !process.argv[3] || c[0] === process.argv[3])) {
            const expected = new Map();
            for (const p of destinations) {
              const b = Buffer.from(Array.from({ length: 36 }, (_, i) => (0x53 + i * 17 + queries * 29 + p) & 255));
              put(p, b); expected.set(p, b);
            }
            Buffer.from(minHex, 'hex').copy(expected.get(min), 16);
            Buffer.from(maxHex, 'hex').copy(expected.get(max), 16);
            assert.equal(api('GetScrollRange', hwnd, bar, min + 16, max + 16), 1, label + ' BOOL success');
            for (const p of destinations) assert.deepEqual(bytes(p, 36), expected.get(p),
              label + ' literal DWORD, all 32 guards and inactive allocations');
            assert.deepEqual(bytes(unrelated, 73), unrelatedBytes, 'entire unrelated allocation unchanged');
            queries++;
            console.log(JSON.stringify({ bar, repeat, label, minHex, maxHex, allAllocationBytes: true }));
          }
        }
      }
      for (const p of sharedAllocations) assert.equal(api('HeapValidate', heap, 0, p), 1);
      assert.equal(queries, process.argv[3] ? 4 : 16);

    } finally {
      const errors = [], clean = f => { try { f(); } catch (error) { errors.push(error); } };
      if (hwnd) clean(() => {
        assert.equal(api('DestroyWindow', hwnd), 1); assert.equal(api('IsWindow', hwnd), 0);
        assert(!renderer.windows[hwnd], 'renderer window retired');
      });
      if (registered) clean(() => assert.equal(api('UnregisterClassA', cls, 0x400000), 1));
      for (const p of sharedAllocations.reverse()) clean(() => assert.equal(api('HeapFree', heap, 0, p), 1));
      if (heap) clean(() => assert.equal(api('HeapDestroy', heap), 1));
      if (dll) clean(() => assert.equal(call(e.guest_read32(iat('FreeLibrary')), [dll]), 1));
      for (const p of allocations.reverse()) clean(() => e.guest_free(p));
      allocations.length = 0;
      assert.deepEqual(errors, [], 'all cleanup operations succeeded');
      assert.equal(e.guest_span_cursor_bytes(), 0, 'final spans closed');
      console.log('cleanup PASS window/class/shared allocations/heap/DLL/guest allocations');
    }
    console.log(JSON.stringify({ passed: true, calls, queries, fullGuards: true,
      stdcall: true, nonvolatiles: true, resourcesClosed: true,
      moduleSHA256: crypto.createHash('sha256').update(wasm).digest('hex') }));
  } finally {
    // Also cover setup failures before the resource-owning inner scope starts.
    for (const p of allocations.reverse()) e.guest_free(p);
    if (hostCtx.stopAudio) hostCtx.stopAudio();
  }
}
main().catch(error => { console.error(error.stack || error); process.exitCode = 1; });
