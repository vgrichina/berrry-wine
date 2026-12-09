#!/usr/bin/env node
'use strict';

const { checkLoadPeEntry } = require('../lib/process-boot');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { bootRenderHarness } = require('./render-helper');
const crypto = require('node:crypto');
const { makeFixture, iat } = require('../tools/kernel32-native-fixture');

// Public SetDIBits partial padded24 update, then real BitBlt and exact whole-bitmap readback.
// https://learn.microsoft.com/en-us/windows/win32/api/wingdi/nf-wingdi-setdibits
async function main() {
  const wasm = fs.readFileSync(process.argv[2] || require('node:path').join(__dirname, '../build/wine-assembly.wasm'));
  console.log('module sha256', crypto.createHash('sha256').update(wasm).digest('hex'));
  const { exports: e, memory } = await bootRenderHarness({
    fonts: 'none', prebuiltModule: new WebAssembly.Module(wasm),
  });
  const pe = makeFixture();
  new Uint8Array(memory.buffer).set(pe, e.get_staging());
  assert(checkLoadPeEntry(e.load_pe(pe.length))); e.set_api_log(0);
  const allocations = [];
  const alloc = n => { const p = e.guest_alloc(n) >>> 0; assert(p); allocations.push(p); return p; };
  const w = (p, v) => e.guest_write32(p, v), r = p => e.guest_read32(p) >>> 0;
  const string = (s, wide = false) => {
    const b = Buffer.from(s + '\0', wide ? 'utf16le' : 'latin1'), p = alloc(b.length);
    b.forEach((v, i) => e.guest_write8(p + i, v)); return p;
  };
  const stack = alloc(4096) + 2048, entries = {};
  let calls = 0;
  function call(entry, args) {
    const body = [], dword = v => {
      const b = Buffer.alloc(4); b.writeUInt32LE(v >>> 0); body.push(...b);
    };
    for (const arg of args.slice().reverse()) { body.push(0x68); dword(arg); }
    body.push(0xb8); dword(entry); body.push(0xff, 0xd0, 0xc3);
    const code = alloc(body.length);
    body.forEach((v, i) => e.guest_write8(code + i, v));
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
        assert(outcome && !outcome.terminal, 'public DLL unload completed');
      }
    }
    assert.equal(e.get_eip(), 0); assert.equal(e.get_esp() >>> 0, stack + 4);
    assert.equal(r(lowGuard), 0x1234abcd); assert.equal(r(stack + 4), 0xabcd1234);
    assert.deepEqual(args.map((_, i) => r(argBase + i * 4)), args.map(v => v >>> 0));
    for (const [reg, value] of Object.entries(saved)) assert.equal(e[`get_${reg}`]() >>> 0, value);
    calls++; return e.get_eax() >>> 0;
  }
  const dll = call(r(iat('LoadLibraryA')), [string('gdi32.dll')]); assert(dll);
  const kernel = call(r(iat('GetModuleHandleA')), [string('kernel32.dll')]); assert(kernel);
  function api(name, ...args) {
    if (!entries[name]) {
      const module = /^(Heap)/.test(name) ? kernel : dll;
      entries[name] = call(r(iat('GetProcAddress')), [module, string(name)]); assert(entries[name], name);
    }
    const value = call(entries[name], args);
    assert.equal(e.guest_span_cursor_bytes(), 0, 'every public return releases spans');
    return value;
  }
  const read = (p, n) => Buffer.from(Array.from({ length: n }, (_, i) => e.guest_read8(p + i)));
  const put = (p, b) => b.forEach((v, i) => e.guest_write8(p + i, v));
  function guarded(b) {
    const p = alloc(b.length + 32), all = Buffer.alloc(b.length + 32, 0xa5);
    b.copy(all, 16); put(p, all);
    return { p: p + 16, check: () => assert.deepEqual(read(p, all.length), all, 'immutable input and full guards') };
  }
  // Every original row differs. These are top-to-bottom RGB values; CreateBitmap
  // receives their literal BGRX representation rather than another upload API.
  const original = [
    [0x112233, 0x445566, 0x778899],
    [0x9abcde, 0x2468ac, 0xe1b357],
    [0x193b5d, 0x7f91b3, 0xc5e709],
    [0x315273, 0x94b5d6, 0xf71839],
    [0x214365, 0x87a9cb, 0xed0f31],
  ];
  const initial = Buffer.alloc(60);
  original.flat().forEach((v, i) => initial.writeUInt32LE(v, i * 4));
  const source = guarded(initial);
  const dc = api('CreateCompatibleDC', 0), targetDC = api('CreateCompatibleDC', 0);
  assert(dc && targetDC);
  const bitmap = api('CreateBitmap', 3, 5, 1, 32, source.p); assert(bitmap);
  const old = api('SelectObject', dc, bitmap); assert(old);
  const targetInfo = Buffer.alloc(40);
  targetInfo.writeUInt32LE(40); targetInfo.writeInt32LE(3, 4); targetInfo.writeInt32LE(-5, 8);
  targetInfo.writeUInt16LE(1, 12); targetInfo.writeUInt16LE(32, 14);
  const targetHeader = guarded(targetInfo), pointer = guarded(Buffer.alloc(4));
  const targetBitmap = api('CreateDIBSection', targetDC, targetHeader.p, 0, pointer.p, 0, 0);
  assert(targetBitmap);
  const targetBits = r(pointer.p); assert(targetBits);
  // The returned pointer is output; its surrounding bytes must remain intact.
  const pointerArea = read(pointer.p - 16, 36);
  assert.deepEqual(pointerArea.subarray(0, 16), Buffer.alloc(16, 0xa5));
  assert.deepEqual(pointerArea.subarray(20), Buffer.alloc(16, 0xa5));
  const oldTarget = api('SelectObject', targetDC, targetBitmap); assert(oldTarget);
  let blits = 0, readbacks = 0;
  function blitReadback(label, rows) {
    // Poison destination before each actual public blit so stale destination
    // contents cannot satisfy the oracle. Ignore the reserved fourth byte.
    for (let i = 0; i < 60; i++) e.guest_write8(targetBits + i, 0x5a);
    assert.equal(api('BitBlt', targetDC, 0, 0, 3, 5, dc, 0, 0, 0x00cc0020), 1, label);
    const raw = read(targetBits, 60);
    rows.flat().forEach((rgb, i) => {
      assert.equal(raw.readUIntLE(i * 4, 3), rgb, label + ' canonical BGR pixel ' + i);
      const colorref = ((rgb & 255) << 16) | (rgb & 0xff00) | (rgb >>> 16);
      assert.equal(api('GetPixel', targetDC, i % 3, Math.floor(i / 3)), colorref,
        label + ' public readback pixel ' + i);
      readbacks++;
    });
    source.check(); targetHeader.check();
    assert.deepEqual(read(pointer.p - 16, 36), pointerArea, 'returned pointer remains unchanged');
    blits++;
  }
  blitReadback('existing bitmap before update', original);
  // A positive height describes bottom-up scanlines. The pointer holds only
  // the two rows starting at scan 1: logical y=3, then y=2. Three padding
  // bytes per 9-byte color row are deliberately nonzero and asymmetric.
  const band = guarded(Buffer.from('c3b2a1f6e5d43c2b1ad17e09' + '563412896745bc9a78e28f1a', 'hex'));
  const info = Buffer.alloc(40);
  info.writeUInt32LE(40); info.writeInt32LE(3, 4); info.writeInt32LE(5, 8);
  info.writeUInt16LE(1, 12); info.writeUInt16LE(24, 14);
  const header = guarded(info);
  assert.equal(api('SelectObject', dc, old), bitmap, 'deselect before SetDIBits');
  assert.equal(api('SetDIBits', 0, bitmap, 1, 2, band.p, header.p, 0), 2, 'two scanlines set');
  band.check(); header.check();
  assert.equal(api('SelectObject', dc, bitmap), old, 'reselect same updated bitmap');
  const expected = [original[0], original[1],
    [0x123456, 0x456789, 0x789abc], [0xa1b2c3, 0xd4e5f6, 0x1a2b3c], original[4]];
  blitReadback('same bitmap after partial update, including three untouched rows', expected);
  band.check(); header.check();
  assert.equal(api('SelectObject', dc, old), bitmap);
  assert.equal(api('SelectObject', targetDC, oldTarget), targetBitmap);
  assert.equal(api('DeleteObject', bitmap), 1);
  assert.equal(api('DeleteObject', targetBitmap), 1);
  assert.equal(api('DeleteDC', dc), 1);
  assert.equal(api('DeleteDC', targetDC), 1);
  assert.equal(call(r(iat('FreeLibrary')), [dll]), 1);
  for (const p of allocations.reverse()) e.guest_free(p);
  console.log(JSON.stringify({passed:true,calls,blits,readbacks,width:3,height:5,
    startScan:1,scanCount:2,stride:12,untouchedRows:[0,1,4],guards:true,
    stdcall:true,nonvolatileRegisters:true,resourcesClosed:true}));
}
main().catch(error => { console.error(error.stack || error); process.exitCode = 1; });
