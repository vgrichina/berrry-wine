#!/usr/bin/env node
'use strict';
// Windows 98 emulator compatibility: one authored file, public compiled x86 IAT.
const { checkLoadPeEntry } = require('../lib/process-boot');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { MiniPe } = require('./helpers/mini-pe');
const { VirtualFS } = require('../lib/filesystem');
const { createHostImports } = require('../lib/host-imports');
const { systemOperation } = require('../lib/shared-heap');
const sha = b => crypto.createHash('sha256').update(b).digest('hex');

(async () => {
  const wasm = fs.readFileSync(process.argv[2] || path.join(__dirname, '../build/wine-assembly.wasm'));
  const pe = new MiniPe({ imports: { 'KERNEL32.dll': [
    'CreateDirectoryA', 'RemoveDirectoryA', 'CreateFileA', 'WriteFile', 'CloseHandle',
    'SetFileAttributesA', 'DeleteFileA', 'FindFirstFileA', 'FindClose',
    'HeapCreate', 'HeapAlloc', 'HeapSize', 'HeapValidate', 'HeapFree', 'HeapDestroy',
  ] } });
  const dir = 'c:\\findfirst-shared-output-owned', name = 'authored.sav';
  const filename = dir + '\\' + name;
  const payload = Buffer.from([0x81, 0, 0x37, 0xfe, 0x52, 0xa9, 0x16, 0x93, 0, 0xe7, 0x4a, 0x21, 0xbc]);
  pe.data('result', 8);
  pe.label('entry'); pe.ret();
  const image = pe.build('entry');
  console.log(JSON.stringify({ moduleSHA256: sha(wasm), fixtureSHA256: sha(image) }));
  const memory = new WebAssembly.Memory({ initial: 8192, maximum: 8192, shared: true });
  const vfs = new VirtualFS(), ctx = { vfs, getMemory: () => memory.buffer, sharedHeapOperation: systemOperation };
  const imports = createHostImports(ctx); imports.host.memory = memory;
  const { instance: { exports: e } } = await WebAssembly.instantiate(wasm, imports);
  ctx.exports = e;
  new Uint8Array(memory.buffer, e.get_staging(), image.length).set(image);
  assert(checkLoadPeEntry(e.load_pe(image.length)), 'public PE load');
  const bytes = (p, n) => Buffer.from(Array.from({ length: n }, (_, i) => e.guest_read8(p + i)));
  const put = (p, b) => b.forEach((v, i) => e.guest_write8(p + i, v));
  const read = p => e.guest_read32(p) >>> 0;
  const allocations = [], inputs = [];
  const alloc = n => { const p = e.guest_alloc(n) >>> 0; assert(p); allocations.push(p); return p; };
  const input = b => { const p = alloc(160), expected = Buffer.alloc(160, 0x95); b.copy(expected, 16); put(p, expected); inputs.push([p, expected]); return p + 16; };
  const directory = input(Buffer.from(dir + '\0')), file = input(Buffer.from(filename + '\0')), data = input(payload);
  const stackBase = alloc(4096), stack = stackBase + 2048, code = alloc(128);
  const decoy = alloc(73), decoyBytes = Buffer.alloc(73, 0x69); put(decoy, decoyBytes);
  const linear = alloc(352), result = pe.addr('result');
  let calls = 0, heap = 0, shared = 0, handle = 0, created = false, directoryCreated = false;
  function api(name, args) {
    const body = [], word = n => body.push(n & 255, n >>> 8 & 255, n >>> 16 & 255, n >>> 24 & 255);
    for (const arg of args.slice().reverse()) { body.push(0x68); word(arg); }
    body.push(0xff, 0x15); word(pe.iat.get(name));
    body.push(0xa3); word(result); body.push(0x89, 0x25); word(result + 4); body.push(0xc3);
    const codeBytes = Buffer.alloc(128, 0xcc); Buffer.from(body).copy(codeBytes); put(code, codeBytes);
    e.invalidate_code_range(code, 128);
    const stackBytes = Buffer.alloc(4096, 0x7d); put(stackBase, stackBytes);
    const saved = { ebx: 0x13572468, ebp: 0x24681357, esi: 0x35792468, edi: 0x46813579 };
    for (const [r, v] of Object.entries(saved)) e['set_' + r](v);
    e.clear_yield(); e.set_esp(stack); e.call_func(code, 0, 0, 0, 0);
    for (let n = 0; n < 64 && e.get_eip(); n++) e.run(128);
    assert.equal(e.get_eip(), 0, name + ' finite return');
    assert.equal(e.get_yield_reason(), 0, name + ' synchronous return');
    assert.equal(read(result + 4), stack - 20, name + ' stdcall');
    assert.equal(e.get_esp() >>> 0, stack - 16, name + ' return cleanup');
    for (const [r, v] of Object.entries(saved)) assert.equal(e['get_' + r]() >>> 0, v, name + ' nonvolatile ' + r);
    // call_func owns the top five words; guest pushes and CALL own the words below.
    const low = 2048 - 24 - args.length * 4;
    assert.deepEqual(bytes(stackBase, low), stackBytes.subarray(0, low), name + ' entire lower stack guard');
    assert.deepEqual(bytes(stack + 4, 2044), stackBytes.subarray(2052), name + ' entire upper stack guard');
    assert.deepEqual(bytes(code, 128), codeBytes, name + ' complete code guard');
    assert.deepEqual(bytes(decoy, 73), decoyBytes, name + ' independent allocation');
    for (const [p, b] of inputs) assert.deepEqual(bytes(p, 160), b, name + ' entire input allocation');
    assert.equal(e.guest_span_cursor_bytes(), 0, name + ' spans released');
    calls++; return read(result);
  }
  let failure;
  try {
    assert.equal(api('CreateDirectoryA', [directory, 0]), 1); directoryCreated = true;
    handle = api('CreateFileA', [file, 0xc0000000, 0, 0, 1, 0x80, 0]);
    assert(handle && handle !== 0xffffffff); created = true;
    assert.equal(api('WriteFile', [handle, data, 13, result, 0]), 1);
    assert.equal(api('CloseHandle', [handle]), 1); handle = 0;
    assert.equal(api('SetFileAttributesA', [file, 0x22]), 1, 'explicit HIDDEN | ARCHIVE');
    heap = api('HeapCreate', [0x04000000, 4096, 0]); assert(heap);
    shared = api('HeapAlloc', [heap, 8, 352]); assert(shared);
    assert(shared >= 0x80000000 && shared < 0x81000000, 'actual allocated shared authority');
    assert.equal(api('HeapSize', [heap, 0, shared]), 352);
    assert.equal(api('HeapValidate', [heap, 0, shared]), 1);
    assert(linear < 0x80000000);
    let times;
    for (const [kind, base, inactive] of [['linear', linear, shared], ['shared', shared, linear]]) {
      const before = Buffer.from(Array.from({ length: 352 }, (_, i) => (i * 17 + 0x53) & 255));
      put(base, before); const inactiveBefore = bytes(inactive, 352);
      const find = api('FindFirstFileA', [file, base + 16]);
      assert(find && find !== 0xffffffff, kind + ' valid search handle');
      assert.equal(api('FindClose', [find]), 1);
      assert.equal(vfs.findHandles.size, 0, kind + ' search closed');
      const output = bytes(base + 16, 320);
      const view = new DataView(output.buffer, output.byteOffset, output.byteLength);
      assert.equal(view.getUint32(0, true), 0x22, kind + ' literal explicit attributes');
      assert.equal(view.getUint32(28, true), 0, kind + ' literal size high');
      assert.equal(view.getUint32(32, true), 13, kind + ' literal size low');
      assert.deepEqual(output.subarray(44, 44 + name.length + 1), Buffer.from('authored.sav\0'), kind + ' exact literal filename');
      // FILETIMEs are opaque; agreement is the only time oracle.
      if (times) assert.deepEqual(output.subarray(4, 28), times, 'three opaque FILETIMEs agree');
      else times = Buffer.from(output.subarray(4, 28));
      assert.deepEqual(bytes(base, 16), before.subarray(0, 16), kind + ' entire prefix');
      assert.deepEqual(bytes(base + 336, 16), before.subarray(336), kind + ' entire suffix');
      assert.deepEqual(bytes(inactive, 352), inactiveBefore, kind + ' entire inactive output');
      console.log('PASS ' + kind + ' WIN32_FIND_DATAA320 literal name/size/attributes, opaque times, guards');
    }
  } catch (error) { failure = error; }
  finally {
    // A throwing host import may have opened a search before returning its handle.
    // This VFS is private to the fixture; close each owned search via the public API.
    try {
      for (const find of [...vfs.findHandles.keys()]) assert.equal(api('FindClose', [find]), 1);
      if (handle && handle !== 0xffffffff) assert.equal(api('CloseHandle', [handle]), 1);
      if (created) assert.equal(api('DeleteFileA', [file]), 1);
      if (directoryCreated) assert.equal(api('RemoveDirectoryA', [directory]), 1);
      if (shared) assert.equal(api('HeapFree', [heap, 0, shared]), 1);
      if (heap) assert.equal(api('HeapDestroy', [heap]), 1);
      assert.equal(vfs.findHandles.size, 0);
      assert.equal([...vfs.handles.values()].filter(record => !record.closed).length, 0, 'no live files (closed tombstones allowed)');
      assert.equal(vfs.files.has(filename), false); assert.equal(vfs.dirs.has(dir), false);
      console.log('PASS full FindClose/file/directory/heap cleanup');
    } catch (cleanupError) { if (failure) console.error('original failure:', failure); throw cleanupError; }
    finally { vfs.closeAllDiskHandles(); ctx.stopAudio?.(); for (const p of allocations.reverse()) e.guest_free(p); }
  }
  if (failure) throw failure;
  console.log(JSON.stringify({ passed: true, calls, queries: 2, outputBytes: 320, fileSize: 13,
    attributes: 0x22, exactName: name, opaqueTimesAgree: true, guards: true, stdcall: true,
    nonvolatileRegisters: true, spansReleased: true, resourcesClosed: true, moduleSHA256: sha(wasm) }));
})().catch(error => { console.error(error); process.exitCode = 1; });
