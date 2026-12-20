'use strict';

// Public NE GDI36/37 signed POINT arrays; bounded 16x16 DIB.
// Windows 3 SDK: /#polygon and /#polyline at
// https://www.pcjs.org/documents/books/mspl13/win/w3sdkr1/
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { createHash } = require('node:crypto');
const { bootRenderHarness } = require('./render-helper');
const { modalImage } = require('./helpers/ne-modal-destroy-image');
const { compileSrcWasm } = require('./compile-src');
const { checkLoadPeEntry } = require('../lib/process-boot');
const hash = b => createHash('sha256').update(b).digest('hex');

function image() {
  const b = Buffer.alloc(0x1c00), code = [], relocs = [], entries = {}, returns = {};
  modalImage().b.copy(b);
  b.fill(0, 0x200);
  // USER, KERNEL retain the common fixture's module indices; add GDI.
  b.writeUInt16LE(3, 0x80 + 0x1e);
  b.writeUInt16LE(12, 0x80 + 0x94);
  b[0x80 + 0xbc] = 3; b.write('GDI', 0x80 + 0xbd);
  const emit = (...v) => code.push(...v);
  const word = v => emit(v & 255, (v >>> 8) & 255);
  const pushMem = off => { emit(0xff, 0x36); word(off); };
  const api = (ordinal, module = 3) => {
    emit(0x9a); relocs.push({ at: code.length, ordinal, module });
    word(0xffff); word(0);
  };
  // Each entry is ordinary guest code with its own relocated public far CALL.
  // Host chooses an entry and supplies argument data, never modifies code.
  for (const [name, ordinal, args, module] of [
    ['createDC',52,[0x300],3], ['deleteDC',68,[0x300],3],
    ['select',45,[0x300,0x302],3], ['delete',69,[0x300],3],
    ['dib',489,Array.from({length:10},(_,i)=>0x300+2*i),3],
    ['mapMode',3,[0x300,0x302],3], ['getMapMode',81,[0x300],3],
    ['viewport',480,[0x300,0x302,0x304,0x306,0x308],3],
    ['getViewport',95,[0x300],3], ['getWindow',97,[0x300],3],
    ['getViewportExt',94,[0x300],3], ['getWindowExt',96,[0x300],3],
    ['clip',64,[0x300,0x302,0x304,0x306],3],
    ['selectClip',44,[0x300,0x302],3], ['clipBox',77,[0x300,0x302,0x304],3],
    ['getDCOrg',79,[0x300],3], ['saveDC',30,[0x300],3],
    ['restoreDC',39,[0x300,0x302],3],
    ['window',11,[0x300,0x302,0x304],3],
    ['polygon',36,[0x300,0x302,0x304,0x306],3],
    ['polyline',37,[0x300,0x302,0x304,0x306],3],
    ['pen',61,[0x300,0x302,0x304,0x306],3],
    ['move',20,[0x300,0x302,0x304],3], ['position',78,[0x300],3],
    ['fillMode',6,[0x300,0x302],3],
    ['brush',66,[0x300,0x302],3],
  ]) {
    entries[name] = code.length;
    args.forEach(pushMem);
    // Real guest instructions give FS/GS valid nonzero selector canaries.
    emit(0x8c, 0xd8, 0x8e, 0xe0, 0x8c, 0xc0, 0x8e, 0xe8);
    emit(0x8c, 0x26); word(0x320); emit(0x8c, 0x2e); word(0x322); // FS/GS
    api(ordinal, module); returns[name] = code.length;
    emit(0x8c, 0x26); word(0x324); emit(0x8c, 0x2e); word(0x326);
    // Store full EAX: catches a DWORD/handle return or unmasked upper bits.
    emit(0x66, 0xa3); word(0x310);
    emit(0x66, 0x89, 0x16); word(0x314); // full EDX, including packed y
    emit(0xc7, 0x06); word(0x31e); word(0x600d);
    emit(0xeb, 0xfe);
  }
  assert(code.length < 0x1000);
  b.set(code, 0x200); b.writeUInt16LE(relocs.length, 0x1200);
  relocs.forEach((r, i) => {
    const p = 0x1202 + i * 8;
    b[p] = 3; b[p + 1] = 1; b.writeUInt16LE(r.at, p + 2);
    b.writeUInt16LE(r.module, p + 4); b.writeUInt16LE(r.ordinal, p + 6);
  });
  return { b, entries, relocs, returns };
}

