#!/usr/bin/env node
'use strict';

const { checkLoadPeEntry } = require('../lib/process-boot');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { bootRenderHarness } = require('./render-helper');
const { compileSrcWasm } = require('./compile-src');
const { makeFixture, iat } = require('../tools/kernel32-native-fixture');

// Public GetClipBox logical bounds, complexity, and literal DIB coverage.
// https://learn.microsoft.com/en-us/windows/win32/api/wingdi/nf-wingdi-getclipbox
// https://learn.microsoft.com/en-us/windows/win32/api/wingdi/nf-wingdi-savedc
async function main() {
  const wasm = process.env.GDI_COMPLEX_CLIP_MODULE
    ? fs.readFileSync(process.env.GDI_COMPLEX_CLIP_MODULE) : compileSrcWasm();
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
  w(bmi, 40); w(bmi + 4, 10); w(bmi + 8, -8); w(bmi + 12, 1 | (32 << 16));
  const bitmap = api('CreateDIBSection', dc, bmi, 0, out, 0, 0); assert(bitmap);
  const oldBitmap = api('SelectObject', dc, bitmap); assert(oldBitmap);
  const bits = r(out), area = alloc(32), rect = area + 8;
  const SIMPLEREGION = 2, COMPLEXREGION = 3, NULLREGION = 1;
  let queries = 0, draws = 0;
  function box(label, complexity, bounds) {
    for (let i = 0; i < 32; i++) e.guest_write8(area + i, 0xa5);
    assert.equal(api('GetClipBox', dc, rect), complexity, label + ' complexity');
    const actual = read(area, 32);
    assert.deepEqual(actual.subarray(0,8), Buffer.alloc(8,0xa5), label + ' leading guard');
    assert.deepEqual(actual.subarray(24), Buffer.alloc(8,0xa5), label + ' trailing guard');
    const coords = [8,12,16,20].map(i => actual.readInt32LE(i));
    if (bounds) assert.deepEqual(coords, bounds, label + ' literal logical bounds');
    else {
      // Official GetClipBox specifies NULLREGION, but no canonical empty
      // rectangle position. Check emptiness without inventing a zero origin.
      assert.equal(coords[0], coords[2], label + ' empty width');
      assert.equal(coords[1], coords[3], label + ' empty height');
    }
    queries++;
  }
  function draw(label, rows) {
    assert.equal(rows.length, 8);
    for (let i = 0; i < 80; i++) w(bits + i * 4, 0x7b395173);
    assert.equal(api('PatBlt', dc, -2, 1, 10, 8, 0x00ff0062), 1, label + ' draw');
    const expected = Buffer.alloc(320);
    rows.forEach((row,y) => {
      assert.equal(row.length,10);
      [...row].forEach((pixel,x) => expected.writeUInt32LE(pixel === '#' ? 0x00ffffff : 0x7b395173,(y*10+x)*4));
    });
    assert.deepEqual(read(bits,320), expected, label + ' all 80 literal pixels');
    draws++;
  }
  const simple = ['..........','.#######..','.#######..','.#######..','.#######..','.#######..','..........','..........'];
  const complex = ['..........','.#######..','.##...##..','.##...##..','.#######..','.#######..','..........','..........'];
  const edge = ['..........','......##..','......##..','......##..','......##..','......##..','..........','..........'];
  assert.equal(api('SetViewportOrgEx', dc, 2, -1, 0), 1);
  box('surface', SIMPLEREGION, [-2,1,8,9]);
  assert.equal(api('IntersectClipRect', dc, -1, 2, 6, 7), SIMPLEREGION);
  box('intersect', SIMPLEREGION, [-1,2,6,7]); draw('intersect',simple);
  assert.equal(api('ExcludeClipRect', dc, 1, 3, 4, 5), COMPLEXREGION);
  box('excluded interior', COMPLEXREGION, [-1,2,6,7]); draw('excluded interior',complex);
  assert.equal(api('SaveDC', dc), 1);
  assert.equal(api('IntersectClipRect', dc, 4, 2, 6, 7), SIMPLEREGION);
  box('right strip', SIMPLEREGION, [4,2,6,7]); draw('right strip',edge);
  assert.equal(api('RestoreDC', dc, -1), 1);
  box('restored hole', COMPLEXREGION, [-1,2,6,7]); draw('restored hole',complex);
  assert.equal(api('ExcludeClipRect', dc, -1, 2, 6, 7), NULLREGION);
  box('excluded all', NULLREGION, null); draw('excluded all',Array(8).fill('..........'));
  assert.equal(api('SelectObject', dc, oldBitmap), bitmap);
  assert.equal(api('DeleteObject', bitmap), 1); assert.equal(api('DeleteDC', dc), 1);
  assert.equal(e.guest_span_cursor_bytes(),0);
  console.log(JSON.stringify({passed:true,calls,queries,draws,pixels:draws*80,ABI:true}));
}
main().catch(error => { console.error(error.stack || error); process.exitCode = 1; });
