#!/usr/bin/env node
'use strict';
// One guest hidden tool window -> normal placement -> linear/shared output.
// Win98 ABI: 3 UINT + 2 POINT + RECT = 44 bytes; no modern rcDevice.
// https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-getwindowplacement
// https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-setwindowplacement
// https://learn.microsoft.com/en-us/windows/win32/api/winuser/ns-winuser-windowplacement
const { checkLoadPeEntry } = require('../lib/process-boot');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const crypto = require('node:crypto');
const { bootRenderHarness } = require('./render-helper');
const { makeFixture, iat } = require('../tools/kernel32-native-fixture');

async function main() {
  const wasm = fs.readFileSync(process.argv[2] || require('node:path').join(__dirname, '../build/wine-assembly.wasm'));
  const { exports: e, memory, renderer, hostCtx } = await bootRenderHarness({
    fonts: 'none', prebuiltModule: new WebAssembly.Module(wasm),
  });
  const allocations = [], entries = {};
  let dll = 0, kernel = 0, heap = 0, shared = 0, hwnd = 0, registered = false;
  let calls = 0, queries = 0, cls, api, call;
  const put = (p, b) => b.forEach((v, i) => e.guest_write8(p + i, v));
  const read = (p, n) => Buffer.from(Array.from({ length: n }, (_, i) => e.guest_read8(p + i)));
  const alloc = n => { const p = e.guest_alloc(n) >>> 0; assert(p); allocations.push(p); return p; };
  const text = s => { const b = Buffer.from(s + '\0'), p = alloc(b.length); put(p, b); return p; };
  try {
    const pe = makeFixture(); new Uint8Array(memory.buffer).set(pe, e.get_staging());
    assert(checkLoadPeEntry(e.load_pe(pe.length)), 'authored guest process'); e.set_api_log(0);
    const stackBase = alloc(4096), stack = stackBase + 2048, pc = alloc(128);
    call = (entry, args, callbacks = false) => {
      const code = [], word = n => { const b = Buffer.alloc(4); b.writeUInt32LE(n >>> 0); code.push(...b); };
      for (const n of args.slice().reverse()) { code.push(0x68); word(n); }
      code.push(0xba); word(entry); code.push(0xff, 0xd2, 0xc3);
      assert(code.length <= 128);
      const codeArea = Buffer.alloc(128, 0xcc); Buffer.from(code).copy(codeArea); put(pc, codeArea);
      const expected = Buffer.alloc(4096, 0x6d); put(stackBase, expected);
      expected.writeUInt32LE(0, 2048); e.guest_write32(stack, 0);
      args.forEach((v, i) => expected.writeUInt32LE(v >>> 0, 2048 - args.length * 4 + i * 4));
      expected.writeUInt32LE(pc + code.length - 1, 2048 - args.length * 4 - 4);
      const saved = { ebx: 0x12345678, ebp: 0x456789ab, esi: 0x23456789, edi: 0x3456789a };
      for (const [reg, v] of Object.entries(saved)) e['set_' + reg](v);
      e.set_eax(0x81234567); e.set_esp(stack); e.clear_yield(); e.set_eip(pc);
      for (let n = 0; n < 64 && e.get_eip(); n++) {
        e.run(64);
        if (e.get_yield_reason()) {
          assert.equal(e.get_yield_reason(), 5, 'only unload yield');
          const result = require('../lib/dll-loader').serviceDllUnload({ exports: e, memoryBuffer: memory.buffer });
          assert(result && !result.terminal);
        }
      }
      assert.equal(e.get_eip(), 0, 'bounded guest return');
      assert.equal(e.get_esp() >>> 0, stack + 4, 'stdcall argument cleanup');
      assert.deepEqual(read(pc, 128), codeArea, 'complete code allocation');
      if (callbacks) assert.deepEqual(read(stack, 2048), expected.subarray(2048), 'upper stack guards');
      else assert.deepEqual(read(stackBase, 4096), expected, 'complete query/call stack guards');
      for (const [reg, v] of Object.entries(saved)) assert.equal(e['get_' + reg]() >>> 0, v, reg);
      assert.equal(e.guest_span_cursor_bytes(), 0); assert.equal(e.guest_span_overflow_count(), 0);
      calls++; return e.get_eax() >>> 0;
    };
    kernel = call(e.guest_read32(iat('GetModuleHandleA')), [text('kernel32.dll')]); assert(kernel);
    dll = call(e.guest_read32(iat('LoadLibraryA')), [text('user32.dll')]); assert(dll);
    api = (name, ...args) => {
      if (!entries[name]) {
        entries[name] = call(e.guest_read32(iat('GetProcAddress')),
          [/^Heap/.test(name) ? kernel : dll, text(name)]);
        assert(entries[name], name + ' public export');
      }
      return call(entries[name], args, /^(CreateWindowExA|SetWindowPlacement|DestroyWindow)$/.test(name));
    };
    try {
      cls = text('NormalPlacement1244');
      const wc = alloc(40), proc = alloc(7);
      entries.DefWindowProcA = call(e.guest_read32(iat('GetProcAddress')), [dll, text('DefWindowProcA')]);
      assert(entries.DefWindowProcA);
      const jump = Buffer.from([0xb8, 0, 0, 0, 0, 0xff, 0xe0]); jump.writeUInt32LE(entries.DefWindowProcA, 1); put(proc, jump);
      put(wc, Buffer.alloc(40)); e.guest_write32(wc + 4, proc);
      e.guest_write32(wc + 16, 0x400000); e.guest_write32(wc + 36, cls);
      assert(api('RegisterClassA', wc)); registered = true;
      // WS_EX_TOOLWINDOW explicitly selects screen placement coordinates.
      // WS_POPUP without WS_VISIBLE starts hidden; no taskbar/default geometry.
      hwnd = api('CreateWindowExA', 0x80, cls, text('Normal placement'), 0x80000000,
        11, 17, 121, 83, 0, 0, 0x400000, 0); assert(hwnd);
      assert.equal(api('IsWindowVisible', hwnd), 0, 'starts hidden');
      const inputBase = alloc(76), input = Buffer.alloc(76, 0x39);
      [44, 0, 1, 0, 0, 0, 0, 31, 47, 268, 186].forEach((v, i) => input.writeInt32LE(v, 16 + 4 * i));
      put(inputBase, input);
      assert.equal(api('SetWindowPlacement', hwnd, inputBase + 16), 1, 'normal placement succeeds');
      assert.deepEqual(read(inputBase, 76), input, 'complete const input and guards');
      assert.equal(api('IsWindowVisible', hwnd), 1, 'normal placement shows hidden window');
      assert.equal(api('IsIconic', hwnd), 0); assert.equal(api('IsZoomed', hwnd), 0);
      heap = api('HeapCreate', 0x04000000, 4096, 0); assert(heap);
      shared = api('HeapAlloc', heap, 8, 76); assert(shared);
      assert(shared >= 0x80000000 && shared < 0x81000000, 'actual public HEAP_SHARED allocation');
      assert.equal(api('HeapSize', heap, 0, shared), 76); assert.equal(api('HeapValidate', heap, 0, shared), 1);
      const linear = alloc(76); assert(linear < 0x80000000);
      const outputs = [];
      for (const [label, p, other, poison] of [['linear', linear, shared, 0xa5], ['shared', shared, linear, 0x5a]]) {
        const before = Buffer.alloc(76, poison); before.writeUInt32LE(44, 16); put(p, before);
        const inactive = read(other, 76);
        assert.equal(api('GetWindowPlacement', hwnd, p + 16), 1, label + ' query succeeds');
        const after = read(p, 76), result = after.subarray(16, 60);
        assert.deepEqual(after.subarray(0, 16), before.subarray(0, 16), 'full prefix guard');
        assert.deepEqual(after.subarray(60), before.subarray(60), 'full suffix guard');
        assert.deepEqual(read(other, 76), inactive, 'entire inactive allocation');
        assert.deepEqual(read(inputBase, 76), input, 'entire placement input remains unchanged');
        assert.equal(result.readUInt32LE(0), 44, 'historical structure length');
        assert.equal(result.readUInt32LE(4), 0, 'documented output flags');
        assert.equal(result.readUInt32LE(8), 1, 'SW_SHOWNORMAL');
        assert.deepEqual([28, 32, 36, 40].map(o => result.readInt32LE(o)), [31, 47, 268, 186], 'authored normal RECT');
        // The POINT values have no independently established native defaults.
        // Compare all44 bytes for mapping parity only; no native point oracle.
        outputs.push(Buffer.from(result)); queries++;
        console.log(JSON.stringify({ label, fields: Array.from({ length: 11 }, (_, i) => result.readInt32LE(i * 4)), guards: true }));
      }
      assert.deepEqual(outputs[1], outputs[0], 'all44 bytes agree across mappings (POINT transport only)');
      assert.equal(queries, 2);
    } finally {
      const errors = [], clean = f => { try { f(); } catch (err) { errors.push(err); } };
      if (hwnd) clean(() => { assert.equal(api('DestroyWindow', hwnd), 1); assert.equal(api('IsWindow', hwnd), 0); assert(!renderer.windows[hwnd]); });
      if (registered) clean(() => assert.equal(api('UnregisterClassA', cls, 0x400000), 1));
      if (shared) clean(() => assert.equal(api('HeapFree', heap, 0, shared), 1));
      if (heap) clean(() => assert.equal(api('HeapDestroy', heap), 1));
      if (dll) clean(() => assert.equal(call(e.guest_read32(iat('FreeLibrary')), [dll]), 1));
      for (const p of allocations.reverse()) clean(() => e.guest_free(p));
      assert.deepEqual(errors, [], 'window/class/heap/DLL/guest cleanup');
    }
    console.log(JSON.stringify({ passed: true, calls, queries, fullGuards: true, ABI: true, cleanup: true,
      moduleSHA256: crypto.createHash('sha256').update(wasm).digest('hex') }));
  } finally { if (hostCtx.stopAudio) hostCtx.stopAudio(); }
}
main().catch(err => { console.error(err.stack || err); process.exitCode = 1; });
