'use strict';

// Authored x86 public GDI callers; emulated Win98 guest memory only.
// https://learn.microsoft.com/en-us/windows/win32/api/wingdi/nf-wingdi-getclipbox
// https://learn.microsoft.com/en-us/windows/win32/api/wingdi/nf-wingdi-getrgnbox
const assert = require('node:assert/strict');
const fs = require('node:fs');
const crypto = require('node:crypto');
const { bootRenderHarness } = require('./render-helper');
const { checkLoadPeEntry } = require('../lib/process-boot');
const { makeFixture, iat } = require('../tools/kernel32-native-fixture');

async function main() {
  const wasm = fs.readFileSync(process.argv[2] || require('node:path').join(__dirname, '../build/wine-assembly.wasm'));
  const selected = process.argv[3] || 'both';
  assert(['both', 'GetClipBox', 'GetRgnBox'].includes(selected));
  console.log('module sha256', crypto.createHash('sha256').update(wasm).digest('hex'));
  const { exports: e, memory } = await bootRenderHarness({ fonts: 'none', prebuiltModule: new WebAssembly.Module(wasm),
    beforeInstantiate: ctx => { ctx.sharedHeapOperation = require('../lib/shared-heap').systemOperation; },
  });
  const pe = makeFixture();
  new Uint8Array(memory.buffer).set(pe, e.get_staging());
  assert(checkLoadPeEntry(e.load_pe(pe.length))); e.set_api_log(0);
  const allocations = [];
  const alloc = n => { const p = e.guest_alloc(n) >>> 0; assert(p); allocations.push(p); return p; };
  const w = (p, v) => e.guest_write32(p, v), r = p => e.guest_read32(p) >>> 0;
  const string = s => {
    const b = Buffer.from(s + '\0', 'latin1'), p = alloc(b.length);
    b.forEach((v, i) => e.guest_write8(p + i, v)); return p;
  };
  const stack = alloc(4096) + 2048;
  let calls = 0;
  function call(entry, args) {
    const body = [], dword = v => { const b = Buffer.alloc(4); b.writeUInt32LE(v >>> 0); body.push(...b); };
    for (const arg of args.slice().reverse()) { body.push(0x68); dword(arg); }
    body.push(0xb8); dword(entry); body.push(0xff, 0xd0, 0xc3);
    const code = alloc(body.length); body.forEach((v, i) => e.guest_write8(code + i, v));
    const argBase = stack - args.length * 4, low = argBase - 8;
    w(low, 0x1234abcd); w(stack, 0); w(stack + 4, 0xabcd1234);
    const saved = { ebx: 0x12345678, esi: 0x23456789, edi: 0x3456789a, ebp: 0x456789ab };
    for (const [reg, v] of Object.entries(saved)) e[`set_${reg}`](v);
    e.set_esp(stack); e.clear_yield(); e.set_eip(code);
    for (let i = 0; i < 64 && e.get_eip(); i++) {
      e.run(64);
      if (e.get_yield_reason()) {
        assert.equal(e.get_yield_reason(), 5, 'only DLL unload yield');
        const outcome = require('../lib/dll-loader').serviceDllUnload({ exports: e, memoryBuffer: memory.buffer });
        assert(outcome && !outcome.terminal);
      }
    }
    assert.equal(e.get_eip(), 0, 'bounded guest return');
    assert.equal(e.get_esp() >>> 0, stack + 4, 'stdcall');
    assert.equal(r(low), 0x1234abcd); assert.equal(r(stack + 4), 0xabcd1234);
    assert.deepEqual(args.map((_, i) => r(argBase + i * 4)), args.map(v => v >>> 0), 'arguments');
    for (const [reg, v] of Object.entries(saved)) assert.equal(e[`get_${reg}`]() >>> 0, v, reg);
    assert.equal(e.guest_span_cursor_bytes(), 0, 'spans closed');
    calls++; return e.get_eax() >>> 0;
  }
  const dll = call(r(iat('LoadLibraryA')), [string('gdi32.dll')]); assert(dll);
  const kernel = call(r(iat('GetModuleHandleA')), [string('kernel32.dll')]); assert(kernel);
  const entries = {};
  function api(name, ...args) {
    if (!entries[name]) {
      entries[name] = call(r(iat('GetProcAddress')), [/^(Heap|SetLastError|GetLastError)/.test(name) ? kernel : dll, string(name)]);
      assert(entries[name], name);
    }
    return call(entries[name], args);
  }
  const linearOnly = process.argv[4] === 'linear';
  let heap = 0, shared = 0, dc = 0, bitmap = 0, oldBitmap = 0, queries = 0;
  const regions = new Set(), counts = { GetClipBox: { linear: 0, shared: 0, null: 0 }, GetRgnBox: { linear: 0, shared: 0, null: 0 } };
  const region = (...rect) => { const h = api('CreateRectRgn', ...rect); assert(h); regions.add(h); return h; };
  const bytes = p => Buffer.from(Array.from({ length: 160 }, (_, i) => e.guest_read8(p + i)));
  try {
    heap = api('HeapCreate', 0x04000000, 4096, 0); assert(heap);
    shared = api('HeapAlloc', heap, 8, 160); assert(shared >= 0x80000000 && shared < 0x81000000);
    assert.equal(api('HeapSize', heap, 0, shared), 160);
    const bases = [alloc(160), shared];
    dc = api('CreateCompatibleDC', 0); assert(dc);
    const bmi = alloc(40), out = alloc(4);
    for (let i = 0; i < 40; i += 4) w(bmi + i, 0);
    w(bmi, 40); w(bmi + 4, 128); w(bmi + 8, -128); w(bmi + 12, 1 | (32 << 16));
    bitmap = api('CreateDIBSection', dc, bmi, 0, out, 0, 0); assert(bitmap);
    oldBitmap = api('SelectObject', dc, bitmap); assert(oldBitmap);
    const simple = region(-90, -80, -10, -5), empty = region(0, 0, 0, 0);
    const left = region(1, 2, 11, 12), right = region(21, 22, 31, 42), complex = region(0, 0, 0, 0);
    assert.equal(api('CombineRgn', complex, left, right, 2), 3);
    const deleted = region(3, 4, 5, 6);
    assert.equal(api('DeleteObject', deleted), 1); regions.delete(deleted);
    function query(name, handle, kind, label, complexity, rectangle) {
      for (let alignment = 0; alignment < (kind < 0 ? 1 : 4); alignment++) {
        bases.forEach((p, k) => { for (let i = 0; i < 160; i++) e.guest_write8(p + i, (i * 17 + k * 31 + queries * 3) & 255); });
        const expected = bases.map(bytes), offset = 64 + alignment;
        // Pinned emulator NULL sink ABI (docs/memory-map.md), not an allocated
        // region base. Clip NULL translates through the sink (clearing its first
        // DWORD even on failure); region NULL is passed through as core zero.
        const sink = new Uint8Array(memory.buffer, 0xf0, 16), expectedSink = Buffer.from(sink);
        if (kind < 0 && name === 'GetClipBox') expectedSink.writeInt32LE(0, 0);
        if (kind < 0 && name === 'GetClipBox' && rectangle)
          rectangle.forEach((v, i) => expectedSink.writeInt32LE(v, i * 4));
        if (kind >= 0 && rectangle) rectangle.forEach((v, i) => expected[kind].writeInt32LE(v, offset + i * 4));
        const tag = name + ' ' + (kind < 0 ? 'null' : kind ? 'shared' : 'linear') + ' ' + label + ' alignment=' + alignment;
        console.log('CASE', tag);
        api('SetLastError', 0x54321);
        assert.equal(api(name, handle, kind < 0 ? 0 : bases[kind] + offset), complexity, tag + ' complexity');
        assert.equal(api('GetLastError'), 0x54321, tag + ' existing LastError');
        bases.forEach((p, k) => assert.deepEqual(bytes(p), expected[k], tag + ' whole allocation=' + k));
        assert.deepEqual(Buffer.from(sink), expectedSink, tag + ' NULL sink compatibility');
        counts[name][kind < 0 ? 'null' : kind ? 'shared' : 'linear']++; queries++;
      }
    }
    for (const name of ['GetClipBox', 'GetRgnBox'].filter(n => selected === 'both' || n === selected)) {
      // Complete the independently literal linear controls before touching a
      // shared output, so each API has its own meaningful before-failure run.
      for (const kind of linearOnly ? [0] : [0, 1]) {
        if (name === 'GetRgnBox') {
          query(name, simple, kind, 'signed simple', 2, [-90, -80, -10, -5]);
          query(name, empty, kind, 'empty', 1, [0, 0, 0, 0]);
          query(name, complex, kind, 'disjoint', 3, [1, 2, 31, 42]);
          // Failure-output compatibility is measured before the fix too.
          query(name, 0, kind, 'invalid zero handle', 0, null);
          query(name, deleted, kind, 'deleted handle', 0, null);
          query(name, bitmap, kind, 'wrong object type', 0, null);
        } else {
          assert.equal(api('SelectClipRgn', dc, 0), 1);
          assert.equal(api('SetWindowOrgEx', dc, 0, 0, 0), 1);
          assert.equal(api('SetViewportOrgEx', dc, 17, -23, 0), 1);
          query(name, dc, kind, 'surface logical', 2, [-17, 23, 111, 151]);
          assert.equal(api('IntersectClipRect', dc, -9, 31, 77, 99), 2);
          query(name, dc, kind, 'simple', 2, [-9, 31, 77, 99]);
          assert.equal(api('ExcludeClipRect', dc, 5, 45, 20, 60), 3);
          query(name, dc, kind, 'interior hole', 3, [-9, 31, 77, 99]);
          assert.equal(api('SetWindowOrgEx', dc, 11, -7, 0), 1);
          query(name, dc, kind, 'window origin', 3, [2, 24, 88, 92]);
          assert.equal(api('SetViewportOrgEx', dc, -3, 9, 0), 1);
          query(name, dc, kind, 'both origins', 3, [22, -8, 108, 60]);
          assert.equal(api('IntersectClipRect', dc, 80, -8, 108, 60), 2);
          query(name, dc, kind, 'mapped strip', 2, [80, -8, 108, 60]);
          assert.equal(api('SelectClipRgn', dc, empty), 1);
          // Empty bounds retain the emulator's established logical origin.
          query(name, dc, kind, 'mapped empty', 1, [14, -16, 14, -16]);
          assert.equal(api('SelectClipRgn', dc, 0), 1);
        }
      }
      query(name, name === 'GetRgnBox' ? simple : dc, -1, 'NULL compatibility', 2,
        name === 'GetClipBox' ? [14, -16, 142, 112] : null);
      if (name === 'GetRgnBox') query(name, 0, -1, 'NULL invalid handle', 0, null);
    }
    // Force the existing GetClipBox allocation-failure path using only public
    // region handles. Its return and untouched output are compatibility checks,
    // not a new claim about undocumented Windows failure bytes.
    if (selected !== 'GetRgnBox') {
      let full = false;
      for (let i = 0; i < 4096; i++) {
        const h = api('CreateRectRgn', 0, 0, 1, 1);
        if (!h) { full = true; break; }
        regions.add(h);
      }
      assert(full, 'bounded region capacity reached');
      for (const kind of linearOnly ? [0] : [0, 1])
        query('GetClipBox', dc, kind, 'region allocation failure', 0, null);
      query('GetClipBox', dc, -1, 'NULL allocation failure', 0, null);
    }
    for (const name of ['GetClipBox', 'GetRgnBox']) {
      const active = selected === 'both' || selected === name;
      const n = name === 'GetClipBox' ? 32 : 24;
      assert.deepEqual(counts[name], { linear: active ? n : 0,
        shared: active && !linearOnly ? n : 0, null: active ? 2 : 0 }, name + ' complete matrix');
    }
  } finally {
    if (dc && oldBitmap) assert.equal(api('SelectObject', dc, oldBitmap), bitmap);
    if (bitmap) assert.equal(api('DeleteObject', bitmap), 1);
    if (dc) assert.equal(api('DeleteDC', dc), 1);
    for (const h of regions) assert.equal(api('DeleteObject', h), 1);
    if (shared) { assert.equal(api('HeapValidate', heap, 0, shared), 1); assert.equal(api('HeapFree', heap, 0, shared), 1); }
    if (heap) assert.equal(api('HeapDestroy', heap), 1);
    assert.equal(call(r(iat('FreeLibrary')), [dll]), 1);
    assert.equal(e.guest_span_cursor_bytes(), 0); assert.equal(e.guest_span_overflow_count(), 0);
    for (const p of allocations.reverse()) e.guest_free(p);
    console.log(JSON.stringify({ queries, counts, calls, resourcesClosed: true }));
  }
  console.log('PASS public GetClipBox/GetRgnBox literal RECTs, complexity, linear/shared/NULL, failure compatibility, guards and ABI');
}
main().catch(error => { console.error(error.stack || error); process.exitCode = 1; });

