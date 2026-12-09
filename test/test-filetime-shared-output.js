#!/usr/bin/env node
'use strict';
// Windows 98 game save/resource API compatibility; all guest input is emulated.
// Public compiled x86, one tiny VFS file, one shared FILETIME output at a time.
const { checkLoadPeEntry } = require('../lib/process-boot');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { bootRenderHarness } = require('./render-helper');
const { makeFixture, iat } = require('../tools/kernel32-native-fixture');

async function main() {
  const wasm = fs.readFileSync(process.argv[2] || path.join(__dirname, '../build/wine-assembly.wasm'));
  const { exports: e, memory, hostCtx } = await bootRenderHarness({
    fonts: 'none', prebuiltModule: new WebAssembly.Module(wasm),
  });
  const allocations = [], sharedAllocations = [], entries = {};
  let dll = 0, heap = 0, handle = 0, created = false, calls = 0, queries = 0, api, call;
  const filename = 'c:\\filetime-shared-owned.sav';
  const vfs = hostCtx.vfs;
  const put = (p, b) => b.forEach((v, i) => e.guest_write8(p + i, v));
  const bytes = (p, n) => Buffer.from(Array.from({ length: n }, (_, i) => e.guest_read8(p + i)));
  const alloc = n => { const p = e.guest_alloc(n) >>> 0; assert(p); allocations.push(p); return p; };
  const str = s => { const b = Buffer.from(s + '\0'); const p = alloc(b.length); put(p, b); return p; };
  try {
    const pe = makeFixture();
    new Uint8Array(memory.buffer).set(pe, e.get_staging());
    assert(checkLoadPeEntry(e.load_pe(pe.length)), 'authored PE process'); e.set_api_log(0);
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
    dll = call(e.guest_read32(iat('LoadLibraryA')), [str('kernel32.dll')]); assert(dll);
    api = (name, ...args) => {
      if (!entries[name]) {
        entries[name] = call(e.guest_read32(iat('GetProcAddress')),
          [dll, str(name)]);
        assert(entries[name], name + ' public export');
      }
      return call(entries[name], args);
    };
    heap = api('HeapCreate', 0x04000000, 4096, 0); assert(heap);
    const sharedAlloc = n => {
      const p = api('HeapAlloc', heap, 8, n); assert(p); sharedAllocations.push(p);
      assert(p >= 0x80000000 && p < 0x81000000, 'actual allocated HEAP_SHARED address');
      assert.equal(api('HeapSize', heap, 0, p), n);
      assert.equal(api('HeapValidate', heap, 0, p), 1); return p;
    };
    const linear = [alloc(40), alloc(40), alloc(40)];
    const shared = sharedAlloc(40), unrelated = sharedAlloc(73), count = alloc(4);
    assert(linear.every(p => p < 0x80000000), 'process-linear controls');
    assert.notEqual(shared, unrelated);
    const decoy = Buffer.from(Array.from({ length: 73 }, (_, i) => (0xe3 + i * 7) & 255));
    put(unrelated, decoy);
    // Three independently authored little-endian FILETIMEs, not a control-derived oracle.
    const times = Buffer.from('44332211e053bf0188776655e153bf01ccbbaa99e253bf01', 'hex');
    const timesInput = alloc(24); put(timesInput, times);
    const payload = Buffer.from('810037fe52a9169300e74a21bc', 'hex');
    const payloadInput = alloc(payload.length); put(payloadInput, payload);
    const name = str(filename);
    assert.equal(vfs.files.has(filename), false, 'owned file initially absent');
    handle = api('CreateFileA', name, 0xc0000000, 0, 0, 1, 0x80, 0);
    assert(handle && handle !== 0xffffffff); created = true;
    assert.equal(api('WriteFile', handle, payloadInput, payload.length, count, 0), 1);
    assert.equal(e.guest_read32(count), payload.length);
    assert.equal(api('SetFileTime', handle, timesInput, timesInput + 8, timesInput + 16), 1);
    assert.equal(api('SetFilePointer', handle, 5, 0, 0), 5);
    const all = [...linear, shared];
    for (const placement of [-1, 0, 1, 2]) {
      const expected = all.map((p, index) => {
        const b = Buffer.from(Array.from({ length: 40 }, (_, i) => (0x53 + index * 31 + i * 17 + queries * 29) & 255));
        put(p, b); return b;
      });
      const destinations = linear.map((p, index) => (index === placement ? shared : p) + 16);
      destinations.forEach((p, index) => times.copy(expected[all.indexOf(p - 16)], 16, index * 8, index * 8 + 8));
      assert.equal(api('GetFileTime', handle, ...destinations), 1, 'GetFileTime BOOL');
      all.forEach((p, index) => assert.deepEqual(bytes(p, 40), expected[index],
        'whole allocation: exact eight output bytes, guards and inactive buffers'));
      assert.deepEqual(bytes(unrelated, 73), decoy, 'whole unrelated shared allocation');
      assert.deepEqual(bytes(timesInput, 24), times, 'authored input timestamps unchanged');
      assert.deepEqual(bytes(payloadInput, payload.length), payload, 'authored input payload unchanged');
      assert.deepEqual(Buffer.from(vfs.files.get(filename).data), payload, 'literal file bytes preserved');
      assert.equal(api('SetFilePointer', handle, 0, 0, 1), 5, 'query preserves handle cursor');
      queries++;
      console.log(JSON.stringify({ placement: placement < 0 ? 'all linear' : ['creation shared', 'access shared', 'write shared'][placement],
        outputHex: destinations.map(p => bytes(p, 8).toString('hex')), fullAllocations: true, cursor: 5 }));
    }
    for (const p of sharedAllocations) assert.equal(api('HeapValidate', heap, 0, p), 1);
    assert.equal(queries, 4);
  } finally {
    try {
      const errors = [], clean = f => { try { f(); } catch (error) { errors.push(error); } };
      if (handle && handle !== 0xffffffff) clean(() => {
        assert.equal(api('CloseHandle', handle), 1);
        assert.equal(vfs.getOpenFile(handle), null, 'owned handle retired');
      });
      if (created) clean(() => {
        assert.equal(api('DeleteFileA', str(filename)), 1);
        assert.equal(vfs.files.has(filename), false, 'owned file and its timestamp metadata removed');
      });
      for (const p of sharedAllocations.reverse()) clean(() => assert.equal(api('HeapFree', heap, 0, p), 1));
      if (heap) clean(() => assert.equal(api('HeapDestroy', heap), 1));
      if (dll) clean(() => assert.equal(call(e.guest_read32(iat('FreeLibrary')), [dll]), 1));
      for (const p of allocations.reverse()) clean(() => e.guest_free(p));
      assert.deepEqual(errors, [], 'all cleanup operations succeeded');
      assert.equal(e.guest_span_cursor_bytes(), 0, 'final spans closed');
      console.log('cleanup PASS file/timestamps/handle/shared allocations/heap/DLL/guest allocations');
    } finally { vfs.closeAllDiskHandles(); if (hostCtx.stopAudio) hostCtx.stopAudio(); }
  }
  console.log(JSON.stringify({ passed: true, calls, queries, fullGuards: true,
    stdcall: true, nonvolatiles: true, resourcesClosed: true,
    moduleSHA256: crypto.createHash('sha256').update(wasm).digest('hex') }));
}
main().catch(error => { console.error(error.stack || error); process.exitCode = 1; });
