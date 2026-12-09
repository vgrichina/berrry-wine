#!/usr/bin/env node
'use strict';
// Windows98 game API compatibility: authored guest calls, no host disk guesses.
const { checkLoadPeEntry } = require('../lib/process-boot');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { MiniPe } = require('./helpers/mini-pe');
const { VirtualFS } = require('../lib/filesystem');
const { createHostImports } = require('../lib/host-imports');
const sha = b => crypto.createHash('sha256').update(b).digest('hex');

async function main() {
  const wasm = fs.readFileSync(process.argv[2] || path.join(__dirname, '../build/wine-assembly.wasm'));
  const pe = new MiniPe({ imports: { 'KERNEL32.dll': [
    'GetDiskFreeSpaceExA', 'GetDiskFreeSpaceExW', 'HeapCreate', 'HeapAlloc',
    'HeapSize', 'HeapValidate', 'HeapFree', 'HeapDestroy',
  ] } });
  pe.data('rootA', 'r:\\'); pe.data('rootW', Buffer.from('r:\\\0', 'utf16le'));
  pe.label('entry'); pe.ret();
  const image = pe.build('entry');
  const memory = new WebAssembly.Memory({ initial: 8192, maximum: 8192, shared: true });
  const vfs = new VirtualFS();
  // Independent capacity contract: seven 2048-byte read-only logical blocks,
  // exactly 14336 bytes. No file/media/provider or host filesystem is consulted.
  vfs.driveTypes = new Map([['r', 5]]);
  vfs.volumeSizes = new Map([['r', 7]]);
  vfs.setDriveReadOnly('r', true); vfs.dirs.add('r:\\');
  const ctx = { vfs, getMemory: () => memory.buffer };
  const imports = createHostImports(ctx); imports.host.memory = memory;
  const { instance: { exports: e } } = await WebAssembly.instantiate(wasm, imports);
  ctx.exports = e;
  const allocations = [], sharedAllocations = [];
  let heap = 0, calls = 0, queries = 0;
  const put = (p, b) => b.forEach((v, i) => e.guest_write8(p + i, v));
  const bytes = (p, n) => Buffer.from(Array.from({ length: n }, (_, i) => e.guest_read8(p + i)));
  const alloc = n => { const p = e.guest_alloc(n) >>> 0; assert(p); allocations.push(p); return p; };
  let api;
  try {
    new Uint8Array(memory.buffer).set(image, e.get_staging());
    assert(checkLoadPeEntry(e.load_pe(image.length)), 'authored PE process'); e.set_api_log(0);
    const stackBase = alloc(4096), stack = stackBase + 2048, pc = alloc(128);
    api = (name, args) => {
      const body = [], word = v => { const b = Buffer.alloc(4); b.writeUInt32LE(v >>> 0); body.push(...b); };
      for (const v of args.slice().reverse()) { body.push(0x68); word(v); }
      body.push(0xff, 0x15); word(pe.iat.get(name)); body.push(0xc3);
      assert(body.length <= 128); put(pc, body); e.invalidate_code_range(pc, body.length);
      const expected = Buffer.alloc(4096, 0x6d); put(stackBase, expected);
      expected.writeUInt32LE(0, 2048); e.guest_write32(stack, 0);
      args.forEach((v, i) => expected.writeUInt32LE(v >>> 0, 2048 - args.length * 4 + i * 4));
      expected.writeUInt32LE(pc + body.length - 1, 2048 - args.length * 4 - 4);
      const saved = { ebx: 0x12345678, ebp: 0x456789ab, esi: 0x23456789, edi: 0x3456789a };
      for (const [reg, value] of Object.entries(saved)) e['set_' + reg](value);
      e.set_eax(0x81234567); e.set_esp(stack); e.clear_yield(); e.set_eip(pc);
      for (let n = 0; n < 64 && e.get_eip(); n++) e.run(64);
      assert.equal(e.get_eip(), 0, name + ' finite compiled-x86 return');
      assert.equal(e.get_yield_reason(), 0, name + ' synchronous return');
      assert.equal(e.get_esp() >>> 0, stack + 4, name + ' stdcall cleanup');
      assert.deepEqual(bytes(stackBase, 4096), expected, name + ' complete stack guards');
      for (const [reg, value] of Object.entries(saved)) assert.equal(e['get_' + reg]() >>> 0, value, name + '/' + reg);
      assert.equal(e.guest_span_cursor_bytes(), 0, name + ' spans released');
      assert.equal(e.guest_span_overflow_count(), 0, name + ' no span overflow');
      calls++; return e.get_eax() >>> 0;
    };
    heap = api('HeapCreate', [0x04000000, 4096, 0]); assert(heap);
    const sharedAlloc = n => {
      const p = api('HeapAlloc', [heap, 8, n]); assert(p); sharedAllocations.push(p);
      assert(p >= 0x80000000 && p < 0x81000000, 'actual allocated HEAP_SHARED');
      assert.equal(api('HeapSize', [heap, 0, p]), n);
      assert.equal(api('HeapValidate', [heap, 0, p]), 1); return p;
    };
    const linear = Array.from({ length: 3 }, () => alloc(40));
    const shared = Array.from({ length: 3 }, () => sharedAlloc(40));
    const decoy = sharedAlloc(73), groups = [linear, shared];
    assert(linear.every(p => p < 0x80000000));
    assert.equal(new Set([...linear, ...shared, decoy]).size, 7);
    const decoyBytes = Buffer.from(Array.from({ length: 73 }, (_, i) => (0xe3 + i * 7) & 255));
    put(decoy, decoyBytes);
    const roots = [bytes(pe.addr('rootA'), 4), bytes(pe.addr('rootW'), 8)];
    // Literal eight-byte ULARGE_INTEGERs, including all high-word bytes.
    const values = ['0000000000000000', '0038000000000000', '0000000000000000'].map(h => Buffer.from(h, 'hex'));
    for (const suffix of ['A', 'W']) {
      for (const [g, group] of groups.entries()) {
        const expected = new Map();
        for (const [k, p] of [...linear, ...shared].entries()) {
          const b = Buffer.from(Array.from({ length: 40 }, (_, i) => (0x53 + i * 17 + k * 29 + queries * 71) & 255));
          put(p, b); expected.set(p, b);
        }
        group.forEach((p, i) => values[i].copy(expected.get(p), 16));
        const label = suffix + '/' + (g ? 'shared' : 'linear');
        assert.equal(api('GetDiskFreeSpaceEx' + suffix, [pe.addr('root' + suffix), ...group.map(p => p + 16)]), 1, label + ' BOOL');
        for (const [p, b] of expected) assert.deepEqual(bytes(p, 40), b, label + ' all output allocations, inactive cells and guards');
        assert.deepEqual(bytes(decoy, 73), decoyBytes, label + ' unrelated allocation');
        assert.deepEqual([bytes(pe.addr('rootA'), 4), bytes(pe.addr('rootW'), 8)], roots, 'input roots unchanged');
        queries++; console.log(JSON.stringify({ label, available: 0, total: 14336, free: 0, fullGuards: true }));
      }
    }
    for (const p of sharedAllocations) assert.equal(api('HeapValidate', [heap, 0, p]), 1);
    assert.equal(queries, 4);
  } finally {
    const errors = [], clean = f => { try { f(); } catch (error) { errors.push(String(error)); } };
    for (const p of sharedAllocations.reverse()) clean(() => assert.equal(api('HeapFree', [heap, 0, p]), 1));
    if (heap) clean(() => assert.equal(api('HeapDestroy', [heap]), 1));
    clean(() => vfs.closeAllDiskHandles());
    clean(() => ctx.stopAudio?.());
    for (const p of allocations.reverse()) clean(() => e.guest_free(p));
    assert.deepEqual(errors, [], 'all cleanup operations succeeded');
    assert.equal(e.guest_span_cursor_bytes(), 0, 'final spans closed');
    assert.equal(vfs.handles.size, 0, 'no VFS handles');
    console.log('cleanup PASS shared allocations/heap/guest/VFS; kernel32 process IAT only, no acquired DLL reference');
  }
  console.log(JSON.stringify({ passed: true, calls, queries, moduleSHA256: sha(wasm), fixtureSHA256: sha(image),
    stdcall: true, nonvolatiles: true, fullGuards: true, resourcesClosed: true }));
}
main().catch(error => { console.error(error.stack || error); process.exitCode = 1; });
