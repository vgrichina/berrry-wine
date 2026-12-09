#!/usr/bin/env node
'use strict';

const { checkLoadPeEntry } = require('../lib/process-boot');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const crypto = require('node:crypto');
const { bootRenderHarness } = require('./render-helper');
const { makeFixture, iat } = require('../tools/kernel32-native-fixture');

// One public x86 SelectClipPath RGN_AND inside SaveDC, then restored-clip pixels.
// No private clip/path mutation; all coordinates are positive MM_TEXT pixels.
async function main() {
  const wasm = fs.readFileSync(process.argv[2] || require('node:path').join(__dirname, '../build/wine-assembly.wasm'));
  console.log('module sha256', crypto.createHash('sha256').update(wasm).digest('hex'));
  const { exports: e, memory } = await bootRenderHarness({
    fonts: 'none', prebuiltModule: new WebAssembly.Module(wasm),
  });
  const pe = makeFixture();
  new Uint8Array(memory.buffer).set(pe, e.get_staging());
  assert(checkLoadPeEntry(e.load_pe(pe.length))); e.set_api_log(0);
  const allocations = [];
  const alloc = n => { const p = e.guest_alloc(n) >>> 0; assert(p); allocations.push(p); return p; };
  const w = (p, v) => e.guest_write32(p, v), r = p => e.guest_read32(p) >>> 0;
  const string = s => {
    const b = Buffer.from(s + '\0', 'latin1'), p = alloc(b.length);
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
    const codeBefore = Buffer.from(body);
    const argBase = stack - args.length * 4, lowGuard = argBase - 8;
    const stackBase=stack-2048;
    for(let i=0;i<4096;i++) e.guest_write8(stackBase+i,(i*29+0x71)&255);
    w(lowGuard, 0x1234abcd); w(stack, 0); w(stack + 4, 0xabcd1234);
    const stackBefore=Buffer.from(Array.from({length:4096},(_,i)=>e.guest_read8(stackBase+i)));
    const saved = { ebx: 0x12345678, esi: 0x23456789, edi: 0x3456789a, ebp: 0x456789ab };
    for (const [reg, value] of Object.entries(saved)) e[`set_${reg}`](value);
    e.set_esp(stack); e.clear_yield(); e.set_eip(code);
    for (let i = 0; i < 64 && e.get_eip(); i++) {
      e.run(64);
      if (e.get_yield_reason()) {
        assert.equal(e.get_yield_reason(), 5, 'only expected DLL unload yield');
        const outcome = require('../lib/dll-loader').serviceDllUnload({ exports: e, memoryBuffer: memory.buffer });
        assert(outcome && !outcome.terminal, 'public DLL unload completed');
      }
    }
    assert.equal(e.get_eip(), 0, 'bounded guest return');
    assert.equal(e.get_esp() >>> 0, stack + 4, 'stdcall stack cleanup');
    assert.equal(r(lowGuard), 0x1234abcd); assert.equal(r(stack + 4), 0xabcd1234);
    assert.deepEqual(args.map((_, i) => r(argBase + i * 4)), args.map(v => v >>> 0));
    for (const [reg, value] of Object.entries(saved)) assert.equal(e[`get_${reg}`]() >>> 0, value, reg);
    assert.equal(e.guest_span_cursor_bytes(), 0, 'every public return releases spans');
    const stackAfter=Buffer.from(Array.from({length:4096},(_,i)=>e.guest_read8(stackBase+i)));
    for(let i=0;i<4096;i++) {
      const address=stackBase+i;
      if(address<argBase-4 || address>=stack+4) assert.equal(stackAfter[i],stackBefore[i],'full stack guard');
    }
    assert.deepEqual(Buffer.from(Array.from({length:body.length}, (_,i)=>e.guest_read8(code+i))),
      codeBefore, 'full caller instruction bytes unchanged');
    calls++; return e.get_eax() >>> 0;
  }
  const dll = call(r(iat('LoadLibraryA')), [string('gdi32.dll')]); assert(dll);
  function api(name, ...args) {
    if (!entries[name]) {
      entries[name] = call(r(iat('GetProcAddress')), [dll, string(name)]); assert(entries[name], name);
    }
    return call(entries[name], args);
  }

  let dc = 0, bitmap = 0, oldBitmap = 0, saved = 0;
  const read = (p, n) => Buffer.from(Array.from({length:n}, (_,i) => e.guest_read8(p+i)));
  const fill = (p,n,v) => { for(let i=0;i<n;i++) e.guest_write8(p+i,v); };
  const bmiArea=alloc(96), bmi=bmiArea+16, outArea=alloc(68), out=outArea+32;
  const boxArea=alloc(64), box=boxArea+24;
  fill(bmiArea,96,0xa7); fill(bmi,40,0);
  w(bmi,40); w(bmi+4,8); w(bmi+8,-7); w(bmi+12,1|(32<<16));
  const bmiBefore=read(bmiArea,96);
  fill(outArea,68,0x93);
  let bits=0, draws=0;
  const initial=0x7b395173;
  function expectPixels(label, rows, color) {
    assert.equal(rows.length,7);
    for(let y=0;y<7;y++) {
      assert.equal(rows[y].length,8);
      for(let x=0;x<8;x++) {
        const value=r(bits+(y*8+x)*4);
        if(rows[y][x]==='#') assert.equal(value&0xffffff,color,label+' RGB '+x+','+y);
        else assert.equal(value,initial,label+' full unchanged pixel '+x+','+y);
      }
    }
  }
  function clipBox(label, bounds) {
    fill(boxArea,64,0xd3);
    const expected=read(boxArea,64);
    bounds.forEach((v,i)=>expected.writeInt32LE(v,24+i*4));
    assert.equal(api('GetClipBox',dc,box),3,label+' complex region');
    assert.deepEqual(read(boxArea,64),expected,label+' full RECT output guards');
  }
  const intersected=['........','..####..','..#..#..','..#..#..','..####..','........','........'];
  const restored=['........','.######.','.##..##.','.##..##.','.######.','.######.','........'];
  try {
    dc=api('CreateCompatibleDC',0); assert(dc);
    bitmap=api('CreateDIBSection',dc,bmi,0,out,0,0); assert(bitmap);
    bits=r(out); assert(bits);
    const expectedOut=Buffer.alloc(68,0x93); expectedOut.writeUInt32LE(bits,32);
    assert.deepEqual(read(outArea,68),expectedOut,'entire ppvBits output allocation');
    oldBitmap=api('SelectObject',dc,bitmap); assert(oldBitmap);
    for(let i=0;i<56;i++) w(bits+i*4,initial);
    assert.equal(api('IntersectClipRect',dc,1,1,7,6),2);
    assert.equal(api('ExcludeClipRect',dc,3,2,5,4),3);
    clipBox('base hole',[1,1,7,6]);
    saved=api('SaveDC',dc); assert(saved>0);
    assert.notEqual(api('BeginPath',dc),0);
    assert.notEqual(api('MoveToEx',dc,2,1,0),0);
    assert.notEqual(api('LineTo',dc,6,1),0);
    assert.notEqual(api('LineTo',dc,6,5),0);
    assert.notEqual(api('LineTo',dc,2,5),0);
    assert.notEqual(api('CloseFigure',dc),0);
    assert.notEqual(api('EndPath',dc),0);
    assert.equal(api('GetPath',dc,0,0,0),4);
    expectPixels('recording does not draw',Array(7).fill('........'),0);
    assert.notEqual(api('SelectClipPath',dc,1),0); // RGN_AND
    clipBox('path intersection retains hole',[2,1,6,5]);
    assert.notEqual(api('PatBlt',dc,0,0,8,7,0x00ff0062),0); // WHITENESS
    expectPixels('intersection',intersected,0xffffff); draws++;
    assert.notEqual(api('RestoreDC',dc,-1),0); saved=0;
    // Restoring state does not restore bitmap contents.
    expectPixels('restore leaves first drawing',intersected,0xffffff);
    clipBox('restored original hole',[1,1,7,6]);
    assert.notEqual(api('PatBlt',dc,0,0,8,7,0x00000042),0); // BLACKNESS
    expectPixels('restored clip drawing',restored,0); draws++;
    assert.deepEqual(read(bmiArea,96),bmiBefore,'full BITMAPINFO input and guards unchanged');
    assert.deepEqual(read(outArea,68),expectedOut,'ppvBits and all guards retained');
  } finally {
    if(saved) assert.notEqual(api('RestoreDC',dc,-1),0);
    if(dc) assert.notEqual(api('AbortPath',dc),0);
    if(oldBitmap) assert.equal(api('SelectObject',dc,oldBitmap),bitmap);
    if(bitmap) assert.notEqual(api('DeleteObject',bitmap),0);
    if(dc) assert.notEqual(api('DeleteDC',dc),0);
    assert.equal(call(r(iat('FreeLibrary')),[dll]),1);
    assert.equal(e.guest_span_cursor_bytes(),0);
    assert.equal(e.guest_span_overflow_count(),0);
    for(const p of allocations.reverse()) e.guest_free(p);
    console.log(JSON.stringify({resourcesClosed:true,calls,guestAllocationsFreed:allocations.length}));
  }
  console.log(JSON.stringify({passed:true,calls,draws,width:8,height:7,
    literalPixelsPerDraw:56,fullOutputGuards:true,fullStackGuards:true,
    stdcall:true,nonvolatileRegisters:true,resourcesClosed:true}));
}
main().catch(error => { console.error(error.stack || error); process.exitCode = 1; });
