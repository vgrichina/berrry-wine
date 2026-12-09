#!/usr/bin/env node
'use strict';

const { checkLoadPeEntry } = require('../lib/process-boot');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const crypto = require('node:crypto');
const { bootRenderHarness } = require('./render-helper');
const { makeFixture, iat } = require('../tools/kernel32-native-fixture');

// Windows 98 emulator compatibility: public SetPixel/SetPixelV across a saved
// two-island device clip, unequal window/viewport origins, and a rejected hole.
async function main() {
  const wasm = fs.readFileSync(process.argv[2] || require('node:path').join(__dirname, '../build/wine-assembly.wasm'));
  const moduleSHA256 = crypto.createHash('sha256').update(wasm).digest('hex');
  console.log(JSON.stringify({ moduleSHA256 }));
  const { exports: e, memory, hostCtx } = await bootRenderHarness({ fonts: 'none', prebuiltModule: new WebAssembly.Module(wasm) });
  assert.equal(memory.buffer.byteLength, 512 * 1024 * 1024);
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
  let calls = 0, pixelCalls = 0, dll = 0, dc = 0, bitmap = 0, oldBitmap = 0, saved = 0;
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
  w(bmi, 40); w(bmi + 4, 5); w(bmi + 8, -4); w(bmi + 12, 1 | (24 << 16));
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
  // Literal top-down 5x4 BI_RGB24 images: 15 pixel bytes + one padding byte
  // per row. No expected geometry is computed with emulator mapping helpers.
  const initial = Buffer.from([
    0x31,0x52,0x73, 0x31,0x52,0x73, 0x31,0x52,0x73, 0x31,0x52,0x73, 0x31,0x52,0x73, 0xa1,
    0x31,0x52,0x73, 0x31,0x52,0x73, 0x31,0x52,0x73, 0x31,0x52,0x73, 0x31,0x52,0x73, 0xb2,
    0x31,0x52,0x73, 0x31,0x52,0x73, 0x31,0x52,0x73, 0x31,0x52,0x73, 0x31,0x52,0x73, 0xc3,
    0x31,0x52,0x73, 0x31,0x52,0x73, 0x31,0x52,0x73, 0x31,0x52,0x73, 0x31,0x52,0x73, 0xd4,
  ]);
  const first = Buffer.from([
    0x31,0x52,0x73, 0x31,0x52,0x73, 0x31,0x52,0x73, 0x31,0x52,0x73, 0x31,0x52,0x73, 0xa1,
    0,0,0,          0x31,0x52,0x73, 0x31,0x52,0x73, 0x31,0x52,0x73, 0x31,0x52,0x73, 0xb2,
    0x31,0x52,0x73, 0x31,0x52,0x73, 0x31,0x52,0x73, 0x31,0x52,0x73, 0x93,0x4b,0x17, 0xc3,
    0x31,0x52,0x73, 0x31,0x52,0x73, 0x31,0x52,0x73, 0x31,0x52,0x73, 0x31,0x52,0x73, 0xd4,
  ]);
  const narrowed = Buffer.from([
    0x31,0x52,0x73, 0x31,0x52,0x73, 0x31,0x52,0x73, 0x31,0x52,0x73, 0x31,0x52,0x73, 0xa1,
    0,0,0,          0x31,0x52,0x73, 0x31,0x52,0x73, 0x31,0x52,0x73, 0x31,0x52,0x73, 0xb2,
    0x31,0x52,0x73, 0x31,0x52,0x73, 0x31,0x52,0x73, 0x31,0x52,0x73, 0x26,0xd8,0x5c, 0xc3,
    0x31,0x52,0x73, 0x31,0x52,0x73, 0x31,0x52,0x73, 0x31,0x52,0x73, 0x31,0x52,0x73, 0xd4,
  ]);
  const restored = Buffer.from([
    0x31,0x52,0x73, 0x31,0x52,0x73, 0x31,0x52,0x73, 0x31,0x52,0x73, 0x31,0x52,0x73, 0xa1,
    0xff,0xff,0xff, 0x31,0x52,0x73, 0x31,0x52,0x73, 0x31,0x52,0x73, 0x31,0x52,0x73, 0xb2,
    0x31,0x52,0x73, 0x31,0x52,0x73, 0x31,0x52,0x73, 0x31,0x52,0x73, 0x34,0x56,0x78, 0xc3,
    0x31,0x52,0x73, 0x31,0x52,0x73, 0x31,0x52,0x73, 0x31,0x52,0x73, 0x31,0x52,0x73, 0xd4,
  ]);
  let pageTail;
  function image(label, expected) {
    assert.deepEqual(read(bits, 64), expected, label + ': all 20 literal pixels and four padding bytes');
    assert.deepEqual(read(bits + 64, 4096 - 64), pageTail, label + ': complete DIB page tail');
    assert.deepEqual(read(bmiArea, 80), bmiBefore, 'whole BITMAPINFO input and guards');
    assert.deepEqual(read(outArea, 36), expectedOut, 'whole DIB pointer output and guards');
  }
  function pixel(name, x, y, color, accepted) {
    const before = read(bits, 4096);
    const result = api(name, dc, x, y, color);
    if (name === 'SetPixel') assert.equal(result, accepted ? color : 0xffffffff, name + ' COLORREF / CLR_INVALID');
    else if (accepted) assert.notEqual(result, 0, 'SetPixelV TRUE');
    else assert.equal(result, 0, 'SetPixelV FALSE');
    if (!accepted) assert.deepEqual(read(bits, 4096), before, 'rejected point preserves entire DIB page');
    pixelCalls++;
  }
  try {
    dll = call(r(iat('LoadLibraryA')), [string('gdi32.dll')]); assert(dll);
    dc = api('CreateCompatibleDC', 0); assert(dc);
    bitmap = api('CreateDIBSection', dc, bmi, 0, out, 0, 0); assert(bitmap);
    bits = r(out); assert(bits);
    expectedOut = Buffer.alloc(36, 0x6d); expectedOut.writeUInt32LE(bits, 16);
    oldBitmap = api('SelectObject', dc, bitmap); assert(oldBitmap);
    assert.equal(api('GetMapMode', dc), 1, 'MM_TEXT');
    put(bits, initial); pageTail = read(bits + 64, 4096 - 64);
    output('SetViewportOrgEx', [4, -2], 1, [0, 0]);
    output('SetWindowOrgEx', [-3, 5], 1, [0, 0]);
    // Device = logical + (7,-7). Outer device [0,1,5,3), hole
    // [2,1,3,3) leaves disconnected left and right accepted islands.
    assert.equal(api('IntersectClipRect', dc, -7, 8, -2, 10), 2);
    assert.equal(api('ExcludeClipRect', dc, -5, 8, -4, 10), 3);
    output('GetClipBox', [], 3, [-7, 8, -2, 10]);
    saved = api('SaveDC', dc); assert.equal(saved, 1);
    image('state creation does not paint', initial);
    pixel('SetPixel', -7, 8, 0, true); // black success returns COLORREF zero
    pixel('SetPixelV', -3, 9, 0x00934b17, true);
    for (const name of ['SetPixel', 'SetPixelV']) {
      pixel(name, -5, 8, 0x00123456, false); // interior hole
      pixel(name, -2, 9, 0x00654321, false); // half-open right edge
      pixel(name, -8, 8, 0x00abcdef, false); // outside surface
    }
    image('two accepted islands and rejected hole', first);
    // Change BOTH origins: new device = logical + (-3,5). The saved
    // complex clip stays in device coordinates; narrow only the current copy.
    output('SetViewportOrgEx', [-1, 3], 1, [4, -2]);
    output('SetWindowOrgEx', [2, -2], 1, [-3, 5]);
    output('GetClipBox', [], 3, [3, -4, 8, -2]);
    assert.equal(api('IntersectClipRect', dc, 6, -4, 8, -2), 2);
    output('GetClipBox', [], 2, [6, -4, 8, -2]);
    image('origin and clip mutation do not paint', first);
    pixel('SetPixelV', 3, -4, 0x00ffffff, false); // former left island
    pixel('SetPixel', 3, -4, 0x00ffffff, false);
    pixel('SetPixel', 7, -3, 0x0026d85c, true); // right island
    pixel('SetPixelV', 5, -4, 0x00123456, false); // former hole
    image('changed origins and narrowed current clip', narrowed);
    assert.equal(api('RestoreDC', dc, -1), 1); saved = 0;
    output('GetViewportOrgEx', [], 1, [4, -2]);
    output('GetWindowOrgEx', [], 1, [-3, 5]);
    output('GetClipBox', [], 3, [-7, 8, -2, 10]);
    image('RestoreDC does not paint', narrowed);
    pixel('SetPixelV', -7, 8, 0x00ffffff, true); // saved left island restored
    pixel('SetPixel', -3, 9, 0x00345678, true);
    pixel('SetPixel', -5, 8, 0x00123456, false);
    pixel('SetPixelV', -5, 8, 0x00123456, false);
    image('restored origins and independent complex clip', restored);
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
    close(() => hostCtx.vfs?.closeAllDiskHandles());
    close(() => hostCtx.stopAudio?.());
    if (failures.length) throw new AggregateError(failures, 'cleanup failed');
    console.log(JSON.stringify({ cleanupPassed: true, calls, guestAllocationsFreed: allocations.length }));
  }
  console.log(JSON.stringify({ passed: true, moduleSHA256, calls, pixelCalls, literalImages: 4,
    dibBytes: 64, paddingBytes: 4, fullOutputGuards: true, fullStackGuards: true,
    dibPageTail: true, ABI: true, resourcesClosed: true }));
}
main().catch(error => { console.error(error.stack || error); process.exitCode = 1; });
