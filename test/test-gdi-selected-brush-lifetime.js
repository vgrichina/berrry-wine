#!/usr/bin/env node
'use strict';

const { checkLoadPeEntry } = require('../lib/process-boot');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { bootRenderHarness } = require('./render-helper');
const { compileSrcWasm } = require('./compile-src');
const { makeFixture, iat } = require('../tools/kernel32-native-fixture');

// Selected-brush deletion refusal must preserve an ordinary later PatBlt.
// https://learn.microsoft.com/en-us/windows/win32/api/wingdi/nf-wingdi-deleteobject
// https://learn.microsoft.com/en-us/windows/win32/api/wingdi/nf-wingdi-savedc
async function main() {
  const wasm = process.env.GDI_SELECTED_BRUSH_MODULE
    ? fs.readFileSync(process.env.GDI_SELECTED_BRUSH_MODULE) : compileSrcWasm();
  const { exports: e, memory } = await bootRenderHarness({
    fonts: 'none', prebuiltModule: new WebAssembly.Module(wasm),
  });
  const pe = makeFixture();
  new Uint8Array(memory.buffer).set(pe, e.get_staging());
  assert(checkLoadPeEntry(e.load_pe(pe.length))); e.set_api_log(0);
  const alloc = n => { const p = e.guest_alloc(n) >>> 0; assert(p); return p; };
  const w = (p, v) => e.guest_write32(p, v), r = p => e.guest_read32(p) >>> 0;
  const read = (p, n) => Buffer.from(Array.from({ length: n }, (_, i) => e.guest_read8(p + i)));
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
  const bmi = alloc(40), out = alloc(4);
  for (let i = 0; i < 40; i += 4) w(bmi + i, 0);
  w(bmi, 40); w(bmi + 4, 5); w(bmi + 8, -4); w(bmi + 12, 1 | (32 << 16));
  const bitmap = api('CreateDIBSection', dc, bmi, 0, out, 0, 0); assert(bitmap);
  const oldBitmap = api('SelectObject', dc, bitmap); assert(oldBitmap);
  const bits = r(out), U = 0x7b395173, A = 0x00112233, B = 0x00446688;
  // COLORREF bytes are red/green/blue; DIB bytes are blue/green/red.
  const brush = api('CreateSolidBrush', 0x00332211); assert(brush);
  const replacement = api('CreateSolidBrush', 0x00886644); assert(replacement);
  const oldBrush = api('SelectObject', dc, brush); assert(oldBrush);
  assert.equal(api('SaveDC', dc), 1);
  const refused = api('DeleteObject', brush);
  assert.equal(api('SelectObject', dc, replacement), brush);
  assert.equal(api('RestoreDC', dc, -1), 1);
  const selected = api('GetCurrentObject', dc, 2);
  for (let i = 0; i < 20; i++) w(bits + i * 4, U);
  const painted = api('PatBlt', dc, 1, 1, 3, 2, 0x00f00021);
  const expected = Buffer.alloc(80);
  [U,U,U,U,U, U,A,A,A,U, U,A,A,A,U, U,U,U,U,U].forEach((v,i)=>expected.writeUInt32LE(v,i*4));
  const actual = read(bits,80);
  console.log(JSON.stringify({refused, selected, brush, painted, actual:actual.toString('hex'), expected:expected.toString('hex'), calls}));
  assert.equal(refused, 0, 'DeleteObject must refuse the currently selected brush');
  assert.equal(selected, brush, 'RestoreDC restores the saved selection');
  assert.equal(painted, 1, 'PatBlt uses the live restored brush');
  assert.deepEqual(actual, expected, 'all 20 literal DIB pixels after refused deletion and restore');
  assert.equal(api('SelectObject', dc, replacement), brush);
  assert.equal(api('DeleteObject', brush), 1, 'deselected brush can be deleted');
  for (let i = 0; i < 20; i++) w(bits + i * 4, U);
  assert.equal(api('PatBlt', dc, 1, 1, 3, 2, 0x00f00021), 1);
  [U,U,U,U,U, U,B,B,B,U, U,B,B,B,U, U,U,U,U,U].forEach((v,i)=>expected.writeUInt32LE(v,i*4));
  assert.deepEqual(read(bits,80), expected, 'replacement brush still paints all literal pixels');
  assert.equal(api('SelectObject', dc, oldBrush), replacement);
  assert.equal(api('DeleteObject', replacement), 1);
  assert.equal(api('SelectObject', dc, oldBitmap), bitmap);
  assert.equal(api('DeleteObject', bitmap), 1); assert.equal(api('DeleteDC', dc), 1);
  console.log(JSON.stringify({passed:true, calls, pixels:40, filled:12, preserved:28}));
}
main().catch(error => { console.error(error.stack || error); process.exitCode = 1; });
