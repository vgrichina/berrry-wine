#!/usr/bin/env node
'use strict';
// Emulated Windows guest input compatibility, never real-user capture.
// Public x86 IAT calls only; the host input import is an inert empty stub.
const { checkLoadPeEntry } = require('../lib/process-boot');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { MiniPe } = require('./helpers/mini-pe');
const { VirtualFS } = require('../lib/filesystem');
const { createHostImports } = require('../lib/host-imports');
const sha = b => crypto.createHash('sha256').update(b).digest('hex');

(async () => {
  const wasm = fs.readFileSync(process.argv[2] || path.join(__dirname, '../build/wine-assembly.wasm'));
  const pe = new MiniPe({ imports: { 'KERNEL32.dll': [
    'AllocConsole', 'FreeConsole', 'GetStdHandle', 'GetConsoleWindow',
    'WriteConsoleInputA', 'ReadConsoleInputA', 'GetNumberOfConsoleInputEvents',
    'FlushConsoleInputBuffer', 'HeapCreate', 'HeapAlloc', 'HeapSize',
    'HeapValidate', 'HeapFree', 'HeapDestroy',
  ] } });
  pe.data('linear', 24); pe.label('entry'); pe.ret();
  const image = pe.build('entry');
  const memory = new WebAssembly.Memory({ initial: 8192, maximum: 8192, shared: true });
  const vfs = new VirtualFS(), ctx = { vfs, getMemory: () => memory.buffer };
  const imports = createHostImports(ctx); imports.host.memory = memory;
  imports.host.check_input = () => 0; // No keyboard, DOM, browser or device access.
  const { instance: { exports: e } } = await WebAssembly.instantiate(wasm, imports);
  ctx.exports = e;
  const allocations = [], put = (p, b) => b.forEach((v, i) => e.guest_write8(p + i, v));
  const bytes = (p, n) => Buffer.from(Array.from({ length: n }, (_, i) => e.guest_read8(p + i)));
  const alloc = n => { const p = e.guest_alloc(n) >>> 0; assert(p); allocations.push(p); return p; };
  let heap = 0, shared = 0, attached = false, input = 0, calls = 0, queries = 0;
  let api;
  try {
    new Uint8Array(memory.buffer, e.get_staging(), image.length).set(image);
    assert(checkLoadPeEntry(e.load_pe(image.length))); e.set_api_log(0);
    const stackBase = alloc(4096), stack = stackBase + 2048, pc = alloc(128);
    api = (name, args) => {
      const body = [], word = v => { const b = Buffer.alloc(4); b.writeUInt32LE(v >>> 0); body.push(...b); };
      for (const v of args.slice().reverse()) { body.push(0x68); word(v); }
      body.push(0xff, 0x15); word(pe.iat.get(name)); body.push(0xc3);
      assert(body.length <= 128);
      const codeExpected = Buffer.alloc(128, 0x9b); Buffer.from(body).copy(codeExpected); put(pc, codeExpected);
      e.invalidate_code_range(pc, 128);
      const expected = Buffer.alloc(4096, 0x6d); put(stackBase, expected);
      expected.writeUInt32LE(0, 2048); e.guest_write32(stack, 0);
      args.forEach((v, i) => expected.writeUInt32LE(v >>> 0, 2048 - args.length * 4 + i * 4));
      expected.writeUInt32LE(pc + body.length - 1, 2048 - args.length * 4 - 4);
      const saved = { ebx: 0x12345678, ebp: 0x456789ab, esi: 0x23456789, edi: 0x3456789a };
      for (const [reg, value] of Object.entries(saved)) e['set_' + reg](value);
      e.set_eax(0x81234567); e.set_esp(stack); e.clear_yield(); e.set_eip(pc);
      for (let n = 0; n < 64 && e.get_eip(); n++) e.run(64);
      assert.equal(e.get_eip(), 0, name + ' finite guest return');
      assert.equal(e.get_yield_reason(), 0, name + ' synchronous return');
      assert.equal(e.get_esp() >>> 0, stack + 4, name + ' stdcall cleanup');
      assert.deepEqual(bytes(stackBase, 4096), expected, name + ' complete stack guards');
      assert.deepEqual(bytes(pc, 128), codeExpected, name + ' complete code guards');
      for (const [reg, value] of Object.entries(saved)) assert.equal(e['get_' + reg]() >>> 0, value, name + ' ' + reg);
      assert.equal(e.guest_span_cursor_bytes(), 0, name + ' releases spans');
      assert.equal(e.guest_span_overflow_count(), 0, name + ' no span overflow');
      calls++; return e.get_eax() >>> 0;
    };
    assert.notEqual(api('AllocConsole', []), 0); attached = true;
    input = api('GetStdHandle', [0xfffffff6]); assert(input && input !== 0xffffffff);
    assert.notEqual(api('FlushConsoleInputBuffer', [input]), 0);
    heap = api('HeapCreate', [0x04000000, 4096, 0]); assert(heap);
    shared = api('HeapAlloc', [heap, 8, 24]); assert(shared);
    assert(shared >= 0x80000000 && shared < 0x81000000, 'actual allocated HEAP_SHARED output');
    assert.equal(api('HeapSize', [heap, 0, shared]), 24);
    assert.equal(api('HeapValidate', [heap, 0, shared]), 1);
    const linear = pe.addr('linear'); assert(linear < 0x80000000);
    const source = alloc(92), record = alloc(52), count = alloc(24);
    const sourceExpected = Buffer.alloc(92, 0xa7);
    // Exactly three ordinary ASCII KEY_EVENT records: A, B, C down, repeat=1.
    const records = Buffer.alloc(60);
    for (const [i, scan] of [0x1e, 0x30, 0x2e].entries()) {
      const off = i * 20;
      records.writeUInt16LE(1, off); records.writeUInt32LE(1, off + 4);
      records.writeUInt16LE(1, off + 8); records.writeUInt16LE(0x41 + i, off + 10);
      records.writeUInt16LE(scan, off + 12); records[off + 14] = 0x41 + i;
    }
    records.copy(sourceExpected, 16); put(source, sourceExpected);
    const countBefore = Buffer.alloc(24, 0xc9);
    const checkCount = n => {
      const expected = Buffer.from(countBefore); expected.writeUInt32LE(n, 8);
      assert.deepEqual(bytes(count, 24), expected, 'whole count output with guards');
    };
    put(count, countBefore);
    assert.notEqual(api('WriteConsoleInputA', [input, source + 16, 3, count + 8]), 0); checkCount(3);
    const recordExpected = Buffer.alloc(52, 0xb5); put(record, recordExpected); put(count, countBefore);
    assert.notEqual(api('ReadConsoleInputA', [input, record + 16, 1, count + 8]), 0); checkCount(1);
    // INPUT_RECORD alignment padding at +2..3 is not output data.
    records.subarray(0, 2).copy(recordExpected, 16);
    records.subarray(4, 20).copy(recordExpected, 20);
    assert.deepEqual(bytes(record, 52), recordExpected, 'exact first key record, padding and all guards');
    const frozenCount = bytes(count, 24);
    let control;
    for (const [label, active, inactive] of [['linear', linear, shared], ['shared', shared, linear]]) {
      const before = Buffer.from(Array.from({ length: 24 }, (_, i) => (0x53 + i * 17) & 255));
      const idle = Buffer.from(Array.from({ length: 24 }, (_, i) => (0x81 + i * 13) & 255));
      put(active, before); put(inactive, idle);
      assert.notEqual(api('GetNumberOfConsoleInputEvents', [input, active + 8]), 0);
      const expected = Buffer.from(before); expected.writeUInt32LE(2, 8);
      assert.deepEqual(bytes(active, 24), expected, label + ' literal two and complete allocation guards');
      assert.deepEqual(bytes(inactive, 24), idle, label + ' entire inactive output unchanged');
      const output = bytes(active + 8, 4);
      if (control) assert.deepEqual(output, control, 'shared and linear counts agree'); else control = output;
      assert.deepEqual(bytes(source, 92), sourceExpected, 'entire authored source unchanged');
      assert.deepEqual(bytes(record, 52), recordExpected, 'query preserves removed record and guards');
      assert.deepEqual(bytes(count, 24), frozenCount, 'query preserves read count and guards');
      queries++;
    }
    assert.equal(queries, 2);
    assert.equal(api('HeapValidate', [heap, 0, shared]), 1);
  } finally {
    const errors = [], clean = f => { try { f(); } catch (error) { errors.push(error); } };
    if (attached) {
      if (input) clean(() => assert.notEqual(api('FlushConsoleInputBuffer', [input]), 0));
      clean(() => assert.notEqual(api('FreeConsole', []), 0));
      clean(() => assert.equal(api('GetConsoleWindow', []), 0, 'detached console'));
    }
    if (shared) clean(() => assert.equal(api('HeapFree', [heap, 0, shared]), 1));
    if (heap) clean(() => assert.equal(api('HeapDestroy', [heap]), 1));
    for (const p of allocations.reverse()) clean(() => e.guest_free(p));
    vfs.closeAllDiskHandles(); ctx.stopAudio?.();
    assert.deepEqual(errors, [], 'all cleanup operations succeeded');
    assert.equal(e.guest_span_cursor_bytes(), 0, 'final spans closed');
  }
  console.log('PASS public console event removal ' + JSON.stringify({ calls, queries,
    written: 3, read: 1, remaining: 2, outputs: ['linear', 'allocated HEAP_SHARED'],
    fullGuards: true, stdcall: true, nonvolatiles: true, cleanup: 'PASS',
    moduleSHA256: sha(wasm), fixtureSHA256: sha(image) }));
})().catch(error => { console.error(error.stack || error); process.exitCode = 1; });
