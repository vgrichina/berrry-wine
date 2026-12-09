#!/usr/bin/env node
'use strict';

const { checkLoadPeEntry } = require('../lib/process-boot');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { bootRenderHarness } = require('./render-helper');
const { compileSrcWasm } = require('./compile-src');
const { makeFixture, iat } = require('../tools/kernel32-native-fixture');

// Guest Windows API compatibility. No private DC writes or host text oracle.
// https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-gettabbedtextextenta
async function main() {
  const wasm = process.env.GDI_TABBED_INVALID_DC_MODULE
    ? fs.readFileSync(process.env.GDI_TABBED_INVALID_DC_MODULE) : compileSrcWasm();
  const { exports: e, memory } = await bootRenderHarness({
    fonts: 'bitmap', prebuiltModule: new WebAssembly.Module(wasm),
    extraHostOverrides: Object.fromEntries(
      ['gdi_text_bind', 'gdi_text_mask', 'measure_text', 'get_text_metrics']
        .map(name => [name, () => { throw Error(`unexpected host text import: ${name}`); }])),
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
  const user = call(r(iat('LoadLibraryA')), [string('user32.dll')]); assert(user);
  function api(name, ...args) {
    if (!entries[name]) {
      entries[name] = call(r(iat('GetProcAddress')),
        [name.startsWith('GetTabbedTextExtent') ? user : dll, string(name)]);
      assert(entries[name], name);
    }
    return call(entries[name], args);
  }
  const stale = api('CreateCompatibleDC', 0), neighbor = api('CreateCompatibleDC', 0);
  assert(stale && neighbor); assert.notEqual(stale, neighbor);
  const font = api('GetStockObject', 10); assert(font); // bundled Terminal 8x12
  assert(api('SelectObject', stale, font));
  const oldFont = api('SelectObject', neighbor, font); assert(oldFont);
  const width = 8, height = 12, bmi = alloc(40), out = alloc(12);
  for (let i = 0; i < 40; i += 4) w(bmi + i, 0);
  w(bmi, 40); w(bmi + 4, width); w(bmi + 8, -height); w(bmi + 12, 1 | (32 << 16));
  w(out, 0x13572468); w(out + 4, 0); w(out + 8, 0x24681357);
  const bitmap = api('CreateDIBSection', neighbor, bmi, 0, out + 4, 0, 0); assert(bitmap);
  assert.equal(r(out), 0x13572468); assert.equal(r(out + 8), 0x24681357);
  const oldBitmap = api('SelectObject', neighbor, bitmap); assert(oldBitmap);
  const bits = r(out + 4); assert(bits);
  for (let i = 0; i < width * height; i++) w(bits + i * 4, 0x7b395173);
  assert.equal(api('SetBkMode', neighbor, 1), 2);
  assert.equal(api('SetTextColor', neighbor, 0x00563412), 0);
  assert.equal(api('MoveToEx', neighbor, 17, 23, 0), 1);
  assert.equal(api('TextOutA', neighbor, 0, 0, string('A'), 1), 1);
  // Literal bundled ANAKRON A: DWIDTH 8, ascent 10, BBX 6x7 at (1,0).
  const mask = ['........', '........', '........', '....#...', '...#.#..',
    '..#..##.', '.######.', '.##..##.', '.##..##.', '.##..##.', '........', '........'];
  function pixels() {
    for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
      const actual = read(bits + (y * width + x) * 4, 4);
      if (mask[y][x] === '#') assert.deepEqual(actual.subarray(0, 3), Buffer.from([0x56, 0x34, 0x12]));
      else assert.deepEqual(actual, Buffer.from([0x73, 0x51, 0x39, 0x7b]));
    }
  }
  const point = alloc(16);
  function neighborState() {
    assert.equal(api('GetCurrentObject', neighbor, 6), font);
    w(point, 0x13572468); w(point + 4, -999); w(point + 8, -999); w(point + 12, 0x24681357);
    assert.equal(api('GetCurrentPositionEx', neighbor, point + 4), 1);
    assert.deepEqual([r(point), r(point + 4), r(point + 8), r(point + 12)],
      [0x13572468, 17, 23, 0x24681357]);
    pixels();
  }
  const stops = alloc(16);
  [0x13572468, 20, 40, 0x24681357].forEach((v, i) => w(stops + i * 4, v));
  const ansi = string('A\tB'), wide = string('A\tB', true);
  const inputs = [read(stops, 16), read(ansi, 4), read(wide, 8)];
  function extent(dc, suffix, text) { return api('GetTabbedTextExtent' + suffix, dc, text, 3, 2, stops + 4); }
  const baseline = [extent(stale, 'A', ansi), extent(stale, 'W', wide)];
  assert.deepEqual(baseline, [0x000c001c, 0x000c001c]); // 12 high, 20+8 low
  neighborState();
  const before = read(bits, width * height * 4);
  assert.equal(api('DeleteDC', stale), 1);
  const invalid = [extent(stale, 'A', ansi), extent(stale, 'W', wide)];
  neighborState();
  assert.deepEqual(read(bits, width * height * 4), before);
  assert.deepEqual([read(stops, 16), read(ansi, 4), read(wide, 8)], inputs);
  assert.equal(extent(neighbor, 'A', ansi), 0x000c001c);
  assert(api('SelectObject', neighbor, oldFont)); assert(api('SelectObject', neighbor, oldBitmap));
  assert.equal(api('DeleteObject', bitmap), 1); assert.equal(api('DeleteDC', neighbor), 1);
  console.log(JSON.stringify({ baseline, invalid, neighborPreserved: true, pixels: 96, calls }));
  assert.deepEqual(invalid, [0, 0], 'deleted HDC must fail for shared ANSI/Wide tabbed extent');
  console.log('PASS public x86 tabbed extent rejects deleted DC and preserves valid neighbor');
}
main().catch(error => { console.error(error.stack || error); process.exitCode = 1; });
