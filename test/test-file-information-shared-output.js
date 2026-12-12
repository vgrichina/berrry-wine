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
const { systemOperation } = require('../lib/shared-heap');
const sha = bytes => crypto.createHash('sha256').update(bytes).digest('hex');

(async () => {
  const wasm = fs.readFileSync(process.argv[2] || path.join(__dirname, '../build/wine-assembly.wasm'));
  const pe = new MiniPe({ imports: { 'KERNEL32.dll': [
    'CreateFileA', 'WriteFile', 'SetFilePointer', 'GetFileInformationByHandle', 'CloseHandle', 'DeleteFileA',
    'HeapCreate', 'HeapAlloc', 'HeapSize', 'HeapValidate', 'HeapFree', 'HeapDestroy',
  ] } });
  const filename = 'c:\\file-information-shared-owned.sav';
  const payload = [0x81, 0, 0x37, 0xfe, 0x52, 0xa9, 0x16, 0x93, 0, 0xe7, 0x4a, 0x21, 0xbc];
  pe.data('filename', filename); pe.data('payload', Buffer.from(payload));
  pe.data('linear', 68); pe.data('count', 4); pe.data('result', 8);
  pe.label('entry'); pe.ret();
  const image = pe.build('entry');
  console.log('fixture ' + JSON.stringify({ moduleSHA256: sha(wasm), fixtureSHA256: sha(image) }));
  const memory = new WebAssembly.Memory({ initial: 8192, maximum: 8192, shared: true });
  const vfs = new VirtualFS(), ctx = { vfs, getMemory: () => memory.buffer,
    sharedHeapOperation: systemOperation };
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
  let linearOutput = null, linearGuarded = null;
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
    assert.equal(api('SetFilePointer', [handle, 5, 0, 0]), 5);
    heap = api('HeapCreate', [0x04000000, 4096, 0]); assert(heap);
    shared = api('HeapAlloc', [heap, 8, 68]); assert(shared);
    assert(shared >= 0x80000000 && shared < 0x81000000, 'allocated HEAP_SHARED authority');
    assert.equal(api('HeapSize', [heap, 0, shared]), 68);
    assert.equal(api('HeapValidate', [heap, 0, shared]), 1);
    assert.throws(() => e.guest_to_wasm(shared), /ESHAREDHEAP_LINEAR_ACCESS/);
    assert.throws(() => e.test_g2w_slow(shared), /ESHAREDHEAP_LINEAR_ACCESS/);
    assert(pe.addr('linear') < 0x80000000, 'linear control');
    for (const [kind, base] of [['linear', pe.addr('linear')], ['shared', shared]]) {
      const before = Array.from({ length: 68 }, (_, i) => ((kind === 'linear' ? 0x53 : 0xb7) + i * 17) & 255);
      put(base, before);
      assert.equal(api('SetFilePointer', [handle, 0, 0, 1]), 5, kind + ' initial position');
      assert.equal(api('GetFileInformationByHandle', [handle, base + 8]), 1, kind + ' BOOL');
      const output = bytes(base + 8, 52);
      const fields = new DataView(Uint8Array.from(output).buffer);
      // BY_HANDLE_FILE_INFORMATION: DWORD attributes; three FILETIMEs;
      // DWORD volume serial, size high/low, link count, file index high/low.
      assert.equal(fields.getUint32(0, true), 0x80, kind + ' FILE_ATTRIBUTE_NORMAL');
      assert.equal(fields.getUint32(32, true), 0, kind + ' known size high');
      assert.equal(fields.getUint32(36, true), 13, kind + ' known size low');
      assert.equal(fields.getUint32(40, true), 1, kind + ' one VFS file link');
      assert.deepEqual(bytes(base, 8), before.slice(0, 8), kind + ' full prefix guard');
      assert.deepEqual(bytes(base + 60, 8), before.slice(60), kind + ' full suffix guard');
      if (kind === 'linear') { linearOutput = output; linearGuarded = bytes(base, 68); }
      else {
        assert.deepEqual(output.slice(4, 28), linearOutput.slice(4, 28),
          'all three opaque FILETIMEs agree');
        assert.deepEqual(output.slice(28, 32), linearOutput.slice(28, 32),
          'opaque volume serial agrees');
        assert.deepEqual(output.slice(44, 52), linearOutput.slice(44, 52),
          'opaque file index agrees');
        assert.deepEqual(output, linearOutput, 'all 52 output bytes agree');
        assert.deepEqual(bytes(pe.addr('linear'), 68), linearGuarded,
          'shared query preserves independent linear output and all its guards');
      }
      assert.equal(api('SetFilePointer', [handle, 0, 0, 1]), 5, kind + ' preserves position');
      console.log('PASS ' + kind + ' complete BY_HANDLE_FILE_INFORMATION output, guards and position');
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
  console.log('PASS public GetFileInformationByHandle ' + JSON.stringify({ moduleSHA256: sha(wasm), fixtureSHA256: sha(image),
    calls, fileSize: 13, position: 5, outputs: ['linear', 'allocated HEAP_SHARED'], exactOutputBytes: 52, attributes: 0x80, opaqueIdentityAndTimesAgree: true,
    guards: true, stdcall: true, nonvolatiles: true, cleanup: 'PASS' }));
})().catch(error => { console.error(error); process.exitCode = 1; });
