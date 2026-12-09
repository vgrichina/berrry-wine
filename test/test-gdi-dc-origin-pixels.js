#!/usr/bin/env node
'use strict';

const { checkLoadPeEntry } = require('../lib/process-boot');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { bootRenderHarness } = require('./render-helper');
const { compileSrcWasm } = require('./compile-src');
const { makeFixture, iat } = require('../tools/kernel32-native-fixture');

// Public origin changes must return the old POINT and translate exact DIB pixels.
// https://learn.microsoft.com/en-us/windows/win32/api/wingdi/nf-wingdi-setviewportorgex
// https://learn.microsoft.com/en-us/windows/win32/api/wingdi/nf-wingdi-savedc
async function main() {
  const wasm = process.env.GDI_DC_ORIGIN_MODULE
    ? fs.readFileSync(process.env.GDI_DC_ORIGIN_MODULE) : compileSrcWasm();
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
  w(bmi, 40); w(bmi + 4, 7); w(bmi + 8, -6); w(bmi + 12, 1 | (32 << 16));
  const bitmap = api('CreateDIBSection', dc, bmi, 0, out, 0, 0); assert(bitmap);
  const oldBitmap = api('SelectObject', dc, bitmap); assert(oldBitmap);
  const bits = r(out), U = 0x7b395173;
  const pointArea = alloc(24), point = pointArea + 8;
  function origin(name, x, y, old) {
    for (let i = 0; i < 24; i++) e.guest_write8(pointArea + i, 0xa5);
    assert.equal(api(name, dc, x, y, point), 1, name + ' BOOL');
    const expected = Buffer.alloc(24, 0xa5);
    expected.writeInt32LE(old[0], 8); expected.writeInt32LE(old[1], 12);
    assert.deepEqual(read(pointArea, 24), expected, name + ' old signed POINT and guards');
  }
  // Three differently colored pixels form a tiny asymmetric L, with unequal axes.
  // Logical [(4,3),(5,3),(4,5)] under viewport (-2,-1) -> [(2,2),(3,2),(2,4)].
  const art = [[4,3,0x00332211],[5,3,0x00665544],[4,5,0x00998877]];
  function draw(label, indices) {
    for (let i = 0; i < 42; i++) w(bits + i * 4, U);
    for (const [x,y,color] of art) assert.equal(api('SetPixel', dc, x, y, color), color, label);
    const expected = Buffer.alloc(168);
    for (let i = 0; i < 42; i++) expected.writeUInt32LE(U, i * 4);
    [0x00112233,0x00445566,0x00778899].forEach((color,i)=>expected.writeUInt32LE(color,indices[i]*4));
    assert.deepEqual(read(bits,168),expected,label + ': 3 exact colored pixels and all 39 unaffected neighbors');
  }
  origin('SetViewportOrgEx', -2, -1, [0,0]);
  assert.equal(api('SaveDC', dc), 1);
  draw('negative saved origin', [16,17,30]);
  origin('OffsetViewportOrgEx', 1, -1, [-2,-1]);
  draw('offset origin (-1,-2)', [10,11,24]);
  origin('SetViewportOrgEx', 0, 0, [-1,-2]);
  draw('temporary zero origin', [25,26,39]);
  assert.equal(api('RestoreDC', dc, -1), 1);
  draw('restored negative origin', [16,17,30]);
  // Observe the restored POINT through a zero delta as well as restored pixels.
  origin('OffsetViewportOrgEx', 0, 0, [-2,-1]);
  origin('SetViewportOrgEx', 0, 0, [-2,-1]);
  assert.equal(api('SelectObject', dc, oldBitmap), bitmap);
  assert.equal(api('DeleteObject', bitmap), 1); assert.equal(api('DeleteDC', dc), 1);
  console.log(JSON.stringify({passed:true,calls,draws:4,pixels:168,colored:12,unaffected:156,oldPoints:5,ABI:true}));
}
main().catch(error => { console.error(error.stack || error); process.exitCode = 1; });
