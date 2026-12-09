#!/usr/bin/env node
'use strict';

const { checkLoadPeEntry } = require('../lib/process-boot');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const crypto = require('node:crypto');
const { bootRenderHarness } = require('./render-helper');
const { makeFixture, iat } = require('../tools/kernel32-native-fixture');

// Emulator compatibility: public SaveDC/RestoreDC restores character extra before successive draws.
// https://learn.microsoft.com/en-us/windows/win32/api/wingdi/nf-wingdi-savedc
// https://learn.microsoft.com/en-us/windows/win32/api/wingdi/nf-wingdi-settextcharacterextra
async function main() {
  const wasm = fs.readFileSync(process.argv[2] || require('node:path').join(__dirname, '../build/wine-assembly.wasm'));
  console.log('module sha256', crypto.createHash('sha256').update(wasm).digest('hex'));
  const { exports: e, memory, hostCtx } = await bootRenderHarness({
    fonts: 'none', width: 34, height: 10, prebuiltModule: new WebAssembly.Module(wasm),
    extraHostOverrides: Object.fromEntries(['gdi_text_bind', 'gdi_text_mask', 'measure_text', 'get_text_metrics']
      .map(name => [name, () => { throw Error('unexpected host text import: ' + name); }])),
  });
  const pe = makeFixture();
  new Uint8Array(memory.buffer).set(pe, e.get_staging());
  assert(checkLoadPeEntry(e.load_pe(pe.length))); e.set_api_log(0);
  const allocations = [], inputs = [];
  const alloc = n => { const p = e.guest_alloc(n) >>> 0; assert(p); allocations.push(p); return p; };
  const w = (p,v) => e.guest_write32(p,v), r = p => e.guest_read32(p) >>> 0;
  const read = (p,n) => Buffer.from(Array.from({length:n}, (_,i) => e.guest_read8(p+i)));
  const put = (p,b) => b.forEach((v,i) => e.guest_write8(p+i,v));
  const guarded = b => {
    const base = alloc(b.length+16);
    put(base,Buffer.from(Array.from({length:b.length+16},(_,i)=>(0xa3+i*19)&255)));
    put(base+8,b); return {base,p:base+8,n:b.length+16};
  };
  const input = b => { const g=guarded(b); inputs.push({...g,expected:read(g.base,g.n)}); return g.p; };
  const string = s => input(Buffer.from(s+'\0','latin1'));
  const stackArea=alloc(256), stack=stackArea+16, entries={};
  let calls=0, dll=0, dc=0, bitmap=0, font=0, oldBitmap=0, oldFont=0, saved=0, installed=false;
  const resource=string('c:\\saved-extra.fnt');
  function call(entry,args) {
    put(stackArea,Buffer.alloc(256,0xa5)); w(stack,0);
    args.forEach((v,i)=>w(stack+4+i*4,v));
    const before=read(stackArea,256), code=read(entry,8);
    const registers={ebx:0x12345678,esi:0x23456789,edi:0x3456789a,ebp:0x456789ab};
    for(const [reg,v] of Object.entries(registers)) e['set_'+reg](v);
    e.set_esp(stack); e.clear_yield(); e.set_eip(entry);
    for(let i=0;i<64&&e.get_eip();i++) {
      e.run(64);
      if(e.get_yield_reason()) {
        assert.equal(e.get_yield_reason(),5,'only DLL unload yield');
        const outcome=require('../lib/dll-loader').serviceDllUnload({exports:e,memoryBuffer:memory.buffer});
        assert(outcome&&!outcome.terminal);
      }
    }
    assert.equal(e.get_eip(),0,'bounded public thunk return');
    assert.equal(e.get_esp()>>>0,stack+4+args.length*4,'stdcall cleanup');
    assert.deepEqual(read(stackArea,256),before,'whole stack arguments and guards');
    for(const [reg,v] of Object.entries(registers)) assert.equal(e['get_'+reg]()>>>0,v,reg);
    assert.deepEqual(read(entry,8),code,'public thunk code unchanged');
    assert.equal(e.guest_span_cursor_bytes(),0,'released guest spans');
    calls++; return e.get_eax()>>>0;
  }
  function api(name,...args) {
    if(!entries[name]) {entries[name]=call(r(iat('GetProcAddress')),[dll,string(name)]);assert(entries[name],name);}
    return call(entries[name],args);
  }
  try {
    dll=call(r(iat('LoadLibraryA')),[string('gdi32.dll')]); assert(dll);
    // Authored FNT 2.0: A is 8x8, each literal row 00111100.
    // No bundled font, host mask, generated glyph or Windows font oracle.
    const fnt=Buffer.alloc(142);
    fnt.writeUInt16LE(0x0200,0);fnt.writeUInt32LE(142,2);
    for(const [o,v] of [[74,8],[83,400],[86,8],[88,8],[91,8],[93,8],[99,1],[118,8],[120,126],[124,134]]) fnt.writeUInt16LE(v,o);
    fnt[95]=65;fnt[96]=65;fnt.writeUInt32LE(134,105);
    fnt.fill(0x3c,126,134);fnt.write('UnitFnt\0',134,'latin1');
    hostCtx.vfs.files.set('c:\\saved-extra.fnt',{data:new Uint8Array(fnt),attrs:0x20});
    assert.equal(api('AddFontResourceA',resource),1);installed=true;
    dc=api('CreateCompatibleDC',0);assert(dc);
    const info=Buffer.alloc(40);info.writeUInt32LE(40,0);info.writeInt32LE(34,4);info.writeInt32LE(-10,8);info.writeUInt32LE(1|(32<<16),12);
    const bmi=input(info), out=guarded(Buffer.alloc(4,0xcc)), outExpected=read(out.base,out.n);
    bitmap=api('CreateDIBSection',dc,bmi,0,out.p,0,0);assert(bitmap);
    const bits=r(out.p);assert(bits);outExpected.writeUInt32LE(bits,8);
    oldBitmap=api('SelectObject',dc,bitmap);assert(oldBitmap);
    font=api('CreateFontA',-8,0,0,0,400,0,0,0,0,0,0,0,0,string('UnitFnt'));assert(font);
    oldFont=api('SelectObject',dc,font);assert(oldFont);
    const text=string('AA');
    assert.equal(api('SetBkMode',dc,1),2);
    assert.equal(api('SetTextColor',dc,0x00332211),0);
    assert.equal(api('SetTextAlign',dc,1),0); // TA_LEFT | TA_TOP | TA_UPDATECP
    assert.equal(api('MoveToEx',dc,1,1,0),1);
    assert.equal(api('SetTextCharacterExtra',dc,2),0);
    saved=api('SaveDC',dc);assert.equal(saved,1);
    assert.equal(api('SetTextCharacterExtra',dc,5),2);
    const U=0x7b395173, A=0x00112233;
    const point=guarded(Buffer.alloc(8,0xcc));
    const pointExpected=read(point.base,point.n);
    function guards() {
      for(const g of inputs) assert.deepEqual(read(g.base,g.n),g.expected,'whole input and 16 guard bytes');
      assert.deepEqual(read(out.base,out.n),outExpected,'exact pointer output and 16 guard bytes');
      assert.deepEqual(read(point.base,point.n),pointExpected,'whole POINT and 16 guard bytes');
      assert.deepEqual(Buffer.from(hostCtx.vfs.files.get('c:\\saved-extra.fnt').data),fnt,'authored FNT unchanged');
    }
    function position(hex,label) {
      put(point.p,Buffer.alloc(8,0xcc));
      Buffer.from(hex,'hex').copy(pointExpected,8);
      assert.equal(api('GetCurrentPositionEx',dc,point.p),1);
      guards();
      console.log(JSON.stringify({label,point:read(point.p,8).toString('hex')}));
    }
    const bytes=values=>{const b=Buffer.alloc(1360);values.forEach((v,i)=>b.writeUInt32LE(v,i*4));return b;};
    // Independent spatial literals. The authored glyph has ink at x+2..x+5.
    // Mutated +5 spacing gives origins 1,14. Restored +2 gives 1,11,21.
    const empty='..................................';
    const changed='...####.........####..............';
    const first='...####......####.................';
    const second='...####......####......####.......';
    const image=row=>{
      assert.equal(row.length,34);
      return bytes([empty,...Array(8).fill(row),empty].flatMap(line=>[...line].map(c=>c==='#'?A:U)));
    };
    const background=bytes(Array(340).fill(U));
    put(bits,background);
    assert.equal(api('TextOutA',dc,99,99,text,2),1);
    assert.deepEqual(read(bits,1360),image(changed),'changed spacing all 340 BGRX pixels');
    // Do not duplicate the general SaveDC position matrix; observe only the
    // positions reached by the two text draws after this restoration.
    assert.equal(api('RestoreDC',dc,-1),1);saved=0;
    assert.deepEqual(read(bits,1360),image(changed),'RestoreDC does not repaint');
    assert.equal(api('GetTextCharacterExtra',dc),2);
    put(bits,background);
    assert.equal(api('TextOutA',dc,99,99,text,2),1);
    assert.deepEqual(read(bits,1360),image(first),'first restored draw all 340 BGRX pixels');
    position('1500000001000000','after restored AA: (21,1)');
    assert.equal(api('TextOutA',dc,99,99,text,1),1);
    assert.deepEqual(read(bits,1360),image(second),'second restored draw all 340 BGRX pixels');
    position('1f00000001000000','after successive A: (31,1)');
    assert.equal(api('GetTextCharacterExtra',dc),2);
    assert.equal(api('RestoreDC',dc,-1),0,'saved state consumed');guards();

  } finally {
    const errors=[],close=fn=>{try{fn();}catch(error){errors.push(error);}};
    if(saved) close(()=>assert.equal(api('RestoreDC',dc,-1),1));
    if(oldFont) close(()=>assert.equal(api('SelectObject',dc,oldFont),font));
    if(oldBitmap) close(()=>assert.equal(api('SelectObject',dc,oldBitmap),bitmap));
    for(const obj of [font,bitmap]) if(obj) close(()=>assert.equal(api('DeleteObject',obj),1));
    if(dc) close(()=>assert.equal(api('DeleteDC',dc),1));
    if(installed) close(()=>assert.equal(api('RemoveFontResourceA',resource),1));
    hostCtx.vfs.files.delete('c:\\saved-extra.fnt');
    if(dll) close(()=>assert.equal(call(r(iat('FreeLibrary')),[dll]),1));
    close(()=>assert.equal(e.guest_span_cursor_bytes(),0));
    close(()=>assert.equal(e.guest_span_overflow_count(),0));
    for(const p of allocations.reverse()) close(()=>e.guest_free(p));
    if(errors.length) throw new AggregateError(errors,'resource cleanup failed');
    console.log(JSON.stringify({resourcesClosed:true,calls,stdcall:true,nonvolatileRegisters:true}));
  }
  console.log('PASS public restored character extra: successive fixed-font literal pixels and POINT, guards ABI cleanup');
}
main().catch(error=>{console.error(error.stack||error);process.exitCode=1;});
