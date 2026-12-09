#!/usr/bin/env node
'use strict';

const { checkLoadPeEntry } = require('../lib/process-boot');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const crypto = require('node:crypto');
const { bootRenderHarness } = require('./render-helper');
const { makeFixture, iat } = require('../tools/kernel32-native-fixture');

// Windows 98 emulator compatibility: a logical clip is converted when created;
// changing the viewport moves subsequent drawing, not the retained device clip.
// https://learn.microsoft.com/en-us/windows/win32/api/wingdi/nf-wingdi-getclipbox
// https://learn.microsoft.com/en-us/windows/win32/api/wingdi/nf-wingdi-selectcliprgn
// https://learn.microsoft.com/en-us/windows/win32/api/wingdi/nf-wingdi-savedc
async function main() {
  const wasm = fs.readFileSync(process.argv[2] || require('node:path').join(__dirname, '../build/wine-assembly.wasm'));
  const moduleSHA256 = crypto.createHash('sha256').update(wasm).digest('hex');
  console.log(JSON.stringify({ moduleSHA256 }));
  const { exports: e, memory } = await bootRenderHarness({ fonts: 'none', prebuiltModule: new WebAssembly.Module(wasm) });
  const pe = makeFixture();
  new Uint8Array(memory.buffer).set(pe, e.get_staging());
  assert(checkLoadPeEntry(e.load_pe(pe.length))); e.set_api_log(0);
  const allocations = [], entries = {};
  const alloc = n => { const p = e.guest_alloc(n) >>> 0; assert(p); allocations.push(p); return p; };
  const read = (p, n) => Buffer.from(Array.from({ length: n }, (_, i) => e.guest_read8(p + i)));
  const put = (p, bytes) => bytes.forEach((v, i) => e.guest_write8(p + i, v));
  const w = (p, v) => e.guest_write32(p, v), r = p => e.guest_read32(p) >>> 0;
  const string = s => { const b = Buffer.from(s + '\0', 'latin1'), p = alloc(b.length); put(p, b); return p; };
  const stackArea = alloc(4096), stack = stackArea + 2048;
  let calls = 0, draws = 0, dll = 0, dc = 0, bitmap = 0, oldBitmap = 0, saved = 0;
  const initialDCs = e.gdi_dc_state_used();
  function call(entry, args) {
    const body = [], dword = v => { const b = Buffer.alloc(4); b.writeUInt32LE(v >>> 0); body.push(...b); };
    for (const arg of args.slice().reverse()) { body.push(0x68); dword(arg); }
    body.push(0xb8); dword(entry); body.push(0xff, 0xd0, 0xc3);
    const code = alloc(body.length); put(code, body);
    put(stackArea, Buffer.alloc(4096, 0x5a)); w(stack, 0);
    const expected = read(stackArea, 4096);
    args.slice().reverse().forEach((arg, i) => expected.writeUInt32LE(arg >>> 0, 2048 - (i + 1) * 4));
    expected.writeUInt32LE(code + body.length - 1, 2048 - args.length * 4 - 4);
    const regs = { ebx: 0x12345678, esi: 0x23456789, edi: 0x3456789a, ebp: 0x456789ab };
    for (const [reg, value] of Object.entries(regs)) e[`set_${reg}`](value);
    e.set_esp(stack); e.clear_yield(); e.set_eip(code);
    for (let i = 0; i < 64 && e.get_eip(); i++) {
      e.run(64);
      if (e.get_yield_reason()) {
        assert.equal(e.get_yield_reason(), 5, 'only expected DLL unload yield');
        const outcome = require('../lib/dll-loader').serviceDllUnload({ exports: e, memoryBuffer: memory.buffer });
        assert(outcome && !outcome.terminal, 'DLL unload serviced');
      }
    }
    assert.equal(e.get_eip(), 0, 'bounded public x86 return');
    assert.equal(e.get_esp() >>> 0, stack + 4, 'stdcall cleanup');
    assert.deepEqual(read(stackArea, 4096), expected, 'entire stack including arguments and both return addresses');
    assert.deepEqual(read(code, body.length), Buffer.from(body), 'entire authored caller unchanged');
    for (const [reg, value] of Object.entries(regs)) assert.equal(e[`get_${reg}`]() >>> 0, value, reg);
    assert.equal(e.guest_span_cursor_bytes(), 0); assert.equal(e.guest_span_overflow_count(), 0);
    calls++; return e.get_eax() >>> 0;
  }
  function api(name, ...args) {
    const row = require('../src/api_table.json').find(row => row.name === name);
    assert(row, name); assert.equal(row.convention, 'stdcall'); assert.equal(args.length, row.nargs);
    if (!entries[name]) { entries[name] = call(r(iat('GetProcAddress')), [dll, string(name)]); assert(entries[name], name); }
    return call(entries[name], args);
  }
  const bmiArea = alloc(80), bmi = bmiArea + 16, outArea = alloc(36), out = outArea + 16;
  const queryArea = alloc(64), query = queryArea + 24;
  put(bmiArea, Buffer.alloc(80, 0xa7)); put(bmi, Buffer.alloc(40));
  w(bmi, 40); w(bmi + 4, 7); w(bmi + 8, -6); w(bmi + 12, 1 | (32 << 16));
  const bmiBefore = read(bmiArea, 80);
  put(outArea, Buffer.alloc(36, 0x6d));
  let bits, expectedOut;
  function output(name, args, result, values) {
    put(queryArea, Buffer.alloc(64, 0xd3));
    const expected = read(queryArea, 64);
    values.forEach((v, i) => expected.writeInt32LE(v, 24 + i * 4));
    assert.equal(api(name, dc, ...args, query), result, name);
    assert.deepEqual(read(queryArea, 64), expected, name + ' complete output and guards');
  }
  const base = ['.......', '.WWWW..', '.WW.W..', '.WWWW..', '.......', '.......'];
  const moved = ['.......', '.......', '.WW....', '.WW....', '.......', '.......'];
  const narrowed = ['.......', '.......', '..W....', '.......', '.......', '.......'];
  function draw(label, rows) {
    for (let i = 0; i < 42; i++) w(bits + i * 4, 0x7b395173);
    const before = read(bits, 4096);
    assert.equal(api('PatBlt', dc, 0, 0, 4, 3, 0x00ff0062), 1);
    assert.notEqual(api('GdiFlush'), 0);
    assert.equal(rows.length, 6);
    rows.forEach((row, y) => {
      assert.equal(row.length, 7);
      [...row].forEach((pixel, x) => {
        const offset = (y * 7 + x) * 4, actual = r(bits + offset);
        if (pixel === 'W') {
          // BI_RGB's fourth byte after GDI writes is unspecified.
          assert.equal(actual & 0xffffff, 0xffffff, label + ' RGB ' + x + ',' + y);
        } else assert.equal(actual, 0x7b395173, label + ' all bytes of untouched pixel ' + x + ',' + y);
      });
    });
    assert.deepEqual(read(bits + 168, 4096 - 168), before.subarray(168), label + ' complete DIB page tail');
    assert.deepEqual(read(bmiArea, 80), bmiBefore, 'header and guards unchanged');
    assert.deepEqual(read(outArea, 36), expectedOut, 'DIB output and guards retained');
    draws++;
  }
  try {
    dll = call(r(iat('LoadLibraryA')), [string('gdi32.dll')]); assert(dll);
    dc = api('CreateCompatibleDC', 0); assert(dc);
    bitmap = api('CreateDIBSection', dc, bmi, 0, out, 0, 0); assert(bitmap);
    bits = r(out); assert(bits);
    expectedOut = Buffer.alloc(36, 0x6d); expectedOut.writeUInt32LE(bits, 16);
    assert.deepEqual(read(outArea, 36), expectedOut);
    oldBitmap = api('SelectObject', dc, bitmap); assert(oldBitmap);
    assert.equal(api('GetMapMode', dc), 1, 'MM_TEXT identity extents');
    output('SetViewportOrgEx', [1, 1], 1, [0, 0]);
    // Logical (0,0)-(4,3) becomes device (1,1)-(5,4), with one
    // device pixel (3,2) excluded by logical (2,1)-(3,2).
    assert.equal(api('IntersectClipRect', dc, 0, 0, 4, 3), 2);
    assert.equal(api('ExcludeClipRect', dc, 2, 1, 3, 2), 3);
    output('GetClipBox', [], 3, [0, 0, 4, 3]);
    saved = api('SaveDC', dc); assert.equal(saved, 1);
    draw('saved transform and complex clip', base);
    const beforeTransition = read(bits, 4096);
    output('SetViewportOrgEx', [-1, 2], 1, [1, 1]);
    assert.deepEqual(read(bits, 4096), beforeTransition, 'origin change does not paint');
    // Fixed device clip now has logical bounds (2,-1)-(6,2).
    output('GetClipBox', [], 3, [2, -1, 6, 2]);
    draw('same logical draw with changed viewport and fixed device clip', moved);
    // Under the changed viewport this is device (2,2)-(4,3): the
    // retained hole at (3,2) leaves exactly (2,2). SaveDC must own a copy.
    assert.equal(api('IntersectClipRect', dc, 3, 0, 5, 1), 2);
    output('GetClipBox', [], 2, [3, 0, 4, 1]);
    draw('mutated current clip under changed transform', narrowed);
    const beforeRestore = read(bits, 4096);
    assert.equal(api('RestoreDC', dc, -1), 1); saved = 0;
    assert.deepEqual(read(bits, 4096), beforeRestore, 'RestoreDC changes state without painting');
    output('GetViewportOrgEx', [], 1, [1, 1]);
    output('GetClipBox', [], 3, [0, 0, 4, 3]);
    assert.equal(api('GetMapMode', dc), 1);
    draw('restored transform and independent saved hole', base);
  } finally {
    const failures = [], close = fn => { try { fn(); } catch (error) { failures.push(error); } };
    if (saved) close(() => assert.equal(api('RestoreDC', dc, -1), 1));
    if (oldBitmap) close(() => assert.equal(api('SelectObject', dc, oldBitmap), bitmap));
    if (bitmap) close(() => assert.equal(api('DeleteObject', bitmap), 1));
    if (dc) close(() => assert.equal(api('DeleteDC', dc), 1));
    if (dll) close(() => assert.equal(call(r(iat('FreeLibrary')), [dll]), 1));
    for (const p of allocations.reverse()) close(() => e.guest_free(p));
    close(() => assert.equal(e.gdi_dc_state_used(), initialDCs, 'DC resource count restored'));
    close(() => assert.equal(e.guest_span_cursor_bytes(), 0));
    close(() => assert.equal(e.guest_span_overflow_count(), 0));
    if (failures.length) throw new AggregateError(failures, 'cleanup failed');
    console.log(JSON.stringify({ cleanupPassed: true, calls, guestAllocationsFreed: allocations.length }));
  }
  console.log(JSON.stringify({ passed: true, moduleSHA256, calls, draws, literalPixelsPerDraw: 42,
    fullOutputGuards: true, fullStackGuards: true, dibPageTail: true, ABI: true, resourcesClosed: true }));
}
main().catch(error => { console.error(error.stack || error); process.exitCode = 1; });
