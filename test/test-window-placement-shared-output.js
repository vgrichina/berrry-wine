#!/usr/bin/env node
'use strict';
// Emulator game window compatibility: authored x86 calls public USER32 APIs.
// Historical Win98 WINDOWPLACEMENT: UINT length/flags/showCmd; POINT min/max;
// RECT normal. Offsets 0,4,8,12,20,28; total 44 bytes (no modern rcDevice).
// https://learn.microsoft.com/en-us/windows/win32/api/winuser/ns-winuser-windowplacement
// https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-getwindowplacement
// Optional documented-contract diagnostic (currently fails; Win98 reference
// needed before selecting the legacy-version/failure-side-effect policy):
// WINDOWPLACEMENT_LENGTH_PROBE=both node test/test-window-placement-shared-output.js
// Windows 95 version exception: Programmer's Guide to Microsoft Windows 95,
// Microsoft Press (1995), p.70, "Parameter Validation".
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
  const allocations = [], entries = {};
  let dll = 0, heap = 0, shared = 0, hwnd = 0, registered = false, calls = 0, queries = 0;
  let api, cls, kernel, call;
  const put = (p, b) => b.forEach((v, i) => e.guest_write8(p + i, v));
  const bytes = (p, n) => Buffer.from(Array.from({ length: n }, (_, i) => e.guest_read8(p + i)));
  const alloc = n => { const p = e.guest_alloc(n) >>> 0; assert(p); allocations.push(p); return p; };
  const str = s => { const b = Buffer.from(s + '\0'); const p = alloc(b.length); put(p, b); return p; };
  try {
    const pe = makeFixture();
    // Explicit Windows 4.0 subsystem: the Win95 guide p.70 documents a
    // length-validation exception for version 3.x applications. Do not let
    // this fixture's otherwise zero version accidentally exercise that case.
    pe.writeUInt16LE(4, pe.readUInt32LE(0x3c) + 0x48);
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
      cls = str('SharedPlacementContract'); const wc = alloc(40), wndproc = alloc(7);
      // Authored x86 wndproc tail-calls the resolved public DefWindowProcA.
      entries.DefWindowProcA = call(e.guest_read32(iat('GetProcAddress')), [dll, str('DefWindowProcA')]);
      assert(entries.DefWindowProcA);
      const jump = Buffer.from([0xb8, 0, 0, 0, 0, 0xff, 0xe0]);
      jump.writeUInt32LE(entries.DefWindowProcA, 1); put(wndproc, jump);
      put(wc, Buffer.alloc(40)); e.guest_write32(wc + 4, wndproc);
      e.guest_write32(wc + 16, 0x400000); e.guest_write32(wc + 36, cls);
      assert(api('RegisterClassA', wc)); registered = true;
      // Positive asymmetric outer geometry, WS_POPUP, no menu/taskbar offsets.
      hwnd = api('CreateWindowExA', 0, cls, str('Shared placement'), 0x90000000,
        31, 47, 237, 139, 0, 0, 0x400000, 0); assert(hwnd);
      api('ShowWindow', hwnd, 2); // SW_SHOWMINIMIZED, never previously maximized.
      assert.equal(api('IsIconic', hwnd), 1); assert.equal(api('IsZoomed', hwnd), 0);
      heap = api('HeapCreate', 0x04000000, 4096, 0); assert(heap);
      shared = api('HeapAlloc', heap, 8, 76); assert(shared);
      assert(shared >= 0x80000000 && shared < 0x81000000, 'allocated HEAP_SHARED address');
      assert.equal(api('HeapSize', heap, 0, shared), 76);
      assert.equal(api('HeapValidate', heap, 0, shared), 1);
      const linear = alloc(76); assert(linear < 0x80000000);
      // Independent complete literal, not a result read from the other mapping.
      // flags=0, show=2; existing emulator point policy min=(0,0), max=(-1,-1).
      // Normal RECT is (31,47,268,186), width=237 height=139.
      const fields = [44, 0, 2, 0, 0, -1, -1, 31, 47, 268, 186];
      const contract = Buffer.alloc(44);
      fields.forEach((v, i) => contract.writeInt32LE(v, 4 * i));
      for (let repeat = 0; repeat < 2; repeat++) {
        for (const [label, p, other] of [['linear', linear, shared], ['shared', shared, linear]]) {
          const expected = Buffer.from(Array.from({ length: 76 }, (_, i) => (i * 17 + 0x53 + repeat * 29) & 255));
          expected.writeUInt32LE(44, 16); put(p, expected);
          const otherBefore = bytes(other, 76);
          assert.equal(api('GetWindowPlacement', hwnd, p + 16), 1, 'BOOL success');
          contract.copy(expected, 16);
          assert.deepEqual(bytes(p, 76), expected, label + ' all44 structure bytes and all32 guard bytes');
          assert.deepEqual(bytes(other, 76), otherBefore, 'other allocation unchanged');
          queries++; console.log(JSON.stringify({ label, repeat, fields, all76Bytes: true }));
        }
      }
      assert.equal(queries, 4);
      // Keep the original four complete-output checks above. Extend valid
      // transport coverage to every DWORD alignment and seed LastError only
      // as an emulator preservation check, not a native default-value claim.
      for (const [label, p, other] of [['linear', linear, shared], ['shared', shared, linear]]) {
        for (const skew of [0, 1, 2, 3]) {
          const expected = Buffer.from(Array.from({ length: 76 }, (_, i) => (i * 13 + skew * 23 + 0x37) & 255));
          expected.writeUInt32LE(44, 16 + skew); put(p, expected);
          const inactive = bytes(other, 76);
          call(e.guest_read32(iat('SetLastError')), [0x12345678]);
          assert.equal(api('GetWindowPlacement', hwnd, p + 16 + skew), 1, label + ' valid aligned/skewed BOOL');
          assert.equal(call(e.guest_read32(iat('GetLastError')), []), 0x12345678, 'existing successful LastError preservation');
          contract.copy(expected, 16 + skew);
          assert.deepEqual(bytes(p, 76), expected, label + ' all44 bytes and complete guards skew=' + skew);
          assert.deepEqual(bytes(other, 76), inactive, 'entire other allocation');
          queries++;
        }
      }
      assert.equal(queries, 12);
      // Public, fully allocated guest buffers only: a wrong length is not an
      // invalid pointer. The probe checks the documented FALSE result, while
      // reporting (not prescribing) undocumented failure bytes/LastError.
      // Select a mapping to give each baseline failure its own closed run.
      const probe = process.env.WINDOWPLACEMENT_LENGTH_PROBE;
      if (probe) {
        assert(['linear', 'shared', 'both'].includes(probe));
        const failures = [];
        for (const [label, p, other] of [['linear', linear, shared], ['shared', shared, linear]]) {
          if (probe !== 'both' && probe !== label) continue;
          for (const length of [0, 1, 4, 40, 43, 45, 48, 60, 0xffffffff]) {
            const before = Buffer.from(Array.from({ length: 76 }, (_, i) => (i * 19 + 0x71) & 255));
            before.writeUInt32LE(length, 16); put(p, before);
            const inactive = bytes(other, 76);
            call(e.guest_read32(iat('SetLastError')), [0x12345678]);
            const result = api('GetWindowPlacement', hwnd, p + 16);
            const lastError = call(e.guest_read32(iat('GetLastError')), []);
            const after = bytes(p, 76);
            assert.deepEqual(after.subarray(0, 16), before.subarray(0, 16), 'full prefix guard');
            assert.deepEqual(after.subarray(60), before.subarray(60), 'full suffix guard');
            assert.deepEqual(bytes(other, 76), inactive, 'entire other allocation');
            const observation = { label, length, result, lastError,
              before: before.toString('hex'), after: after.toString('hex') };
            console.log(JSON.stringify(observation));
            if (result !== 0) failures.push({ label, length, result });
          }
        }
        assert.deepEqual(failures, [], 'documented version4 invalid length must return FALSE');
      }
    } finally {
      const errors = [], clean = f => { try { f(); } catch (error) { errors.push(error); } };
      if (hwnd) clean(() => {
        assert.equal(api('DestroyWindow', hwnd), 1); assert.equal(api('IsWindow', hwnd), 0);
        assert(!renderer.windows[hwnd], 'renderer window retired');
      });
      if (registered) clean(() => assert.equal(api('UnregisterClassA', cls, 0x400000), 1));
      if (shared) clean(() => assert.equal(api('HeapFree', heap, 0, shared), 1));
      if (heap) clean(() => assert.equal(api('HeapDestroy', heap), 1));
      if (dll) clean(() => assert.equal(call(e.guest_read32(iat('FreeLibrary')), [dll]), 1));
      for (const p of allocations.reverse()) clean(() => e.guest_free(p));
      assert.deepEqual(errors, [], 'all cleanup operations succeeded');
      console.log('cleanup PASS window/class/shared allocation/heap/DLL/guest allocations');
    }
    console.log(JSON.stringify({ passed: true, calls, queries, full44Bytes: true, fullGuards: true,
      stdcall: true, nonvolatiles: true, resourcesClosed: true,
      moduleSHA256: crypto.createHash('sha256').update(wasm).digest('hex') }));
  } finally { if (hostCtx.stopAudio) hostCtx.stopAudio(); }
}
main().catch(error => { console.error(error.stack || error); process.exitCode = 1; });
