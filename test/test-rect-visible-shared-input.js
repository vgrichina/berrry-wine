#!/usr/bin/env node
'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const crypto = require('node:crypto');
const { bootRenderHarness } = require('./render-helper');
const { makeFixture, iat } = require('../tools/kernel32-native-fixture');

// Guest Win98 memory/display API compatibility only, no real-system access.
// Public authored x86 calls and literal geometry, never a helper-derived oracle.
// https://learn.microsoft.com/en-us/windows/win32/api/wingdi/nf-wingdi-rectvisible
const TOTAL = 83, GUARD = 32;
async function main() {
  const wasm = process.argv[2] ? fs.readFileSync(process.argv[2]) : require('./compile-src').compileSrcWasm();
  console.log('module sha256', crypto.createHash('sha256').update(wasm).digest('hex'));
  const { exports: e, memory } = await bootRenderHarness({ fonts: 'none', prebuiltModule: new WebAssembly.Module(wasm) });
  const pe = makeFixture();
  new Uint8Array(memory.buffer).set(pe, e.get_staging());
  assert(require('../lib/process-boot').checkLoadPeEntry(e.load_pe(pe.length)));
  e.set_api_log(0);
  const allocations = [], handles = [], regions = [], bitmaps = [], selected = [];
  const alloc = n => { const p = e.guest_alloc(n) >>> 0; assert(p); allocations.push(p); return p; };
  const w = (p, v) => e.guest_write32(p, v), r = p => e.guest_read32(p) >>> 0;
  const put = (p, b) => b.forEach((v, i) => e.guest_write8(p + i, v));
  const read = (p, n = TOTAL) => Buffer.from(Array.from({ length: n }, (_, i) => e.guest_read8(p + i)));
  const sinkAddress = e.guest_to_wasm(0) >>> 0;
  const sinkBytes = () => Buffer.from(new Uint8Array(memory.buffer, sinkAddress, 16));
  const string = s => { const b = Buffer.from(s + '\0'), p = alloc(b.length); put(p, b); return p; };
  const stack = alloc(4096) + 2048, entries = {};
  let calls = 0, queries = 0;
  function call(entry, args) {
    const body = [], dword = v => { const b = Buffer.alloc(4); b.writeUInt32LE(v >>> 0); body.push(...b); };
    for (const arg of args.slice().reverse()) { body.push(0x68); dword(arg); }
    body.push(0xb8); dword(entry); body.push(0xff, 0xd0, 0xc3);
    const code = alloc(body.length); put(code, body);
    const argBase = stack - args.length * 4, lowGuard = argBase - 8;
    w(lowGuard, 0x1234abcd); w(stack, 0); w(stack + 4, 0xabcd1234);
    const saved = { ebx: 0x12345678, esi: 0x23456789, edi: 0x3456789a, ebp: 0x456789ab };
    for (const [reg, value] of Object.entries(saved)) e[`set_${reg}`](value);
    e.set_esp(stack); e.clear_yield(); e.set_eip(code);
    for (let i = 0; i < 64 && e.get_eip(); i++) {
      e.run(64);
      if (e.get_yield_reason()) {
        assert.equal(e.get_yield_reason(), 5, 'only expected DLL unload yield');
        const outcome = require('../lib/dll-loader').serviceDllUnload({ exports: e, memoryBuffer: memory.buffer });
        assert(outcome && !outcome.terminal);
      }
    }
    assert.equal(e.get_eip(), 0, 'bounded guest return');
    assert.equal(e.get_esp() >>> 0, stack + 4, 'stdcall cleanup');
    assert.equal(r(lowGuard), 0x1234abcd); assert.equal(r(stack + 4), 0xabcd1234);
    assert.deepEqual(args.map((_, i) => r(argBase + i * 4)), args.map(v => v >>> 0), 'arguments immutable');
    for (const [reg, value] of Object.entries(saved)) assert.equal(e[`get_${reg}`]() >>> 0, value, reg);
    assert.equal(e.guest_span_cursor_bytes(), 0, 'span released on every return');
    assert.equal(e.guest_span_overflow_count(), 0);
    calls++; return e.get_eax() >>> 0;
  }
  const dll = call(r(iat('LoadLibraryA')), [string('gdi32.dll')]); assert(dll);
  const kernel = call(r(iat('GetModuleHandleA')), [string('kernel32.dll')]); assert(kernel);
  function api(name, ...args) {
    if (!entries[name]) {
      entries[name] = call(r(iat('GetProcAddress')), [/^(Heap|GetLastError|SetLastError)/.test(name) ? kernel : dll, string(name)]);
      assert(entries[name], name);
    }
    return call(entries[name], args);
  }
  let heap = 0, shared = 0, spare = 0;
  try {
    heap = api('HeapCreate', 0x04000000, 4096, 0); assert(heap);
    shared = api('HeapAlloc', heap, 8, TOTAL); spare = api('HeapAlloc', heap, 8, TOTAL); assert(shared && spare);
    assert(shared >= 0x80000000 && shared < 0x81000000, 'actual allocated HEAP_SHARED RECT');
    for (const p of [shared, spare]) { assert.equal(api('HeapSize', heap, 0, p), TOTAL); assert.equal(api('HeapValidate', heap, 0, p), 1); }
    const linear = alloc(TOTAL), independent = alloc(TOTAL), bmi = alloc(40), out = alloc(4);
    assert(linear < 0x80000000);
    put(bmi, Buffer.from('2800000040000000c0ffffff01002000000000000000000000000000000000000000000000000000', 'hex'));
    for (let i = 0; i < 2; i++) {
      const dc = api('CreateCompatibleDC', 0); assert(dc); handles.push(dc);
      const bitmap = api('CreateDIBSection', dc, bmi, 0, out, 0, 0); assert(bitmap); bitmaps.push(bitmap);
      selected.push(api('SelectObject', dc, bitmap));
    }
    const [dc, dc2] = handles;
    function region(...rect) { const h = api('CreateRectRgn', ...rect); assert(h); regions.push(h); return h; }
    assert.equal(api('SelectClipRgn', dc, region(10, 10, 30, 30)), 2);
    const targets = [['linear', linear]];
    if (!process.env.RECTVISIBLE_LINEAR_ONLY) targets.push(['shared', shared]);
    const buffers = [linear, shared, spare, independent];
    function query(label, p, rect, want, target = dc, alignment = 0) {
      for (let j = 0; j < buffers.length; j++) put(buffers[j], Buffer.from(Array.from({ length: TOTAL }, (_, i) => (i * 17 + j * 43 + alignment * 31 + 0x53) & 255)));
      if (p) rect.forEach((x, i) => w(p + i * 4, x));
      const before = buffers.map(b => read(b));
      const sink = sinkBytes();
      // Existing g2w(NULL) clears the first DWORD, retaining the other bytes.
      if (!p) sink.fill(0, 0, 4);
      api('SetLastError', 0x12345678);
      assert.equal(api('RectVisible', target, p), want, label + ' literal BOOL');
      assert.equal(api('GetLastError'), 0x12345678, label + ' LastError');
      buffers.forEach((b, i) => assert.deepEqual(read(b), before[i], label + ' entire input/allocation/guards ' + i));
      assert.deepEqual(sinkBytes(), sink, 'NULL g2w sentinel compatibility');
      queries++; console.log(JSON.stringify({ label, alignment, want, queries }));
    }
    // Independent literals for the explicit [10,10,30,30) clip.
    const simple = [
      ['inside', [12, 13, 18, 19], 1], ['partial', [8, 8, 12, 12], 1],
      ['outside', [31, 32, 38, 39], 0], ['empty origin', [0, 0, 0, 0], 0],
      // Measured existing behavior, preserved here rather than changing clip policy.
      ['degenerate inside compatibility', [12, 12, 12, 18], 1],
      ['touch-right', [30, 12, 35, 18], 0], ['touch-bottom', [12, 30, 18, 35], 0],
      ['negative', [-8, -9, -1, -2], 0], ['cover', [-8, -9, 40, 45], 1],
    ];
    for (const [kind, base] of targets) for (let alignment = 0; alignment < 4; alignment++)
      for (const [label, rect, want] of simple) query(kind + '/' + label, base + GUARD + alignment, rect, want, dc, alignment);
    // DC isolation, empty clipping and nested save/restore use unchanged policy.
    for (const [kind, base] of targets) {
      const p = base + GUARD + 1;
      query(kind + '/independent DC', p, [31, 32, 38, 39], 1, dc2);
      const saved = api('SaveDC', dc); assert(saved);
      assert.equal(api('IntersectClipRect', dc, 15, 15, 25, 25), 2);
      query(kind + '/intersection outside', p, [12, 12, 14, 14], 0);
      query(kind + '/intersection partial', p, [14, 14, 16, 16], 1);
      assert(api('SaveDC', dc)); assert.equal(api('ExcludeClipRect', dc, 15, 15, 25, 25), 1);
      query(kind + '/empty clip', p, [16, 16, 18, 18], 0);
      assert.equal(api('RestoreDC', dc, -1), 1); query(kind + '/nested restore', p, [16, 16, 18, 18], 1);
      assert.equal(api('RestoreDC', dc, saved), 1); query(kind + '/outer restore', p, [12, 12, 14, 14], 1);
    }
    const left = region(10, 10, 15, 20), right = region(25, 10, 30, 20), union = region(0, 0, 0, 0);
    assert.equal(api('CombineRgn', union, left, right, 2), 3); assert.equal(api('SelectClipRgn', dc, union), 3);
    for (const [kind, base] of targets) for (let a = 0; a < 4; a++) {
      query(kind + '/complex gap', base + GUARD + a, [17, 12, 23, 18], 0);
      query(kind + '/complex bridge', base + GUARD + a, [14, 12, 26, 18], 1);
    }
    // Logical (3,4)..(5,6) maps to device (11,12)..(15,18).
    assert.equal(api('SetMapMode', dc, 8), 1);
    for (const [name, x, y] of [['SetWindowExtEx', 1, 1], ['SetViewportExtEx', 2, 3], ['SetWindowOrgEx', 1, 2], ['SetViewportOrgEx', 7, 6]]) assert.equal(api(name, dc, x, y, 0), 1);
    for (const [kind, base] of targets) for (let a = 0; a < 4; a++) {
      query(kind + '/mapped visible', base + GUARD + a, [3, 4, 5, 6], 1);
      query(kind + '/mapped gap', base + GUARD + a, [7, 4, 9, 6], 0);
    }
    assert.equal(api('PtVisible', dc, 3, 4), 1); assert.equal(api('PtVisible', dc, 7, 4), 0);
    // Invalid parameters are undefined by Microsoft: preserve measured local
    // validation/NULL behavior without claiming a Windows reference verdict.
    const brush = api('CreateSolidBrush', 0x102030); assert(brush);
    const deleted = api('CreateCompatibleDC', 0); assert(deleted); assert.equal(api('DeleteDC', deleted), 1);
    try {
      for (const h of [0, 0x12345678, brush, deleted]) {
        query('invalid DC NULL', 0, [], 0, h);
        for (const [kind, base] of targets) query(kind + '/invalid DC', base + GUARD + 3, [3, 4, 5, 6], 0, h);
      }
      query('NULL RECT', 0, [], 0);
      const originalSink = sinkBytes(), seeded = Buffer.alloc(16);
      [3, 4, 5, 6].forEach((x, i) => seeded.writeInt32LE(x, i * 4));
      new Uint8Array(memory.buffer, sinkAddress, 16).set(seeded);
      try { query('NULL retains g2w sentinel compatibility', 0, [], 1); }
      finally { new Uint8Array(memory.buffer, sinkAddress, 16).set(originalSink); }
    } finally { assert.equal(api('DeleteObject', brush), 1); }
    console.log(JSON.stringify({ passed: true, queries, calls, shared: !process.env.RECTVISIBLE_LINEAR_ONLY, allAlignments: true }));
  } finally {
    for (let i = 0; i < handles.length; i++) {
      if (selected[i] !== undefined) api('SelectObject', handles[i], selected[i]);
      if (bitmaps[i]) assert.equal(api('DeleteObject', bitmaps[i]), 1);
      assert.equal(api('DeleteDC', handles[i]), 1);
    }
    for (const h of regions) assert.equal(api('DeleteObject', h), 1);
    for (const p of [shared, spare]) if (p) { assert.equal(api('HeapValidate', heap, 0, p), 1); assert.equal(api('HeapFree', heap, 0, p), 1); }
    if (heap) assert.equal(api('HeapDestroy', heap), 1);
    assert.equal(call(r(iat('FreeLibrary')), [dll]), 1);
    assert.equal(e.guest_span_cursor_bytes(), 0); assert.equal(e.guest_span_overflow_count(), 0);
    for (const p of allocations.reverse()) e.guest_free(p);
    console.log(JSON.stringify({ resourcesClosed: true, calls, queries }));
  }
}
main().catch(error => { console.error(error.stack || error); process.exitCode = 1; });
