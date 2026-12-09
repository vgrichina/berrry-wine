#!/usr/bin/env node
'use strict';

const { checkLoadPeEntry } = require('../lib/process-boot');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { bootRenderHarness } = require('./render-helper');
const { compileSrcWasm } = require('./compile-src');
const { makeFixture, iat } = require('../tools/kernel32-native-fixture');

// Public x86 calls: direction must change ArcTo's swept pixels while preserving
// the projected endpoint and connector from a distinct current position.
// https://learn.microsoft.com/en-us/windows/win32/api/wingdi/nf-wingdi-arcto
// https://learn.microsoft.com/en-us/windows/win32/api/wingdi/nf-wingdi-setarcdirection
// https://learn.microsoft.com/en-us/windows/win32/api/wingdi/nf-wingdi-getarcdirection
async function main() {
  const wasm = process.env.GDI_ARC_DIRECTION_MODULE
    ? fs.readFileSync(process.env.GDI_ARC_DIRECTION_MODULE) : compileSrcWasm();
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

  w(bmi,40); w(bmi+4,24); w(bmi+8,-20); w(bmi+12,1 | (32 << 16));
  const bitmap = api('CreateDIBSection',dc,bmi,0,out,0,0); assert(bitmap);
  const oldBitmap = api('SelectObject',dc,bitmap); assert(oldBitmap);
  const bits = r(out), pointArea = alloc(24), point = pointArea+8;
  const pen = api('CreatePen',0,1,0x000000ff); assert(pen);
  const oldPen = api('SelectObject',dc,pen); assert(oldPen);
  const pixel = (x,y) => r(bits + (y*24+x)*4) & 0x00ffffff;
  function position(x,y) {
    for(let i=0;i<24;i++) e.guest_write8(pointArea+i,0xa5);
    assert.equal(api('GetCurrentPositionEx',dc,point),1);
    assert.deepEqual(read(pointArea,8),Buffer.alloc(8,0xa5));
    assert.deepEqual(read(point+8,8),Buffer.alloc(8,0xa5));
    assert.equal(r(point),x); assert.equal(r(point+4),y);
  }
  assert.equal(api('GetArcDirection',dc),1,'documented default counterclockwise');
  const observations=[];
  for(const direction of [1,2]) {
    assert.equal(api('SetArcDirection',dc,direction),1,'previous direction');
    assert.equal(api('GetArcDirection',dc),direction);
    for(let i=0;i<24*20;i++) w(bits+i*4,0);
    assert.equal(api('MoveToEx',dc,2,17,0),1); position(2,17);
    // Ellipse center (12,9), radii (8,6). Radials deliberately lie
    // OUTSIDE the ellipse: start (28,9)->(20,9), end (12,-9)->(12,3).
    // From right to top, CCW takes the upper right quadrant; CW takes
    // the other three quadrants. MM_TEXT has downward-positive y.
    assert.equal(api('ArcTo',dc,4,3,20,15,28,9,12,-9),1);
    position(12,3);
    assert.equal(api('GetArcDirection',dc),direction);
    assert.equal(pixel(2,17),0x00ff0000,'connector begins at distinct current position');
    assert.equal(pixel(23,9),0,'connector stops at projected start, not raw radial');
    assert.equal(pixel(4,9),direction===2 ? 0x00ff0000 : 0,'left midpoint distinguishes sweep');
    assert.equal(pixel(12,15),direction===2 ? 0x00ff0000 : 0,'bottom midpoint distinguishes sweep');
    let upperRight=0;
    for(let y=3;y<=7;y++) for(let x=14;x<=19;x++) if(pixel(x,y)) upperRight++;
    if(direction===1) assert(upperRight>0,'CCW upper right arc visible');
    else assert.equal(upperRight,0,'CW omits upper right quadrant');
    // A following public LineTo must begin at the projected ArcTo endpoint.
    assert.equal(pixel(12,1),0);
    assert.equal(api('LineTo',dc,12,0),1);
    assert.equal(pixel(12,1),0x00ff0000,'subsequent line consumes updated position');
    position(12,0);
    const colors=new Set();
    for(let y=0;y<20;y++) for(let x=0;x<24;x++) colors.add(pixel(x,y));
    assert.deepEqual([...colors].sort((a,b)=>a-b),[0,0x00ff0000],'unfilled, unaliased pen pixels');
    observations.push({direction,upperRight,left:pixel(4,9),bottom:pixel(12,15),endpoint:[12,3]});
  }
  assert.equal(api('SetArcDirection',dc,1),2);
  assert.equal(api('GetArcDirection',dc),1);
  assert.equal(api('SelectObject',dc,oldPen),pen);
  assert.equal(api('SelectObject',dc,oldBitmap),bitmap);
  assert.equal(api('DeleteObject',pen),1);
  assert.equal(api('DeleteObject',bitmap),1);
  assert.equal(api('DeleteDC',dc),1);
  assert.equal(call(r(iat('FreeLibrary')),[dll]),1);
  assert.equal(e.guest_span_cursor_bytes(),0);
  for (const p of allocations.reverse()) e.guest_free(p);
  console.log(JSON.stringify({passed:true,calls,observations,ABI:true,cleanup:true}));
}
main().catch(error => { console.error(error.stack || error); process.exitCode = 1; });

