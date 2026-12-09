#!/usr/bin/env node
'use strict';
// Original guest x86 calls through the loader-patched public KERNEL32 IAT.
// No host mount/overlay. Gap byte values deliberately have no oracle.
const { checkLoadPeEntry } = require('../lib/process-boot');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { MiniPe } = require('./helpers/mini-pe');
const { VirtualFS } = require('../lib/filesystem');
const { createHostImports } = require('../lib/host-imports');
const sha = bytes => crypto.createHash('sha256').update(bytes).digest('hex');
const prefix = [0x81, 0x00, 0x37, 0xfe, 0x52, 0xa9, 0x16];
const suffix = [0x93, 0x00, 0xe7, 0x4a];
const filename = 'c:\\seek-write-gap-owned.sav';

(async () => {
  const wasm = fs.readFileSync(process.argv[2] || path.join(__dirname, '../build/wine-assembly.wasm'));
  const pe = new MiniPe({ imports: { 'KERNEL32.dll': [
    'CreateFileA', 'SetFilePointer', 'WriteFile', 'GetFileSize', 'ReadFile', 'CloseHandle', 'DeleteFileA',
  ] } });
  pe.data('filename', filename);
  for (const [name, size] of [['source', 32], ['buffer', 48], ['count', 20], ['high', 20], ['result', 8]]) pe.data(name, size);
  pe.label('entry'); pe.ret();
  const image = pe.build('entry');
  const memory = new WebAssembly.Memory({ initial: 8192, maximum: 8192, shared: true });
  const vfs = new VirtualFS();
  const ctx = { vfs, getMemory: () => memory.buffer };
  const imports = createHostImports(ctx); imports.host.memory = memory;
  const { instance: { exports: e } } = await WebAssembly.instantiate(wasm, imports);
  ctx.exports = e;
  new Uint8Array(memory.buffer, e.get_staging(), image.length).set(image);
  assert(checkLoadPeEntry(e.load_pe(image.length)));
  const read = p => e.guest_read32(p) >>> 0;
  const bytes = (p, n) => Array.from({ length: n }, (_, i) => e.guest_read8(p + i));
  const put = (p, values) => values.forEach((v, i) => e.guest_write8(p + i, v));
  const seed = (p, n) => { const values = Array.from({ length: n }, (_, i) => (0x53 + i * 17) & 255); put(p, values); return values; };
  const stackAllocation = e.guest_alloc(8192) >>> 0;
  const code = e.guest_alloc(256) >>> 0;
  assert(stackAllocation && code);
  const stack = stackAllocation + 4096, result = pe.addr('result');
  let calls = 0, handle = 0, created = false;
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
  function output(label, name, expected, invoke) {
    const base = pe.addr(name), before = seed(base, 20);
    const value = invoke(base + 8);
    assert.equal(read(base + 8), expected, label + ' exact DWORD');
    const dword = [expected & 255, expected >>> 8 & 255, expected >>> 16 & 255, expected >>> 24 & 255];
    assert.deepEqual(bytes(base, 20), [...before.slice(0, 8), ...dword, ...before.slice(12)], label + ' all output guards');
    return value;
  }
  function seek(distance, method, expected) {
    assert.equal(output('seek high', 'high', 0, high => {
      e.guest_write32(high, 0);
      return api('SetFilePointer', [handle, distance, high, method]);
    }), expected, 'public cursor');
  }
  function size(expected) {
    assert.equal(output('size high', 'high', 0, high => api('GetFileSize', [handle, high])), expected, 'exact logical size');
  }
  function write(payload) {
    const source = pe.addr('source'); seed(source, 32); put(source + 8, payload);
    const before = bytes(source, 32);
    assert.equal(output('written count', 'count', payload.length, count => api('WriteFile', [handle, source + 8, payload.length, count, 0])), 1);
    assert.deepEqual(bytes(source, 32), before, 'write preserves source and guards');
  }
  function readback(requested, expectedCount, check) {
    const buffer = pe.addr('buffer'), before = seed(buffer, 48);
    assert.equal(output('read count', 'count', expectedCount, count => api('ReadFile', [handle, buffer + 8, requested, count, 0])), 1);
    const after = bytes(buffer, 48);
    assert.deepEqual(after.slice(0, 8), before.slice(0, 8), 'read leading guard');
    assert.deepEqual(after.slice(8 + expectedCount), before.slice(8 + expectedCount), 'read trailing guard and unused capacity');
    check(after.slice(8, 8 + expectedCount));
  }
  try {
    handle = api('CreateFileA', [pe.addr('filename'), 0xc0000000, 0, 0, 1, 0x80, 0]);
    assert(handle && handle !== 0xffffffff); created = true;
    size(0); write(prefix); seek(0, 1, 7); size(7);
    seek(19, 0, 19); size(7); // Seeking alone must not extend EOF.
    write(suffix); seek(0, 1, 23); size(23);
    seek(0, 0, 0);
    readback(32, 23, actual => {
      assert.deepEqual(actual.slice(0, 7), prefix, 'entire original prefix untouched');
      assert.deepEqual(actual.slice(19), suffix, 'exact suffix at sought offset');
      // Bytes [7,19) are intentionally not compared or described as Windows ground truth.
    });
    seek(0, 1, 23);
    readback(1, 0, actual => assert.deepEqual(actual, [], 'EOF returns zero bytes'));
    seek(0, 1, 23); size(23);
    assert.equal(api('CloseHandle', [handle]), 1);
    assert.equal(vfs.getOpenFile(handle), null); handle = 0;
  } finally {
    try { if (handle && handle !== 0xffffffff) assert.equal(api('CloseHandle', [handle]), 1); }
    finally {
      try { if (created) { assert.equal(api('DeleteFileA', [pe.addr('filename')]), 1); assert.equal(vfs.files.has(filename), false); } }
      finally { vfs.closeAllDiskHandles(); ctx.stopAudio?.(); e.guest_free(code); e.guest_free(stackAllocation); }
    }
  }
  console.log('PASS public seek/write gap ' + JSON.stringify({ moduleSHA256: sha(wasm), fixtureSHA256: sha(image), calls, prefixBytes: 7, seekPosition: 19, suffixBytes: 4, finalPosition: 23, fileSize: 23, gapAssertion: 'none', cleanup: 'PASS' }));
})().catch(error => { console.error(error); process.exitCode = 1; });
