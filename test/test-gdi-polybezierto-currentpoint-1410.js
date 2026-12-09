#!/usr/bin/env node
'use strict';

const { checkLoadPeEntry } = require('../lib/process-boot');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const crypto = require('node:crypto');
const { bootRenderHarness } = require('./render-helper');
const { makeFixture, iat } = require('../tools/kernel32-native-fixture');

// Emulator compatibility: public Bezier current-position contracts and following LineTo.
// https://learn.microsoft.com/en-us/windows/win32/api/wingdi/nf-wingdi-polybezierto
// https://learn.microsoft.com/en-us/windows/win32/api/wingdi/nf-wingdi-polybezier
async function main() {
  const wasm = fs.readFileSync(process.argv[2] || require('node:path').join(__dirname, '../build/wine-assembly.wasm'));
  console.log('module sha256', crypto.createHash('sha256').update(wasm).digest('hex'));
  const { exports: e, memory } = await bootRenderHarness({
    fonts: 'none', width: 7, height: 5, prebuiltModule: new WebAssembly.Module(wasm),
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
  let calls=0, dll=0, dc=0, bitmap=0, pen=0, oldBitmap=0, oldPen=0;
  function call(entry,args) {
    put(stackArea,Buffer.alloc(256,0xa5)); w(stack,0);
    args.forEach((v,i)=>w(stack+4+i*4,v));
    const before=read(stackArea,256);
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
    assert.equal(e.guest_span_cursor_bytes(),0,'released guest spans');
    calls++; return e.get_eax()>>>0;
  }
  function api(name,...args) {
    if(!entries[name]) {entries[name]=call(r(iat('GetProcAddress')),[dll,string(name)]);assert(entries[name],name);}
    return call(entries[name],args);
  }
  try {
    dll=call(r(iat('LoadLibraryA')),[string('gdi32.dll')]); assert(dll);
    dc=api('CreateCompatibleDC',0);assert(dc);
    const info=Buffer.alloc(40);info.writeUInt32LE(40,0);info.writeInt32LE(7,4);info.writeInt32LE(-5,8);info.writeUInt32LE(1|(32<<16),12);
    const bmi=input(info), out=guarded(Buffer.alloc(4,0xcc)), outExpected=read(out.base,out.n);
    bitmap=api('CreateDIBSection',dc,bmi,0,out.p,0,0);assert(bitmap);
    const bits=r(out.p);assert(bits);outExpected.writeUInt32LE(bits,8);
    oldBitmap=api('SelectObject',dc,bitmap);assert(oldBitmap);
    pen=api('CreatePen',0,1,0x00332211);assert(pen);
    oldPen=api('SelectObject',dc,pen);assert(oldPen);
    const point=guarded(Buffer.alloc(8,0xcc));
    const points=values=>{
      const b=Buffer.alloc(values.length*8);
      values.forEach(([x,y],i)=>{b.writeInt32LE(x,i*8);b.writeInt32LE(y,i*8+4);});
      return input(b);
    };
    function guards() {
      for(const g of inputs) assert.deepEqual(read(g.base,g.n),g.expected,'whole input and 16 guard bytes');
      assert.deepEqual(read(out.base,out.n),outExpected,'exact bits pointer and 16 guard bytes');
    }
    function current(expected) {
      put(point.p,Buffer.alloc(8,0xcc));
      const whole=read(point.base,point.n);
      expected.copy(whole,8);
      assert.equal(api('GetCurrentPositionEx',dc,point.p),1);
      assert.deepEqual(read(point.base,point.n),whole,'literal current POINT and 16 guard bytes');
      guards();
    }
    const U=0x7b395173,P=0x00112233;
    const pixels=values=>{const b=Buffer.alloc(140);values.forEach((v,i)=>b.writeUInt32LE(v,i*4));return b;};
    const blank=pixels(Array(35).fill(U));
    function curveCheck() {
      // Established geometry-suite check only: visible, selected-pen, no AA colors.
      const actual=read(bits,140);let painted=0;
      for(let i=0;i<35;i++) {
        const v=actual.readUInt32LE(i*4);
        assert(v===U||v===P,'Bezier selected pen without antialias colors');
        if(v===P) painted++;
      }
      assert(painted>0,'visible curve');guards();
    }
    put(bits,blank);
    assert.equal(api('MoveToEx',dc,1,1,0),1);
    assert.equal(api('PolyBezierTo',dc,points([[1,2],[3,2],[4,1]]),3),1);
    current(Buffer.from([4,0,0,0,1,0,0,0]));curveCheck();
    // Clear only the DIB, preserving DC state. No curve raster oracle is needed.
    put(bits,blank);
    assert.equal(api('LineTo',dc,4,4),1);
    assert.deepEqual(read(bits,140),pixels([
      U,U,U,U,U,U,U,
      U,U,U,U,P,U,U,
      U,U,U,U,P,U,U,
      U,U,U,U,P,U,U,
      U,U,U,U,U,U,U,
    ]),'following LineTo starts at BezierTo endpoint; end excluded; all BGRX bytes');
    current(Buffer.from([4,0,0,0,4,0,0,0]));
    put(bits,blank);
    assert.equal(api('MoveToEx',dc,1,3,0),1);
    assert.equal(api('PolyBezier',dc,points([[2,1],[2,2],[4,2],[5,1]]),4),1);
    current(Buffer.from([1,0,0,0,3,0,0,0]));curveCheck();
    put(bits,blank);
    assert.equal(api('LineTo',dc,5,3),1);
    assert.deepEqual(read(bits,140),pixels([
      U,U,U,U,U,U,U,
      U,U,U,U,U,U,U,
      U,U,U,U,U,U,U,
      U,P,P,P,P,U,U,
      U,U,U,U,U,U,U,
    ]),'following LineTo starts at preserved pre-PolyBezier point; all BGRX bytes');
    current(Buffer.from([5,0,0,0,3,0,0,0]));
    assert.equal(api('GetCurrentObject',dc,1),pen);
    assert.equal(api('GetCurrentObject',dc,7),bitmap);guards();

  } finally {
    const errors=[],close=fn=>{try{fn();}catch(error){errors.push(error);}};
    if(oldPen) close(()=>assert.equal(api('SelectObject',dc,oldPen),pen));
    if(oldBitmap) close(()=>assert.equal(api('SelectObject',dc,oldBitmap),bitmap));
    for(const obj of [pen,bitmap]) if(obj) close(()=>assert.equal(api('DeleteObject',obj),1));
    if(dc) close(()=>assert.equal(api('DeleteDC',dc),1));
    if(dll) close(()=>assert.equal(call(r(iat('FreeLibrary')),[dll]),1));
    close(()=>assert.equal(e.guest_span_cursor_bytes(),0));
    close(()=>assert.equal(e.guest_span_overflow_count(),0));
    for(const p of allocations.reverse()) close(()=>e.guest_free(p));
    if(errors.length) throw new AggregateError(errors,'resource cleanup failed');
    console.log(JSON.stringify({resourcesClosed:true,calls,stdcall:true,nonvolatileRegisters:true}));
  }
  console.log('PASS public PolyBezierTo updates and PolyBezier preserves current POINT; exact following LineTo pixels');
}
main().catch(error=>{console.error(error.stack||error);process.exitCode=1;});
