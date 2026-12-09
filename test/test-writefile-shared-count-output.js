#!/usr/bin/env node
'use strict';
// Win98 emulator compatibility: one authored save payload, public compiled-x86
// WriteFile, and genuine HeapCreate/HeapAlloc HEAP_SHARED count storage.
const { checkLoadPeEntry } = require('../lib/process-boot');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { MiniPe } = require('./helpers/mini-pe');
const { VirtualFS } = require('../lib/filesystem');
const { createHostImports } = require('../lib/host-imports');
const sha = b => crypto.createHash('sha256').update(b).digest('hex');
const filename = 'c:\\writefile-shared-count-20261204-owned.sav';
const payload = [0x93, 0x00, 0xe7, 0x4a];

(async () => {
  const wasm = fs.readFileSync(process.argv[2] || path.join(__dirname, '../build/wine-assembly.wasm'));
  const pe = new MiniPe({ imports: { 'KERNEL32.dll': [
    'HeapCreate', 'HeapAlloc', 'HeapSize', 'HeapValidate', 'HeapFree', 'HeapDestroy',
    'CreateFileA', 'WriteFile', 'ReadFile', 'SetFilePointer', 'GetFileSize', 'CloseHandle', 'DeleteFileA',
  ] } });
  pe.data('filename', filename);
  for (const [name, size] of [['source', 64], ['buffer', 64], ['linear', 64], ['aux', 64], ['decoy', 73], ['result', 8]]) pe.data(name, size);
  pe.label('entry'); pe.ret();
  const image = pe.build('entry');
  const memory = new WebAssembly.Memory({ initial: 8192, maximum: 8192, shared: true });
  const vfs = new VirtualFS(), ctx = { vfs, getMemory: () => memory.buffer };
  const imports = createHostImports(ctx); imports.host.memory = memory;
  const { instance: { exports: e } } = await WebAssembly.instantiate(wasm, imports);
  ctx.exports = e;
  new Uint8Array(memory.buffer, e.get_staging(), image.length).set(image);
  assert(checkLoadPeEntry(e.load_pe(image.length)));
  const read = p => e.guest_read32(p) >>> 0;
  const bytes = (p, n) => Array.from({ length: n }, (_, i) => e.guest_read8(p + i));
  const put = (p, values) => values.forEach((v, i) => e.guest_write8(p + i, v));
  const seed = (p, n) => { const a = Array.from({ length: n }, (_, i) => (0x53 + i * 17) & 255); put(p, a); return a; };
  const allocations = [];
  const alloc = n => { const p = e.guest_alloc(n) >>> 0; assert(p); allocations.push(p); return p; };
  const stackBase = alloc(8192), stack = stackBase + 4096, code = alloc(256), result = pe.addr('result');
  let calls = 0, handle = 0, heap = 0, shared = 0, created = false;
  function api(name, args) {
    const instructions = [], word = n => instructions.push(n & 255, n >>> 8 & 255, n >>> 16 & 255, n >>> 24 & 255);
    for (const arg of args.slice().reverse()) { instructions.push(0x68); word(arg); }
    instructions.push(0xff, 0x15); word(pe.iat.get(name));
    instructions.push(0xa3); word(result);
    instructions.push(0x89, 0x25); word(result + 4); instructions.push(0xc3);
    const codeBefore = seed(code, 256); put(code, instructions);
    e.invalidate_code_range(code, 256);
    const stackBefore = seed(stackBase, 8192);
    const guards = { ebx: 0x13572468, ebp: 0x24681357, esi: 0x35792468, edi: 0x46813579 };
    for (const [r, v] of Object.entries(guards)) e['set_' + r](v);
    e.set_esp(stack); e.call_func(code, 0, 0, 0, 0);
    for (let n = 0; n < 100 && e.get_eip(); n++) e.run(1000);
    assert.equal(e.get_eip(), 0, name + ' bounded guest return');
    assert.equal(e.get_yield_reason(), 0, name + ' synchronous return');
    assert.equal(read(result + 4), stack - 20, name + ' stdcall cleanup');
    assert.equal(e.get_esp() >>> 0, stack - 16, name + ' return cleanup');
    for (const [r, v] of Object.entries(guards)) assert.equal(e['get_' + r]() >>> 0, v, name + ' preserves ' + r);
    // call_func pushes five DWORDs; the IAT call adds args and its return.
    const low = 4096 - 24 - args.length * 4;
    assert.deepEqual(bytes(stackBase, low), stackBefore.slice(0, low), name + ' entire lower stack guard');
    assert.deepEqual(bytes(stackBase + 4096, 4096), stackBefore.slice(4096), name + ' entire upper stack guard');
    assert.deepEqual(bytes(code, 256), [...instructions, ...codeBefore.slice(instructions.length)], name + ' full code allocation');
    assert.equal(e.guest_span_cursor_bytes(), 0, name + ' releases spans');
    calls++; return read(result);
  }
  const patchDWORD = (before, offset, value) => before.map((b, i) => i >= offset && i < offset + 4 ? value >>> ((i - offset) * 8) & 255 : b);
  try {
    heap = api('HeapCreate', [0x04000000, 4096, 0]); assert(heap);
    shared = api('HeapAlloc', [heap, 8, 64]); assert(shared);
    assert(shared >= 0x80000000 && shared < 0x81000000, 'actual HEAP_SHARED authority');
    assert.equal(api('HeapSize', [heap, 0, shared]), 64);
    assert.equal(api('HeapValidate', [heap, 0, shared]), 1);
    assert(pe.addr('linear') < 0x80000000, 'linear control');
    for (const [kind, active, inactive] of [['linear', pe.addr('linear'), shared], ['shared', shared, pe.addr('linear')]]) {
      handle = api('CreateFileA', [pe.addr('filename'), 0xc0000000, 0, 0, 1, 0x80, 0]);
      assert(handle && handle !== 0xffffffff); created = true;
      assert.equal(api('SetFilePointer', [handle, 0, 0, 1]), 0);
      assert.equal(api('GetFileSize', [handle, 0]), 0);
      const before = seed(active, 64), other = seed(inactive, 64), decoy = seed(pe.addr('decoy'), 73);
      const source = pe.addr('source'); seed(source, 64); put(source + 16, payload);
      const sourceBefore = bytes(source, 64), nameBefore = bytes(pe.addr('filename'), filename.length + 1);
      assert.equal(api('WriteFile', [handle, source + 16, 4, active + 16, 0]), 1, kind + ' BOOL');
      assert.deepEqual(bytes(active, 64), patchDWORD(before, 16, 4), kind + ' literal DWORD 4 and whole allocation guards');
      assert.deepEqual(bytes(inactive, 64), other, kind + ' inactive allocation');
      assert.deepEqual(bytes(pe.addr('decoy'), 73), decoy, kind + ' decoy allocation');
      assert.deepEqual(bytes(source, 64), sourceBefore, kind + ' whole source unchanged');
      assert.deepEqual(bytes(pe.addr('filename'), filename.length + 1), nameBefore, kind + ' filename unchanged');
      // Independent public observations: no output count feeds these oracles.
      assert.equal(api('SetFilePointer', [handle, 0, 0, 1]), 4, kind + ' cursor literal 4');
      assert.equal(api('GetFileSize', [handle, 0]), 4, kind + ' size literal 4');
      assert.equal(api('SetFilePointer', [handle, 0, 0, 0]), 0);
      const buffer = pe.addr('buffer'), bufferBefore = seed(buffer, 64), aux = pe.addr('aux'), auxBefore = seed(aux, 64);
      assert.equal(api('ReadFile', [handle, buffer + 16, 4, aux + 16, 0]), 1);
      assert.deepEqual(bytes(aux, 64), patchDWORD(auxBefore, 16, 4), kind + ' independent read count');
      assert.deepEqual(bytes(buffer, 64), [...bufferBefore.slice(0, 16), 0x93, 0x00, 0xe7, 0x4a, ...bufferBefore.slice(20)], kind + ' independent literal readback');
      assert.deepEqual(bytes(active, 64), patchDWORD(before, 16, 4), kind + ' count preserved by readback');
      assert.equal(api('CloseHandle', [handle]), 1); assert.equal(vfs.getOpenFile(handle), null); handle = 0;
      assert.equal(api('DeleteFileA', [pe.addr('filename')]), 1); assert.equal(vfs.files.has(filename), false); created = false;
      console.log('PASS ' + kind + ' literal4 WriteFile count, readback, cursor, size, full guards and ABI');
    }
  } finally {
    try { if (handle && handle !== 0xffffffff) assert.equal(api('CloseHandle', [handle]), 1); }
    finally {
      try { if (created) { assert.equal(api('DeleteFileA', [pe.addr('filename')]), 1); assert.equal(vfs.files.has(filename), false); } }
      finally {
        try { if (shared) assert.equal(api('HeapFree', [heap, 0, shared]), 1); }
        finally {
          try { if (heap) assert.equal(api('HeapDestroy', [heap]), 1); }
          finally { vfs.closeAllDiskHandles(); ctx.stopAudio?.(); for (const p of allocations.reverse()) e.guest_free(p); }
        }
      }
    }
  }
  console.log('PASS public WriteFile shared count ' + JSON.stringify({ moduleSHA256: sha(wasm), fixtureSHA256: sha(image), calls, written: 4, fileSize: 4, cursor: 4, cleanup: 'PASS' }));
})().catch(error => { console.error(error); process.exitCode = 1; });
