#!/usr/bin/env node
'use strict';
// Windows 98 game compatibility: public compiled-x86 system palette output.
const { checkLoadPeEntry } = require('../lib/process-boot');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { bootRenderHarness } = require('./render-helper');
const { makeFixture, iat } = require('../tools/kernel32-native-fixture');

// Microsoft RGBA Mode and Windows Palette Management, defaultpal[20].
// Only the first eight fixed colors; desktop-variable entries 8/9 excluded.
// https://learn.microsoft.com/en-us/windows/win32/opengl/rgba-mode-and-windows-palette-management
// Historical Microsoft DDK Device Driver Adaptation Guide 3.1.1 GetPalette:
// retrieved device entries have Flags=0. These bytes are no runtime readback.
// Sections 3.1.1/3.1.2 also specify the lowest system-palette entries:
// https://www.pcjs.org/documents/books/mspl13/win/w3ddkadp/
const FIXED = Buffer.from([
  0, 0, 0, 0, 128, 0, 0, 0, 0, 128, 0, 0, 128, 128, 0, 0,
  0, 0, 128, 0, 128, 0, 128, 0, 0, 128, 128, 0, 192, 192, 192, 0,
]);
// Default reserved entries, PALETTEENTRY byte order R,G,B,flags.
const RESERVED = Buffer.concat([FIXED, Buffer.from([
  192, 220, 192, 0, 166, 202, 240, 0, 255, 251, 240, 0, 160, 160, 164, 0,
  128, 128, 128, 0, 255, 0, 0, 0, 0, 255, 0, 0, 255, 255, 0, 0,
  0, 0, 255, 0, 255, 0, 255, 0, 0, 255, 255, 0, 255, 255, 255, 0,
])]);
const paletteBytes = (start, count) => {
  const b = Buffer.alloc(count * 4);
  for (let i = 0; i < count; i++) {
    const n = start + i, at = n < 10 ? n : n >= 246 ? n - 236 : -1;
    if (at >= 0) RESERVED.copy(b, i * 4, at * 4, at * 4 + 4);
  }
  return b;
};

function runWin16(e, memory) {
  const { neLifecycleImage } = require('./helpers/ne-lifecycle-image');
  const { createNeLifecycle } = require('../lib/ne-lifecycle');
  const b = Buffer.alloc(0x4000), n = 0x80;
  neLifecycleImage({ dependencies: ['GDI'] }).copy(b);
  const word = v => [v & 255, (v >>> 8) & 255];
  const w = (at, v) => b.writeUInt16LE(v, at);
  w(n + 0x42, 0x400); w(n + 0x44, 0x100); w(n + 0x46, 0x400);
  w(n + 0x48, 0x100); w(n + 0x4a, 0x3000); w(n + 0x4e, 0x3000);
  const c = [], relocs = [], emit = (...v) => c.push(...v);
  const push = v => emit(0x68, ...word(v));
  const check = () => emit(0x74, 2, 0x0f, 0x0b); // otherwise UD2
  const call = ordinal => {
    emit(0x9a); relocs.push([0x40 + c.length, ordinal]); emit(0xff, 0xff, 0, 0);
    emit(0x3b, 0x26, 0x90, 0); check(); // exact Pascal cleanup
  };
  // VALUE is a real NE export; its calls use GDI ordinal relocations.
  b.set([0xe9, 0x2d, 0], 0x210);
  emit(0x89, 0x26, 0x90, 0); // remember SP
  push(0); call(52); emit(0xa3, 0x92, 0); // CreateCompatibleDC
  const cases = [[0x200, 0, 8], [null, 246, 10], [0x2200, 10, 8], [0x2400, 255, 1], [0x2600, 0, 0]];
  for (const [offset, start, count] of cases) {
    emit(0xff, 0x36, 0x92, 0); push(start); push(count); emit(0x1e);
    if (offset === null) emit(0xff, 0x36, 0x94, 0); else push(offset);
    call(375);
    emit(0x3d, ...word(count)); check();
  }
  emit(0xff, 0x36, 0x92, 0); push(0); push(0); push(0); push(0); call(375);
  emit(0x3d, 0, 1); check(); // NULL query -> 256
  emit(0xff, 0x36, 0x92, 0); call(68); emit(0x3d, 1, 0); check();
  emit(0xb8, 0x34, 0x12, 0xcb);
  assert(c.length < 0x3c0); b.set(c, 0x240);
  w(0x600, relocs.length);
  relocs.forEach(([at, ordinal], i) => b.set([3, 1, ...word(at), 1, 0, ...word(ordinal)], 0x602 + i * 8));
  let data;
  const facade = new Proxy({}, { get(_target, key) {
    if (key === 'win16_bridge_invoke_begin') return (...args) => {
      data = e.win16_seg_base(args[2] >>> 3) >>> 0;
      return e[key](...args);
    };
    return e[key];
  } });
  const state = () => ['get_eip', 'get_esp', 'get_sreg_cs', 'get_sreg_ds', 'get_sreg_ss', 'get_ebx', 'get_ebp', 'get_esi', 'get_edi'].map(k => e[k]());
  const before = state(), life = createNeLifecycle(facade, memory, [['SYSPAL', b]]);
  const id = life.load('SYSPAL');
  try {
    const splitOffset = 0x1000 + ((0xfff - data) & 0xfff);
    assert.equal((data + splitOffset) & 0xfff, 0xfff, 'actual guest page boundary');
    e.guest_write16(data + 0x94, splitOffset);
    const expected = Buffer.alloc(0x2a00, 0xa5);
    expected.forEach((v, i) => e.guest_write8(data + 0x100 + i, v));
    for (const [offset, start, count] of cases) paletteBytes(start, count).copy(expected, (offset ?? splitOffset) - 0x100);
    assert.equal(life.call(id, 'VALUE') & 0xffff, 0x1234, 'actual NE WORD return and FAR continuation');
    assert.deepEqual(Buffer.from(Array.from({ length: expected.length }, (_, i) => e.guest_read8(data + 0x100 + i))), expected,
      'actual GDI.375 bytes and every data-segment canary');
    assert.deepEqual(state(), before, 'bridge restores caller registers, segments and continuation');
  } finally { life.release(id); }
  assert.deepEqual(state(), before);
  console.log('PASS actual NE GDI.375: ranges, page split, zero count, NULL query, Pascal SP, caller registers, continuation, canaries, DC and module cleanup');
}

