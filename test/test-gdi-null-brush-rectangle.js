#!/usr/bin/env node
'use strict';

const { checkLoadPeEntry } = require('../lib/process-boot');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { bootRenderHarness } = require('./render-helper');
const { compileSrcWasm } = require('./compile-src');
const { makeFixture, iat } = require('../tools/kernel32-native-fixture');

// Public Rectangle contract: stock null objects preserve existing pixels.
// https://learn.microsoft.com/en-us/windows/win32/api/wingdi/nf-wingdi-rectangle
// https://learn.microsoft.com/en-us/windows/win32/api/wingdi/nf-wingdi-getstockobject
async function main() {
  const wasm = process.env.GDI_NULL_RECTANGLE_MODULE
    ? fs.readFileSync(process.env.GDI_NULL_RECTANGLE_MODULE) : compileSrcWasm();
  const { exports: e, memory } = await bootRenderHarness({
    fonts: 'none', prebuiltModule: new WebAssembly.Module(wasm),
  });
  const pe = makeFixture();
  new Uint8Array(memory.buffer).set(pe, e.get_staging());
  assert(checkLoadPeEntry(e.load_pe(pe.length))); e.set_api_log(0);
  const allocations = [];
  const alloc = n => { const p = e.guest_alloc(n) >>> 0; assert(p); allocations.push(p); return p; };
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
    for (let i = 0; i < 64 && e.get_eip(); i++) {
      e.run(64);
      if (e.get_yield_reason()) {
        assert.equal(e.get_yield_reason(),5,'only expected DLL unload yield');
        const outcome = require('../lib/dll-loader').serviceDllUnload({ exports: e, memoryBuffer: memory.buffer });
        assert(outcome && !outcome.terminal,'DLL unload completed');
      }
    }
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

  w(bmi,40); w(bmi+4,7); w(bmi+8,-6); w(bmi+12,1 | (32 << 16));
  const output = alloc(20), bitsOut = output + 8;
  for(let i=0;i<20;i++) e.guest_write8(output+i,0xa5);
  const bitmap = api('CreateDIBSection',dc,bmi,0,bitsOut,0,0); assert(bitmap);
  const oldBitmap = api('SelectObject',dc,bitmap); assert(oldBitmap);
  const bits = r(bitsOut);
  const pen = api('CreatePen',0,1,0x000000ff); assert(pen);
  const brush = api('CreateSolidBrush',0x0000ff00); assert(brush);
  const oldPen = api('SelectObject',dc,pen); assert(oldPen);
  const oldBrush = api('SelectObject',dc,brush); assert(oldBrush);
  const nullBrush = api('GetStockObject',5), nullPen = api('GetStockObject',8);
  assert(nullBrush); assert(nullPen);
  const observations = [];
  let selectedBrush = brush, selectedPen = pen;
  let failure;
  try {
    // Unequal dimensions, off-center placement. A/B alternate destination
    // colors so null operations cannot pass by painting a uniform background.
    const original = [
      'ABABABA', 'BABABAB', 'ABABABA',
      'BABABAB', 'ABABABA', 'BABABAB',
    ];
    const grids = [
      ['outline-only', nullBrush, pen, [
        'ABABABA', 'BABABAB', 'ARRRRRA',
        'BRBABRB', 'ARRRRRA', 'BABABAB',
      ]],
      // Microsoft Rectangle remarks: PS_NULL reduces width/height one pixel.
      ['fill-only', brush, nullPen, [
        'ABABABA', 'BABABAB', 'AGGGGBA',
        'BGGGGAB', 'ABABABA', 'BABABAB',
      ]],
      ['both-null', nullBrush, nullPen, original],
    ];
    const colors = {A:0xa5112233, B:0x5a775599, R:0x00ff0000, G:0x0000ff00};
    const colorref = v => ((v & 255)<<16) | (v & 0xff00) | ((v>>>16)&255);
    for(const [name, nextBrush, nextPen, expected] of grids) {
      assert.equal(api('SelectObject',dc,nextBrush),selectedBrush); selectedBrush=nextBrush;
      assert.equal(api('SelectObject',dc,nextPen),selectedPen); selectedPen=nextPen;
      original.join('').split('').forEach((c,i)=>w(bits+i*4,colors[c]));
      assert.equal(api('Rectangle',dc,1,2,6,5),1,name);
      const actual = [];
      for(let y=0;y<6;y++) {
        let row='';
        for(let x=0;x<7;x++) {
          const value=api('GetPixel',dc,x,y);
          const expectedColor=colors[expected[y][x]];
          assert.equal(value,colorref(expectedColor),name+' GetPixel '+x+','+y);
          assert.equal(r(bits+(y*7+x)*4),expectedColor,name+' DIB '+x+','+y);
          row+=expected[y][x];
        }
        actual.push(row);
      }
      assert.deepEqual(read(output,8),Buffer.alloc(8,0xa5));
      assert.deepEqual(read(bitsOut+4,8),Buffer.alloc(8,0xa5));
      observations.push({name,rows:actual});
    }
  } catch(error) { failure=error; }
  finally {
    // Restore every selected object before deletion, including on mismatch.
    assert.equal(api('SelectObject',dc,oldBrush),selectedBrush);
    assert.equal(api('SelectObject',dc,oldPen),selectedPen);
    assert.equal(api('SelectObject',dc,oldBitmap),bitmap);
    assert.equal(api('DeleteObject',brush),1);
    assert.equal(api('DeleteObject',pen),1);
    assert.equal(api('DeleteObject',bitmap),1);
    assert.equal(api('DeleteDC',dc),1);
    assert.equal(call(r(iat('FreeLibrary')),[dll]),1);
    assert.equal(e.guest_span_cursor_bytes(),0);
    for(const p of allocations.reverse()) e.guest_free(p);
    console.log(JSON.stringify({passed:!failure,calls,observations,ABI:true,cleanup:true}));
  }
  if(failure) throw failure;
}
main().catch(error => { console.error(error.stack || error); process.exitCode = 1; });

