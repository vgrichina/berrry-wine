#!/usr/bin/env node
'use strict';

const { checkLoadPeEntry } = require('../lib/process-boot');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { bootRenderHarness } = require('./render-helper');
const { compileSrcWasm } = require('./compile-src');
const { makeFixture, iat } = require('../tools/kernel32-native-fixture');

// Selected-bitmap deletion refusal must preserve public pixel reads and writes.
// https://learn.microsoft.com/en-us/windows/win32/api/wingdi/nf-wingdi-deleteobject
async function main() {
  const wasm = process.env.GDI_SELECTED_BITMAP_MODULE
    ? fs.readFileSync(process.env.GDI_SELECTED_BITMAP_MODULE) : compileSrcWasm();
  const { exports: e, memory } = await bootRenderHarness({
    fonts: 'none', prebuiltModule: new WebAssembly.Module(wasm),
  });
  const pe = makeFixture();
  new Uint8Array(memory.buffer).set(pe, e.get_staging());
  assert(checkLoadPeEntry(e.load_pe(pe.length))); e.set_api_log(0);
  const alloc = n => { const p = e.guest_alloc(n) >>> 0; assert(p); return p; };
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
    for (let i = 0; i < 64 && e.get_eip(); i++) e.run(64);
    assert.equal(e.get_eip(), 0); assert.equal(e.get_esp() >>> 0, stack + 4);
    assert.equal(r(lowGuard), 0x1234abcd); assert.equal(r(stack + 4), 0xabcd1234);
    assert.deepEqual(args.map((_, i) => r(argBase + i * 4)), args.map(v => v >>> 0));
    for (const [reg, value] of Object.entries(saved)) assert.equal(e[`get_${reg}`]() >>> 0, value);
    calls++; return e.get_eax() >>> 0;
  }
  const dll = call(r(iat('LoadLibraryA')), [string('gdi32.dll')]); assert(dll);
  function api(name, ...args) {
    if (!entries[name]) { entries[name] = call(r(iat('GetProcAddress')), [dll, string(name)]); assert(entries[name], name); }
    return call(entries[name], args);
  }
  const dc = api('CreateCompatibleDC', 0); assert(dc);
  const bitmap = api('CreateCompatibleBitmap', dc, 3, 2); assert(bitmap);
  const oldBitmap = api('SelectObject', dc, bitmap); assert(oldBitmap);
  const before = [0x00112233, 0x00446688, 0x0099aabb, 0x00ccdd11, 0x00224466, 0x007799bb];
  const after = [0x00a12345, 0x00b23456, 0x00c34567, 0x00d45678, 0x00e56789, 0x00f6789a];
  const pixels = () => before.map((_, i) => api('GetPixel', dc, i % 3, Math.floor(i / 3)));
  before.forEach((v, i) => assert.equal(api('SetPixel', dc, i % 3, Math.floor(i / 3), v), v));
  assert.deepEqual(pixels(), before, 'six asymmetric initial COLORREF pixels');
  const refused = api('DeleteObject', bitmap);
  const selected = api('GetCurrentObject', dc, 7); // OBJ_BITMAP
  const retained = pixels();
  const writes = after.map((v, i) => api('SetPixel', dc, i % 3, Math.floor(i / 3), v));
  const actual = pixels();
  console.log(JSON.stringify({ refused, selected, bitmap, retained, writes, actual, calls }));
  assert.equal(refused, 0, 'DeleteObject must refuse the bitmap selected in a live DC');
  assert.equal(selected, bitmap);
  assert.deepEqual(retained, before, 'refused deletion preserves all six pixels');
  assert.deepEqual(writes, after, 'every post-refusal SetPixel succeeds');
  assert.deepEqual(actual, after, 'every post-refusal GetPixel returns its distinct COLORREF');
  assert.equal(api('SelectObject', dc, oldBitmap), bitmap);
  assert.equal(api('DeleteObject', bitmap), 1, 'deselected bitmap can be deleted');
  assert.equal(api('DeleteObject', bitmap), 0, 'deleted bitmap handle is invalid');
  assert.equal(api('DeleteDC', dc), 1);
  console.log(JSON.stringify({ passed: true, calls, pixelReads: 18, pixelWrites: 12 }));
}
main().catch(error => { console.error(error.stack || error); process.exitCode = 1; });
