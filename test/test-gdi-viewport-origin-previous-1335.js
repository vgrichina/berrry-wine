#!/usr/bin/env node
'use strict';

const { checkLoadPeEntry } = require('../lib/process-boot');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const crypto = require('node:crypto');
const { bootRenderHarness } = require('./render-helper');
const { makeFixture, iat } = require('../tools/kernel32-native-fixture');

// Windows 98 emulator GDI compatibility: public x86 loads new x/y from the
// same allocated HEAP_SHARED POINT that receives the previous origin.
// x/y are by-value ints; all PUSH loads finish before the API writes lppt.
// https://learn.microsoft.com/en-us/windows/win32/api/wingdi/nf-wingdi-setviewportorgex
// https://learn.microsoft.com/en-us/windows/win32/api/wingdi/nf-wingdi-restoredc
async function main() {
  const wasm = fs.readFileSync(process.argv[2] || require('node:path').join(__dirname, '../build/wine-assembly.wasm'));
  console.log('module sha256', crypto.createHash('sha256').update(wasm).digest('hex'));
  const { exports: e, memory } = await bootRenderHarness({
    fonts: 'none', prebuiltModule: new WebAssembly.Module(wasm),
  });
  const allocations = [];
  const alloc = n => { const p = e.guest_alloc(n) >>> 0; assert(p); allocations.push(p); return p; };
  const read = (p, n) => Buffer.from(Array.from({ length: n }, (_, i) => e.guest_read8(p + i)));
  const put = (p, bytes) => bytes.forEach((v, i) => e.guest_write8(p + i, v));
  const w = (p, v) => e.guest_write32(p, v), r = p => e.guest_read32(p) >>> 0;
  const string = s => { const b = Buffer.from(s + '\0', 'latin1'), p = alloc(b.length); put(p, b); return p; };
  let stackArea, stack, calls = 0, draws = 0;
  const entries = {};
  function call(entry, args) {
    const body = [], dword = v => {
      const b = Buffer.alloc(4); b.writeUInt32LE(v >>> 0); body.push(...b);
    };
    const values = args.map(arg => typeof arg === 'object' ? r(arg.from) : arg);
    for (const arg of args.slice().reverse()) {
      if (typeof arg === 'object') { body.push(0xff, 0x35); dword(arg.from); }
      else { body.push(0x68); dword(arg); }
    }
    body.push(0xb8); dword(entry); body.push(0xff, 0xd0, 0xc3);
    const code = alloc(body.length); put(code, body);
    put(stackArea, Buffer.alloc(4096, 0x5a)); w(stack, 0);
    const expectedStack = read(stackArea, 4096);
    values.slice().reverse().forEach((arg, i) => expectedStack.writeUInt32LE(arg >>> 0, 2048 - (i + 1) * 4));
    // CALL leaves its return address directly below the pushed arguments.
    expectedStack.writeUInt32LE((code + body.length - 1) >>> 0, 2048 - args.length * 4 - 4);
    const saved = { ebx: 0x12345678, esi: 0x23456789, edi: 0x3456789a, ebp: 0x456789ab };
    for (const [reg, value] of Object.entries(saved)) e[`set_${reg}`](value);
    e.set_esp(stack); e.clear_yield(); e.set_eip(code);
    for (let i = 0; i < 64 && e.get_eip(); i++) {
      e.run(64);
      if (e.get_yield_reason()) {
        assert.equal(e.get_yield_reason(), 5, 'only expected DLL unload yield');
        const outcome = require('../lib/dll-loader').serviceDllUnload({ exports: e, memoryBuffer: memory.buffer });
        assert(outcome && !outcome.terminal, 'public DLL unload completed');
      }
    }
    assert.equal(e.get_eip(), 0, 'bounded guest return');
    assert.equal(e.get_esp() >>> 0, stack + 4, 'stdcall stack cleanup');
    assert.deepEqual(read(stackArea, 4096), expectedStack, 'full stack, arguments and return addresses');
    assert.deepEqual(read(code, body.length), Buffer.from(body), 'authored x86 unchanged');
    for (const [reg, value] of Object.entries(saved)) assert.equal(e[`get_${reg}`]() >>> 0, value, reg);
    assert.equal(e.guest_span_cursor_bytes(), 0, 'every public return releases spans');
    assert.equal(e.guest_span_overflow_count(), 0, 'no guest span overflow');
    calls++; return e.get_eax() >>> 0;
  }
  let dll = 0, kernel = 0, heap = 0, shared = 0, decoy = 0, dc = 0, bitmap = 0, oldBitmap = 0, savedDC = 0;
  const initialDCs = e.gdi_dc_state_used();
  function api(name, ...args) {
    if (!entries[name]) {
      entries[name] = call(r(iat('GetProcAddress')), [/^Heap/.test(name) ? kernel : dll, string(name)]);
      assert(entries[name], name + ' public export');
    }
    return call(entries[name], args);
  }
  try {
    const pe = makeFixture();
    new Uint8Array(memory.buffer).set(pe, e.get_staging());
    assert(checkLoadPeEntry(e.load_pe(pe.length))); e.set_api_log(0);
    stackArea = alloc(4096); stack = stackArea + 2048;
    dll = call(r(iat('LoadLibraryA')), [string('gdi32.dll')]); assert(dll);
    kernel = call(r(iat('GetModuleHandleA')), [string('kernel32.dll')]); assert(kernel);
    heap = api('HeapCreate', 0x04000000, 4096, 0); assert(heap);
    shared = api('HeapAlloc', heap, 8, 40); assert(shared);
    decoy = api('HeapAlloc', heap, 8, 73); assert(decoy);
    for (const [p, size] of [[shared, 40], [decoy, 73]]) {
      assert(p >= 0x80000000 && p < 0x81000000, 'allocated HEAP_SHARED authority address');
      assert.equal(api('HeapSize', heap, 0, p), size);
      assert.equal(api('HeapValidate', heap, 0, p), 1);
    }
    put(decoy, Buffer.from(Array.from({ length: 73 }, (_, i) => (0xc1 + i * 29) & 255)));
    const decoyBefore = read(decoy, 73);
    dc = api('CreateCompatibleDC', 0); assert(dc);
    const bmi = alloc(40), bitsArea = alloc(36), bitsOut = bitsArea + 16;
    put(bmi, Buffer.alloc(40));
    w(bmi, 40); w(bmi + 4, 6); w(bmi + 8, -6); w(bmi + 12, 1 | (32 << 16));
    const bmiBefore = read(bmi, 40);
    put(bitsArea, Buffer.alloc(36, 0x6d));
    bitmap = api('CreateDIBSection', dc, bmi, 0, bitsOut, 0, 0); assert(bitmap);
    const bits = r(bitsOut); assert(bits);
    const expectedBitsOut = Buffer.alloc(36, 0x6d); expectedBitsOut.writeUInt32LE(bits, 16);
    assert.deepEqual(read(bitsArea, 36), expectedBitsOut, 'DIB pointer and all output guards');
    oldBitmap = api('SelectObject', dc, bitmap); assert(oldBitmap);
    assert.equal(api('SetViewportOrgEx', dc, -1, -2, 0), 1);
    savedDC = api('SaveDC', dc); assert.equal(savedDC, 1);

    put(shared, Buffer.from(Array.from({ length: 40 }, (_, i) => (0x53 + i * 17) & 255)));
    const point = shared + 16;
    w(point, -2); w(point + 4, 1);
    const expected = read(shared, 40);
    // Literal POINT(-1,-2) replaces the exact eight bytes used by PUSH [addr].
    Buffer.from('fffffffffeffffff', 'hex').copy(expected, 16);
    assert.equal(api('SetViewportOrgEx', dc, { from: point }, { from: point + 4 }, point), 1);
    assert.deepEqual(read(shared, 40), expected, 'previous signed POINT and every allocation guard');
    assert.equal(read(shared, 40).readInt32LE(16), -1);
    assert.equal(read(shared, 40).readInt32LE(20), -2);
    const U = 0x7b395173;
    for (let i = 0; i < 36; i++) w(bits + i * 4, U);
    const pixels = read(bits, 4096);
    function guards() {
      assert.deepEqual(read(shared, 40), expected, 'previous POINT persists across draw/restore');
      assert.deepEqual(read(decoy, 73), decoyBefore, 'unrelated shared allocation unchanged');
      assert.deepEqual(read(bmi, 40), bmiBefore, 'full bitmap header input unchanged');
      assert.deepEqual(read(bitsArea, 36), expectedBitsOut, 'full DIB pointer output guards unchanged');
    }
    // MM_TEXT, default window origin: logical (4,3) + new (-2,1) = device (2,4).
    assert.equal(api('SetPixel', dc, 4, 3, 0x00332211), 0x00332211);
    pixels.writeUInt32LE(0x00112233, 26 * 4);
    assert.deepEqual(read(bits, 4096), pixels, 'new origin: literal pixel (2,4), all 35 neighbors and page tail');
    guards(); draws++;
    assert.equal(api('RestoreDC', dc, -1), 1); savedDC = 0;
    assert.deepEqual(read(bits, 4096), pixels, 'RestoreDC changes state without changing existing pixels');
    // Same logical (4,3) + saved (-1,-2) = device (3,1).
    assert.equal(api('SetPixel', dc, 4, 3, 0x00665544), 0x00665544);
    pixels.writeUInt32LE(0x00445566, 9 * 4);
    assert.deepEqual(read(bits, 4096), pixels, 'restored origin: literal pixel (3,1), first pixel retained, remaining bytes unchanged');
    guards(); draws++;
    console.log(JSON.stringify({ passed: true, calls, draws, previousPointHex: 'fffffffffeffffff',
      aliasedNewOrigin: [-2,1], restoredOrigin: [-1,-2], pixels: 36, guardedDIBBytes: 4096,
      guards: true, stdcall: true, nonvolatileRegisters: true }));
  } finally {
    const failures = [], close = fn => { try { fn(); } catch (error) { failures.push(error); } };
    if (savedDC) close(() => assert.equal(api('RestoreDC', dc, -1), 1));
    if (oldBitmap) close(() => assert.equal(api('SelectObject', dc, oldBitmap), bitmap));
    if (bitmap) close(() => assert.equal(api('DeleteObject', bitmap), 1));
    if (dc) close(() => assert.equal(api('DeleteDC', dc), 1));
    for (const p of [decoy, shared]) if (p) {
      close(() => assert.equal(api('HeapValidate', heap, 0, p), 1));
      close(() => assert.equal(api('HeapFree', heap, 0, p), 1));
    }
    if (heap) close(() => assert.equal(api('HeapDestroy', heap), 1));
    if (dll) close(() => assert.equal(call(r(iat('FreeLibrary')), [dll]), 1));
    for (const p of allocations.reverse()) close(() => e.guest_free(p));
    close(() => assert.equal(e.gdi_dc_state_used(), initialDCs, 'DC resource count restored'));
    close(() => assert.equal(e.guest_span_cursor_bytes(), 0, 'final guest span closure'));
    close(() => assert.equal(e.guest_span_overflow_count(), 0));
    if (failures.length) throw new AggregateError(failures, 'resource cleanup failed');
    console.log(JSON.stringify({ cleanupPassed: true, calls, dcClosed: true, sharedAllocationsFreed: [decoy, shared].filter(Boolean).length,
      heapClosed: true, dllClosed: true, guestAllocationsFreed: allocations.length, guestSpans: 0 }));
  }
}
main().catch(error => { console.error(error.stack || error); process.exitCode = 1; });