async function run(bytes, options = {}) {
  const diagnostics = [];
  const h = await bootRenderHarness({ fonts: 'none', width: 16, height: 16,
    prebuiltModule: new WebAssembly.Module(bytes),
    beforeInstantiate(ctx, host) {
      host.log_i32 = value => diagnostics.push(value >>> 0);
    } });
  try {
    const e = h.exports, f = image();
    new Uint8Array(h.memory.buffer).set(f.b, e.get_staging());
    assert(checkLoadPeEntry(e.load_pe(f.b.length)), 'public image loader recognizes NE');
    assert.equal(e.is_win16(), 1);
    const code = e.win16_seg_base_of(1), data = e.win16_seg_base_of(3);
    const read16 = p => e.guest_read8(p) | e.guest_read8(p + 1) << 8;
    const write16 = (p, v) => { e.guest_write8(p, v & 255); e.guest_write8(p + 1, v >>> 8 & 255); };
    for (const r of f.relocs) {
      const off = read16(code + r.at);
      assert.equal(read16(code + r.at + 2), e.win16_thunk_sel(), 'real imported selector');
      assert.equal(e.win16_thunk_module(off), r.module === 1 ? 2 : r.module === 2 ? 1 : 3, 'public module binding');
      assert.equal(e.win16_thunk_ordinal(off), r.ordinal, 'public ordinal binding');
    }
    const stack = e.get_esp(), segments = ['cs', 'ds', 'es', 'ss'];
    const savedSegments = segments.map(n => e['get_sreg_' + n]());
    const guards = { ebx: 0x13572468, ecx: 0x24681357, edx: 0x89abcdef,
      ebp: 0x3579468a, esi: 0x468a579b, edi: 0x579b68ac };
    let calls = 0;
    function call(name, args) {
      args.forEach((v, i) => write16(data + 0x300 + i * 2, v));
      write16(data + 0x31e, 0);
      e.set_esp(stack); e.set_eax(0xfacea55a);
      for (const [reg, value] of Object.entries(guards)) e['set_' + reg](value);
      // DC calls may touch only args + far return. This leaves an
      // immediate two-byte guard on each side, plus a larger lower sentinel.
      for (let i = -48; i < 16; i++) e.guest_write8(stack + i, 0xa5);
      e.clear_yield(); e.set_eip(code + f.entries[name]);
      for (let n = 0; n < 32 && read16(data + 0x31e) !== 0x600d; n++) {
        try { e.run(32); }
        catch (error) {
          console.error(JSON.stringify({ entry: name, diagnostics,
            moduleSha256: hash(bytes), fixtureSha256: hash(f.b) }));
          throw error;
        }
        assert.equal(e.get_yield_reason(), 0, name + ' stays synchronous');
      }
      assert.equal(read16(data + 0x31e), 0x600d, name + ' returns to caller CS:IP');
      assert.equal(e.get_esp(), stack, name + ' removes exact Pascal argument/far-return bytes');
      for (const [reg, value] of Object.entries(guards)) {
        // DWORD origin results define DX; other full registers are preserved.
        const packed = ['getViewport','getWindow','getDCOrg','window','move','position','getViewportExt','getWindowExt'].includes(name);
        const expected = packed && reg === 'edx' ? read16(data + 0x314) : value >>> 0;
        assert.equal(e['get_' + reg]() >>> 0, expected, name + ' preserves ' + reg);
      }
      assert((e.guest_read32(data + 0x310) >>> 0) <= 65535, name + ' zero upper EAX');
      assert.deepEqual(segments.map(n => e['get_sreg_' + n]()), savedSegments, name + ' preserves selectors');
      assert.equal(read16(data + 0x320), savedSegments[1], name + ' nonzero FS canary');
      assert.equal(read16(data + 0x322), savedSegments[2], name + ' nonzero GS canary');
      assert.notEqual(read16(data + 0x320), 0);
      assert.notEqual(read16(data + 0x322), 0);
      assert.equal(read16(data + 0x324), read16(data + 0x320), name + ' FS');
      assert.equal(read16(data + 0x326), read16(data + 0x322), name + ' GS');
      const lower = [-48, -4 - 2 * args.length];
      for (let i = lower[0]; i < lower[1]; i++)
        assert.equal(e.guest_read8(stack + i), 0xa5, name + ' lower stack canary');
      for (let i = 0; i < 16; i++)
        assert.equal(e.guest_read8(stack + i), 0xa5, name + ' upper stack canary');
      assert.deepEqual(
        args.map((_, i) => read16(stack - args.length * 2 + i * 2)),
        args.slice().reverse().map(v => v & 65535), name + ' complete Pascal argument words unchanged');
      assert.equal(read16(stack-args.length*2-4),f.returns[name],name+' exact FAR return IP');
      assert.equal(read16(stack-args.length*2-2),savedSegments[0],name+' exact FAR return CS');
      calls++;
      return e.guest_read32(data + 0x310) >>> 0;
    }
    const ds=e.get_sreg_ds(), w=(off,v)=>e.guest_write32(data+off,v);
    assert.equal(e.win16_seg_limit(ds >>> 3),65536,'full POINT16 far-offset range');
    const dc=call('createDC',[0]);assert(dc);
    [40,16,-16,1|(32<<16),0,0,0,0,0,0].forEach((v,i)=>w(0x500+i*4,v));
    for(const off of [0x4fc,0x528,0x53c,0x544])w(off,0xa7a7a7a7);
    const bmp=call('dib',[dc,ds,0x500,0,ds,0x540,0,0,0,0]);assert(bmp,'16x16 DIB allocated');
    for(const off of [0x4fc,0x528,0x53c,0x544])assert.equal(e.guest_read32(data+off)>>>0,0xa7a7a7a7,'DIB far input/output perimeter');
    const far=e.guest_read32(data+0x540)>>>0;
    const bits=e.win16_far_to_guest(far>>>16,far&65535);assert(bits);
    const old=call('select',[dc,bmp]);assert(old);
    assert(call('mapMode',[dc,1]));assert.equal(call('getMapMode',[dc]),1);
    function packed(name,expected) {
      const x=call(name,[dc]);
      assert.deepEqual([x,e.guest_read32(data+0x314)>>>0],expected.map(v=>v&65535),name+' queried actual origin');
    }
    packed('getWindow',[0,0]);packed('getViewport',[0,0]);packed('getDCOrg',[0,0]);
    const signed = v => (v << 16) >> 16;
    let queries=0,pixelChecks=0,painted=0;
    let restoredClip=[0,0,16,16];
    const brush=call('brush',[0x66,0x4422]);assert(brush);
    const oldBrush=call('select',[dc,brush]);assert(oldBrush);
    const pen=call('pen',[0,1,0x11,0x3355]);assert(pen);
    const oldPen=call('select',[dc,pen]);assert(oldPen);
    const bg=0xa573512f, ink=0x553311, brushRGB=0x224466;
    function mapping(wx,wy,vx,vy) {
      call('window',[dc,wx,wy]);assert.equal(call('viewport',[dc,vx,vy,0,0]),1);
      assert.equal(call('getMapMode',[dc]),1);
      packed('getWindow',[wx,wy]);packed('getViewport',[vx,vy]);packed('getDCOrg',[0,0]);
      packed('getWindowExt',[1,1]);packed('getViewportExt',[1,1]);queries+=6;
    }
    function clipBox(expected) {
      const off=0x591;
      for(let i=off-4;i<off+12;i++)e.guest_write8(data+i,0xa7);
      assert.equal(call('clipBox',[dc,ds,off]),2);
      assert.deepEqual([0,2,4,6].map(i=>signed(read16(data+off+i))),expected,'public logical clip box');
      for(const i of [off-4,off-3,off-2,off-1,off+8,off+9,off+10,off+11])assert.equal(e.guest_read8(data+i),0xa7,'RECT far guard');queries++;
    }
    function draw(api,label,points,orig,logicalClip,off=0x681,deviceClip=[2,2,12,12],outside=false,fillMode=1) {
      const save=call('saveDC',[dc]);assert(save);mapping(...orig);clipBox(logicalClip);
      assert(call('fillMode',[dc,fillMode]));
      call('move',[dc,13,-9]);packed('position',[13,-9]);
      for(let i=0;i<256;i++)e.guest_write32(bits+4*i,bg);
      assert(off>=0&&off+points.length*4<=65536);
      const lo=Math.max(0,off-8),hi=Math.min(65536,off+points.length*4+8);
      for(let i=lo;i<hi;i++)e.guest_write8(data+i,0xa7);
      points.flat().forEach((v,i)=>{assert(v>=-32768&&v<=32767);write16(data+off+i*2,v);});
      const before=Array.from({length:hi-lo},(_,i)=>e.guest_read8(data+lo+i));
      const value=call(api,[dc,ds,off,points.length]);
      assert.deepEqual(Array.from({length:hi-lo},(_,i)=>e.guest_read8(data+lo+i)),before,label+' immutable POINTs and complete available guards');
      let mismatch=null;
      for(let y=0;y<16;y++)for(let x=0;x<16;x++) {
        const admitted=x>=deviceClip[0]&&y>=deviceClip[1]&&x<deviceClip[2]&&y<deviceClip[3];
        let expected=bg;
        if(!outside&&admitted) {
          if(api==='polyline'&&y===2&&x>=2&&x<7)expected=ink;
          if(api==='polygon'&&x>=2&&x<=7&&y>=2&&y<=7)
            expected=x===2||x===7||y===2||y===7?ink:brushRGB;
        }
        const actual=e.guest_read32(bits+4*(y*16+x))>>>0;
        if((expected===bg?actual:actual&0xffffff)!==expected&&!mismatch)mismatch={x,y,actual,expected};
        pixelChecks++;
      }
      if(value!==1||mismatch)console.log(JSON.stringify({api,label,value,mismatch,calls,pixelChecks,moduleSha256:hash(bytes)}));
      assert.equal(value,1,label+' existing successful BOOL');
      assert.equal(mismatch,null,api+' '+label+' actual DIB '+JSON.stringify(mismatch));
      packed('position',[13,-9]);
      assert.equal(call('restoreDC',[dc,save]),1);painted++;
      assert.equal(call('getMapMode',[dc]),1);packed('getWindow',[0,0]);packed('getViewport',[0,0]);clipBox(restoredClip);queries+=3;
      assert.equal(call('fillMode',[dc,1]),1,'SaveDC restores fill mode');
    }
    const rect=[[2,2],[7,2],[7,7],[2,7]],line=[[2,2],[7,2]];
    const shift=(pts,x,y)=>pts.map(([a,b])=>[a+x,b+y]);
    const outer=call('saveDC',[dc]);assert(outer);
    const clip=call('clip',[2,2,12,12]);assert(clip);assert.equal(call('selectClip',[dc,clip]),2);restoredClip=[2,2,12,12];
    for(const api of ['polygon','polyline']) {
      const pts=api==='polygon'?rect:line;
      draw(api,'positive',pts,[0,0,0,0],[2,2,12,12]);
      draw(api,'negative',shift(pts,-6,-8),[-6,-8,0,0],[-4,-6,6,4]);
      draw(api,'zero',shift(pts,-2,-3),[-2,-3,0,0],[0,-1,10,9]);
    }
    console.log('POSITIVE CONTROL: both public NE consumers positive/negative/zero literal pixels and state PASS');
    const apis=options.api?[options.api]:['polygon','polyline'];
    const axes=options.axis?[options.axis]:['x','y'];
    for(const api of apis)for(const axis of axes) {
      const pts=api==='polygon'?rect:line;
      draw(api,'minimum '+axis,shift(pts,axis==='x'?-32770:0,axis==='y'?-32770:0),
        axis==='x'?[-3,0,32767,0]:[0,-3,0,32767],
        axis==='x'?[-32768,2,-32758,12]:[2,-32768,12,-32758]);
    }
    if(!options.probe)for(const api of ['polygon','polyline']) {
      const pts=api==='polygon'?rect:line;
      for(const off of [0,0x681,65536-pts.length*4]) {
        draw(api,'far guards '+off,pts,[0,0,0,0],[2,2,12,12],off);
        draw(api,'both minima '+off,shift(pts,-32770,-32770),[-3,-3,32767,32767],[-32768,-32768,-32758,-32758],off);
      }
      const safeArray=api==='polygon'?[...rect,[2,2]]:[[2,2],[4,2],[7,2]];
      for(const off of [0,0x681,65536-safeArray.length*4])
        draw(api,'safe array '+off,safeArray,[0,0,0,0],[2,2,12,12],off);
      draw(api,'minimum X outside',shift(pts,-32770,0),[0,0,0,0],[2,2,12,12],0x681,[2,2,12,12],true);
      draw(api,'minimum Y outside',shift(pts,0,-32770),[0,0,0,0],[2,2,12,12],0x681,[2,2,12,12],true);
      draw(api,'maximum X outside',shift(pts,32760,0),[0,0,0,0],[2,2,12,12],0x681,[2,2,12,12],true);
      draw(api,'maximum Y outside',shift(pts,0,32760),[0,0,0,0],[2,2,12,12],0x681,[2,2,12,12],true);
      const nested=call('saveDC',[dc]);assert(nested);
      const narrow=call('clip',[3,2,6,6]);assert(narrow);assert.equal(call('selectClip',[dc,narrow]),2);
      restoredClip=[3,2,6,6];
      draw(api,'explicit clip',pts,[0,0,0,0],[3,2,6,6],0x681,[3,2,6,6],false,2);
      draw(api,'minimum X clipped',shift(pts,-32770,0),[-3,0,32767,0],[-32767,2,-32764,6],0x681,[3,2,6,6]);
      assert.equal(call('restoreDC',[dc,nested]),1);restoredClip=[2,2,12,12];clipBox(restoredClip);
      assert.equal(call('delete',[narrow]),1);
      const maxSave=call('saveDC',[dc]);assert(maxSave);
      const maxClip=call('clip',[2,2,7,7]);assert(maxClip);assert.equal(call('selectClip',[dc,maxClip]),2);
      restoredClip=[2,2,7,7];
      draw(api,'maximum valid',shift(pts,32760,32760),[32760,32760,0,0],[32762,32762,32767,32767],0x681,[2,2,7,7],false,2);
      assert.equal(call('restoreDC',[dc,maxSave]),1);restoredClip=[2,2,12,12];clipBox(restoredClip);
      assert.equal(call('delete',[maxClip]),1);
      draw(api,'restored clip and mode',pts,[0,0,0,0],[2,2,12,12]);
    }
    assert.equal(call('restoreDC',[dc,outer]),1);restoredClip=[0,0,16,16];clipBox(restoredClip);
    assert.equal(call('delete',[clip]),1);
    assert.equal(call('select',[dc,oldPen]),pen);assert.equal(call('delete',[pen]),1);
    assert.equal(call('select',[dc,oldBrush]),brush);assert.equal(call('delete',[brush]),1);
    assert.equal(call('select',[dc,old]),bmp);assert.equal(call('delete',[bmp]),1);
    assert.equal(call('deleteDC',[dc]),1);
    assert.equal(e.guest_span_cursor_bytes(),0);
    const result={result:'PASS',calls,queries,painted,pixelChecks,moduleSha256:hash(bytes),fixtureSha256:hash(f.b)};
    console.log(JSON.stringify(result));return result;
  } finally { h.hostCtx.stopAudio?.(); }
}

async function main() {
  const tailCalls = !process.argv.includes('--compat');
  const bytes = process.argv.includes('--source') ? compileSrcWasm(undefined, { tailCalls })
    : fs.readFileSync(tailCalls ? 'build/wine-assembly.wasm' : 'build/wine-assembly.compat.wasm');
  await run(bytes);
}
if (require.main === module) main().catch(error => { console.error(error); process.exitCode = 1; });
module.exports = { image, run };
