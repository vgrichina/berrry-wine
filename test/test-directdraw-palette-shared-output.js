#!/usr/bin/env node
'use strict';
// Windows 98 emulator game/API compatibility, through published x86 COM calls.
// One authored 4-bit palette, sixteen fixed PALETTEENTRY values; no rendering.
const { checkLoadPeEntry } = require('../lib/process-boot');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { bootRenderHarness } = require('./render-helper');
const { makeFixture, iat } = require('../tools/kernel32-native-fixture');

async function main() {
  const wasm = fs.readFileSync(process.argv[2] || path.join(__dirname, '../build/wine-assembly.wasm'));
  let audioCalls = 0;
  const noAudio = () => { audioCalls++; throw Error('unexpected audio playback/clock'); };
  const { exports: e, memory, hostCtx } = await bootRenderHarness({
    fonts: 'none', prebuiltModule: new WebAssembly.Module(wasm),
    extraHostOverrides: { voice_open: noAudio, voice_play_ring: noAudio, voice_set_freq: noAudio },
    beforeInstantiate: ctx => {
      ctx.audioClockMs = noAudio;
      // Supported production page authority; keep real public HEAP_SHARED calls.
      ctx.sharedHeapOperation = require('../lib/shared-heap').systemOperation;
    },
  });
  const allocations = [], sharedAllocations = [], entries = {};
  let kernel = 0, ddraw = 0, heap = 0, root = 0, palette = 0, calls = 0, queries = 0, call, api, com;
  const put = (p, b) => b.forEach((v, i) => e.guest_write8(p + i, v));
  const bytes = (p, n) => Buffer.from(Array.from({ length: n }, (_, i) => e.guest_read8(p + i)));
  const rd = p => e.guest_read32(p) >>> 0;
  const alloc = n => { const p = e.guest_alloc(n) >>> 0; assert(p); allocations.push(p); return p; };
  const str = s => { const b = Buffer.from(s + '\0'); const p = alloc(b.length); put(p, b); return p; };
  try {
    const pe = makeFixture();
    new Uint8Array(memory.buffer).set(pe, e.get_staging());
    assert(checkLoadPeEntry(e.load_pe(pe.length)), 'authored PE process'); e.set_api_log(0); e.init_dx_com_thunks();
    const stackBase = alloc(4096), stack = stackBase + 2048, pc = alloc(128);
    call = (entry, args) => {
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
      assert.equal(e.get_eip(), 0, 'finite compiled x86 return');
      assert.equal(e.get_esp() >>> 0, stack + 4, 'stdcall removes exactly all arguments');
      assert.deepEqual(bytes(stackBase, 4096), expected, 'complete call stack guards');
      for (const [reg, value] of Object.entries(saved)) assert.equal(e['get_' + reg]() >>> 0, value, reg);
      assert.equal(e.guest_span_cursor_bytes(), 0, 'no retained spans');
      assert.equal(e.guest_span_overflow_count(), 0, 'no span overflow');
      calls++; return e.get_eax() >>> 0;
    };
    com = (obj, slot, ...args) => {
      const entry = rd(rd(obj) + slot * 4);
      assert.equal(rd(entry), 0xcaca0010, 'published COM vtable thunk');
      return call(entry, [obj, ...args]);
    };
    kernel = call(rd(iat('LoadLibraryA')), [str('kernel32.dll')]); assert(kernel);
    ddraw = call(rd(iat('LoadLibraryA')), [str('ddraw.dll')]); assert(ddraw);
    api = (name, ...args) => {
      if (!entries[name]) {
        entries[name] = call(rd(iat('GetProcAddress')), [kernel, str(name)]);
        assert(entries[name], name + ' public export');
      }
      return call(entries[name], args);
    };
    const create = call(rd(iat('GetProcAddress')), [ddraw, str('DirectDrawCreate')]); assert(create);
    const out = alloc(8);
    assert.equal(call(create, [0, out, 0]), 0, 'DirectDrawCreate DS_OK'); root = rd(out); assert(root);
    assert.equal(com(root, 1), 2, 'device AddRef'); assert.equal(com(root, 2), 1, 'device retained');
    const input = alloc(1056);
    // The existing CreatePalette implementation reads 256 entries regardless of caps.
    // Keep that known prerequisite overread inside this allocation; only sixteen
    // entries are authored palette data, the remainder is patterned padding.
    const authored = Buffer.from([
      0x05,0x17,0x29,0x00, 0x13,0x57,0x9b,0x01,
      0xe2,0x46,0x8a,0x02, 0x31,0xc7,0x6d,0x04,
      0x7f,0x01,0xd3,0x00, 0x21,0x82,0x43,0x01,
      0x65,0xa6,0x07,0x02, 0xb8,0x49,0xea,0x04,
      0x0b,0x5c,0xad,0x00, 0x6e,0xbf,0x10,0x01,
      0xd1,0x22,0x73,0x02, 0x34,0x85,0xd6,0x04,
      0x97,0xe8,0x39,0x00, 0xfa,0x4b,0x9c,0x01,
      0x5d,0xae,0xff,0x02, 0xc0,0x11,0x62,0x04,
    ]);
    const inputExpected = Buffer.from(Array.from({length:1056}, (_, i) => (0xa7 + i*11)&255));
    authored.copy(inputExpected, 16); put(input, inputExpected);
    assert.equal(com(root, 5, 1, input + 16, out, 0), 0, 'CreatePalette DDPCAPS_4BIT DD_OK');
    palette = rd(out); assert(palette);
    assert.equal(com(palette, 1), 2, 'palette AddRef'); assert.equal(com(palette, 2), 1, 'palette retained');
    heap = api('HeapCreate', 0x04000000, 4096, 0); assert(heap);
    const sharedAlloc = n => {
      const p = api('HeapAlloc', heap, 8, n); assert(p); sharedAllocations.push(p);
      assert(p >= 0x80000000 && p < 0x81000000, 'actual allocated HEAP_SHARED address');
      assert.equal(api('HeapSize', heap, 0, p), n);
      assert.equal(api('HeapValidate', heap, 0, p), 1); return p;
    };
    const linear = alloc(64), shared = sharedAlloc(64), unrelated = sharedAlloc(73);
    assert(linear < 0x80000000, 'linear control'); assert.notEqual(shared, unrelated);
    const decoy = Buffer.from(Array.from({ length: 73 }, (_, i) => (0xe3 + 7 * i) & 255)); put(unrelated, decoy);
    const inputsUnchanged = () => assert.deepEqual(bytes(input, 1056), inputExpected, 'full input allocation unchanged');
    const outputs = [];
    for (const [label, p, inactive] of [['linear', linear, shared], ['shared', shared, linear]]) {
      const expected = Buffer.from(Array.from({ length: 64 }, (_, i) => (0x53 + 17 * i + 29 * queries) & 255));
      put(p, expected); const inactiveBefore = bytes(inactive, 64);
      const capsExpected = Buffer.from(expected);
      Buffer.from([1, 0, 0, 0]).copy(capsExpected, 19);
      assert.equal(com(palette, 3, p + 19), 0, label + ' GetCaps DD_OK');
      assert.deepEqual(bytes(p, 64), capsExpected, label + ' exact caps and unaligned output guards');
      assert.deepEqual(bytes(inactive, 64), inactiveBefore, 'GetCaps inactive output unchanged');
      assert.deepEqual(bytes(unrelated, 73), decoy, 'GetCaps unrelated allocation unchanged');
      inputsUnchanged(); put(p, expected);
      assert.equal(com(palette, 4, 0, 16, 0, p + 24), 0, label + ' zero entries DD_OK');
      assert.deepEqual(bytes(p, 64), expected, label + ' zero entries leaves every byte unchanged');
      // Independent literal bytes for start=1/count=3, including asymmetric flags.
      Buffer.from([0x13,0x57,0x9b,0x01,0xe2,0x46,0x8a,0x02,0x31,0xc7,0x6d,0x04]).copy(expected,24);
      assert.equal(com(palette, 4, 0, 1, 3, p + 24), 0, label + ' GetEntries DD_OK');
      assert.deepEqual(bytes(p, 64), expected, label + ' literal RGB/flags entries and complete allocation guards');
      assert.deepEqual(bytes(inactive, 64), inactiveBefore, 'full inactive output unchanged');
      assert.deepEqual(bytes(unrelated, 73), decoy, 'full unrelated allocation unchanged');
      inputsUnchanged(); outputs.push(bytes(p + 24, 12)); queries++;
      console.log(JSON.stringify({ label, entries: bytes(p + 24,12).toString('hex'), hresult: 0, full64Bytes: true }));
      const lastExpected = Buffer.from(expected);
      Buffer.from([0xc0, 0x11, 0x62, 0x04]).copy(lastExpected, 21);
      assert.equal(com(palette, 4, 0, 15, 1, p + 21), 0, label + ' final authored entry DD_OK');
      assert.deepEqual(bytes(p, 64), lastExpected, label + ' final entry index/flags and unaligned guards');
      assert.deepEqual(bytes(inactive, 64), inactiveBefore, 'final entry inactive output unchanged');
      assert.deepEqual(bytes(unrelated, 73), decoy, 'final entry unrelated allocation unchanged');
      inputsUnchanged();
    }
    assert.deepEqual(outputs[0], outputs[1], 'shared equals independently checked linear output');
    for (const [label, p] of [['linear', alloc(96)], ['shared', sharedAlloc(96)]]) {
      const expected = Buffer.from(Array.from({ length: 96 }, (_, i) => (0x91 + i * 13) & 255));
      put(p, expected); authored.copy(expected, 17);
      assert.equal(com(palette, 4, 0, 0, 16, p + 17), 0, label + ' all sixteen entries DD_OK');
      assert.deepEqual(bytes(p, 96), expected, label + ' complete authored table with both neighbor guards');
      assert.deepEqual(bytes(unrelated, 73), decoy, 'full table unrelated allocation unchanged');
      inputsUnchanged(); queries++;
    }
    for (const p of sharedAllocations) assert.equal(api('HeapValidate', heap, 0, p), 1);
    assert.equal(audioCalls, 0, 'no audio playback or clock');
  } finally {
    try {
      const errors = [], clean = f => { try { f(); } catch (error) { errors.push(error); } };
      if (palette) clean(() => assert.equal(com(palette, 2), 0, 'final palette Release'));
      if (root) clean(() => assert.equal(com(root, 2), 0, 'final device Release'));
      for (const p of sharedAllocations.reverse()) clean(() => assert.equal(api('HeapFree', heap, 0, p), 1));
      if (heap) clean(() => assert.equal(api('HeapDestroy', heap), 1));
      for (const dll of [ddraw, kernel]) if (dll) clean(() => assert.equal(call(rd(iat('FreeLibrary')), [dll]), 1));
      for (const p of allocations.reverse()) clean(() => e.guest_free(p));
      assert.deepEqual(errors, [], 'all cleanup operations succeeded');
      assert.equal(e.guest_span_cursor_bytes(), 0, 'final spans closed');
      assert.equal(audioCalls, 0, 'no audio playback or clock during cleanup');
      assert.equal(Object.keys(hostCtx._voices._map).length, 0, 'no voices');
      assert.equal(hostCtx._voices._notifyTimer, null, 'no notification timer');
      assert.equal(hostCtx.voiceWorkletRouter.activeSlots(), 0, 'no worklet slots');
      console.log('cleanup PASS COM references/shared allocations/heap/DLLs/guest allocations/audio');
    } finally { if (hostCtx.stopAudio) hostCtx.stopAudio(); }
  }
  console.log(JSON.stringify({ passed: true, calls, queries, fullGuards: true,
    stdcall: true, nonvolatiles: true, resourcesClosed: true, audioCalls,
    moduleSHA256: crypto.createHash('sha256').update(wasm).digest('hex') }));
}
main().catch(error => { console.error(error.stack || error); process.exitCode = 1; });
