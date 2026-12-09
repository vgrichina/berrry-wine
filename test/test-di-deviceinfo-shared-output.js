#!/usr/bin/env node
'use strict';
// One authored, unacquired guest keyboard; no real user input or acquisition.
const { checkLoadPeEntry } = require('../lib/process-boot');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { bootRenderHarness } = require('./render-helper');
const { makeFixture, iat } = require('../tools/kernel32-native-fixture');
async function main() {
  const wasm = fs.readFileSync(process.argv[2] || path.join(__dirname, '../build/wine-assembly.wasm'));
  console.log('module SHA256=' + crypto.createHash('sha256').update(wasm).digest('hex'));
  const { exports: e, memory, hostCtx } = await bootRenderHarness({ fonts: 'none', prebuiltModule: new WebAssembly.Module(wasm) });
  const allocations = [], sharedAllocations = [], entries = {};
  let kernel = 0, dinput = 0, heap = 0, root = 0, device = 0, calls = 0, queries = 0, call, api, com;
  const put = (p, b) => b.forEach((v, i) => e.guest_write8(p + i, v));
  const bytes = (p, n) => Buffer.from(Array.from({ length: n }, (_, i) => e.guest_read8(p + i)));
  const rd = p => e.guest_read32(p) >>> 0;
  const alloc = n => { const p = e.guest_alloc(n) >>> 0; assert(p); allocations.push(p); return p; };
  const str = s => { const b = Buffer.from(s + '\0'); const p = alloc(b.length); put(p, b); return p; };
  try {
    const pe = makeFixture(); new Uint8Array(memory.buffer).set(pe, e.get_staging());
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
      if (!entries[name]) { entries[name] = call(rd(iat('GetProcAddress')), [kernel, str(name)]); assert(entries[name], name); }
      return call(entries[name], args);
    };
    const create = call(rd(iat('GetProcAddress')), [dinput, str('DirectInputCreateA')]); assert(create);
    const out = alloc(16), guid = alloc(48), guidBytes = Buffer.alloc(48, 0x97);
    // GUID_SysKeyboard: 6F1D2B61-D5A0-11CF-BFC7-444553540000, SDK identity.
    const keyboard = Buffer.from('612b1d6fa0d5cf11bfc7444553540000', 'hex');
    keyboard.copy(guidBytes, 16); put(guid, guidBytes);
    assert.equal(call(create, [0x400000, 0x700, out, 0]), 0); root = rd(out); assert(root);
    assert.equal(com(root, 3, guid + 16, out, 0), 0); device = rd(out); assert(device);
    heap = api('HeapCreate', 0x04000000, 4096, 0); assert(heap);
    const sharedAlloc = n => {
      const p = api('HeapAlloc', heap, 8, n); assert(p); sharedAllocations.push(p);
      assert(p >= 0x80000000 && p < 0x81000000, 'actual allocated HEAP_SHARED');
      assert.equal(api('HeapSize', heap, 0, p), n); assert.equal(api('HeapValidate', heap, 0, p), 1); return p;
    };
    const linear = alloc(644), shared = sharedAlloc(644), unrelated = sharedAlloc(73);
    assert(linear < 0x80000000);
    const decoy = Buffer.from(Array.from({ length: 73 }, (_, i) => (0xe3 + 7 * i) & 255)); put(unrelated, decoy);
    const outputs = [];
    for (const [label, p, inactive] of [['linear', linear, shared], ['shared', shared, linear]]) {
      const before = Buffer.from(Array.from({ length: 644 }, (_, i) => (0x53 + 17 * i + 29 * queries) & 255));
      before.writeUInt32LE(580, 32); put(p, before); const inactiveBefore = bytes(inactive, 644);
      const hr = com(device, 15, p + 32), after = bytes(p, 644), info = after.subarray(32, 612);
      console.log(JSON.stringify({ label, hresult: hr, size: info.readUInt32LE(), instance: info.subarray(4,20).toString('hex'), changed: !after.equals(before) }));
      assert.equal(hr, 0, label + ' GetDeviceInfo DI_OK');
      assert.deepEqual(after.subarray(0, 32), before.subarray(0, 32), 'full prefix guard');
      assert.deepEqual(after.subarray(612), before.subarray(612), 'full suffix guard');
      assert.equal(info.readUInt32LE(), 580, 'explicit DIDEVICEINSTANCEA size');
      assert.deepEqual(info.subarray(4, 20), keyboard, 'independent documented keyboard instance GUID');
      // Names must terminate within their two MAX_PATH arrays. No spelling oracle.
      for (const offset of [40, 300]) assert(info.subarray(offset, offset + 260).includes(0), 'bounded ANSI name');
      assert.deepEqual(bytes(inactive, 644), inactiveBefore, 'full inactive allocation');
      assert.deepEqual(bytes(unrelated, 73), decoy, 'full unrelated allocation');
      assert.deepEqual(bytes(guid, 48), guidBytes, 'full guarded GUID input');
      outputs.push(Buffer.from(info)); queries++;
    }
    assert.deepEqual(outputs[0], outputs[1], 'bounded text and opaque fields agree; no product/type/usage oracle');
    for (const p of sharedAllocations) assert.equal(api('HeapValidate', heap, 0, p), 1);
  } finally {
    try {
      const errors = [], clean = f => { try { f(); } catch (error) { errors.push(String(error.stack || error)); } };
      if (device) clean(() => assert.equal(com(device, 2), 0, 'device Release'));
      if (root) clean(() => assert.equal(com(root, 2), 0, 'root Release'));
      for (const p of sharedAllocations.reverse()) clean(() => assert.equal(api('HeapFree', heap, 0, p), 1));
      if (heap) clean(() => assert.equal(api('HeapDestroy', heap), 1));
      for (const dll of [dinput, kernel]) if (dll) clean(() => assert.equal(call(rd(iat('FreeLibrary')), [dll]), 1));
      for (const p of allocations.reverse()) clean(() => e.guest_free(p));
      console.log(JSON.stringify({ cleanupErrors: errors })); assert.deepEqual(errors, [], 'all cleanup operations succeeded');
      assert.equal(e.guest_span_cursor_bytes(), 0); assert.equal(e.guest_span_overflow_count(), 0);
      console.log('cleanup PASS COM/heap/DLL/guest allocations');
    } finally { hostCtx.stopAudio(); }
  }
  console.log(JSON.stringify({ passed: true, calls, queries, fullGuards: true, stdcall: true, nonvolatiles: true }));
}
main().catch(error => { console.error(error.stack || error); process.exitCode = 1; });
