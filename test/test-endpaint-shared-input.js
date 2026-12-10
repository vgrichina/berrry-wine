'use strict';
// Guest Win98 memory/message API compatibility only; no real-system access.
// Public authored x86 callers; each EndPaint owns a fresh real BeginPaint DC.
// https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-endpaint
const assert = require('node:assert/strict');
const fs = require('node:fs');
const crypto = require('node:crypto');
const { bootRenderHarness } = require('./render-helper');
const { checkLoadPeEntry } = require('../lib/process-boot');
const { makeFixture, iat } = require('../tools/kernel32-native-fixture');

async function main() {
  const wasm = fs.readFileSync(process.argv[2] || require('node:path').join(__dirname, '../build/wine-assembly.wasm'));
  console.log('module sha256', crypto.createHash('sha256').update(wasm).digest('hex'));
  let endObserver = null, ends = 0;
  const { exports: e, memory } = await bootRenderHarness({ fonts: 'none', prebuiltModule: new WebAssembly.Module(wasm),
    beforeInstantiate: (ctx, host) => {
      ctx.sharedHeapOperation = require('../lib/shared-heap').systemOperation;
      const original = host.paint_end;
      host.paint_end = hwnd => { ends++; if (endObserver) endObserver(hwnd); original(hwnd); };
    },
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
    const argBase = stack - args.length * 4, low = stack - 2048;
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
  const dll = call(r(iat('LoadLibraryA')), [string('user32.dll')]); assert(dll);
  const kernel = call(r(iat('GetModuleHandleA')), [string('kernel32.dll')]); assert(kernel);
  const entries = {};
  function api(name, ...args) {
    if (!entries[name]) {
      entries[name] = call(r(iat('GetProcAddress')), [/^(Heap|SetLastError|GetLastError)/.test(name) ? kernel : dll, string(name)]);
      assert(entries[name], name);
    }
    return call(entries[name], args);
  }
  const linearOnly = process.argv[3] === 'linear';
  const TOTAL = 160, PS_BYTES = 64;
  let heap = 0, shared = 0, root = 0, child = 0, active = null, queries = 0;
  const initialDCs = e.gdi_dc_state_used();
  const bytes = p => Buffer.from(Array.from({ length: TOTAL }, (_, i) => e.guest_read8(p + i)));
  const putBytes = (p, b) => b.forEach((v, i) => e.guest_write8(p + i, v));
  const putRect = (p, a) => a.forEach((v, i) => w(p + i * 4, v));
  const readRect = p => [0, 4, 8, 12].map(o => e.guest_read32(p + o));
  const u32 = v => [v, v >>> 8, v >>> 16, v >>> 24].map(b => b & 255);
  const code = body => { const p = alloc(body.length); putBytes(p, body); return p; };
  try {
    heap = api('HeapCreate', 0x04000000, 4096, 0); assert(heap);
    shared = api('HeapAlloc', heap, 8, TOTAL); assert(shared >= 0x80000000 && shared < 0x81000000);
    assert.equal(api('HeapSize', heap, 0, shared), TOTAL);
    assert.equal(api('HeapValidate', heap, 0, shared), 1);
    const linear = alloc(TOTAL), prepared = alloc(TOTAL), damage = alloc(16), fresh = alloc(16), output = alloc(16);
    root = api('CreateWindowExA', 0, string('STATIC'), string('EndPaint'), 0x90000000,
      0, 0, 120, 100, 0, 0, 0x400000, 0); assert(root);
    child = api('CreateWindowExA', 0, string('STATIC'), string('Child'), 0x50000000,
      5, 6, 80, 70, root, 0, 0x400000, 0); assert(child);
    // Warm native control paint records before taking resource measurements.
    assert(api('BeginPaint', root, prepared + 32)); active = { hwnd: root, ps: prepared + 32 };
    assert(api('EndPaint', root, active.ps)); active = null;
    const record = alloc(16);
    for (const name of ['InvalidateRect'])
      entries[name] = call(r(iat('GetProcAddress')), [dll, string(name)]);
    // An actual guest WM_ERASEBKGND callback borrows the real HDC, records it,
    // and may invalidate fresh damage before BeginPaint returns.
    const eraseBody = [0xff, 0x05, ...u32(record),
      0x8b, 0x44, 0x24, 12, 0xa3, ...u32(record + 4),
      0xa1, ...u32(record + 8), 0x85, 0xc0, 0x74, 18,
      0x6a, 0, 0x68, ...u32(fresh), 0xff, 0x74, 0x24, 12,
      0xb8, ...u32(entries.InvalidateRect), 0xff, 0xd0,
      0xb8, ...u32(1), 0xc2, 16, 0];
    // JE selects the erase body; all other messages return TRUE.
    const proc = code([0x83, 0x7c, 0x24, 8, 0x14, 0x74, 8,
      0xb8, ...u32(1), 0xc2, 16, 0, ...eraseBody]);
    assert(api('SetWindowLongA', root, -4, proc));
    assert(api('SetWindowLongA', child, -4, proc));
    w(record + 8, 0);
    for (const hwnd of [root, child]) {
      assert(api('BeginPaint', hwnd, prepared + 32)); active = { hwnd, ps: prepared + 32 };
      assert(api('EndPaint', hwnd, active.ps)); active = null;
    }
    // Separate lifecycles for every memory class, alignment and damage case.
    // No fabricated HDC and no paint is ended twice to compare the inputs.
    for (const [label, source] of linearOnly ? [['linear', linear]] : [['linear', linear], ['shared', shared]]) {
      for (const hwnd of [root, child]) for (const mode of ['clean', 'dirty', 'renew', 'erase-renew']) {
        for (let alignment = 0; alignment < 4; alignment++) {
          const offset = 32 + alignment, ps = prepared + offset;
          // Parent invalidation can mark descendants for erase. Consume that
          // prior cycle with the real callback before measuring this case.
          w(record + 8, 0);
          assert(api('BeginPaint', hwnd, ps)); active = { hwnd, ps };
          assert(api('EndPaint', hwnd, ps)); active = null;
          for (const base of [root, child]) assert(api('ValidateRect', base, 0));
          putRect(damage, [3, 4, 17, 21]); putRect(fresh, [31, 33, 47, 52]);
          w(record, 0); w(record + 4, 0); w(record + 8, mode === 'erase-renew' ? 1 : 0);
          if (mode !== 'clean') assert(api('InvalidateRect', hwnd, damage, mode === 'erase-renew' ? 1 : 0));
          const authored = Buffer.from(Array.from({ length: TOTAL }, (_, i) => (i * 17 + alignment * 31 + queries * 3) & 255));
          putBytes(prepared, authored); putBytes(source, authored);
          const beforeDCs = e.gdi_dc_state_used(), beforeEnds = ends;
          const hdc = api('BeginPaint', hwnd, ps); assert(hdc);
          active = { hwnd, ps };
          assert.equal(r(ps), hdc, 'real BeginPaint result stored in PAINTSTRUCT');
          assert.equal(e.gdi_dc_state_used(), beforeDCs + 1, 'one paint DC acquired');
          assert.deepEqual(readRect(ps + 8), mode === 'clean' ? (hwnd === root ? [0, 0, 120, 100] : [0, 0, 80, 70]) : [3, 4, 17, 21], 'literal rcPaint including existing clean-window fallback');
          assert.equal(r(ps + 4), 0, 'erase handled / no erase');
          assert.equal(r(record), mode === 'erase-renew' ? 1 : 0, 'erase callback count');
          if (mode === 'erase-renew') assert.equal(r(record + 4), hdc, 'erase borrows returned HDC');
          const canonical = bytes(prepared);
          assert.deepEqual(canonical.subarray(0, offset), authored.subarray(0, offset), 'BeginPaint leading guard');
          assert.deepEqual(canonical.subarray(offset + PS_BYTES), authored.subarray(offset + PS_BYTES), 'BeginPaint trailing guard');
          // Byte-copy the actual 64-byte PAINTSTRUCT, including reserved bytes.
          putBytes(source + offset, canonical.subarray(offset, offset + PS_BYTES));
          const expected = bytes(source), other = source === shared ? linear : shared, otherBefore = bytes(other);
          if (mode === 'renew') assert(api('InvalidateRect', hwnd, fresh, 0));
          endObserver = observed => {
            assert.equal(observed >>> 0, hwnd);
            assert.equal(e.gdi_dc_state_used(), beforeDCs, 'DC released before paint_end callback');
            assert.equal(e.guest_span_cursor_bytes(), 0, 'no input span held across callback');
            assert.deepEqual(bytes(source), expected, 'callback sees immutable input');
          };
          console.log('CASE', label, hwnd === root ? 'main' : 'child', mode, alignment, 'realHDC', hdc);
          api('SetLastError', 0x12345678);
          const returned = api('EndPaint', hwnd, source + offset);
          active = null; endObserver = null;
          assert.equal(returned, 1, 'EndPaint BOOL');
          assert.equal(api('GetLastError'), 0x12345678, 'EndPaint preserves LastError');
          assert.equal(ends, beforeEnds + 1, 'one paint_end callback');
          assert.equal(e.gdi_dc_state_used(), beforeDCs, 'paint DC released');
          assert.deepEqual(bytes(source), expected, 'entire input allocation immutable');
          assert.deepEqual(bytes(prepared), canonical, 'original BeginPaint allocation immutable');
          assert.deepEqual(bytes(other), otherBefore, 'independent allocation immutable');
          const renewed = mode === 'renew' || mode === 'erase-renew';
          assert.equal(api('GetUpdateRect', hwnd, output, 0), renewed ? 1 : 0, 'new damage lifetime');
          assert.deepEqual(readRect(output), renewed ? [31, 33, 47, 52] : [0, 0, 0, 0], 'literal remaining damage');
          assert.equal(e.get_sync_msg_depth(), 0, 'callbacks unwound');
          queries++;
        }
      }
    }
    // Legacy HWND/NULL guard: neither guard consumes a live paint lifecycle.
    assert(api('ValidateRect', root, 0));
    const beforeDCs = e.gdi_dc_state_used();
    assert(api('BeginPaint', root, prepared + 32)); active = { hwnd: root, ps: prepared + 32 };
    const beforeEnds = ends, expected = bytes(shared), canonical = bytes(prepared);
    for (const [hwnd, ps] of [[0, 0], [root, 0], [0, prepared + 32], [0, shared + 33]]) {
      api('SetLastError', 0x12345678);
      assert.equal(api('EndPaint', hwnd, ps), 1);
      assert.equal(api('GetLastError'), 0x12345678, 'guard preserves LastError');
      assert.equal(e.gdi_dc_state_used(), beforeDCs + 1, 'guard retains live paint DC');
      assert.equal(ends, beforeEnds, 'guard skips callback');
      assert.deepEqual(bytes(shared), expected); assert.deepEqual(bytes(prepared), canonical);
      queries++;
    }
    assert.equal(api('EndPaint', root, active.ps), 1); active = null;
    assert.equal(e.gdi_dc_state_used(), beforeDCs);
  } finally {
    endObserver = null;
    // A shared-load exception occurs before release; close that unfinished
    // paint once using its original linear BeginPaint result, then tear down.
    if (active) { assert.equal(api('EndPaint', active.hwnd, active.ps), 1); active = null; }
    if (root) { assert.equal(api('DestroyWindow', root), 1); root = child = 0; }
    assert.equal(e.gdi_dc_state_used(), initialDCs, 'all window/DC resources returned');
    if (shared) { assert.equal(api('HeapValidate', heap, 0, shared), 1); assert.equal(api('HeapFree', heap, 0, shared), 1); }
    if (heap) assert.equal(api('HeapDestroy', heap), 1);
    assert.equal(call(r(iat('FreeLibrary')), [dll]), 1);
    assert.equal(e.guest_span_cursor_bytes(), 0); assert.equal(e.guest_span_overflow_count(), 0);
    for (const p of allocations.reverse()) e.guest_free(p);
    console.log(JSON.stringify({ queries, calls, resourcesClosed: true }));
  }
  console.log('PASS public EndPaint real BeginPaint lifecycles, literal damage, shared/linear input, full guards and ABI');
}
main().catch(error => { console.error(error.stack || error); process.exitCode = 1; });
