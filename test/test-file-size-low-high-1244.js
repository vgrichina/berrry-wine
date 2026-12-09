#!/usr/bin/env node
'use strict';
// Guest save/resource compatibility: public compiled-x86 KERNEL32 IAT calls.
// One tiny VFS file; no host filesystem mount or large-file allocation.
const { checkLoadPeEntry } = require('../lib/process-boot');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { MiniPe } = require('./helpers/mini-pe');
const { VirtualFS } = require('../lib/filesystem');
const { createHostImports } = require('../lib/host-imports');
const sha = bytes => crypto.createHash('sha256').update(bytes).digest('hex');

(async () => {
  const wasm = fs.readFileSync(process.argv[2] || path.join(__dirname, '../build/wine-assembly.wasm'));
  const pe = new MiniPe({ imports: { 'KERNEL32.dll': [
    'CreateFileA', 'WriteFile', 'SetFilePointer', 'GetFileSize', 'CloseHandle', 'DeleteFileA',
    'HeapCreate', 'HeapAlloc', 'HeapSize', 'HeapValidate', 'HeapFree', 'HeapDestroy',
  ] } });
  const filename = 'c:\\file-size-low-high-1244-owned.sav';
  const payload = [0x81, 0, 0x37, 0xfe, 0x52, 0xa9, 0x16, 0x93, 0, 0xe7, 0x4a, 0x21, 0xbc];
  pe.data('filename', filename); pe.data('payload', Buffer.from(payload));
  pe.data('linear', 24); pe.data('count', 24); pe.data('result', 8);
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
  const allocations = [];
  const alloc = n => { const p = e.guest_alloc(n) >>> 0; assert(p); allocations.push(p); return p; };
  let calls = 0, handle = 0, heap = 0, shared = 0, created = false;
  const stack = alloc(8192) + 4096, code = alloc(256), result = pe.addr('result');
  function api(name, args) {
    const instructions = [], word = n => instructions.push(n & 255, n >>> 8 & 255, n >>> 16 & 255, n >>> 24 & 255);
    for (const arg of args.slice().reverse()) { instructions.push(0x68); word(arg); }
    instructions.push(0xff, 0x15); word(pe.iat.get(name));
    instructions.push(0xa3); word(result);
    instructions.push(0x89, 0x25); word(result + 4); instructions.push(0xc3);
    put(code, instructions); e.invalidate_code_range(code, instructions.length);
    const guards = { ebx: 0x13572468, ebp: 0x24681357, esi: 0x35792468, edi: 0x46813579 };
    for (const [r, v] of Object.entries(guards)) e['set_' + r](v);
    e.set_esp(stack); e.call_func(code, 0, 0, 0, 0);
    for (let n = 0; n < 100 && e.get_eip(); n++) e.run(1000);
    assert.equal(e.get_eip(), 0, name + ' bounded guest return');
    assert.equal(e.get_yield_reason(), 0, name + ' synchronous return');
    assert.equal(read(result + 4), stack - 20, name + ' stdcall argument cleanup');
    assert.equal(e.get_esp() >>> 0, stack - 16, name + ' return cleanup');
    for (const [r, v] of Object.entries(guards)) assert.equal(e['get_' + r]() >>> 0, v, name + ' preserves ' + r);
    assert.equal(e.guest_span_cursor_bytes(), 0, name + ' releases spans');
    calls++; return read(result);
  }
  try {
    handle = api('CreateFileA', [pe.addr('filename'), 0xc0000000, 0, 0, 1, 0x80, 0]);
    assert(handle && handle !== 0xffffffff); created = true;
    const countBefore = Array.from({ length: 24 }, (_, i) => (0xa3 + i * 19) & 255);
    put(pe.addr('count'), countBefore);
    assert.equal(api('WriteFile', [handle, pe.addr('payload'), 13, pe.addr('count') + 8, 0]), 1);
    assert.deepEqual(bytes(pe.addr('count'), 24), [...countBefore.slice(0, 8), 13, 0, 0, 0, ...countBefore.slice(12)],
      'literal known file size established with all count guards');
    assert.deepEqual(bytes(pe.addr('payload'), 13), payload, 'source unchanged');
    assert.equal(api('SetFilePointer', [handle, 5, 0, 0]), 5);
    heap = api('HeapCreate', [0x04000000, 4096, 0]); assert(heap);
    shared = api('HeapAlloc', [heap, 8, 24]); assert(shared);
    assert(shared >= 0x80000000 && shared < 0x81000000, 'allocated HEAP_SHARED authority');
    assert.equal(api('HeapSize', [heap, 0, shared]), 24);
    assert.equal(api('HeapValidate', [heap, 0, shared]), 1);
    assert(pe.addr('linear') < 0x80000000, 'linear control');
    for (const [kind, base] of [['linear', pe.addr('linear')], ['shared', shared]]) {
      const before = Array.from({ length: 24 }, (_, i) => (0x53 + i * 17) & 255);
      put(base, before);
      const inactive = kind === 'linear' ? shared : pe.addr('linear');
      const inactiveBefore = bytes(inactive, 24);
      assert.equal(api('SetFilePointer', [handle, 0, 0, 1]), 5, kind + ' initial position');
      assert.equal(api('GetFileSize', [handle, base + 8]), 13, kind + ' independent low DWORD');
      assert.deepEqual(bytes(base, 24), [...before.slice(0, 8), 0, 0, 0, 0, ...before.slice(12)],
        kind + ' exact four-byte high DWORD zero and all surrounding guards');
      assert.deepEqual(bytes(inactive, 24), inactiveBefore, kind + ' preserves inactive output');
      assert.equal(api('SetFilePointer', [handle, 0, 0, 1]), 5, kind + ' preserves position');
    }
    const linearBeforeNull = bytes(pe.addr('linear'), 24), sharedBeforeNull = bytes(shared, 24);
    assert.equal(api('GetFileSize', [handle, 0]), 13, 'NULL optional high still returns low13');
    assert.deepEqual(bytes(pe.addr('linear'), 24), linearBeforeNull, 'NULL preserves linear output');
    assert.deepEqual(bytes(shared, 24), sharedBeforeNull, 'NULL preserves shared output');
    assert.equal(api('SetFilePointer', [handle, 0, 0, 1]), 5, 'NULL preserves position');
    assert.deepEqual(bytes(pe.addr('payload'), 13), payload, 'queries preserve authored payload');
  } finally {
    try { if (handle && handle !== 0xffffffff) { assert.equal(api('CloseHandle', [handle]), 1); assert.equal(vfs.getOpenFile(handle), null); } }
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
  console.log('PASS public GetFileSize ' + JSON.stringify({ moduleSHA256: sha(wasm), fixtureSHA256: sha(image),
    calls, fileSize: 13, position: 5, outputs: ['linear', 'allocated HEAP_SHARED'], exactOutputBytes: 4, optionalNull: true,
    guards: true, stdcall: true, nonvolatiles: true, cleanup: 'PASS' }));
})().catch(error => { console.error(error); process.exitCode = 1; });
