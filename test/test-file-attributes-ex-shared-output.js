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
  const variants = process.argv[3] ? [process.argv[3]] : ['A', 'W'];
  assert(variants.every(v => v === 'A' || v === 'W'), 'optional variant A or W');
  const wasm = fs.readFileSync(process.argv[2] || path.join(__dirname, '../build/wine-assembly.wasm'));
  const pe = new MiniPe({ imports: { 'KERNEL32.dll': [
    'GetLastError', 'SetLastError', 'SetFileTime', 'GetFileInformationByHandle', 'CreateFileA', 'WriteFile', 'SetFilePointer', 'GetFileAttributesExA', 'GetFileAttributesExW', 'CloseHandle', 'DeleteFileA',
    'HeapCreate', 'HeapAlloc', 'HeapSize', 'HeapValidate', 'HeapFree', 'HeapDestroy',
  ] } });
  const filename = 'c:\\file-attributes-ex-shared-owned.sav';
  const payload = [0x81, 0, 0x37, 0xfe, 0x52, 0xa9, 0x16, 0x93, 0, 0xe7, 0x4a, 0x21, 0xbc];
  pe.data('filename', filename); pe.data('filenameW', Buffer.from(filename + '\0', 'utf16le')); pe.data('payload', Buffer.from(payload));
  pe.data('missing', 'c:\\file-attributes-ex-missing.sav'); pe.data('missingW', Buffer.from('c:\\file-attributes-ex-missing.sav\0', 'utf16le'));
  pe.data('missingParent', 'c:\\file-attributes-ex-absent\\x'); pe.data('missingParentW', Buffer.from('c:\\file-attributes-ex-absent\\x\0', 'utf16le'));
  pe.data('times', Buffer.from([0x00,0x80,0x6d,0xc6,0x47,0x4c,0xbe,0x01, 0x00,0xc0,0x18,0x81,0xa3,0x4e,0xbe,0x01, 0x00,0x00,0xc4,0x3b,0xff,0x50,0xbe,0x01]));
  pe.data('byHandle', 52);
  pe.data('linear', 68); pe.data('count', 4); pe.data('result', 8);
  pe.label('entry'); pe.ret();
  const image = pe.build('entry');
  console.log('fixture ' + JSON.stringify({ moduleSHA256: sha(wasm), fixtureSHA256: sha(image) }));
  const memory = new WebAssembly.Memory({ initial: 8192, maximum: 8192, shared: true });
  const vfs = new VirtualFS(), ctx = { vfs, getMemory: () => memory.buffer,
    sharedHeapOperation: require('../lib/shared-heap').systemOperation };
  const imports = createHostImports(ctx); imports.host.memory = memory;
  const { instance: { exports: e } } = await WebAssembly.instantiate(wasm, imports);
  ctx.exports = e;
  new Uint8Array(memory.buffer, e.get_staging(), image.length).set(image);
  try { assert(checkLoadPeEntry(e.load_pe(image.length)), 'public fixture load'); }
  catch (error) { vfs.closeAllDiskHandles(); ctx.stopAudio?.(); console.log('PASS preflight cleanup: no guest/file/heap resources created'); throw error; }
  const read = p => e.guest_read32(p) >>> 0;
  const bytes = (p, n) => Array.from({ length: n }, (_, i) => e.guest_read8(p + i));
  const put = (p, values) => values.forEach((v, i) => e.guest_write8(p + i, v));
  const allocations = [];
  const alloc = n => { const p = e.guest_alloc(n) >>> 0; assert(p); allocations.push(p); return p; };
  let linearOutput = null;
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
    assert.equal(api('WriteFile', [handle, pe.addr('payload'), 13, pe.addr('count'), 0]), 1);
    assert.equal(read(pe.addr('count')), 13, 'literal known file size established');
    assert.deepEqual(bytes(pe.addr('payload'), 13), payload, 'source unchanged');
    assert.equal(api('SetFileTime', [handle, pe.addr('times'), pe.addr('times') + 8, pe.addr('times') + 16]), 1);
    assert.equal(api('GetFileInformationByHandle', [handle, pe.addr('byHandle')]), 1);
    console.log('PASS authored one 13-byte file and explicit FILETIMEs through public APIs');
    assert.equal(api('SetFilePointer', [handle, 5, 0, 0]), 5);
    heap = api('HeapCreate', [0x04000000, 4096, 0]); assert(heap);
    shared = api('HeapAlloc', [heap, 8, 68]); assert(shared);
    assert(shared >= 0x80000000 && shared < 0x81000000, 'allocated HEAP_SHARED authority');
    assert.equal(api('HeapSize', [heap, 0, shared]), 68);
    assert.equal(api('HeapValidate', [heap, 0, shared]), 1);
    assert(pe.addr('linear') < 0x80000000, 'linear control');
    console.log('PASS allocated HEAP_SHARED size68 HeapValidate and linear control ready');
    for (const suffix of variants) {
      for (const [kind, base, other] of [['linear', pe.addr('linear'), shared], ['shared', shared, pe.addr('linear')]]) {
        const label = suffix + ' ' + kind;
        const before = Array.from({ length: 68 }, (_, i) => ((suffix === 'A' ? 0x53 : 0xb7) + i * 17) & 255);
        put(base, before);
        const otherBefore = bytes(other, 68);
        const input = pe.addr(suffix === 'A' ? 'filename' : 'filenameW');
        const inputLength = (filename.length + 1) * (suffix === 'A' ? 1 : 2);
        const inputBefore = bytes(input, inputLength);
        api('SetLastError', [0x76543210]);
        assert.equal(api('GetFileAttributesEx' + suffix, [input, 0, base + 16]), 1, label + ' BOOL');
        assert.equal(api('GetLastError', []), 0x76543210, label + ' success preserves last error');
        const output = bytes(base + 16, 36);
        const fields = new DataView(Uint8Array.from(output).buffer);
        assert.equal(fields.getUint32(0, true), 0x80, label + ' literal FILE_ATTRIBUTE_NORMAL');
        assert.deepEqual(output.slice(4, 28), bytes(pe.addr('times'), 24), label + ' all authored FILETIME bytes');
        assert.deepEqual(output.slice(0, 28), bytes(pe.addr('byHandle'), 28), label + ' existing handle metadata agrees');
        assert.equal(fields.getUint32(28, true), 0, label + ' literal file size high');
        assert.equal(fields.getUint32(32, true), 13, label + ' literal file size low');
        assert.deepEqual(bytes(base, 16), before.slice(0, 16), label + ' full prefix guard');
        assert.deepEqual(bytes(base + 52, 16), before.slice(52), label + ' full suffix guard');
        assert.deepEqual(bytes(other, 68), otherBefore, label + ' preserves other allocation');
        assert.deepEqual(bytes(input, inputLength), inputBefore, label + ' input unchanged');
        if (linearOutput === null) linearOutput = output;
        else {
          assert.deepEqual(output.slice(4, 28), linearOutput.slice(4, 28), label + ' all three opaque FILETIMEs agree');
          assert.deepEqual(output, linearOutput, label + ' all 36 output bytes agree');
        }
        assert.equal(api('SetFilePointer', [handle, 0, 0, 1]), 5, label + ' preserves position');
        for (const [file, level, out, error] of [
          [input, 1, base + 16, 87], [input, -1, base + 16, 87],
          [0, 0, base + 16, 87], [input, 0, 0, 87],
          [pe.addr('missing' + (suffix === 'W' ? 'W' : '')), 0, base + 16, 2],
          [pe.addr('missingParent' + (suffix === 'W' ? 'W' : '')), 0, base + 16, 3],
        ]) {
          const unchanged = bytes(base, 68);
          api('SetLastError', [0x1234]);
          assert.equal(api('GetFileAttributesEx' + suffix, [file, level, out]), 0, label + ' error BOOL');
          assert.equal(api('GetLastError', []), error, label + ' error code');
          assert.deepEqual(bytes(base, 68), unchanged, label + ' failed call leaves entire output and guards');
          assert.deepEqual(bytes(other, 68), otherBefore, label + ' error preserves other allocation');
        }
        console.log('PASS ' + label + ' complete WIN32_FILE_ATTRIBUTE_DATA and authored times, success/error ABI, full guards');
      }
    }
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
    console.log('PASS cleanup: CloseHandle/DeleteFileA/HeapFree/HeapDestroy/guest_free');
  }
  console.log('PASS public GetFileAttributesExA/W ' + JSON.stringify({ moduleSHA256: sha(wasm), fixtureSHA256: sha(image),
    calls, fileSize: 13, position: 5, outputs: ['linear', 'allocated HEAP_SHARED'], exactOutputBytes: 36, attributes: 0x80, opaqueIdentityAndTimesAgree: true,
    guards: true, stdcall: true, nonvolatiles: true, cleanup: 'PASS' }));
})().catch(error => { console.error(error); process.exitCode = 1; });
