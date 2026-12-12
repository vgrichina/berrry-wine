#!/usr/bin/env node
'use strict';
// Emulator game temporary-file compatibility, via public compiled-x86 IAT calls.
// Fixed nonzero uUnique only: name generation must not create a file.
const { checkLoadPeEntry } = require('../lib/process-boot');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { MiniPe } = require('./helpers/mini-pe');
const { VirtualFS } = require('../lib/filesystem');
const { createHostImports } = require('../lib/host-imports');
const { systemOperation } = require('../lib/shared-heap');
const sha = bytes => crypto.createHash('sha256').update(bytes).digest('hex');

(async () => {
  const variants = process.argv[3] ? [process.argv[3]] : ['A', 'W'];
  assert(variants.every(v => v === 'A' || v === 'W'), 'optional variant A or W');
  const wasm = fs.readFileSync(process.argv[2] || path.join(__dirname, '../build/wine-assembly.wasm'));
  const pe = new MiniPe({ imports: { 'KERNEL32.dll': [
    'CreateDirectoryA', 'RemoveDirectoryA', 'GetTempFileNameA', 'GetTempFileNameW', 'GetFileAttributesA',
    'HeapCreate', 'HeapAlloc', 'HeapSize', 'HeapValidate', 'HeapFree', 'HeapDestroy',
  ] } });
  const directory = 'C:\\TempSharedOwned';
  const expectedName = 'C:\\TempSharedOwned\\WaS1234.tmp';
  pe.data('directory', directory);
  pe.data('pathA', directory + '\\');
  pe.data('pathW', Buffer.from(directory + '\\\0', 'utf16le'));
  pe.data('prefixA', 'WaS'); pe.data('prefixW', Buffer.from('WaS\0', 'utf16le'));
  pe.data('expected', expectedName);
  // MAX_PATH WCHARs plus sixteen guard bytes on each side.
  const size = 552;
  pe.data('linear', size); pe.data('result', 8);
  pe.label('entry'); pe.ret();
  const image = pe.build('entry');
  console.log('fixture ' + JSON.stringify({ moduleSHA256: sha(wasm), fixtureSHA256: sha(image) }));
  const memory = new WebAssembly.Memory({ initial: 8192, maximum: 8192, shared: true });
  const vfs = new VirtualFS(), ctx = { vfs, getMemory: () => memory.buffer, sharedHeapOperation: systemOperation };
  const imports = createHostImports(ctx); imports.host.memory = memory;
  const { instance: { exports: e } } = await WebAssembly.instantiate(wasm, imports);
  ctx.exports = e;
  const allocations = [];
  let heap = 0, shared = 0, created = false, calls = 0;
  const read = p => e.guest_read32(p) >>> 0;
  const bytes = (p, n) => Buffer.from(Array.from({ length: n }, (_, i) => e.guest_read8(p + i)));
  const put = (p, values) => values.forEach((v, i) => e.guest_write8(p + i, v));
  const alloc = n => { const p = e.guest_alloc(n) >>> 0; assert(p); allocations.push(p); return p; };
  let stack, code;
  function api(name, args) {
    const instructions = [], word = n => instructions.push(n & 255, n >>> 8 & 255, n >>> 16 & 255, n >>> 24 & 255);
    for (const arg of args.slice().reverse()) { instructions.push(0x68); word(arg); }
    instructions.push(0xff, 0x15); word(pe.iat.get(name));
    instructions.push(0xa3); word(pe.addr('result'));
    instructions.push(0x89, 0x25); word(pe.addr('result') + 4); instructions.push(0xc3);
    put(code, instructions); e.invalidate_code_range(code, instructions.length);
    const guards = { ebx: 0x13572468, ebp: 0x24681357, esi: 0x35792468, edi: 0x46813579 };
    for (const [r, v] of Object.entries(guards)) e['set_' + r](v);
    e.set_esp(stack); e.call_func(code, 0, 0, 0, 0);
    for (let n = 0; n < 100 && e.get_eip(); n++) e.run(1000);
    assert.equal(e.get_eip(), 0, name + ' bounded guest return');
    assert.equal(e.get_yield_reason(), 0, name + ' synchronous return');
    assert.equal(read(pe.addr('result') + 4), stack - 20, name + ' stdcall argument cleanup');
    assert.equal(e.get_esp() >>> 0, stack - 16, name + ' return cleanup');
    for (const [r, v] of Object.entries(guards)) assert.equal(e['get_' + r]() >>> 0, v, name + ' preserves ' + r);
    assert.equal(e.guest_span_cursor_bytes(), 0, name + ' releases spans');
    calls++; return read(pe.addr('result'));
  }
  try {
    new Uint8Array(memory.buffer, e.get_staging(), image.length).set(image);
    assert(checkLoadPeEntry(e.load_pe(image.length)), 'public fixture load');
    stack = alloc(8192) + 4096; code = alloc(256);
    assert.equal(api('CreateDirectoryA', [pe.addr('directory'), 0]), 1); created = true;
    assert(vfs.dirs.has('c:\\tempsharedowned'), 'authored virtual directory');
    heap = api('HeapCreate', [0x04000000, 4096, 0]); assert(heap);
    shared = api('HeapAlloc', [heap, 8, size]); assert(shared);
    assert(shared >= 0x80000000 && shared < 0x81000000, 'allocated HEAP_SHARED authority');
    assert.equal(api('HeapSize', [heap, 0, shared]), size);
    assert.equal(api('HeapValidate', [heap, 0, shared]), 1);
    assert(pe.addr('linear') < 0x80000000, 'linear control');
    const fileKeys = [...vfs.files.keys()].sort(), counter = vfs._tempCounter;
    const dirKeys = [...vfs.dirs].sort();
    assert.equal(api('GetFileAttributesA', [pe.addr('expected')]), 0xffffffff, 'name absent before queries');
    for (const suffix of variants) {
      for (const [kind, base, other] of [['linear', pe.addr('linear'), shared], ['shared', shared, pe.addr('linear')]]) {
        const label = suffix + '/' + kind, encoding = suffix === 'A' ? 'latin1' : 'utf16le';
        const expected = Buffer.from(Array.from({ length: size }, (_, i) => (0xa7 + i * 17) & 255));
        put(base, expected);
        const otherBefore = bytes(other, size);
        const input = pe.addr('path' + suffix), prefix = pe.addr('prefix' + suffix);
        const inputLength = (directory.length + 2) * (suffix === 'A' ? 1 : 2);
        const prefixLength = 4 * (suffix === 'A' ? 1 : 2);
        const inputBefore = bytes(input, inputLength), prefixBefore = bytes(prefix, prefixLength);
        Buffer.from(expectedName + '\0', encoding).copy(expected, 16);
        assert.equal(api('GetTempFileName' + suffix, [input, prefix, 0x1234, base + 16]), 0x1234, label + ' fixed unique return');
        assert.deepEqual(bytes(base, size), expected, label + ' literal path/prefix/hex unique/encoding/NUL and all remaining guards');
        assert.deepEqual(bytes(other, size), otherBefore, label + ' unrelated allocation unchanged');
        assert.deepEqual(bytes(input, inputLength), inputBefore, label + ' path unchanged');
        assert.deepEqual(bytes(prefix, prefixLength), prefixBefore, label + ' prefix unchanged');
        assert.equal(api('GetFileAttributesA', [pe.addr('expected')]), 0xffffffff, label + ' no file created');
        assert.deepEqual([...vfs.files.keys()].sort(), fileKeys, label + ' entire VFS file membership unchanged');
        assert.deepEqual([...vfs.dirs].sort(), dirKeys, label + ' directory membership unchanged');
        assert.equal(vfs._tempCounter, counter, label + ' fixed unique does not consume generated-name counter');
        console.log('PASS ' + label + ' literal name, full guards, ABI and no file creation');
      }
    }
  } finally {
    try { if (shared) assert.equal(api('HeapFree', [heap, 0, shared]), 1); }
    finally {
      try { if (heap) assert.equal(api('HeapDestroy', [heap]), 1); }
      finally {
        try { if (created) { assert.equal(api('RemoveDirectoryA', [pe.addr('directory')]), 1); assert(!vfs.dirs.has('c:\\tempsharedowned')); } }
        finally { vfs.closeAllDiskHandles(); ctx.stopAudio?.(); for (const p of allocations.reverse()) e.guest_free(p); }
      }
    }
    console.log('PASS cleanup: HeapFree/HeapDestroy/RemoveDirectoryA/guest_free and host handles');
  }
  console.log('PASS public GetTempFileNameA/W ' + JSON.stringify({ calls, moduleSHA256: sha(wasm), fixtureSHA256: sha(image),
    unique: 0x1234, expectedName, guards: true, stdcall: true, nonvolatiles: true, resourcesClosed: true }));
})().catch(error => { console.error(error); process.exitCode = 1; });
