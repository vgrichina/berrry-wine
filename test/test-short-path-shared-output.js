#!/usr/bin/env node
'use strict';
// Windows 98 game save/resource API compatibility; guest input is emulated.
// Independent already-8.3 contract, not an alias-generation algorithm:
// https://learn.microsoft.com/en-us/windows/win32/api/fileapi/nf-fileapi-getshortpathnamew
// C:\\SAVE\\ONE.DAT copies unchanged, count 15 excludes NUL, capacity 16 TCHARs.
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
  let dll = 0, heap = 0, handle = 0, created = false, directory = false, calls = 0, queries = 0, api, call, savedLastError;
  const put = (p, b) => b.forEach((v, i) => e.guest_write8(p + i, v));
  const bytes = (p, n) => Buffer.from(Array.from({ length: n }, (_, i) => e.guest_read8(p + i)));
  const alloc = n => { const p = e.guest_alloc(n) >>> 0; assert(p); allocations.push(p); return p; };
  const str = (s, enc = 'latin1') => { const b = Buffer.from(s + '\0', enc); const p = alloc(b.length); put(p, b); return p; };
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
    savedLastError = call(e.guest_read32(iat('GetLastError')), []);
    dll = call(e.guest_read32(iat('LoadLibraryA')), [str('kernel32.dll')]); assert(dll);
    api = (name, ...args) => {
      if (!entries[name]) {
        entries[name] = call(e.guest_read32(iat('GetProcAddress')), [dll, str(name)]);
        assert(entries[name], name + ' public export');
      }
      return call(entries[name], args);
    };
    const filename = 'C:\\SAVE\\ONE.DAT';
    const dirname = str('C:\\SAVE'), pathA = str(filename), pathW = str(filename, 'utf16le');
    assert.equal(hostCtx.vfs.getFileAttributes('c:\\save') >>> 0, 0xffffffff, 'fresh authored directory');
    assert.equal(api('CreateDirectoryA', dirname, 0), 1); directory = true;
    handle = api('CreateFileA', pathA, 0xc0000000, 0, 0, 1, 0x80, 0);
    assert(handle && handle !== 0xffffffff, 'authored existing file'); created = true;
    assert.equal(api('CloseHandle', handle), 1); handle = 0;
    assert.equal(api('GetFileAttributesA', pathA), 0x80, 'existing normal VFS file');
    const fileEntry = hostCtx.vfs.files.get('c:\\save\\one.dat');
    assert(fileEntry); assert.equal(fileEntry.data.length, 0);
    heap = api('HeapCreate', 0x04000000, 4096, 0); assert(heap);
    const sharedAlloc = n => {
      const p = api('HeapAlloc', heap, 8, n); assert(p); sharedAllocations.push(p);
      assert(p >= 0x80000000 && p < 0x81000000, 'actual allocated HEAP_SHARED address');
      assert.equal(api('HeapSize', heap, 0, p), n);
      assert.equal(api('HeapValidate', heap, 0, p), 1); return p;
    };
    const outputs = [['linear', alloc(80)], ['shared', sharedAlloc(80)]];
    assert(outputs[0][1] < 0x80000000, 'process-linear control');
    assert.notEqual(outputs[0][1], outputs[1][1]);
    const unrelated = sharedAlloc(73);
    const decoy = Buffer.from(Array.from({ length: 73 }, (_, i) => (0xe3 + i * 7) & 255));
    put(unrelated, decoy);
    const inputA = bytes(pathA, 16), inputW = bytes(pathW, 32);
    // Each call is checked against the documented literal, independently of
    // both the production implementation and the other output's result.
    for (const [label, active] of outputs) {
      for (const [suffix, enc, input] of [['A', 'latin1', pathA], ['W', 'utf16le', pathW]]) {
        const expected = outputs.map(([_, p], index) => {
          const b = Buffer.from(Array.from({ length: 80 }, (_, i) => (0x53 + i * 17 + index * 29 + queries * 11) & 255));
          put(p, b); return b;
        });
        Buffer.from('C:\\SAVE\\ONE.DAT\0', enc).copy(expected[outputs.findIndex(([, p]) => p === active)], 16);
        assert.equal(api('GetShortPathName' + suffix, input, active + 16, 16), 15,
          suffix + '/' + label + ' success count excludes NUL');
        outputs.forEach(([, p], i) => assert.deepEqual(bytes(p, 80), expected[i],
          suffix + '/' + label + ' full active/inactive allocation guards'));
        assert.deepEqual(bytes(unrelated, 73), decoy, 'complete unrelated shared allocation unchanged');
        assert.deepEqual(bytes(pathA, 16), inputA, 'ANSI input unchanged');
        assert.deepEqual(bytes(pathW, 32), inputW, 'UTF-16 input unchanged');
        assert.equal(hostCtx.vfs.files.get('c:\\save\\one.dat'), fileEntry, 'same VFS file');
        assert.equal(fileEntry.data.length, 0, 'file data unchanged');
        queries++;
        console.log(JSON.stringify({ label, suffix, literal: filename, count: 15, capacity: 16,
          outputBytes: suffix === 'A' ? 16 : 32, fullAllocationBytes: 80, inactiveGuard: true }));
      }
    }
    for (const p of sharedAllocations) assert.equal(api('HeapValidate', heap, 0, p), 1);
    assert.equal(queries, 4);
  } finally {
    try {
      const errors = [], clean = f => { try { f(); } catch (error) { errors.push(error); } };
      if (handle && handle !== 0xffffffff) clean(() => assert.equal(api('CloseHandle', handle), 1));
      if (created) clean(() => {
        assert.equal(api('DeleteFileA', str('C:\\SAVE\\ONE.DAT')), 1);
        assert.equal(hostCtx.vfs.files.has('c:\\save\\one.dat'), false, 'authored file retired');
      });
      if (directory) clean(() => {
        assert.equal(api('RemoveDirectoryA', str('C:\\SAVE')), 1);
        assert.equal(hostCtx.vfs.dirs.has('c:\\save'), false, 'authored directory retired');
      });
      for (const p of sharedAllocations.reverse()) clean(() => assert.equal(api('HeapFree', heap, 0, p), 1));
      if (heap) clean(() => assert.equal(api('HeapDestroy', heap), 1));
      if (dll) clean(() => assert.equal(call(e.guest_read32(iat('FreeLibrary')), [dll]), 1));
      if (savedLastError !== undefined) clean(() => {
        call(e.guest_read32(iat('SetLastError')), [savedLastError]);
        assert.equal(call(e.guest_read32(iat('GetLastError')), []), savedLastError, 'restore caller last error');
      });
      for (const p of allocations.reverse()) clean(() => e.guest_free(p));
      assert.deepEqual(errors, [], 'all cleanup operations succeeded');
      assert.equal(e.guest_span_cursor_bytes(), 0, 'final spans closed');
      assert.equal(e.guest_span_overflow_count(), 0, 'final span overflow zero');
      console.log('cleanup PASS file/directory/shared allocations/heap/DLL/guest allocations/last error');
    } finally { if (hostCtx.stopAudio) hostCtx.stopAudio(); }
  }
  console.log(JSON.stringify({ passed: true, calls, queries, fullGuards: true,
    stdcall: true, nonvolatiles: true, resourcesClosed: true,
    moduleSHA256: crypto.createHash('sha256').update(wasm).digest('hex') }));
}
main().catch(error => { console.error(error.stack || error); process.exitCode = 1; });

