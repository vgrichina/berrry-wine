#!/usr/bin/env node
'use strict';

const { checkLoadPeEntry } = require('../lib/process-boot');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { bootRenderHarness } = require('./render-helper');
const { compileSrcWasm } = require('./compile-src');
const { makeFixture, iat } = require('../tools/kernel32-native-fixture');

// Windows game GDI compatibility: public compiled-x86 API thunks only.
async function main() {
  const wasm = process.env.GDI_TABBED_UPDATECP_MODULE
    ? fs.readFileSync(process.env.GDI_TABBED_UPDATECP_MODULE) : compileSrcWasm();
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
  const str = s => {
    const p = alloc(s.length + 1);
    Buffer.from(s + '\0').forEach((v, i) => e.guest_write8(p + i, v)); return p;
  };
  const stack = alloc(4096) + 2048, entries = {};
  let calls = 0;
  function call(entry, args) {
    // Execute real guest PUSH imm32 / MOV EAX / CALL EAX / RET instructions.
    // Fresh code addresses avoid relying on translated-code invalidation.
    const body = [], dword = v => {
      const b = Buffer.alloc(4); b.writeUInt32LE(v >>> 0); body.push(...b);
    };
    for (const arg of args.slice().reverse()) { body.push(0x68); dword(arg); }
    body.push(0xb8); dword(entry); body.push(0xff, 0xd0, 0xc3);
    const code = alloc(body.length);
    body.forEach((v, i) => e.guest_write8(code + i, v));
    const argBase = stack - args.length * 4, lowGuard = argBase - 8;
    w(lowGuard, 0x1234abcd); w(stack, 0); w(stack + 4, 0xabcd1234);
    const nonvolatile = { ebx: 0x12345678, esi: 0x23456789, edi: 0x3456789a, ebp: 0x456789ab };
    for (const [reg, value] of Object.entries(nonvolatile)) e[`set_${reg}`](value);
    e.set_esp(stack); e.clear_yield(); e.set_eip(code);
    for (let i = 0; i < 64 && e.get_eip(); i++) e.run(64);
    assert.equal(e.get_eip(), 0);
    assert.equal(e.get_esp() >>> 0, stack + 4);
    assert.equal(r(lowGuard), 0x1234abcd);
    assert.equal(r(stack + 4), 0xabcd1234);
    assert.deepEqual(args.map((_, i) => r(argBase + i * 4)), args.map(v => v >>> 0));
    for (const [reg, value] of Object.entries(nonvolatile)) assert.equal(e[`get_${reg}`]() >>> 0, value);
    calls++; return e.get_eax() >>> 0;
  }
  const dll = call(r(iat('LoadLibraryA')), [str('gdi32.dll')]); assert(dll);
  const user = call(r(iat('LoadLibraryA')), [str('user32.dll')]); assert(user);
  function api(name, ...args) {
    if (!entries[name]) {
      entries[name] = call(r(iat('GetProcAddress')), [name === 'TabbedTextOutA' ? user : dll, str(name)]); assert(entries[name], name);
    }
    return call(entries[name], args);
  }
  const width = 32, height = 18, bmi = alloc(40), out = alloc(4);
  for (let i = 0; i < 40; i += 4) w(bmi + i, 0);
  w(bmi, 40); w(bmi + 4, width); w(bmi + 8, -height); w(bmi + 12, 1 | (32 << 16));
  const dc = api('CreateCompatibleDC', 0); assert(dc);
  const bitmap = api('CreateDIBSection', dc, bmi, 0, out, 0, 0); assert(bitmap);
  const oldBitmap = api('SelectObject', dc, bitmap); assert(oldBitmap);
  const font = api('GetStockObject', 10); assert(font); // OEM_FIXED_FONT: Terminal 8x12
  const oldFont = api('SelectObject', dc, font); assert(oldFont);
  const bits = r(out); assert(bits);
  for (let i = 0; i < width * height; i++) w(bits + i * 4, 0x7b395173);
  assert.equal(api('SetTextColor', dc, 0x00563412), 0);
  assert.equal(api('SetBkMode', dc, 1), 2); // TRANSPARENT
  const alignment = 1; // TA_LEFT | TA_TOP | TA_UPDATECP
  assert.equal(api('SetTextAlign', dc, alignment), 0);
  assert.equal(api('GetTextAlign', dc), alignment);

  const point = alloc(16), positions = [];
  function assertPosition(expected) {
    w(point, 0x13572468); w(point + 4, -999); w(point + 8, -999); w(point + 12, 0x24681357);
    assert.equal(api('GetCurrentPositionEx', dc, point + 4), 1);
    const actual = [r(point + 4), r(point + 8)];
    assert.deepEqual(actual, expected);
    assert.equal(r(point), 0x13572468); assert.equal(r(point + 12), 0x24681357);
    positions.push(actual);
  }
  assert.equal(api('MoveToEx', dc, 3, 3, 0), 1);
  assertPosition([3, 3]);

  // Literal whole image, independently transcribed from bundled ANAKRON
  // U+0041/42 (DWIDTH 8, BBX 6 7 1 0, ascent 10). A at (3,3),
  // B at (20,3); ink begins y=6. No measurement/reference rendering oracle.
  const afterTab = [
    '................................',
    '................................',
    '................................',
    '................................',
    '................................',
    '................................',
    '.......#.............#####......',
    '......#.#............##..##.....',
    '.....#..##...........##..##.....',
    '....######...........##.##......',
    '....##..##...........##..##.....',
    '....##..##...........##..##.....',
    '....##..##...........##.##......',
    '................................',
    '................................',
    '................................',
    '................................',
    '................................',
  ];
  function assertImage(mask, expectedInk, phase) {
    assert.equal(mask.length, height);
    mask.forEach(row => { assert.equal(row.length, width); assert.match(row, /^[.#]+$/); });
    let ink = 0;
    for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
      const p = bits + (y * width + x) * 4;
      const actual = Buffer.from(Array.from({ length: 4 }, (_, j) => e.guest_read8(p + j)));
      if (mask[y][x] === '#') {
        // BI_RGB ink's unused high byte is unspecified; visible BGR is exact.
        assert.deepEqual(actual.subarray(0, 3), Buffer.from([0x56, 0x34, 0x12]), `${phase} ink (${x},${y})`);
        ink++;
      } else {
        assert.deepEqual(actual, Buffer.from([0x73, 0x51, 0x39, 0x7b]), `${phase} preserved (${x},${y})`);
      }
    }
    assert.equal(ink, expectedInk);
  }
  const stops = alloc(16);
  w(stops, 0x13572468); w(stops + 4, 20); w(stops + 8, 40); w(stops + 12, 0x24681357);
  // Two explicit stops are fixed positions relative to origin zero. Explicit
  // (14,1) differs from CP and would fit in the DIB if incorrectly honored.
  const packed = api('TabbedTextOutA', dc, 14, 1, str('A\tB'), 3, 2, stops + 4, 0);
  assert.equal(packed, 0x000c0019); // height 12, width (20+8)-3 = 25
  assertPosition([28, 3]);
  assert.deepEqual([r(stops), r(stops+4), r(stops+8), r(stops+12)],
    [0x13572468, 20, 40, 0x24681357]);
  console.log(JSON.stringify({ phase: 'public return/CP/ABI', packed, positions, calls }));
  assertImage(afterTab, 53, 'A-tab-B');
  assert.equal(api('GetTextAlign', dc), alignment);
  assert(api('SelectObject', dc, oldFont)); assert(api('SelectObject', dc, oldBitmap));
  assert.equal(api('DeleteObject', bitmap), 1); assert.equal(api('DeleteDC', dc), 1);
  console.log(JSON.stringify({ passed: true, cases: 1, calls, alignment,
    explicitOrigin: [14,1], tabOrigin: 0, fixedStops: [20,40],
    cellOrigins: [[3,3],[20,3]], positions, packed,
    width, height, imageChecks: 1, inkPixels: 53, preservedPixels: 523,
    inkHighByte: 'unconstrained', reference: 'bundled Terminal; not native Windows or game proof' }));
}

main().catch(error => { console.error(error.stack || error); process.exitCode = 1; });