async function main() {
  const splitOnly = process.argv.includes('--split-only');
  const wasm = fs.readFileSync(process.argv[2] || path.join(__dirname, '../build/wine-assembly.wasm'));
  console.log('module sha256', crypto.createHash('sha256').update(wasm).digest('hex'));
  const { exports: e, memory, hostCtx } = await bootRenderHarness({ fonts: 'none', prebuiltModule: new WebAssembly.Module(wasm) });
  const allocations = [], sharedAllocations = [], virtualAllocations = [], entries = {}, dcs = [];
  let gdi = 0, user = 0, heap = 0, modeChanged = false, calls = 0, queries = 0, api, call;
  const put = (p, b) => b.forEach((v, i) => e.guest_write8(p + i, v));
  const bytes = (p, n) => Buffer.from(Array.from({ length: n }, (_, i) => e.guest_read8(p + i)));
  const alloc = n => { const p = e.guest_alloc(n) >>> 0; assert(p); allocations.push(p); return p; };
  const str = s => { const b = Buffer.from(s + '\0'); const p = alloc(b.length); put(p, b); return p; };
  try {
    const pe = makeFixture(); new Uint8Array(memory.buffer).set(pe, e.get_staging());
    assert(checkLoadPeEntry(e.load_pe(pe.length))); e.set_api_log(0);
    if (process.argv.includes('--win16')) { runWin16(e, memory); return; }
    const stackBase = alloc(4096), stack = stackBase + 2048, pc = alloc(128);
    call = (entry, args) => {
      const body = [], word = v => { const b = Buffer.alloc(4); b.writeUInt32LE(v >>> 0); body.push(...b); };
      for (const v of args.slice().reverse()) { body.push(0x68); word(v); }
      body.push(0xba); word(entry); body.push(0xff, 0xd2, 0xc3);
      assert(body.length <= 128); put(pc, body);
      const expected = Buffer.alloc(4096, 0x6d); put(stackBase, expected);
      expected.writeUInt32LE(0, 2048); e.guest_write32(stack, 0);
      args.forEach((v, i) => expected.writeUInt32LE(v >>> 0, 2048 - args.length * 4 + i * 4));
      expected.writeUInt32LE(pc + body.length - 1, 2048 - args.length * 4 - 4);
      const saved = { ebx: 0x12345678, ebp: 0x456789ab, esi: 0x23456789, edi: 0x3456789a };
      for (const [reg, value] of Object.entries(saved)) e['set_' + reg](value);
      e.set_eax(0x81234567); e.set_esp(stack); e.clear_yield(); e.set_eip(pc);
      for (let n = 0; n < 64 && e.get_eip(); n++) {
        e.run(64);
        if (e.get_yield_reason()) {
          assert.equal(e.get_yield_reason(), 5, 'only DLL unload yield');
          const outcome = require('../lib/dll-loader').serviceDllUnload({ exports: e, memoryBuffer: memory.buffer });
          assert(outcome && !outcome.terminal);
        }
      }
      assert.equal(e.get_eip(), 0, 'finite x86 return');
      assert.equal(e.get_esp() >>> 0, stack + 4, 'stdcall removes exactly all arguments');
      assert.deepEqual(bytes(stackBase, 4096), expected, 'complete call stack guards');
      for (const [reg, value] of Object.entries(saved)) assert.equal(e['get_' + reg]() >>> 0, value, reg);
      assert.equal(e.guest_span_cursor_bytes(), 0); assert.equal(e.guest_span_overflow_count(), 0);
      calls++; return e.get_eax() >>> 0;
    };
    const kernel = call(e.guest_read32(iat('GetModuleHandleA')), [str('kernel32.dll')]); assert(kernel);
    gdi = call(e.guest_read32(iat('LoadLibraryA')), [str('gdi32.dll')]); assert(gdi);
    user = call(e.guest_read32(iat('LoadLibraryA')), [str('user32.dll')]); assert(user);
    api = (name, ...args) => {
      if (!entries[name]) {
        const dll = /^(Heap|Virtual)/.test(name) ? kernel : /^(ChangeDisplaySettingsA|GetDC|ReleaseDC)$/.test(name) ? user : gdi;
        entries[name] = call(e.guest_read32(iat('GetProcAddress')), [dll, str(name)]); assert(entries[name], name);
      }
      return call(entries[name], args);
    };
    const dm = alloc(156); put(dm, Buffer.alloc(156));
    e.guest_write16(dm + 36, 156); e.guest_write32(dm + 40, 0x1c0000);
    e.guest_write32(dm + 104, 8); e.guest_write32(dm + 108, 640); e.guest_write32(dm + 112, 480);
    const modeInput = bytes(dm, 156);
    assert.equal(api('ChangeDisplaySettingsA', dm, 4), 0); modeChanged = true;
    assert.deepEqual(bytes(dm, 156), modeInput, 'DEVMODE source unchanged');
    const display = api('GetDC', 0); assert(display); dcs.push({ dc: display, display: true });
    const compatible = api('CreateCompatibleDC', display); assert(compatible); dcs.push({ dc: compatible, display: false });
    for (const { dc } of dcs) {
      assert.equal(api('GetDeviceCaps', dc, 12), 8, 'configured indexed device');
      assert(api('GetDeviceCaps', dc, 38) & 0x100, 'RC_PALETTE');
      assert.equal(api('GetDeviceCaps', dc, 104), 256, 'SIZEPALETTE');
      assert.equal(api('GetSystemPaletteUse', dc), 1, 'SYSPAL_STATIC');
    }
    heap = api('HeapCreate', 0x04000000, 4096, 0); assert(heap);
    const sharedAlloc = n => {
      const p = api('HeapAlloc', heap, 8, n); assert(p); sharedAllocations.push(p);
      assert(p >= 0x80000000 && p < 0x81000000, 'actual allocated HEAP_SHARED address');
      assert.equal(api('HeapSize', heap, 0, p), n); assert.equal(api('HeapValidate', heap, 0, p), 1); return p;
    };
    const linear = alloc(80), shared = sharedAlloc(80), unrelated = sharedAlloc(73);
    assert(linear < 0x80000000); assert.notEqual(shared, unrelated);
    const decoy = Buffer.from(Array.from({ length: 73 }, (_, i) => (0xe3 + i * 7) & 255)); put(unrelated, decoy);
    put(linear, Buffer.alloc(80, 0xa5)); put(shared, Buffer.alloc(80, 0x5a));
    // One fixed first-eight range, on display and compatible memory DCs.
    for (const { dc, display: isDisplay } of dcs) {
      for (const [label, p, other] of [['linear', linear, shared], ['shared', shared, linear]]) {
        if (splitOnly && label === 'shared') continue;
        const expected = Buffer.from(Array.from({ length: 80 }, (_, i) => (0x53 + i * 17 + queries * 29) & 255));
        put(p, expected); const inactive = bytes(other, 80); FIXED.copy(expected, 16);
        assert.equal(api('GetSystemPaletteEntries', dc, 0, 8, p + 16), 8, 'retrieved entry count');
        assert.deepEqual(bytes(p, 80), expected, 'literal PALETTEENTRY array and complete allocation guards');
        assert.deepEqual(bytes(other, 80), inactive, 'inactive destination untouched');
        assert.deepEqual(bytes(unrelated, 73), decoy, 'entire unrelated allocation untouched');
        assert.deepEqual(bytes(dm, 156), modeInput);
        queries++; console.log(JSON.stringify({ label, display: isDisplay, entries: 8, literalHex: FIXED.toString('hex'), all80Bytes: true }));
      }
    }
    const initialQueries = splitOnly ? 2 : 4;
    assert.equal(queries, initialQueries);
    // Guest-adjacent mappings with an unrelated physical allocation between
    // them. Splits exercise both aligned entries and intra-entry page stores.
    const reserve = p => {
      assert.equal(api('VirtualAlloc', p, 65536, 0x3000, 4), p);
      virtualAllocations.push(p); return p;
    };
    const first = reserve(0x30000000), spacer = reserve(0x28000000), second = reserve(0x30010000);
    assert.notEqual(e.guest_to_wasm(second) >>> 0, (e.guest_to_wasm(first) + 65536) >>> 0,
      'adjacent guest output pages have disjoint backing');
    const spacerGuard = Buffer.alloc(65536, 0xc7); put(spacer, spacerGuard);
    const fullLinear = alloc(1056), fullShared = sharedAlloc(1056);
    for (const bpp of [8, 32]) {
      e.guest_write32(dm + 104, bpp);
      assert.equal(api('ChangeDisplaySettingsA', dm, 4), 0);
      for (const { dc } of dcs) {
        assert.equal(api('GetSystemPaletteEntries', dc, 0, 0, 0), 256, 'NULL size query');
        assert.equal(api('GetSystemPaletteEntries', dc, 246, 10, 0), 256, 'NULL ignores valid range');
        for (const [label, p, offset] of [
          ['linear', fullLinear, 16], ['shared', fullShared, 16],
          ['page-end', first + 4096 - 20, 16],
          ...[1, 2, 3, 4, 7].map(split => ['split-' + split, second - split - 16, 16]),
        ]) {
          if (splitOnly && label === 'shared') continue;
          for (const [start, count] of [[0, 256], [0, 8], [8, 4], [10, 8], [244, 12], [246, 10], [255, 1], [0, 0]]) {
            const expected = Buffer.alloc(1056, 0xa5); put(p, expected);
            paletteBytes(start, count).copy(expected, offset);
            assert.equal(api('GetSystemPaletteEntries', dc, start, count, p + offset), count);
            assert.deepEqual(bytes(p, 1056), expected, `${bpp}bpp ${label} ${start}/${count}, full guards`);
            assert.deepEqual(bytes(spacer, 65536), spacerGuard, 'whole physical spacer unchanged');
            assert.deepEqual(bytes(unrelated, 73), decoy, 'shared decoy unchanged');
            queries++;
          }
        }
      }
    }
    console.log(JSON.stringify({ rangeControls: queries - initialQueries, bpp: [8, 32], splitBytes: [1, 2, 3, 4, 7], canaries: true }));
  } finally {
    try {
      const errors = [], clean = f => { try { f(); } catch (error) { errors.push(error); } };
      for (const { dc, display } of dcs.reverse()) clean(() => assert.equal(display ? api('ReleaseDC', 0, dc) : api('DeleteDC', dc), 1));
      if (modeChanged) clean(() => assert.equal(api('ChangeDisplaySettingsA', 0, 0), 0));
      for (const p of virtualAllocations.reverse()) clean(() => assert.equal(api('VirtualFree', p, 0, 0x8000), 1));
      for (const p of sharedAllocations.reverse()) clean(() => {
        assert.equal(api('HeapValidate', heap, 0, p), 1); assert.equal(api('HeapFree', heap, 0, p), 1);
      });
      if (heap) clean(() => assert.equal(api('HeapDestroy', heap), 1));
      for (const dll of [user, gdi]) if (dll) clean(() => assert.equal(call(e.guest_read32(iat('FreeLibrary')), [dll]), 1));
      for (const p of allocations.reverse()) clean(() => e.guest_free(p));
      assert.deepEqual(errors, [], 'all cleanup operations succeeded');
      assert.equal(e.guest_span_cursor_bytes(), 0); console.log('cleanup PASS DCs/display/heap/DLL/guest allocations');
    } finally { if (hostCtx.stopAudio) hostCtx.stopAudio(); }
  }
  runWin16(e, memory);
  console.log(JSON.stringify({ passed: true, calls, queries, fullGuards: true, stdcall: true, nonvolatiles: true, resourcesClosed: true }));
}
main().catch(error => { console.error(error.stack || error); process.exitCode = 1; });
