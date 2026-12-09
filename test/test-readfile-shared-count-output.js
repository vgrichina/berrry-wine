#!/usr/bin/env node
'use strict';
// Authored public x86 imports: synchronous game-save reads into a linear
// buffer with either linear or genuinely allocated HEAP_SHARED count storage.
const { checkLoadPeEntry } = require('../lib/process-boot');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { MiniPe } = require('./helpers/mini-pe');
const { VirtualFS } = require('../lib/filesystem');
const { createHostImports } = require('../lib/host-imports');

const sha = bytes => crypto.createHash('sha256').update(bytes).digest('hex');
const payload = Buffer.from([0x00, 0x81, 0x7f, 0x22, 0xfe, 0x13, 0xa5]);
const filename = 'c:\\readfile-shared-count-owned.sav';

(async () => {
  const wasm = fs.readFileSync(process.argv[2] || path.join(__dirname, '../build/wine-assembly.wasm'));
  const pe = new MiniPe({ imports: { 'KERNEL32.dll': [
    'HeapCreate', 'HeapAlloc', 'HeapSize', 'HeapValidate', 'HeapFree', 'HeapDestroy',
    'CreateFileA', 'ReadFile', 'CloseHandle',
  ] } });
  pe.data('filename', filename);
  pe.data('buffer', 32); pe.data('linear', 20); pe.data('result', 8);
  pe.label('entry'); pe.ret();
  const image = pe.build('entry');
  const memory = new WebAssembly.Memory({ initial: 8192, maximum: 8192, shared: true });
  const vfs = new VirtualFS();
  // Finite task-owned virtual file; no host filesystem mount or game media.
  vfs.files.set(filename, { data: payload, attrs: 0x20 });
  const ctx = { vfs, getMemory: () => memory.buffer };
  const imports = createHostImports(ctx); imports.host.memory = memory;
  const { instance: { exports: e } } = await WebAssembly.instantiate(wasm, imports);
  ctx.exports = e;
  new Uint8Array(memory.buffer, e.get_staging(), image.length).set(image);
  assert(checkLoadPeEntry(e.load_pe(image.length)));
  const read = p => e.guest_read32(p) >>> 0;
  const stackAllocation = e.guest_alloc(8192) >>> 0;
  const code = e.guest_alloc(256) >>> 0;
  assert(stackAllocation && code);
  const stack = stackAllocation + 4096, result = pe.addr('result');
  let calls = 0;
  function api(name, args) {
    const bytes = [], word = n => bytes.push(n & 255, n >>> 8 & 255, n >>> 16 & 255, n >>> 24 & 255);
    for (const arg of args.slice().reverse()) { bytes.push(0x68); word(arg); }
    bytes.push(0xff, 0x15); word(pe.iat.get(name)); // real loaded public IAT
    bytes.push(0xa3); word(result);
    bytes.push(0x89, 0x25); word(result + 4); bytes.push(0xc3);
    bytes.forEach((v, i) => e.guest_write8(code + i, v));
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
  const bytes = (p, n) => Array.from({ length: n }, (_, i) => e.guest_read8(p + i));
  const seed = (p, n) => {
    const values = Array.from({ length: n }, (_, i) => (0x53 + i * 17) & 255);
    values.forEach((v, i) => e.guest_write8(p + i, v)); return values;
  };
  let heap = 0, shared = 0, handle = 0;
  const observations = [];
  try {
    heap = api('HeapCreate', [0x04000000, 4096, 0]); assert(heap);
    shared = api('HeapAlloc', [heap, 8, 20]); assert(shared);
    assert.equal(api('HeapSize', [heap, 0, shared]), 20);
    assert.equal(api('HeapValidate', [heap, 0, shared]), 1);
    for (const [label, countBase] of [['linear', pe.addr('linear')], ['shared', shared]]) {
      handle = api('CreateFileA', [pe.addr('filename'), 0x80000000, 1, 0, 3, 0, 0]);
      assert.notEqual(handle, 0xffffffff); assert(handle);
      const observed = [];
      // One prefix, one short read reaching EOF, then a completed zero-byte EOF.
      for (const [requested, expected] of [[3, payload.subarray(0, 3)], [8, payload.subarray(3)], [8, Buffer.alloc(0)]]) {
        const beforeCount = seed(countBase, 20), buffer = pe.addr('buffer');
        const beforeBuffer = seed(buffer, 32);
        assert.equal(api('ReadFile', [handle, buffer + 8, requested, countBase + 8, 0]), 1);
        assert.equal(read(countBase + 8), expected.length, label + ' exact count including EOF reset');
        const afterCount = bytes(countBase, 20);
        assert.deepEqual(afterCount, [...beforeCount.slice(0, 8), expected.length, 0, 0, 0, ...beforeCount.slice(12)], label + ' count guards');
        const afterBuffer = bytes(buffer, 32);
        assert.deepEqual(afterBuffer, [...beforeBuffer.slice(0, 8), ...expected, ...beforeBuffer.slice(8 + expected.length)], label + ' exact bytes and all untouched storage');
        observed.push({ count: read(countBase + 8), countStorage: afterCount, buffer: afterBuffer });
      }
      assert.equal(api('CloseHandle', [handle]), 1);
      assert.equal(vfs.getOpenFile(handle), null); handle = 0;
      observations.push(observed);
      console.log(label + ' PASS exact 3/4/0 counts, bytes, guards, EOF and ABI');
    }
    assert.deepEqual(observations[1], observations[0], 'shared and linear complete observations agree');
    assert.deepEqual(Buffer.from(vfs.files.get(filename).data), payload, 'read preserves file');
  } finally {
    if (handle) assert.equal(api('CloseHandle', [handle]), 1);
    if (shared) assert.equal(api('HeapFree', [heap, 0, shared]), 1);
    if (heap) assert.equal(api('HeapDestroy', [heap]), 1);
    vfs.closeAllDiskHandles(); ctx.stopAudio?.();
    e.guest_free(code); e.guest_free(stackAllocation);
  }
  console.log('PASS public ReadFile shared count ' + JSON.stringify({ moduleSHA256: sha(wasm), fixtureSHA256: sha(image), calls, counts: [3, 4, 0], cleanup: 'PASS' }));
})().catch(error => { console.error(error); process.exitCode = 1; });
