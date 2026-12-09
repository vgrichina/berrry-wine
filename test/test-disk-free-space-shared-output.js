#!/usr/bin/env node
'use strict';
// Guest Windows disk-query compatibility, through compiled x86 public IAT calls.
// One configured virtual CD; no media, host disk capacity, or Wine reference.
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
    'GetDiskFreeSpaceA', 'HeapCreate', 'HeapAlloc', 'HeapSize', 'HeapValidate', 'HeapFree', 'HeapDestroy',
  ] } });
  pe.data('root', 'r:\\'); pe.data('result', 8);
  for (let i = 0; i < 4; i++) pe.data('linear' + i, 20);
  pe.label('entry'); pe.ret();
  const image = pe.build('entry');
  console.log('fixture ' + JSON.stringify({ moduleSHA256: sha(wasm), fixtureSHA256: sha(image) }));
  const memory = new WebAssembly.Memory({ initial: 8192, maximum: 8192, shared: true });
  const vfs = new VirtualFS();
  // Author the volume independently of the API result under test. CDFS has
  // one 2048-byte sector per cluster and no free clusters; capacity is 123457.
  vfs.driveTypes = new Map([['r', 5]]);
  vfs.volumeSizes = new Map([['r', 123457]]);
  vfs.setDriveReadOnly('r', true); vfs.dirs.add('r:\\');
  const ctx = { vfs, getMemory: () => memory.buffer };
  const imports = createHostImports(ctx); imports.host.memory = memory;
  const { instance: { exports: e } } = await WebAssembly.instantiate(wasm, imports);
  ctx.exports = e;
  new Uint8Array(memory.buffer, e.get_staging(), image.length).set(image);
  assert(checkLoadPeEntry(e.load_pe(image.length)));
  const read = p => e.guest_read32(p) >>> 0;
  const bytes = (p, n) => Array.from({ length: n }, (_, i) => e.guest_read8(p + i));
  const put = (p, values) => values.forEach((v, i) => e.guest_write8(p + i, v));
  const allocations = [], shared = [];
  const alloc = n => { const p = e.guest_alloc(n) >>> 0; assert(p); allocations.push(p); return p; };
  const stack = alloc(8192) + 4096, code = alloc(256), result = pe.addr('result');
  let heap = 0, calls = 0;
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
    heap = api('HeapCreate', [0x04000000, 4096, 0]); assert(heap);
    for (let i = 0; i < 4; i++) {
      const base = api('HeapAlloc', [heap, 8, 20]); assert(base); shared.push(base);
      assert(base >= 0x80000000 && base < 0x81000000, 'allocated HEAP_SHARED authority');
      assert.equal(api('HeapSize', [heap, 0, base]), 20);
      assert.equal(api('HeapValidate', [heap, 0, base]), 1);
    }
    assert.equal(new Set(shared).size, 4, 'four separate live shared allocations');
    const linear = Array.from({ length: 4 }, (_, i) => pe.addr('linear' + i));
    assert(linear.every(p => p < 0x80000000), 'independent linear controls');
    const groups = [linear, shared], expected = new Map();
    groups.forEach((group, g) => group.forEach((base, i) => {
      const before = Array.from({ length: 20 }, (_, j) => (0x53 + g * 71 + i * 29 + j * 17) & 255);
      put(base, before); expected.set(base, before);
    }));
    const rootBefore = bytes(pe.addr('root'), 4), values = [1, 2048, 0, 123457];
    for (const [g, group] of groups.entries()) {
      const kind = g ? 'shared' : 'linear';
      assert.equal(api('GetDiskFreeSpaceA', [pe.addr('root'), ...group.map(p => p + 8)]), 1, kind + ' BOOL');
      group.forEach((base, i) => {
        const after = expected.get(base).slice();
        for (let j = 0; j < 4; j++) after[8 + j] = values[i] >>> (8 * j) & 255;
        expected.set(base, after);
        assert.equal(read(base + 8), values[i], kind + ' literal field ' + i);
      });
      // Check every byte of both groups: full 8-byte guards on every DWORD,
      // untouched other allocations, and retained independent linear results.
      for (const [base, want] of expected) assert.deepEqual(bytes(base, 20), want, kind + ' all cells and guards');
      assert.deepEqual(bytes(pe.addr('root'), 4), rootBefore, kind + ' root unchanged');
      console.log('PASS ' + kind + ' four separate DWORD cells ' + JSON.stringify(values) + ', all guards and other allocations');
    }
  } finally {
    try { for (const base of shared) assert.equal(api('HeapFree', [heap, 0, base]), 1); }
    finally {
      try { if (heap) assert.equal(api('HeapDestroy', [heap]), 1); }
      finally { vfs.closeAllDiskHandles(); ctx.stopAudio?.(); for (const p of allocations.reverse()) e.guest_free(p); }
    }
    console.log('PASS cleanup: four HeapFree/HeapDestroy/guest_free');
  }
  console.log('PASS public GetDiskFreeSpaceA ' + JSON.stringify({ moduleSHA256: sha(wasm), fixtureSHA256: sha(image),
    calls, configuredDrive: 'r', values: [1, 2048, 0, 123457], separateSharedAllocations: 4,
    guards: true, BOOL: true, stdcall: true, nonvolatiles: true, cleanup: 'PASS' }));
})().catch(error => { console.error(error); process.exitCode = 1; });
