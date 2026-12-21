'use strict';

// Public NE GDI35 signed source/destination logical INT origins; bounded DIBs.
// Windows 3 SDK: /#stretchblt at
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
  const pushMem = off => { emit(0xff, 0x36); word(off+0x300); };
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
    ['clip',64,[0x300,0x302,0x304,0x306],3],
    ['selectClip',44,[0x300,0x302],3], ['clipBox',77,[0x300,0x302,0x304],3],
    ['getDCOrg',79,[0x300],3], ['saveDC',30,[0x300],3],
    ['restoreDC',39,[0x300,0x302],3],
    ['window',11,[0x300,0x302,0x304],3],
    ['stretchMode',7,[0x300,0x302],3],
    ['blt',35,Array.from({length:12},(_,i)=>0x300+2*i),3],
    ['getViewportExt',94,[0x300],3], ['getWindowExt',96,[0x300],3],
    ['position',78,[0x300],3],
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
      args.forEach((v, i) => write16(data + 0x600 + i * 2, v));
      write16(data+0x5fe,0xa7a7);write16(data+0x600+2*args.length,0xb6b6);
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
        const packed = ['getViewport','getWindow','getDCOrg','window','getViewportExt','getWindowExt','position'].includes(name);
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
      assert.deepEqual(args.map((_,i)=>read16(data+0x600+2*i)),args.map(v=>v&65535),name+' caller inputs immutable');
      assert.equal(read16(data+0x5fe),0xa7a7,name+' caller lower guard');
      assert.equal(read16(data+0x600+2*args.length),0xb6b6,name+' caller upper guard');
      calls++;
      return e.guest_read32(data + 0x310) >>> 0;
    }
    const ds=e.get_sreg_ds(), w=(off,v)=>e.guest_write32(data+off,v);
    const signed=v=>(v<<16)>>16;
    const bounded=(...values)=>values.forEach(v=>assert(Number.isInteger(v)&&v>=-32768&&v<=32767,'representable signed coordinate '+v));
    assert.equal(e.win16_seg_limit(ds>>>3),65536);
    const surfaces=[];
    for(let n=0;n<2;n++) {
      const dc=call('createDC',[0]);assert(dc);
      [40,16,-16,1|(32<<16),0,0,0,0,0,0].forEach((v,i)=>w(0x500+i*4,v));
      for(const off of [0x4fc,0x528,0x53c,0x544])w(off,0xa7a7a7a7);
      const bmp=call('dib',[dc,ds,0x500,0,ds,0x540,0,0,0,0]);assert(bmp);
      for(const off of [0x4fc,0x528,0x53c,0x544])assert.equal(e.guest_read32(data+off)>>>0,0xa7a7a7a7,'DIB pointer perimeter');
      const far=e.guest_read32(data+0x540)>>>0;
      const bits=e.win16_far_to_guest(far>>>16,far&65535);assert(bits);
      const old=call('select',[dc,bmp]);assert(old);
      assert(call('mapMode',[dc,1]));
      assert(call('stretchMode',[dc,3])); assert.equal(call('stretchMode',[dc,3]),3);
      const clip=call('clip',[2,2,12,12]);assert(clip);
      assert.equal(call('selectClip',[dc,clip]),2);
      surfaces.push({dc,bmp,bits,old,clip});
    }
    const [dst,src]=surfaces;
    assert.notEqual(src.bits,dst.bits,'independent real DIB allocations');
    const palette=[0x112233,0x445566,0x778899,0x9abcde,0x2468ac,0xe1b357,
      0x102030,0x405060,0x708090,0xa0b0c0,0xd0e0f0,0x123456,
      0x654321,0xabcdef,0xfedcba,0x314159];
    const sourceWords=Array.from({length:256},(_,i)=>palette[(((i&15)>>>1)+4*((i>>>5)&3))&15]);
    const bg=0xa573512f;
    sourceWords.forEach((v,i)=>e.guest_write32(src.bits+4*i,v));
    let queries=0,pixelChecks=0,scenarios=0;
    function packed(dc,name,expected) {
      const x=call(name,[dc]);
      assert.deepEqual([x,e.guest_read32(data+0x314)>>>0],expected.map(v=>v&65535),name+' public state');queries++;
    }
    function clipBox(dc,expected,off=0x591) {
      bounded(...expected);
      for(let i=Math.max(0,off-4);i<Math.min(65536,off+12);i++)e.guest_write8(data+i,0xa7);
      assert.equal(call('clipBox',[dc,ds,off]),2);
      assert.deepEqual([0,2,4,6].map(i=>signed(read16(data+off+i))),expected,'public logical clip');
      for(let i=Math.max(0,off-4);i<off;i++)assert.equal(e.guest_read8(data+i),0xa7,'RECT lower guard');
      for(let i=off+8;i<Math.min(65536,off+12);i++)assert.equal(e.guest_read8(data+i),0xa7,'RECT upper guard');
      queries++;
    }
    function state(dc,orig,clip=[2,2,12,12],off) {
      assert.equal(call('getMapMode',[dc]),1);queries++;
      assert.equal(call('stretchMode',[dc,3]),3);queries++;
      packed(dc,'getWindow',orig.slice(0,2));packed(dc,'getViewport',orig.slice(2));
      packed(dc,'getWindowExt',[1,1]);packed(dc,'getViewportExt',[1,1]);
      packed(dc,'getDCOrg',[0,0]);packed(dc,'position',[0,0]);
      const [wx,wy,vx,vy]=orig;
      clipBox(dc,[clip[0]-vx+wx,clip[1]-vy+wy,clip[2]-vx+wx,clip[3]-vy+wy],off);
    }
    function mapping(dc,orig) {
      bounded(...orig);call('window',[dc,...orig.slice(0,2)]);
      assert.equal(call('viewport',[dc,...orig.slice(2),0,0]),1);
    }
    // Explicit device rectangles and copied source positions are fixture data.
    // The oracle never asks a private pixel or mapping implementation.
    function blit(label,xy,sxy,dorig,sorig,device,sourceDevice,extent=[3,2],clip=[2,2,12,12],sourceExtent=extent,sampleX=null,sampleY=null) {
      bounded(...xy,...sxy,xy[0]+extent[0],xy[1]+extent[1],sxy[0]+sourceExtent[0],sxy[1]+sourceExtent[1]);
      for(const [p,o,size] of [[xy,dorig,extent],[sxy,sorig,sourceExtent]]) {
        bounded(p[0]-o[0],p[1]-o[1],p[0]-o[0]+size[0],p[1]-o[1]+size[1]);
        bounded(p[0]-o[0]+o[2],p[1]-o[1]+o[3],p[0]-o[0]+o[2]+size[0],p[1]-o[1]+o[3]+size[1]);
      }
      const saves=surfaces.map(s=>call('saveDC',[s.dc]));saves.forEach(x=>assert(x));
      mapping(dst.dc,dorig);mapping(src.dc,sorig);
      let narrow;
      if(clip.join()!=='2,2,12,12') {narrow=call('clip',clip);assert(narrow);assert.equal(call('selectClip',[dst.dc,narrow]),2);}
      state(dst.dc,dorig,clip);state(src.dc,sorig);
      for(let i=0;i<256;i++)e.guest_write32(dst.bits+4*i,bg);
      const ret=call('blt',[dst.dc,...xy,...extent,src.dc,...sxy,...sourceExtent,0x00cc,0x0020]);
      assert(ret===0||ret===1,label+' BOOL');
      let painted=0;
      for(let y=0;y<16;y++)for(let x=0;x<16;x++) {
        const inside=x>=device[0]&&x<device[0]+extent[0]&&y>=device[1]&&y<device[1]+extent[1]
          &&x>=clip[0]&&x<clip[2]&&y>=clip[1]&&y<clip[3];
        const expected=inside?sourceWords[(sourceDevice[1]+(sampleY?sampleY[y-device[1]]:y-device[1]))*16+sourceDevice[0]+(sampleX?sampleX[x-device[0]]:x-device[0])]:bg;
        const actual=e.guest_read32(dst.bits+4*(y*16+x))>>>0;
        if(actual!==expected)console.log(JSON.stringify({label,x,y,actual,expected,ret,calls,scenarios,moduleSha256:hash(bytes)}));
        assert.equal(actual,expected,label+' literal copy/neighbour '+x+','+y);pixelChecks++;
        assert.equal(e.guest_read32(src.bits+4*(y*16+x))>>>0,sourceWords[y*16+x],label+' source immutable');pixelChecks++;
        if(inside)painted++;
      }
      if(painted)assert.equal(ret,1,label+' successful visible copy');
      state(dst.dc,dorig,clip);state(src.dc,sorig);
      surfaces.forEach((s,i)=>assert.equal(call('restoreDC',[s.dc,saves[i]]),1));
      if(narrow)assert.equal(call('delete',[narrow]),1);
      for(const s of surfaces)state(s.dc,[0,0,0,0]);scenarios++;
    }
    const id=[0,0,0,0];
    blit('ordinary',[3,4],[5,6],id,id,[3,4],[5,6]);
    blit('negative',[-3,-4],[-5,-6],[-6,-8,0,0],[-10,-12,0,0],[3,4],[5,6]);
    blit('zero',[0,0],[0,0],[0,0,3,4],[0,0,5,6],[3,4],[5,6]);
    console.log('POSITIVE CONTROL: public NE StretchBlt ordinary/negative/zero exact SRCCOPY PASS');
    blit('ordinary up2',[3,4],[4,6],id,id,[3,4],[4,6],[4,4],[2,2,12,12],[2,2],[0,0,1,1],[0,0,1,1]);
    // Each aligned 2x2 source block has a single literal colour; down2
    // cannot depend on which scan line COLORONCOLOR discards.
    blit('ordinary down2',[3,4],[4,6],id,id,[3,4],[4,6],[2,2],[2,2,12,12],[4,4],[0,2],[0,2]);
    const axes=options.axis?[options.axis]:['x','y','sx','sy'];
    for(const axis of axes) {
      const xy=[4,5],sxy=[6,7],dorig=id.slice(),sorig=id.slice();
      const source=axis[0]==='s',n=axis.endsWith('x')?0:1;
      (source?sxy:xy)[n]=-32768;
      const orig=source?sorig:dorig;orig[n]=-3;orig[n+2]=32767;
      const device=xy.slice(),sourceDevice=sxy.slice();(source?sourceDevice:device)[n]=2;
      blit('minimum '+axis,xy,sxy,dorig,sorig,device,sourceDevice);
      blit('minimum up2 '+axis,xy,sxy,dorig,sorig,device,sourceDevice,[4,4],[2,2,12,12],[2,2],[0,0,1,1],[0,0,1,1]);
      // All downsampled origins are aligned with literal constant 2x2 blocks.
      const downXY=[4,4],downSrc=[6,6],downD=id.slice(),downS=id.slice();
      (source?downSrc:downXY)[n]=-32768;
      const downOrig=source?downS:downD;downOrig[n]=-3;downOrig[n+2]=32767;
      const downDevice=downXY.slice(),downSource=downSrc.slice();(source?downSource:downDevice)[n]=2;
      blit('minimum down2 '+axis,downXY,downSrc,downD,downS,downDevice,downSource,[2,2],[2,2,12,12],[4,4],[0,2],[0,2]);
    }
    if(!options.probe) {
      blit('all minima',[-32768,-32768],[-32768,-32768],[-3,-3,32767,32767],[-3,-3,32767,32767],[2,2],[2,2]);
      blit('partially clipped MIN X',[-32768,4],[5,6],[-3,0,32767,0],id,[2,4],[5,6],[3,2],[3,3,10,10]);
      blit('partially clipped MIN Y',[4,-32768],[5,6],[0,-3,0,32767],id,[4,2],[5,6],[3,2],[3,3,10,10]);
      blit('source MIN X with destination clip',[1,4],[-32768,6],id,[-3,0,32767,0],[1,4],[2,6]);
      blit('source MIN Y with destination clip',[4,1],[5,-32768],id,[0,-3,0,32767],[4,1],[5,2]);
      blit('untranslated MIN X excluded',[-32768,4],[5,6],id,id,[-32768,4],[5,6]);
      blit('untranslated MIN Y excluded',[4,-32768],[5,6],id,id,[4,-32768],[5,6]);
      blit('clipped destination',[11,11],[5,6],id,id,[11,11],[5,6]);
      blit('excluded destination',[0,0],[5,6],id,id,[0,0],[5,6],[1,1]);
      // MAX+positive extent would have an unrepresentable signed16 edge.
      // Zero width/height admits MAX itself and both queried clip edges.
      for(const axis of ['x','y','sx','sy']) {
        const xy=[4,5],sxy=[6,7],source=axis[0]==='s',n=axis.endsWith('x')?0:1;
        (source?sxy:xy)[n]=32767;const extent=n===0?[0,2]:[3,0];
        blit('valid MAX zero extent '+axis,xy,sxy,id,id,xy,sxy,extent);
      }
      for(const s of surfaces){state(s.dc,id,[2,2,12,12],0);state(s.dc,id,[2,2,12,12],65528);}
      blit('restored ordinary',[4,5],[6,7],id,id,[4,5],[6,7]);
    }
    for(const s of surfaces) {
      assert(call('selectClip',[s.dc,0]));
      assert.equal(call('delete',[s.clip]),1);
      assert.equal(call('select',[s.dc,s.old]),s.bmp);
      assert.equal(call('delete',[s.bmp]),1);assert.equal(call('deleteDC',[s.dc]),1);
    }
    assert.equal(e.guest_span_cursor_bytes(),0);
    const result={result:'PASS',calls,queries,scenarios,pixelChecks,moduleSha256:hash(bytes),fixtureSha256:hash(f.b)};
    console.log(JSON.stringify(result));return result;
  } finally { h.hostCtx.stopAudio?.(); }
}

async function main() {
  const tailCalls=!process.argv.includes('--compat');
  const bytes=process.argv.includes('--source')?compileSrcWasm(undefined,{tailCalls})
    :fs.readFileSync(tailCalls?'build/wine-assembly.wasm':'build/wine-assembly.compat.wasm');
  await run(bytes);
}
if(require.main===module)main().catch(error=>{console.error(error);process.exitCode=1;});
module.exports={image,run};
