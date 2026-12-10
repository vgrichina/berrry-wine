#!/usr/bin/env node
'use strict';
// Windows 98 emulator game/API compatibility. Guest keyboard descriptors only;
// never acquires, polls, injects or captures input.
// Microsoft GetObjectInfo: DIPH_BYOFFSET selects the current format offset;
// dwSize is initialized by the caller. Full GUID/name/fields and allocation
// perimeters are checked independently for the authored standard keyboard.
// https://learn.microsoft.com/en-us/previous-versions/windows/desktop/ee417906(v=vs.85)
// https://learn.microsoft.com/en-us/previous-versions/windows/desktop/ee416612(v=vs.85)
const { checkLoadPeEntry } = require('../lib/process-boot');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const zlib = require('node:zlib');
const { bootRenderHarness } = require('./render-helper');
const { makeFixture, iat } = require('../tools/kernel32-native-fixture');

async function main() {
  let wasm = fs.readFileSync(process.argv[2] || path.join(__dirname, '../build/wine-assembly.wasm'));
  if (wasm[0] === 0x1f && wasm[1] === 0x8b) wasm = zlib.gunzipSync(wasm);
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
      assert(body.length <= 128);
      const code = Buffer.alloc(128, 0xcc); Buffer.from(body).copy(code); put(pc, code);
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
      assert.deepEqual(bytes(pc, 128), code, 'complete executable allocation unchanged');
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
    const create = call(rd(iat('GetProcAddress')), [dinput, str('DirectInputCreateA')]); assert(create);
    const out = alloc(32), guid = alloc(48), fmt = alloc(56), objects = alloc(4128);
    const output = Buffer.alloc(32, 0x9b); put(out, output);
    assert.equal(call(create, [0x400000, 0x700, out + 12, 0]), 0, 'DirectInputCreateA DI_OK');
    root = rd(out + 12); assert(root);
    output.writeUInt32LE(root, 12); assert.deepEqual(bytes(out, 32), output, 'factory output guards');
    const identifier = Buffer.alloc(48, 0xc3);
    [0x6f1d2b61, 0x11cfd5a0, 0x4544c7bf, 0x00005453].forEach((v, i) => identifier.writeUInt32LE(v, 16 + i * 4));
    put(guid, identifier);
    assert.equal(com(root, 3, guid + 16, out + 12, 0), 0, 'CreateDevice system keyboard');
    keyboard = rd(out + 12); assert(keyboard);
    output.writeUInt32LE(keyboard, 12); assert.deepEqual(bytes(out, 32), output, 'device output guards');
    // Authored copy of the standard 256-byte keyboard format. Optional button
    // instance i occupies byte i; DIK_A is the fixed standard offset 0x1e.
    const format = Buffer.alloc(56, 0xb9), objectData = Buffer.alloc(4128, 0xa7);
    [24, 16, 2, 256, 256, objects + 16].forEach((v, i) => format.writeUInt32LE(v, 16 + i * 4));
    for (let i = 0; i < 256; i++)
      [0, i, (0x8000000c | (i << 8)) >>> 0, 0].forEach((v, j) => objectData.writeUInt32LE(v, 16 + i * 16 + j * 4));
    put(fmt, format); put(objects, objectData);
    assert.equal(com(keyboard, 11, fmt + 16), 0, 'SetDataFormat standard keyboard');
    heap = api('HeapCreate', 0x04000000, 4096, 0); assert(heap);
    const sharedAlloc = n => {
      const p = api('HeapAlloc', heap, 8, n); assert(p); sharedAllocations.push(p);
      assert(p >= 0x80000000 && p < 0x81000000, 'actual allocated HEAP_SHARED address');
      assert.equal(api('HeapSize', heap, 0, p), n);
      assert.equal(api('HeapValidate', heap, 0, p), 1); return p;
    };
    const linear = alloc(364), shared = sharedAlloc(364), unrelated = sharedAlloc(73);
    assert(linear < 0x80000000, 'process-linear control'); assert.notEqual(shared, unrelated);
    const decoy = Buffer.from(Array.from({ length: 73 }, (_, i) => (0xe3 + i * 7) & 255));
    put(unrelated, decoy); put(linear, Buffer.alloc(364, 0x91)); put(shared, Buffer.alloc(364, 0x72));
    // Real public sparse allocation; the guarded descriptor crosses a page.
    // The allocator can give this reservation contiguous backing.
    sparse = api('VirtualAlloc', 0x30000000, 8192, 0x3000, 4); assert.equal(sparse, 0x30000000);
    const split = sparse + 4096 - 150;
    // The published device faces are ANSI. Wide sizes must remain invalid;
    // this repair does not invent an unsupported W interface or reinterpret it.
    for (const [label, p, inactive] of [['linear', linear, shared], ['shared', shared, linear], ['sparse-edge', split, shared]]) {
      for (const size of [292, 316]) for (const shift of [0, 1, 2, 3]) {
        for (const [which, how, hrExpected] of [
          [0x1e, 1, 0], [0x1e04, 2, 0],
          [0, 1, 0x80070002], [0x1e, 0, 0x80070057],
          [0x1e, 4, 0x80070057], [0x00010002, 3, 0x80070002],
        ]) {
          const before = Buffer.from(Array.from({ length: 364 }, (_, i) => (0x53 + i * 17 + queries * 29) & 255));
          const offset = 24 + shift; before.writeUInt32LE(size, offset); put(p, before);
          const inactiveBefore = bytes(inactive, 364);
          assert.equal(com(keyboard, 14, p + offset, which, how), hrExpected, label + ' HRESULT');
          const expected = Buffer.from(before);
          if (!hrExpected) {
            const descriptor = Buffer.alloc(size);
            descriptor.writeUInt32LE(size);
            Buffer.from('208272553cd3cf11bfc7444553540000', 'hex').copy(descriptor, 4);
            descriptor.writeUInt32LE(0x1e, 20); descriptor.writeUInt32LE(0x1e04, 24);
            descriptor.write('Key 0x1E', 32, 'ascii');
            descriptor.copy(expected, offset);
          }
          assert.deepEqual(bytes(p, 364), expected, label + ' complete descriptor and full guards');
          assert.deepEqual(bytes(inactive, 364), inactiveBefore, 'inactive allocation');
          assert.deepEqual(bytes(unrelated, 73), decoy, 'unrelated shared allocation');
          assert.deepEqual(bytes(guid, 48), identifier, 'GUID input');
          assert.deepEqual(bytes(fmt, 56), format, 'format input');
          assert.deepEqual(bytes(objects, 4128), objectData, 'object array input');
          assert.deepEqual(bytes(out, 32), output, 'factory output');
          queries++;
        }
      }
      for (const size of [0, 291, 293, 315, 317, 552, 576, 0xffffffff]) {
        const before = Buffer.alloc(364, 0x93); before.writeUInt32LE(size, 24); put(p, before);
        assert.equal(com(keyboard, 14, p + 24, 0x1e, 1), 0x80070057);
        assert.deepEqual(bytes(p, 364), before, 'invalid size leaves full output unchanged'); queries++;
      }
      assert.equal(com(keyboard, 14, 0, 0x1e, 1), 0x80004003); queries++;
    }
    for (const p of sharedAllocations) assert.equal(api('HeapValidate', heap, 0, p), 1);
    assert.equal(queries, 171);
  } finally {
    try {
      const errors = [], clean = f => { try { f(); } catch (error) { errors.push(String(error.stack || error)); } };
      if (sparse) clean(() => assert.equal(api('VirtualFree', sparse, 0, 0x8000), 1));
      if (keyboard) clean(() => assert.equal(com(keyboard, 2), 0, 'keyboard Release'));
      if (root) clean(() => assert.equal(com(root, 2), 0, 'root Release'));
      for (const p of sharedAllocations.reverse()) clean(() => assert.equal(api('HeapFree', heap, 0, p), 1));
      if (heap) clean(() => assert.equal(api('HeapDestroy', heap), 1));
      if (dinput) clean(() => assert.equal(call(rd(iat('FreeLibrary')), [dinput]), 1));
      if (kernel) clean(() => assert.equal(call(rd(iat('FreeLibrary')), [kernel]), 1));
      for (const p of allocations.reverse()) clean(() => e.guest_free(p));
      assert.deepEqual(errors, [], 'all cleanup operations succeeded');
      assert.equal(e.guest_span_cursor_bytes(), 0, 'final spans closed');
      console.log('cleanup PASS keyboard/root/heap/DLL/guest allocations');
    } finally { if (hostCtx.stopAudio) hostCtx.stopAudio(); }
  }
  console.log(JSON.stringify({ passed: true, calls, queries, fullGuards: true,
    stdcall: true, nonvolatiles: true, resourcesClosed: true, acquired: false, input: false,
    moduleSHA256: crypto.createHash('sha256').update(wasm).digest('hex') }));
}
main().catch(error => { console.error(error.stack || error); process.exitCode = 1; });
