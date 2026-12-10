#!/usr/bin/env node
'use strict';
// Guest window API compatibility only; no real-user input capture.
// Public DLL exports are called by authored x86 against the compiled emulator.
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
  const allocations = [], entries = {}, sharedAllocations = [];
  let dll = 0, heap = 0, hwnd = 0, registered = false, calls = 0, queries = 0;
  let api, cls, kernel, call;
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
    kernel = call(e.guest_read32(iat('GetModuleHandleA')), [str('kernel32.dll')]); assert(kernel);
    dll = call(e.guest_read32(iat('LoadLibraryA')), [str('user32.dll')]); assert(dll);
    api = (name, ...args) => {
      if (!entries[name]) {
        entries[name] = call(e.guest_read32(iat('GetProcAddress')),
          [/^Heap/.test(name) ? kernel : dll, str(name)]);
        assert(entries[name], name + ' public export');
      }
      return call(entries[name], args, /^(CreateWindowExA|ShowWindow|DestroyWindow)$/.test(name));
    };
    try {
      cls = str('SharedClass_47'); const wc = alloc(40), wndproc = alloc(7);
      // Authored x86 wndproc tail-calls the resolved public DefWindowProcA.
      entries.DefWindowProcA = call(e.guest_read32(iat('GetProcAddress')), [dll, str('DefWindowProcA')]);
      assert(entries.DefWindowProcA);
      const jump = Buffer.from([0xb8, 0, 0, 0, 0, 0xff, 0xe0]);
      jump.writeUInt32LE(entries.DefWindowProcA, 1); put(wndproc, jump);
      put(wc, Buffer.alloc(40)); e.guest_write32(wc + 4, wndproc);
      e.guest_write32(wc + 16, 0x400000); e.guest_write32(wc + 36, cls);
      assert(api('RegisterClassA', wc)); registered = true;
      // One actual authored registered-class window; title differs from class.
      hwnd = api('CreateWindowExA', 0, cls, str('Unrelated window title'), 0x80000000,
        31, 47, 237, 139, 0, 0, 0x400000, 0); assert(hwnd);
      assert.equal(api('IsWindow', hwnd), 1);
      heap = api('HeapCreate', 0x04000000, 4096, 0); assert(heap);
      const sharedAlloc = () => {
        const p = api('HeapAlloc', heap, 8, 128); assert(p);
        sharedAllocations.push(p);
        assert(p >= 0x80000000 && p < 0x81000000, 'actual allocated HEAP_SHARED address');
        assert.equal(api('HeapSize', heap, 0, p), 128);
        assert.equal(api('HeapValidate', heap, 0, p), 1); return p;
      };
      const linear = alloc(128), shared = sharedAlloc(), unrelated = sharedAlloc();
      assert(linear < 0x80000000, 'linear control'); assert.notEqual(shared, unrelated);
      const unrelatedBytes = Buffer.alloc(128, 0xd3); put(unrelated, unrelatedBytes);
      // Independent literal oracles: SharedClass_47, fourteen characters.
      // W capacities and counts are WCHAR units, never byte counts.
      const oracles = {
        A: Buffer.from('536861726564436c6173735f3437', 'hex'),
        W: Buffer.from('53006800610072006500640043006c006100730073005f0034003700', 'hex'),
      };
      const unknownHwnd = 0x7fff1234;
      assert.equal(api('IsWindow', unknownHwnd), 0);
      for (const [target, targetHwnd] of [['registered', hwnd], ['unknown', unknownHwnd]]) {
      for (const [suffix, width] of [['A', 1], ['W', 2]]) {
        for (const [capacity, registeredCount] of [[-1, 0], [0, 0], [1, 0], [5, 4], [14, 13], [15, 14], [48, 14]]) {
          const count = target === 'registered' ? registeredCount : 0;
          for (const [label, p, other] of [['linear', linear, shared], ['shared', shared, linear]]) {
            const expected = Buffer.from(Array.from({ length: 128 },
              (_, i) => 1 + ((i * 17 + queries * 29) % 255)));
            put(p, expected);
            const otherBefore = bytes(other, 128);
            const value = api('GetClassName' + suffix, targetHwnd, p + 16, capacity);
            assert.equal(value, count, target + '/' + suffix + '/' + label + ' character count excludes NUL');
            if (capacity > 0) {
              oracles[suffix].copy(expected, 16, 0, count * width);
              expected.fill(0, 16 + count * width, 16 + (count + 1) * width);
              const output = bytes(p + 16, (count + 1) * width);
              let nulUnits = 0;
              for (let i = 0; i <= count; i++) {
                if ((width === 1 ? output[i] : output.readUInt16LE(i * 2)) === 0) nulUnits++;
              }
              assert.equal(nulUnits, 1, 'exactly one terminating NUL character');
            }
            assert.deepEqual(bytes(p, 128), expected,
              target + '/' + suffix + '/' + label + ' literal bytes, NUL and entire allocation guards');
            assert.deepEqual(bytes(other, 128), otherBefore, 'other output allocation unchanged');
            assert.deepEqual(bytes(unrelated, 128), unrelatedBytes, 'unrelated shared allocation unchanged');
            queries++; console.log(JSON.stringify({ target, suffix, label, capacity, count, all128Bytes: true }));
          }
        }
      }
      }
      assert.equal(queries, 56);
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
      assert.deepEqual(errors, [], 'all cleanup operations succeeded');
      console.log('cleanup PASS window/class/shared allocation/heap/DLL/guest allocations');
    }
    console.log(JSON.stringify({ passed: true, calls, queries, literalClassBytes: true, exactNulCounts: true, fullGuards: true,
      stdcall: true, nonvolatiles: true, resourcesClosed: true,
      moduleSHA256: crypto.createHash('sha256').update(wasm).digest('hex') }));
  } finally { if (hostCtx.stopAudio) hostCtx.stopAudio(); }
}
main().catch(error => { console.error(error.stack || error); process.exitCode = 1; });

