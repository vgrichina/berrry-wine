#!/usr/bin/env node
'use strict';
// Windows 98 emulator game/API compatibility, through published x86 COM calls.
// Authored unacquired keyboard/mouse at DX3, DX7 and DX8; no host input is used.
// Standalone size, alignment, rejection and full-output regression.
// DIDEVCAPS: https://learn.microsoft.com/en-us/previous-versions/windows/desktop/ee416607(v=vs.85)
const { checkLoadPeEntry } = require('../lib/process-boot');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { bootRenderHarness } = require('./render-helper');
const { makeFixture, iat } = require('../tools/kernel32-native-fixture');

async function main(version, mouse) {
  const wasm = fs.readFileSync(process.argv[2] || path.join(__dirname, '../build/wine-assembly.wasm'));
  const { exports: e, memory, hostCtx } = await bootRenderHarness({
    fonts: 'none', prebuiltModule: new WebAssembly.Module(wasm),
  });
  const allocations = [], sharedAllocations = [], entries = {};
  let sparse = 0;
  let kernel = 0, dinput = 0, heap = 0, root = 0, keyboard = 0, calls = 0, queries = 0, call, api, com;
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
    dinput = call(rd(iat('LoadLibraryA')), [str('dinput.dll')]); assert(dinput);
    api = (name, ...args) => {
      if (!entries[name]) {
        entries[name] = call(rd(iat('GetProcAddress')), [kernel, str(name)]);
        assert(entries[name], name + ' public export');
      }
      return call(entries[name], args);
    };
    const create = call(rd(iat('GetProcAddress')), [dinput, str(version === 0x800 ? 'DirectInput8Create' : 'DirectInputCreateA')]); assert(create);
    const out = alloc(8), guid = alloc(48), guidBytes = Buffer.alloc(48, 0x91);
    // GUID_SysKeyboard, not a physical host input device.
    [mouse ? 0x6f1d2b60 : 0x6f1d2b61, 0x11cfd5a0, 0x4544c7bf, 0x00005453].forEach((v, i) => guidBytes.writeUInt32LE(v, 16 + i * 4));
    put(guid, guidBytes);
    const iid = alloc(16);
    put(iid, Buffer.from('308079bf3a48a24daa995d64ed369700', 'hex')); // IID_IDirectInput8A
    assert.equal(call(create, version === 0x800 ? [0x400000, version, iid, out, 0] : [0x400000, version, out, 0]), 0, 'DirectInput factory DI_OK'); root = rd(out); assert(root);
    assert.equal(com(root, 3, guid + 16, out, 0), 0, 'CreateDevice system keyboard'); keyboard = rd(out); assert(keyboard);
    heap = api('HeapCreate', 0x04000000, 4096, 0); assert(heap);
    const sharedAlloc = n => {
      const p = api('HeapAlloc', heap, 8, n); assert(p); sharedAllocations.push(p);
      assert(p >= 0x80000000 && p < 0x81000000, 'actual allocated HEAP_SHARED address');
      assert.equal(api('HeapSize', heap, 0, p), n);
      assert.equal(api('HeapValidate', heap, 0, p), 1); return p;
    };
    const linear = alloc(80), shared = sharedAlloc(80), unrelated = sharedAlloc(73);
    assert(linear < 0x80000000, 'linear control');
    assert.equal(new Set([linear, shared, unrelated]).size, 3, 'distinct allocations');
    put(shared, Buffer.alloc(80, 0xc3)); put(linear, Buffer.alloc(80, 0xb7));
    const decoy = Buffer.from(Array.from({ length: 73 }, (_, i) => (0xe3 + 7 * i) & 255)); put(unrelated, decoy);
    sparse = api('VirtualAlloc', 0x30000000, 8192, 0x3000, 4); assert(sparse);
    const split = sparse + 4096 - 38; // full 80-byte guarded buffer straddles a sparse page
    const outputs = [];
    for (const size of [24, 44]) for (const offset of [16, 17, 19]) {
      for (const [label, p, inactive] of [['linear', linear, shared], ['shared', shared, linear], ['sparse-edge', split, shared]]) {
        const before = Buffer.from(Array.from({ length: 80 }, (_, i) => (0x53 + 17 * i + 29 * queries) & 255));
        before.writeUInt32LE(size, offset); put(p, before);
        const inactiveBefore = bytes(inactive, 80);
        assert.equal(com(keyboard, 3, p + offset), 0, label + ' GetCapabilities DI_OK');
        const actual = bytes(p, 80), output = actual.subarray(offset, offset + size);
        assert.deepEqual(actual.subarray(0, offset), before.subarray(0, offset), 'full prefix guard');
        assert.deepEqual(actual.subarray(offset + size), before.subarray(offset + size), 'full suffix guard');
        // Independent complete system-device fields and zero force-feedback tail.
        assert.deepEqual(Array.from({length: 6}, (_, i) => output.readUInt32LE(i * 4)),
          [size, 1, mouse ? (version === 0x800 ? 0x0212 : 0x0202) : (version === 0x800 ? 0x0413 : 0x0403), mouse ? 3 : 0, mouse ? 3 : 256, 0], label + ' size/attached/type/axes/buttons/POV');
        assert.deepEqual(bytes(inactive, 80), inactiveBefore, 'full inactive allocation unchanged');
        assert.deepEqual(bytes(unrelated, 73), decoy, 'full unrelated allocation unchanged');
        assert.deepEqual(bytes(guid, 48), guidBytes, 'full GUID allocation unchanged');
        assert.deepEqual(output.subarray(24), Buffer.alloc(size - 24), 'all extended fields zero');
        outputs.push(Buffer.from(output)); queries++;
        console.log(JSON.stringify({ label, hresult: 0, caps: output.toString('hex'), fullGuards: true }));
      }
      assert.deepEqual(outputs.at(-1), outputs.at(-2), 'sparse and shared agree');
      assert.deepEqual(outputs.at(-2), outputs.at(-3), 'shared and linear agree');
    }
    for (const p of [linear, shared, split]) for (const offset of [16, 17]) {
      for (const size of [...Array(66).keys(), 0xffffffff]) {
        if (size === 24 || size === 44) continue;
        const before = Buffer.alloc(80, 0xa7); before.writeUInt32LE(size, offset); put(p, before);
        assert.equal(com(keyboard, 3, p + offset), 0x80070057, 'invalid size HRESULT');
        assert.deepEqual(bytes(p, 80), before, 'invalid size leaves entire allocation unchanged');
        assert.deepEqual(bytes(unrelated, 73), decoy, 'invalid size unrelated guard');
        queries++;
      }
    }
    assert.equal(com(keyboard, 3, 0), 0x80004003, 'NULL E_POINTER');
    for (const p of sharedAllocations) assert.equal(api('HeapValidate', heap, 0, p), 1);

  } finally {
    try {
      const errors = [], clean = f => { try { f(); } catch (error) { errors.push(error); } };
      if (sparse) clean(() => assert.equal(api('VirtualFree', sparse, 0, 0x8000), 1));
      if (keyboard) clean(() => assert.equal(com(keyboard, 2), 0, 'keyboard Release'));
      if (root) clean(() => assert.equal(com(root, 2), 0, 'final device Release'));
      for (const p of sharedAllocations.reverse()) clean(() => assert.equal(api('HeapFree', heap, 0, p), 1));
      if (heap) clean(() => assert.equal(api('HeapDestroy', heap), 1));
      for (const dll of [dinput, kernel]) if (dll) clean(() => assert.equal(call(rd(iat('FreeLibrary')), [dll]), 1));
      for (const p of allocations.reverse()) clean(() => e.guest_free(p));
      assert.deepEqual(errors, [], 'all cleanup operations succeeded');
      assert.equal(e.guest_span_cursor_bytes(), 0, 'final spans closed');
      console.log('cleanup PASS COM references/shared allocations/heap/DLLs/guest allocations');
    } finally { if (hostCtx.stopAudio) hostCtx.stopAudio(); }
  }
  console.log(JSON.stringify({ passed: true, version, mouse, calls, queries, fullGuards: true,
    stdcall: true, nonvolatiles: true, resourcesClosed: true, acquired: false, inputInjected: false,
    moduleSHA256: crypto.createHash('sha256').update(wasm).digest('hex') }));
}
(async () => { for (const version of [0x300, 0x700, 0x800]) for (const mouse of [false, true]) await main(version, mouse); })().catch(error => { console.error(error.stack || error); process.exitCode = 1; });

