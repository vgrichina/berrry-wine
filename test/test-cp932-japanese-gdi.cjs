#!/usr/bin/env node
'use strict';
// Original Japanese strings exercise production conversion, locale selection
// and real CJK outlines. No guest string replacement or host raster override.
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const root=path.resolve(__dirname,'..');
const extraWat=String.raw`
 (func (export "cp932_decode") (param i32) (param i32) (param i32) (result i32)
   (call $cp_char_decode (i32.const 932) (local.get 0) (local.get 1) (local.get 2)))
 (func (export "cp932_encode") (param i32) (result i32)
   (call $ansi_char_encode (i32.const 932) (local.get 0) (i32.const 63) (i32.const 1)))
 (func (export "cp932_gate") (param i32) (result i32) (call $text_decode_cp_for_dc (local.get 0)))
 (func (export "cp932_gid") (param i32) (param i32) (result i32)
   (local $p i32)
   (local.set $p (call $tt_gdi_index_face (local.get 0)))
   (if (i32.eqz (local.get $p)) (then (return (i32.const 0))))
   (call $tt_face_wide_glyph (i32.sub (i32.and (local.get $p) (i32.const 65535)) (i32.const 1)) (local.get 1)))
`;
async function main() {
  const fontPath=path.join(root,'fonts/subset/DroidSansFallback-CP932.ttf');
  assert.ok(fs.existsSync(fontPath),'missing optional CP932 subset; node tools/subset-cp932-font.cjs PINNED_DROID_TTF');
  const {exports:e,memory}=await require('./render-helper').bootRenderHarness({extraWat,beforeInstantiate(ctx){
    ctx.vfs.files.set('c:\\windows\\fonts\\droid-cp932.ttf',{data:new Uint8Array(fs.readFileSync(fontPath)),attrs:0x20});
  }});
  const mem=new Uint8Array(memory.buffer),v=new DataView(memory.buffer),wa=p=>e.guest_to_wasm(p)>>>0;
  const allocations=[],fonts=[],failures=[];
  const check=(name,fn)=>{try{fn();console.log('PASS '+name);}catch(err){failures.push({name,error:err.message});console.log('FAIL '+name+': '+err.message);}};
  const alloc=n=>{const p=e.guest_alloc(n);assert.ok(p);allocations.push(p);mem.fill(0,wa(p),wa(p)+n);return p;};
  const bytes=b=>{const p=alloc(b.length+1);mem.set(b,wa(p));return p;};
  const wide=cs=>{const p=alloc(cs.length*2+2);cs.forEach((c,i)=>e.guest_write16(p+2*i,c));return p;};
  const dc=e.test_call_CreateCompatibleDC(0),bmi=alloc(40),bitsOut=alloc(4),size=alloc(8),empty=alloc(4);
  e.guest_write32(bmi,40);e.guest_write32(bmi+4,128);e.guest_write32(bmi+8,-32);e.guest_write16(bmi+12,1);e.guest_write16(bmi+14,32);
  const bitmap=e.test_call_CreateDIBSection(0,bmi,0,bitsOut,0,0),oldBitmap=e.test_call_SelectObject(dc,bitmap);
  const pixels=wa(e.guest_read32(bitsOut)),pixelBytes=128*32*4;
  const make=charset=>{const f=e.test_call_CreateFontW(20,10,0,0,400,0,0,0,charset,4,0,0,1,empty);assert.ok(f);fonts.push(f);return f;};
  const original=e.test_call_SelectObject(dc,make(1));
  const title=Buffer.from('8dc58f8982cc93b48c41','hex'),codes=[0x6700,0x521d,0x306e,0x6d1e,0x7a9f],a=bytes(title),w=wide(codes);
  const capture=(fn,p,n)=>{mem.fill(255,pixels,pixels+pixelBytes);e.test_gdi_dc_set_field(dc,20,0,0);e.test_gdi_dc_set_field(dc,24,0xffffff,0xffffff);e.test_gdi_dc_set_field(dc,28,2,2);e.test_gdi_dc_set_field(dc,32,0,0);assert.equal(fn(dc,0,0,p,n),1);return Buffer.from(mem.subarray(pixels,pixels+pixelBytes));};
  try {
    check('Windows-31J pairs, halfwidth kana, EUDC and control boundaries',()=>{
      assert.equal(e.cp932_decode(0x8d,0xc5,2)>>>0,0x26700);
      assert.equal(e.cp932_decode(0xa6,0,1)>>>0,0x1ff66);
      assert.equal(e.cp932_decode(0xf0,0x40,2)>>>0,0x2e000);
      assert.equal(e.cp932_decode(0x81,0,1)>>>0,0x10130fb);
      assert.equal(e.cp932_decode(0x81,0x0a,2)>>>0,0x10130fb);
      assert.equal(e.cp932_decode(0x0a,0,1)>>>0,0x1000a);
      assert.equal(e.cp932_encode(0x6700)>>>0,0x2c58d);
      assert.equal(e.cp932_encode(0xff66)>>>0,0x100a6);
      assert.equal(e.cp932_encode(0x2603)>>>0,0x101003f);
    });
    check('explicit CP932 conversion APIs work under ACP1252 with Win32 counts/errors',()=>{
      const out=alloc(64), used=alloc(4);
      assert.equal(e.test_multi_byte_to_wide_char(932,0,a,10,0,0),5);
      assert.equal(e.test_multi_byte_to_wide_char(932,0,a,10,out,5),5);
      assert.deepEqual(codes.map((_,i)=>v.getUint16(wa(out)+i*2,true)),codes);
      assert.equal(e.test_multi_byte_to_wide_char(932,0,a,10,out,4),0);
      assert.equal(e.test_get_last_error(),122);
      const bad=bytes([0x81,0x0a]);
      assert.equal(e.test_multi_byte_to_wide_char(932,8,bad,2,out,8),0);
      assert.equal(e.test_get_last_error(),1113);
      assert.equal(e.test_multi_byte_to_wide_char(932,0,bad,2,out,8),2);
      assert.equal(v.getUint16(wa(out),true),0x30fb);assert.equal(v.getUint16(wa(out)+2,true),10);
      assert.equal(e.test_wide_char_to_multi_byte(932,0,w,5,out,64,0,used),10);
      assert.deepEqual(Buffer.from(mem.subarray(wa(out),wa(out)+10)),title);
      assert.equal(e.guest_read32(used),0);
    });
    e.set_ansi_code_page(932);
    check('DEFAULT_CHARSET follows Japanese system ACP',()=>assert.equal(e.cp932_gate(dc),932));
    check('five Japanese glyphs have actual distinct ink and matching ANSI/wide pixels',()=>{
      const gids=codes.map(c=>e.cp932_gid(dc,c));assert.ok(gids.every(g=>g>0),'all five glyph indices must exist');assert.equal(new Set(gids).size,5);
      const ansi=capture(e.test_call_TextOutA,a,title.length),unicode=capture(e.test_call_TextOutW,w,codes.length);assert.deepEqual(ansi,unicode);
      const masks=codes.map(c=>{const p=wide([c]),b=capture(e.test_call_TextOutW,p,1);const ink=[];for(let y=0;y<32;y++){let row=0;for(let x=0;x<32;x++)if(b[(y*128+x)*4]<128)row=(row|(1<<x))>>>0;ink.push(row);}assert.ok(ink.some(Boolean),'Japanese glyph has ink');return ink;});
      assert.equal(new Set(masks.map(x=>JSON.stringify(x))).size,5,'five different Japanese silhouettes');
      console.log(JSON.stringify({gids,masks}));
      assert.equal(e.test_call_GetTextExtentPoint32A(dc,a,10,size),1);const ax=v.getInt32(wa(size),true);
      assert.equal(e.test_call_GetTextExtentPoint32W(dc,w,5,size),1);assert.equal(v.getInt32(wa(size),true),ax);
    });
    e.set_ansi_code_page(1252);e.test_call_SelectObject(dc,make(128));
    check('explicit SHIFTJIS_CHARSET selects Japanese independently of ACP',()=>{assert.equal(e.cp932_gate(dc),932);assert.ok(e.cp932_gid(dc,0x6700)>0);});
    e.test_call_SelectObject(dc,make(0));
    check('Latin font and ASCII/control decoding stay compatible',()=>{
      assert.equal(e.cp932_gate(dc),0);const latin=bytes(Buffer.from('Az 09!')),lw=wide([65,122,32,48,57,33]);assert.deepEqual(capture(e.test_call_TextOutA,latin,6),capture(e.test_call_TextOutW,lw,6));
      for(const c of [0,1,9,10,13,31,32,65,90,127])assert.equal(e.cp932_decode(c,0,1)>>>0,0x10000+c);
      assert.equal(e.test_call_TextOutA(dc,0,0,a,-1),0);
    });
  } finally {
    e.test_call_SelectObject(dc,original);e.test_call_SelectObject(dc,oldBitmap);
    for(const f of fonts)e.test_call_DeleteObject(f);e.test_call_DeleteObject(bitmap);e.test_call_DeleteDC(dc);
    for(const p of allocations)e.guest_free(p);
  }
  assert.deepEqual(failures,[],'CP932 locale/font regressions');
  console.log('PASS CP932 Japanese GDI; guest objects and allocations released');
}
if(require.main===module)main().catch(e=>{console.error(e.stack);process.exitCode=1;});
module.exports={extraWat,main};
