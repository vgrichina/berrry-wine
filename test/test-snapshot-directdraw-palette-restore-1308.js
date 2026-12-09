#!/usr/bin/env node
'use strict';
// One authored indexed scene: real snapshot memory/globals + GDI/renderer
// parts, followed by public palette mutation. No game or retained run input.
const { checkLoadPeEntry } = require('../lib/process-boot');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const crypto = require('node:crypto');
const { bootRenderHarness } = require('./render-helper');
const { makeFixture, iat } = require('../tools/kernel32-native-fixture');
const state = require('../lib/snapshot/wasm-state');
const { createSnapshotRegistry } = require('../lib/snapshot/registry');
const { registerHostParts } = require('../lib/snapshot/host-parts');
const apis = require('../src/api_table.json');

async function main() {
  const wasm = fs.readFileSync(process.argv[2] || require('node:path').join(__dirname, '../build/wine-assembly.wasm'));
  const twin = state.prepareModuleBytes(wasm), globals = state.mutableGlobals(twin);
  let now = 1000;
  const h = await bootRenderHarness({ fonts: 'none', width: 8, height: 2,
    prebuiltModule: new WebAssembly.Module(twin), extraHostOverrides: { get_ticks: () => now } });
  const { exports: e, memory, hostCtx, renderer, gdi } = h;
  renderer.scheduleRepaint = () => {}; // Explicit canonical readbacks below.
  const allocations = [], entries = {};
  let kernel = 0, ddraw = 0, user = 0, dd = 0, surface = 0, palette = 0, hwnd = 0, calls = 0;
  const rd = p => e.guest_read32(p) >>> 0;
  const wr = (p, v) => e.guest_write32(p, v >>> 0);
  const put = (p, bytes) => bytes.forEach((v, i) => e.guest_write8(p + i, v));
  const bytes = (p, n) => Buffer.from(Array.from({ length: n }, (_, i) => e.guest_read8(p + i)));
  const alloc = n => { const p = e.guest_alloc(n) >>> 0; assert(p); allocations.push(p); return p; };
  const str = s => { const b = Buffer.from(s + '\0'), p = alloc(b.length); put(p, b); return p; };
  let call, com, api;
  try {
    const pe = makeFixture(); new Uint8Array(memory.buffer).set(pe, e.get_staging());
    assert(checkLoadPeEntry(e.load_pe(pe.length))); e.set_api_log(0); e.init_dx_com_thunks();
    const stackBase = alloc(4096), stack = stackBase + 2048, pc = alloc(128);
    call = (entry, args) => {
      const body = [], word = v => { const b = Buffer.alloc(4); b.writeUInt32LE(v >>> 0); body.push(...b); };
      for (const v of args.slice().reverse()) { body.push(0x68); word(v); }
      body.push(0xba); word(entry); body.push(0xff, 0xd2, 0xc3);
      assert(body.length <= 128); put(pc, body);
      const expected = Buffer.alloc(4096, 0x6d); put(stackBase, expected);
      expected.writeUInt32LE(0, 2048);
      args.forEach((v, i) => expected.writeUInt32LE(v >>> 0, 2048 - args.length * 4 + i * 4));
      expected.writeUInt32LE(pc + body.length - 1, 2048 - args.length * 4 - 4);
      wr(stack, 0);
      const preserved = { ebx: 0x12345678, ebp: 0x456789ab, esi: 0x23456789, edi: 0x3456789a };
      for (const [reg, value] of Object.entries(preserved)) e['set_' + reg](value);
      e.set_esp(stack); e.clear_yield(); e.set_eip(pc);
      for (let n = 0; n < 128 && e.get_eip(); n++) {
        e.run(256);
        if (e.get_yield_reason()) {
          assert.equal(e.get_yield_reason(), 5, 'only DLL unload yield');
          assert(!require('../lib/dll-loader').serviceDllUnload({ exports: e, memoryBuffer: memory.buffer }).terminal);
        }
      }
      assert.equal(e.get_eip(), 0, 'finite public x86 return');
      assert.equal(e.get_esp() >>> 0, stack + 4, 'exact stdcall cleanup');
      assert.deepEqual(bytes(stackBase, 4096), expected, 'full stack guards');
      for (const [reg, value] of Object.entries(preserved)) assert.equal(e['get_' + reg]() >>> 0, value, reg);
      assert.equal(e.guest_span_cursor_bytes(), 0); assert.equal(e.guest_span_overflow_count(), 0);
      calls++; return e.get_eax() >>> 0;
    };
    com = (obj, slot, name, ...args) => {
      const entry = rd(rd(obj) + slot * 4);
      assert.equal(rd(entry), 0xcaca0010, 'published COM thunk');
      assert.equal(apis[rd(entry + 4)].name.split('_').pop(), name, 'published COM slot identity');
      return call(entry, [obj, ...args]);
    };
    const load = name => { const p = call(rd(iat('LoadLibraryA')), [str(name)]); assert(p); return p; };
    kernel = load('kernel32.dll'); ddraw = load('ddraw.dll'); user = load('user32.dll');
    api = (dll, name, ...args) => {
      if (!entries[name]) { entries[name] = call(rd(iat('GetProcAddress')), [dll, str(name)]); assert(entries[name], name); }
      return call(entries[name], args);
    };
    const out = alloc(48), desc = alloc(156), input = alloc(1056), output = alloc(1056);
    const outGuard = Buffer.alloc(48, 0xa6), descGuard = Buffer.alloc(156, 0x93);
    const getObject = operation => { put(out, outGuard); assert.equal(operation(out + 16), 0);
      const value = rd(out + 16), expected = Buffer.from(outGuard); expected.writeUInt32LE(value, 16);
      assert(value); assert.deepEqual(bytes(out, 48), expected, 'complete object output guards'); return value; };
    dd = getObject(p => api(ddraw, 'DirectDrawCreate', 0, p, 0));
    hwnd = api(user, 'CreateWindowExA', 0, str('STATIC'), str('Snapshot palette'), 0x90000000, 0, 0, 8, 2, 0, 0, 0, 0);
    assert(hwnd); assert.equal(com(dd, 20, 'SetCooperativeLevel', hwnd, 0x11), 0);
    // Tiny accepted emulator mode, not a claim that physical Win98 offers it.
    assert.equal(com(dd, 21, 'SetDisplayMode', 8, 2, 8), 0);
    put(desc, descGuard); put(desc + 16, Buffer.alloc(124));
    for (const [o, v] of [[0, 108], [4, 1], [104, 0x200]]) wr(desc + 16 + o, v);
    const descBefore = bytes(desc, 156);
    surface = getObject(p => com(dd, 6, 'CreateSurface', desc + 16, p, 0));
    assert.deepEqual(bytes(desc, 156), descBefore, 'complete CreateSurface input unchanged');
    const table = Buffer.alloc(1056, 0x75); table.fill(0, 16, 1040);
    table.set([17, 34, 51, 4, 68, 85, 102, 8], 16 + 17 * 4); put(input, table);
    palette = getObject(p => com(dd, 5, 'CreatePalette', 4, input + 16, p, 0));
    assert.deepEqual(bytes(input, 1056), table, 'full palette input unchanged');
    assert.equal(com(surface, 31, 'SetPalette', palette), 0);
    put(desc, descGuard); put(desc + 16, Buffer.alloc(108)); wr(desc + 16, 108);
    assert.equal(com(surface, 25, 'Lock', 0, desc + 16, 1, 0), 0);
    assert.deepEqual(bytes(desc, 16), descGuard.subarray(0,16));
    assert.deepEqual(bytes(desc + 124, 32), descGuard.subarray(124));
    assert.deepEqual([rd(desc + 28), rd(desc + 24), rd(desc + 32), rd(desc + 100)], [8, 2, 8, 8]);
    const bits = rd(desc + 52), indices = Buffer.from([17,18,17,18,18,17,18,17,18,17,18,17,17,18,17,18]);
    put(bits, indices); assert.equal(com(surface, 32, 'Unlock', 0), 0); now += 100;
    const original = [17,34,51,255,68,85,102,255];
    const changed = [23,57,202,255,68,85,102,255];
    const expectedPixels = colors => Buffer.from([...indices].flatMap(index => colors.slice(index === 17 ? 0 : 4, index === 17 ? 4 : 8)));
    const presentation = () => [...gdi.surfacePresentations.values()].find(p => p.directDraw && p.targetHwnd === hwnd);
    const pixels = () => {
      const p = presentation(); assert(p); assert.equal(renderer.windows[hwnd]._dxOwnerCanvas, p.canvas);
      return Buffer.from(p.canvas.getContext('2d').getImageData(0, 0, 8, 2).data);
    };
    assert.deepEqual(pixels(), expectedPixels(original), 'literal initial RGBA');
    const registry = createSnapshotRegistry();
    registerHostParts({ registry, ctx: hostCtx, host: h.host, gdi, renderer });
    await registry.settle(); assert.equal(registry.quiesce(), null);
    const chunks = registry.save(), savedDigests = registry.digests();
    const savedGlobals = state.saveGlobals([e], globals), savedMemory = state.saveMemory(memory);
    const oldCanvas = presentation().canvas, paletteWa = presentation().paletteWa;
    const mutate = () => {
      const change = Buffer.alloc(1056, 0x75); change.set([23,57,202,12], 16); put(input, change);
      assert.equal(com(palette, 6, 'SetEntries', 0, 17, 1, input + 16), 0);
      assert.deepEqual(bytes(input, 1056), change, 'SetEntries full input guards');
    };
    mutate(); assert.deepEqual(pixels(), expectedPixels(changed), 'straight mutation literal RGBA');
    state.restoreMemory(memory, savedMemory.data); state.restoreGlobals([e], globals, savedGlobals);
    await registry.restore(chunks);
    assert.deepEqual(registry.digests(), savedDigests, 'all registered host-part digests restored');
    assert.deepEqual(state.saveGlobals([e], globals), savedGlobals, 'all mutable globals restored');
    assert.notEqual(presentation().canvas, oldCanvas, 'snapshot rebuilt presentation canvas');
    assert.equal(presentation().paletteWa, paletteWa, 'restored palette attachment address');
    assert.deepEqual(pixels(), expectedPixels(original), 'restored literal RGBA, before new guest present');
    const fetched = getObject(p => com(surface, 20, 'GetPalette', p)); assert.equal(fetched, palette);
    assert.equal(com(fetched, 2, 'Release'), 2, 'GetPalette reference released');
    mutate(); assert.deepEqual(pixels(), expectedPixels(changed), 'post-restore SetEntries literal RGBA');
    assert.deepEqual(bytes(bits, 16), indices, 'all indices unchanged');
    put(output, Buffer.alloc(1056, 0xb7));
    assert.equal(com(palette, 4, 'GetEntries', 0, 0, 256, output + 16), 0);
    const expectedTable = Buffer.alloc(1056, 0xb7); table.subarray(16, 1040).copy(expectedTable,16);
    expectedTable.set([23,57,202,12],16 + 17 * 4);
    assert.deepEqual(bytes(output,1056), expectedTable, 'all palette entries and complete output guards');
    console.log(JSON.stringify({ passed: true, calls, pixels: 16, savedPages: savedMemory.pages,
      moduleSHA256: crypto.createHash('sha256').update(wasm).digest('hex'),
      snapshotTwinSHA256: crypto.createHash('sha256').update(twin).digest('hex'),
      scope: 'memory/globals and host parts in one instance; no container/fresh process/browser claim' }));
  } finally {
    const errors = [], clean = f => { try { f(); } catch (error) { errors.push(error.message); } };
    if (surface) clean(() => { assert.equal(com(surface, 2, 'Release'), 0); surface = 0; });
    if (palette) clean(() => { assert.equal(com(palette, 2, 'Release'), 0); palette = 0; });
    if (dd) {
      clean(() => assert.equal(com(dd, 19, 'RestoreDisplayMode'), 0));
      clean(() => assert.equal(com(dd, 20, 'SetCooperativeLevel', hwnd, 8), 0));
      clean(() => { assert.equal(com(dd, 2, 'Release'), 0); dd = 0; });
    }
    if (hwnd) clean(() => assert.equal(api(user, 'DestroyWindow', hwnd), 1));
    for (const dll of [user, ddraw, kernel]) if (dll) clean(() => assert.equal(call(rd(iat('FreeLibrary')), [dll]), 1));
    for (const p of allocations.reverse()) clean(() => e.guest_free(p));
    if (hostCtx.stopAudio) hostCtx.stopAudio();
    assert.deepEqual(errors, [], 'all cleanup operations succeeded');
    assert.equal(e.guest_span_cursor_bytes(), 0); assert.equal(hostCtx._voices._notifyTimer, null);
    assert.equal(Object.keys(hostCtx._voices._map).length, 0); assert.equal(hostCtx.voiceWorkletRouter.activeSlots(), 0);
    assert.equal([...gdi.surfacePresentations.values()].filter(p => p.directDraw).length, 0);
    console.log('cleanup PASS COM, mode, window, DLLs, guest allocations, spans, audio');
  }
}
main().catch(error => { console.error(error.stack || error); process.exitCode = 1; });
