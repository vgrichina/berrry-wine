#!/usr/bin/env node
'use strict';

const { checkLoadPeEntry } = require('../lib/process-boot');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { bootRenderHarness } = require('./render-helper');
const { compileSrcWasm } = require('./compile-src');
const { makeFixture, iat } = require('../tools/kernel32-native-fixture');

// Selected-font deletion refusal preserves the handle, LOGFONT, metrics and pixels.
// https://learn.microsoft.com/en-us/windows/win32/api/wingdi/nf-wingdi-deleteobject
// https://learn.microsoft.com/en-us/windows/win32/api/wingdi/nf-wingdi-savedc
async function main() {
  const wasm = process.env.GDI_SELECTED_FONT_MODULE
    ? fs.readFileSync(process.env.GDI_SELECTED_FONT_MODULE) : compileSrcWasm();
  const { exports: e, memory, hostCtx } = await bootRenderHarness({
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
  // One authored 8x8 FNT glyph: four centered pixels on each row.
  const fnt = Buffer.alloc(142);
  fnt.writeUInt16LE(0x0200, 0); fnt.writeUInt32LE(142, 2);
  for (const [offset, value] of [[74,8],[83,400],[88,8],[91,8],[93,8],[118,8],[120,126],[124,134]]) fnt.writeUInt16LE(value, offset);
  fnt[95] = 65; fnt[96] = 65; fnt.writeUInt32LE(134,105);
  fnt.fill(0x3c,126,134); fnt.write('UnitFnt\0',134,'latin1');
  hostCtx.vfs.files.set('c:\\unit.fnt', {data:new Uint8Array(fnt),attrs:0x20});
  const resource = string('c:\\unit.fnt');
  assert.equal(api('AddFontResourceA', resource), 1);
  const dc = api('CreateCompatibleDC', 0); assert(dc);
  const bmi = alloc(40), out = alloc(4);
  for (let i=0;i<40;i+=4) w(bmi+i,0);
  w(bmi,40); w(bmi+4,16); w(bmi+8,-12); w(bmi+12,1 | (32<<16));
  const bitmap=api('CreateDIBSection',dc,bmi,0,out,0,0); assert(bitmap);
  const oldBitmap=api('SelectObject',dc,bitmap); assert(oldBitmap);
  const bits=r(out), font=api('CreateFontA',-8,0,0,0,400,0,0,0,0,0,0,0,0,string('UnitFnt'));
  assert(font); assert.equal(api('GetObjectType',font),6);
  const oldFont=api('SelectObject',dc,font); assert(oldFont);
  assert.equal(api('SetBkMode',dc,1),2);
  api('SetTextColor',dc,0x00332211);
  const text=string('A'), size=alloc(16), tm=alloc(64), lf=alloc(68);
  const guarded = (p,n,fn) => {
    w(p,0x1234abcd); w(p+4+n,0xabcd1234);
    const result=fn(p+4);
    assert.equal(r(p),0x1234abcd); assert.equal(r(p+4+n),0xabcd1234);
    return result;
  };
  const observe = () => {
    const extent=guarded(size,8,p=>api('GetTextExtentPoint32A',dc,text,1,p));
    const metrics=guarded(tm,56,p=>api('GetTextMetricsA',dc,p));
    const object=guarded(lf,60,p=>api('GetObjectA',font,60,p));
    return {extent,metrics,object,width:r(size+4),height:r(size+8),tmHeight:r(tm+4),tmWidth:r(tm+24),logfont:read(lf+4,60).toString('hex')};
  };
  const before=observe();
  assert.equal(before.extent,1); assert.equal(before.metrics,1); assert.equal(before.object,60);
  assert.equal(before.width,8); assert.equal(before.height,8); assert.equal(before.tmHeight,8); assert.equal(before.tmWidth,8);
  assert.equal(api('SaveDC',dc),1);
  const refused=api('DeleteObject',font), retained=api('GetObjectType',font);
  assert.equal(api('SelectObject',dc,oldFont),font);
  assert.equal(api('RestoreDC',dc,-1),1);
  const selected=api('GetCurrentObject',dc,6), after=observe();
  const U=0x7b395173, color=0x00112233;
  for(let i=0;i<192;i++) w(bits+i*4,U);
  const painted=api('TextOutA',dc,1,1,text,1), actual=read(bits,768), expected=Buffer.alloc(768);
  for(let y=0;y<12;y++) for(let x=0;x<16;x++) expected.writeUInt32LE(y>=1&&y<9&&x>=3&&x<7?color:U,(y*16+x)*4);
  console.log(JSON.stringify({refused,retained,selected,font,before,after,painted,pixelsMatch:actual.equals(expected),calls}));
  assert.equal(refused,0,'DeleteObject refuses a font currently selected in a live DC');
  assert.equal(retained,6,'the actual private font handle remains valid');
  assert.equal(selected,font,'RestoreDC restores the saved selected font');
  assert.deepEqual(after,before,'LOGFONT, literal metrics and extent survive refused deletion');
  assert.equal(painted,1); assert.deepEqual(actual,expected,'all 192 literal DIB pixels including 32 glyph pixels');
  assert.equal(api('SelectObject',dc,oldFont),font);
  assert.equal(api('DeleteObject',font),1,'deselected font can be deleted');
  assert.equal(api('GetObjectType',font),0,'deleted handle is invalid');
  assert.equal(api('GetObjectA',font,60,lf+4),0);
  assert.equal(api('SelectObject',dc,oldBitmap),bitmap);
  assert.equal(api('DeleteObject',bitmap),1); assert.equal(api('DeleteDC',dc),1);
  assert.equal(api('RemoveFontResourceA',resource),1);
  console.log(JSON.stringify({passed:true,calls,pixels:192,glyphPixels:32}));
}
main().catch(error => { console.error(error.stack || error); process.exitCode = 1; });
