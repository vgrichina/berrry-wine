'use strict';

// Public imported NE GDI103 signed logical points, bounded clip geometry.
// Windows 3 SDK: /#ptvisible, /#selectcliprgn, /#getclipbox and volume2 int at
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
    ['combine',47,[0x300,0x302,0x304,0x306],3], ['createDC',52,[0x300],3], ['deleteDC',68,[0x300],3],
    ['select',45,[0x300,0x302],3], ['delete',69,[0x300],3],
    ['dib',489,Array.from({length:10},(_,i)=>0x300+2*i),3],
    ['mapMode',3,[0x300,0x302],3], ['getMapMode',81,[0x300],3],
    ['viewport',480,[0x300,0x302,0x304,0x306,0x308],3],
    ['getViewport',95,[0x300],3], ['getWindow',97,[0x300],3],
    ['getViewportExt',94,[0x300],3], ['getWindowExt',96,[0x300],3],
    ['clip',64,[0x300,0x302,0x304,0x306],3],
    ['selectClip',44,[0x300,0x302],3], ['clipBox',77,[0x300,0x302,0x304],3],
    ['visible',103,[0x300,0x302,0x304],3],
    ['saveDC',30,[0x300],3],
    ['restoreDC',39,[0x300,0x302],3],
    ['window',11,[0x300,0x302,0x304],3],
    ['windowExt',12,[0x300,0x302,0x304],3], ['viewportExt',14,[0x300,0x302,0x304],3],
    ['move',20,[0x300,0x302,0x304],3], ['position',78,[0x300],3],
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
        const packed = ['getViewport','getWindow','getDCOrg','window','move','position','getViewportExt','getWindowExt','windowExt','viewportExt'].includes(name);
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
      if(name==='visible')assert.deepEqual(args.map((_,i)=>read16(data+0x300+2*i)),args.map(v=>v&65535),'PtVisible caller input unchanged');
      assert.equal(read16(stack-args.length*2-4),f.returns[name],name+' exact FAR return IP');
      assert.equal(read16(stack-args.length*2-2),savedSegments[0],name+' exact FAR return CS');
      calls++;
      return e.guest_read32(data + 0x310) >>> 0;
    }
    const ds=e.get_sreg_ds(), signed=v=>(v<<16)>>16;
    assert.equal(e.win16_seg_limit(ds>>>3),65536);
    const dc=call('createDC',[0]);assert(dc,'public real DC');
    [40,16,-16,1|(32<<16),0,0,0,0,0,0].forEach((v,i)=>e.guest_write32(data+0x500+i*4,v));
    for(const off of [0x4fc,0x528,0x53c,0x544])e.guest_write32(data+off,0xa7a7a7a7);
    const bmp=call('dib',[dc,ds,0x500,0,ds,0x540,0,0,0,0]);assert(bmp,'bounded 16x16 real DIB surface');
    for(const off of [0x4fc,0x528,0x53c,0x544])assert.equal(e.guest_read32(data+off)>>>0,0xa7a7a7a7,'DIB pointer perimeter');
    const oldBitmap=call('select',[dc,bmp]);assert(oldBitmap);
    const far=e.guest_read32(data+0x540)>>>0;
    const bits=e.win16_far_to_guest(far>>>16,far&65535);assert(bits);
    for(let i=0;i<256;i++)e.guest_write32(bits+4*i,0xa573512f);
    let queries=0,memberships=0,scenarios=0;
    function packed(name,expected) {
      const x=call(name,[dc]);
      assert.deepEqual([x,e.guest_read32(data+0x314)>>>0],expected.map(v=>v&65535),name+' public state');queries++;
    }
    function state(wx=0,wy=0,vx=0,vy=0) {
      assert.equal(call('getMapMode',[dc]),1);queries++;
      packed('getWindow',[wx,wy]);packed('getViewport',[vx,vy]);
      packed('getWindowExt',[1,1]);packed('getViewportExt',[1,1]);
      packed('position',[13,-9]);
    }
    function box(expected,type=2) {
      for(const off of [0,0x591,65528]) {
        const lo=Math.max(0,off-8),hi=Math.min(65536,off+16);
        for(let i=lo;i<hi;i++)e.guest_write8(data+i,0xa7);
        assert.equal(call('clipBox',[dc,ds,off]),type,'public clip complexity');
        assert.deepEqual([0,2,4,6].map(i=>signed(read16(data+off+i))),expected,'public logical clip bounds');
        for(let i=lo;i<hi;i++)if(i<off||i>=off+8)assert.equal(e.guest_read8(data+i),0xa7,'complete available RECT pointer guard');
        queries++;
      }
    }
    function points(label,list) {
      for(const [x,y,expected] of list) {
        assert(x>=-32768&&x<=32767&&y>=-32768&&y<=32767,'representable input');
        const actual=call('visible',[dc,x,y]);memberships++;
        if(actual!==expected)console.log(JSON.stringify({label,x,y,actual,expected,calls,memberships,moduleSha256:hash(bytes)}));
        assert.equal(actual,expected,'PtVisible '+label+' literal membership '+x+','+y);
      }
    }
    assert(call('mapMode',[dc,1]));call('move',[dc,13,-9]);state();
    const outer=call('saveDC',[dc]);assert(outer);
    const clip=call('clip',[2,2,12,12]);assert(clip);assert.equal(call('selectClip',[dc,clip]),2);
    box([2,2,12,12]);
    const ordinary=[
      ['positive',[0,0,0,0],[2,2,12,12],[[2,2,1],[5,7,1],[11,11,1],[12,7,0],[7,12,0],[1,7,0],[7,1,0],[0,0,0]]],
      ['negative',[-6,-8,0,0],[-4,-6,6,4],[[-4,-6,1],[-1,-1,1],[0,0,1],[5,3,1],[6,0,0],[0,4,0],[-5,0,0],[0,-7,0]]],
      ['zero',[-2,-2,0,0],[0,0,10,10],[[0,0,1],[0,5,1],[5,0,1],[9,9,1],[10,0,0],[0,10,0],[-1,0,0],[0,-1,0]]]
    ];
    function scene(label,orig,bounds,list,complex=false) {
      const saved=call('saveDC',[dc]);assert(saved);
      call('window',[dc,orig[0],orig[1]]);assert.equal(call('viewport',[dc,orig[2],orig[3],0,0]),1);
      state(...orig);box(bounds,complex?3:2);points(label,list);
      state(...orig);box(bounds,complex?3:2);
      assert.equal(call('restoreDC',[dc,saved]),1);state();box([2,2,12,12],complex?3:2);scenarios++;
    }
    for(const row of ordinary)scene(...row);
    console.log('ORDINARY CONTROLS PASS: positive/negative/zero public PtVisible, mapping/clip/state queries');
    const axes=options.axis?[options.axis]:['x','y'];
    for(const axis of axes) {
      if(axis==='x')scene('minimum x',[-3,0,32767,0],[-32768,2,-32758,12],
        [[-32768,5,1],[-32768,2,1],[-32767,11,1],[-32759,5,1],[-32758,5,0],[-32768,1,0],[-32768,12,0]]);
      else scene('minimum y',[0,-3,0,32767],[2,-32768,12,-32758],
        [[5,-32768,1],[2,-32768,1],[11,-32767,1],[5,-32759,1],[5,-32758,0],[1,-32768,0],[12,-32768,0]]);
    }
    if(!options.probe) {
      scene('both minima',[-3,-3,32767,32767],[-32768,-32768,-32758,-32758],
        [[-32768,-32768,1],[-32767,-32767,1],[-32759,-32759,1],[-32758,-32768,0],[-32768,-32758,0]]);
      scene('MAX boundary',[32755,32755,0,0],[32757,32757,32767,32767],
        [[32757,32757,1],[32766,32766,1],[32767,32766,0],[32766,32767,0],[32756,32760,0]]);
      // Reversed unit axes admit MAX at the device-space left/top edge;
      // all logical/device/intermediate coordinates and queried bounds fit int16.
      const maxSave=call('saveDC',[dc]);assert(maxSave);
      const maxClip=call('clip',[0,0,10,10]);assert(maxClip);
      assert.equal(call('selectClip',[dc,maxClip]),2);
      assert(call('mapMode',[dc,8]));call('windowExt',[dc,1,1]);call('viewportExt',[dc,-1,-1]);
      call('window',[dc,0,0]);assert.equal(call('viewport',[dc,32767,32767,0,0]),1);
      function maxState() {
        assert.equal(call('getMapMode',[dc]),8);queries++;
        packed('getWindow',[0,0]);packed('getViewport',[32767,32767]);
        packed('getWindowExt',[1,1]);packed('getViewportExt',[-1,-1]);packed('position',[13,-9]);
        box([32757,32757,32767,32767]);
      }
      maxState();points('MAX included reflected axes',[[32767,32767,1],[32766,32766,1],
        [32758,32758,1],[32757,32766,0],[32766,32757,0],[32756,32766,0]]);maxState();scenarios++;
      assert.equal(call('restoreDC',[dc,maxSave]),1);state();box([2,2,12,12]);
      assert.equal(call('delete',[maxClip]),1);
      scene('identity signed extremes',[0,0,0,0],[2,2,12,12],
        [[-32768,5,0],[5,-32768,0],[32767,5,0],[5,32767,0],[-32768,-32768,0],[32767,32767,0],[5,5,1]]);
      const nested=call('saveDC',[dc]);assert(nested);
      const hole=call('clip',[4,4,8,8]),complex=call('clip',[0,0,1,1]);assert(hole&&complex);
      assert.equal(call('combine',[complex,clip,hole,4]),3,'public region difference creates explicit hole');
      assert.equal(call('selectClip',[dc,complex]),3);box([2,2,12,12],3);
      scene('complex inclusion/exclusion',[0,0,0,0],[2,2,12,12],
        [[2,2,1],[3,5,1],[4,4,0],[5,5,0],[7,7,0],[8,5,1],[5,8,1],[11,11,1],[12,5,0]],true);
      scene('complex minimum x',[-3,0,32767,0],[-32768,2,-32758,12],
        [[-32768,5,1],[-32767,5,1],[-32766,5,0],[-32763,5,0],[-32762,5,1],[-32758,5,0]],true);
      scene('complex minimum y',[0,-3,0,32767],[2,-32768,12,-32758],
        [[5,-32768,1],[5,-32767,1],[5,-32766,0],[5,-32763,0],[5,-32762,1],[5,-32758,0]],true);
      assert.equal(call('restoreDC',[dc,nested]),1);state();box([2,2,12,12]);
      points('SaveDC restores inclusion',[[5,5,1],[4,4,1],[8,8,1],[12,5,0]]);
      assert.equal(call('delete',[complex]),1);assert.equal(call('delete',[hole]),1);
    }
    assert.equal(call('restoreDC',[dc,outer]),1);state();
    for(let i=0;i<256;i++)assert.equal(e.guest_read32(bits+4*i)>>>0,0xa573512f,'visibility queries preserve actual DIB');
    assert.equal(call('delete',[clip]),1);
    assert.equal(call('select',[dc,oldBitmap]),bmp);assert.equal(call('delete',[bmp]),1);
    assert.equal(call('deleteDC',[dc]),1);
    assert.equal(e.guest_span_cursor_bytes(),0);
    const result={result:'PASS',calls,queries,memberships,scenarios,moduleSha256:hash(bytes),fixtureSha256:hash(f.b)};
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
