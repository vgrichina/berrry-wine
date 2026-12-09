#!/usr/bin/env node
'use strict';
// Windows 98 emulator game/API compatibility, through published x86 COM calls.
// One authored nonplaying PCM3D buffer; exact listener GetOrientation outputs.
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
    extraHostOverrides: { voice_play_ring: noAudio, voice_write_stream: noAudio },
    beforeInstantiate: ctx => { ctx.audioClockMs = noAudio; },
  });
  const allocations = [], sharedAllocations = [], entries = {};
  let kernel = 0, dsound = 0, heap = 0, root = 0, buffer = 0, primary = 0, listener = 0, calls = 0, queries = 0, call, api, com;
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
    dsound = call(rd(iat('LoadLibraryA')), [str('dsound.dll')]); assert(dsound);
    api = (name, ...args) => {
      if (!entries[name]) {
        entries[name] = call(rd(iat('GetProcAddress')), [kernel, str(name)]);
        assert(entries[name], name + ' public export');
      }
      return call(entries[name], args);
    };
    const create = call(rd(iat('GetProcAddress')), [dsound, str('DirectSoundCreate')]); assert(create);
    const out = alloc(32); put(out, Buffer.alloc(32, 0xcb));
    assert.equal(call(create, [0, out, 0]), 0, 'DirectSoundCreate DS_OK'); root = rd(out); assert(root);
    assert.equal(com(root, 1), 2, 'device AddRef'); assert.equal(com(root, 2), 1, 'device retained');
    const fmt = alloc(48), desc = alloc(48);
    const format = Buffer.alloc(48, 0xa7), descriptor = Buffer.alloc(48, 0xb9);
    // WAVEFORMATEX: mono PCM, 8000 Hz, 16 bits, block alignment 2, cbSize 0.
    [0x00010001, 8000, 16000, 0x00100002, 0].forEach((v, i) => format.writeUInt32LE(v, 16 + i * 4));
    [20, 0x10, 16, 0, fmt + 16].forEach((v, i) => descriptor.writeUInt32LE(v, 16 + i * 4));
    put(fmt, format); put(desc, descriptor);
    assert.equal(com(root, 3, desc + 16, out, 0), 0, 'one tiny secondary CTRL3D buffer');
    buffer = rd(out); assert(buffer);
    assert.equal(com(buffer, 1), 2, 'buffer AddRef'); assert.equal(com(buffer, 2), 1, 'buffer retained');
    const primaryDesc = alloc(48), primaryBytes = Buffer.alloc(48, 0x85);
    [20, 0x11, 0, 0, 0].forEach((v, i) => primaryBytes.writeUInt32LE(v, 16 + i * 4));
    put(primaryDesc, primaryBytes);
    assert.equal(com(root, 3, primaryDesc + 16, out, 0), 0, 'primary CTRL3D buffer');
    primary = rd(out); assert(primary);
    const iid = alloc(48), iidBytes = Buffer.alloc(48, 0x91);
    [0x279afa84, 0x11ce4981, 0x200021a5, 0x60e50baf].forEach((v, i) => iidBytes.writeUInt32LE(v, 16 + i * 4));
    put(iid, iidBytes);
    assert.equal(com(primary, 0, iid + 16, out), 0, 'public QueryInterface IDirectSound3DListener');
    listener = rd(out); assert(listener);
    assert.equal(com(listener, 1), 3, '3D interface AddRef shares buffer lifetime');
    assert.equal(com(listener, 2), 2, '3D interface retained');
    // Independent FLOAT literals, DS3D_IMMEDIATE=0.
    assert.equal(com(listener, 13, 0x3f800000, 0, 0, 0, 0x3f800000, 0, 0), 0, 'SetOrientation immediate front(1,0,0) top(0,1,0)');
    const listenerBefore = JSON.stringify(hostCtx._voices._listener);
    const stopped = () => {
      assert.equal(Object.keys(hostCtx._voices._map).length, 0, 'unplayed buffer has no lazy host voice');
      assert.equal(hostCtx._voices._notifyTimer, null);
      assert.equal(hostCtx.voiceWorkletRouter.activeSlots(), 0);
      assert.equal(JSON.stringify(hostCtx._voices._listener), listenerBefore, 'getter preserves full listener and pending state');
    };
    heap = api('HeapCreate', 0x04000000, 4096, 0); assert(heap);
    const sharedAlloc = n => {
      const p = api('HeapAlloc', heap, 8, n); assert(p); sharedAllocations.push(p);
      assert(p >= 0x80000000 && p < 0x81000000, 'actual allocated HEAP_SHARED address');
      assert.equal(api('HeapSize', heap, 0, p), n);
      assert.equal(api('HeapValidate', heap, 0, p), 1); return p;
    };
    const linear = [alloc(64), alloc(64)], shared = [sharedAlloc(64), sharedAlloc(64)];
    const unrelated = sharedAlloc(73);
    for (const p of linear) assert(p < 0x80000000, 'linear control');
    assert.equal(new Set([...linear, ...shared, unrelated]).size, 5, 'distinct allocations');
    for (const [j, p] of [...linear, ...shared].entries())
      put(p, Buffer.from(Array.from({ length: 64 }, (_, i) => (0x71 + j * 31 + i * 7) & 255)));
    const decoy = Buffer.from(Array.from({ length: 73 }, (_, i) => (0xe3 + 7 * i) & 255)); put(unrelated, decoy);
    const inputsUnchanged = () => {
      assert.deepEqual(bytes(out + 4, 28), Buffer.alloc(28, 0xcb), 'complete COM output tail guard');
      assert.deepEqual(bytes(fmt, 48), format, 'full PCM format allocation unchanged');
      assert.deepEqual(bytes(desc, 48), descriptor, 'full descriptor allocation unchanged');
      assert.deepEqual(bytes(primaryDesc, 48), primaryBytes, 'full primary descriptor unchanged');
      assert.deepEqual(bytes(iid, 48), iidBytes, 'full IID allocation unchanged');
    };
    const outputs = [];
    // Only the requested both-linear and both-shared cases; no mixed/null matrix.
    for (const [label, pair, inactive] of [['linear', linear, shared], ['shared', shared, linear]]) {
      const expected = pair.map((p, j) => {
        const b = Buffer.from(Array.from({ length: 64 }, (_, i) => (0x53 + 17 * i + 29 * queries + j * 11) & 255));
        put(p, b); return b;
      });
      const inactiveBefore = inactive.map(p => bytes(p, 64));
      // Six independent IEEE754 FLOAT literals, independent of host state.
      Buffer.from('0000803f0000000000000000', 'hex').copy(expected[0], 20);
      Buffer.from('000000000000803f00000000', 'hex').copy(expected[1], 36);
      assert.equal(com(listener, 6, pair[0] + 20, pair[1] + 36), 0, label + ' GetOrientation DS_OK');
      pair.forEach((p, j) => assert.deepEqual(bytes(p, 64), expected[j],
        label + ' vector ' + j + ' and complete allocation guards'));
      inactive.forEach((p, j) => assert.deepEqual(bytes(p, 64), inactiveBefore[j], 'full inactive output unchanged'));
      assert.deepEqual(bytes(unrelated, 73), decoy, 'full unrelated allocation unchanged');
      inputsUnchanged(); stopped(); outputs.push([bytes(pair[0] + 20, 12).toString('hex'), bytes(pair[1] + 36, 12).toString('hex')]); queries++;
      console.log(JSON.stringify({ label, orientation: outputs.at(-1), hresult: 0, full64BytesEach: true }));
    }
    assert.deepEqual(outputs[0], ['0000803f0000000000000000', '000000000000803f00000000'], 'linear six literal FLOATs');
    assert.deepEqual(outputs[1], ['0000803f0000000000000000', '000000000000803f00000000'], 'shared six literal FLOATs');
    for (const p of sharedAllocations) assert.equal(api('HeapValidate', heap, 0, p), 1);
    assert.equal(audioCalls, 0, 'no audio playback or clock');
  } finally {
    try {
      const errors = [], clean = f => { try { f(); } catch (error) { errors.push(error); } };
      if (listener) clean(() => assert.equal(com(listener, 2), 1, 'listener interface Release'));
      if (primary) clean(() => assert.equal(com(primary, 2), 0, 'final primary Release'));
      if (buffer) clean(() => assert.equal(com(buffer, 2), 0, 'final buffer Release'));
      if (root) clean(() => assert.equal(com(root, 2), 0, 'final device Release'));
      for (const p of sharedAllocations.reverse()) clean(() => assert.equal(api('HeapFree', heap, 0, p), 1));
      if (heap) clean(() => assert.equal(api('HeapDestroy', heap), 1));
      for (const dll of [dsound, kernel]) if (dll) clean(() => assert.equal(call(rd(iat('FreeLibrary')), [dll]), 1));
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

