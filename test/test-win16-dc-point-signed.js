'use strict';

// Public NE GDI20/19/83 signed logical INT coordinates; bounded 16px DIB.
// Windows 3 SDK: /#moveto /#lineto /#getpixel at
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
  const b = Buffer.alloc(0x1c00), code = [], relocs = [], entries = {};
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
    ['clip',64,[0x300,0x302,0x304,0x306],3],
    ['selectClip',44,[0x300,0x302],3], ['clipBox',77,[0x300,0x302,0x304],3],
    ['getDCOrg',79,[0x300],3], ['saveDC',30,[0x300],3],
    ['restoreDC',39,[0x300,0x302],3],
    ['window',11,[0x300,0x302,0x304],3],
    ['move',20,[0x300,0x302,0x304],3], ['line',19,[0x300,0x302,0x304],3],
    ['pixel',83,[0x300,0x302,0x304],3], ['packed',78,[0x300],3],
    ['position',470,[0x300,0x302,0x304],3],
    ['moveEx',483,[0x300,0x302,0x304,0x306,0x308],3],
  ]) {
    entries[name] = code.length;
    args.forEach(pushMem);
    // Real guest instructions give FS/GS valid nonzero selector canaries.
    emit(0x8c, 0xd8, 0x8e, 0xe0, 0x8c, 0xc0, 0x8e, 0xe8);
    emit(0x8c, 0x26); word(0x320); emit(0x8c, 0x2e); word(0x322); // FS/GS
    api(ordinal, module);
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
  return { b, entries, relocs };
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
        const packed = ['getViewport','getWindow','getDCOrg','window','move','line','pixel','packed'].includes(name);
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
      calls++;
      return e.guest_read32(data + 0x310) >>> 0;
    }
    const ds=e.get_sreg_ds(), w=(off,v)=>e.guest_write32(data+off,v);
    assert.equal(e.win16_seg_limit(ds >>> 3),65536,'full POINT16 far-offset range');
    const dc=call('createDC',[0]);assert(dc);
    [40,16,-16,1|(32<<16),0,0,0,0,0,0].forEach((v,i)=>w(0x500+i*4,v));
    const bmp=call('dib',[dc,ds,0x500,0,ds,0x540,0,0,0,0]);assert(bmp,'16x16 DIB allocated');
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
    const pair = () => [signed(e.guest_read32(data+0x310)),signed(e.guest_read32(data+0x314))];
    let queries=0,pixelChecks=0,lines=0;
    function position(expected, off=0x581) {
      for(let i=-2;i<6;i++)e.guest_write8(data+off+i,0xa7);
      assert.equal(call('position',[dc,ds,off]),1);
      assert.deepEqual([signed(read16(data+off)),signed(read16(data+off+2))],expected,'public GetCurrentPositionEx literal POINT');
      for(const i of [-2,-1,4,5])assert.equal(e.guest_read8(data+off+i),0xa7,'far output guard');
      call('packed',[dc]);assert.deepEqual(pair(),expected,'public packed GetCurrentPosition');queries++;
    }
    function move(x,y,previous) {
      call('move',[dc,x,y]);assert.deepEqual(pair(),previous,'MoveTo previous packed DX:AX');
      position([x,y]);
    }
    const bg=0x73512f;
    const fill=()=>{for(let i=0;i<256;i++)e.guest_write32(bits+i*4,bg);};
    function mapping(wx,wy,vx,vy) {
      call('window',[dc,wx,wy]);
      assert.equal(call('viewport',[dc,vx,vy,0,0]),1);
      assert.equal(call('getMapMode',[dc]),1);
      packed('getWindow',[wx,wy]);packed('getViewport',[vx,vy]);packed('getDCOrg',[0,0]);
    }
    function clipBox(expected) {
      assert.equal(call('clipBox',[dc,ds,0x590]),2);
      assert.deepEqual([0,2,4,6].map(i=>signed(read16(data+0x590+i))),expected,'public logical clip box');
    }
    function line(label,from,to,orig,expectedPixels,logicalClip) {
      const save=call('saveDC',[dc]);assert(save);
      mapping(...orig);
      if(logicalClip)clipBox(logicalClip);
      assert.equal(call('moveEx',[dc,...from,0,0]),1);position(from);
      fill();assert.equal(call('line',[dc,...to]),1,label+' BOOL');
      position(to);
      const expected=new Set(expectedPixels.map(p=>p.join(',')));
      for(let y=0;y<16;y++)for(let x=0;x<16;x++){
        assert.equal(e.guest_read32(bits+4*(y*16+x))&0xffffff,expected.has(x+','+y)?0:bg,label+' actual DIB pixel '+x+','+y);pixelChecks++;
      }
      assert.equal(call('restoreDC',[dc,save]),1);lines++;
    }
    function pixel(label,x,y,orig,px,py,clipExpected) {
      const save=call('saveDC',[dc]);assert(save);mapping(...orig);clipBox(clipExpected);
      fill();e.guest_write32(bits+4*(py*16+px),0x224466);
      call('pixel',[dc,x,y]);
      assert.deepEqual(pair().map(v=>v&65535),[0x4422,0x66],label+' actual COLORREF DX:AX');
      assert.equal(e.guest_read32(bits+4*(py*16+px)),0x224466,'GetPixel leaves DIB unchanged');
      assert.equal(call('restoreDC',[dc,save]),1);
    }
    position([0,0]);move(3,5,[0,0]);move(-3,-5,[3,5]);move(0,0,[-3,-5]);
    line('ordinary',[2,3],[6,3],[0,0,0,0],[[2,3],[3,3],[4,3],[5,3]],[0,0,16,16]);
    line('ordinary negative',[-3,2],[2,2],[0,0,0,0],[[0,2],[1,2]]);
    pixel('ordinary',3,5,[0,0,0,0],3,5,[0,0,16,16]);
    pixel('negative logical',-3,-5,[-4,-6,0,0],1,1,[-4,-6,12,10]);
    console.log('POSITIVE CONTROL: public NE MoveTo packed/state, short LineTo actual DIB and mapped GetPixel PASS');
    const probe=options.probe||process.argv.find(x=>x.startsWith('--probe='))?.split('=')[1];
    const axes=(options.yFirst||process.argv.includes('--min-y-first'))?['y','x']:['x','y'];
    for(const axis of axes) {
      const isX=axis==='x';
      if(!probe||probe==='move') {
        assert.equal(call('moveEx',[dc,19,17,0,0]),1);
        move(isX?-32768:19,isX?17:-32768,[19,17]);
        move(7,9,isX?[-32768,17]:[19,-32768]);
      }
      if(!probe||probe==='line') line('minimum '+axis,
        isX?[-32764,2]:[2,-32764],isX?[-32768,2]:[2,-32768],
        isX?[-1,0,32767,0]:[0,-1,0,32767],
        isX?[[4,2],[3,2],[2,2],[1,2]]:[[2,4],[2,3],[2,2],[2,1]],
        isX?[-32768,0,-32752,16]:[0,-32768,16,-32752]);
      if(!probe||probe==='pixel') pixel('minimum '+axis,isX?-32768:2,isX?2:-32768,
        isX?[-1,0,32767,0]:[0,-1,0,32767],isX?0:2,isX?2:0,
        isX?[-32768,0,-32752,16]:[0,-32768,16,-32752]);
    }
    if(!probe) {
      assert.equal(call('moveEx',[dc,0,0,0,0]),1);
      for(const [x,y,px,py] of [[32767,17,0,0],[19,32767,32767,17],[-1,0,19,32767],[0,-1,-1,0],[0,0,0,-1]])move(x,y,[px,py]);
      line('maximum X',[32763,2],[32767,2],[32760,0,0,0],[[3,2],[4,2],[5,2],[6,2]]);
      line('maximum Y',[2,32763],[2,32767],[0,32760,0,0],[[2,3],[2,4],[2,5],[2,6]]);
      line('zero endpoint',[4,2],[0,2],[0,0,0,0],[[4,2],[3,2],[2,2],[1,2]]);
      line('negative endpoint',[2,-3],[-2,-3],[-4,-4,0,0],[[6,1],[5,1],[4,1],[3,1]]);
      pixel('zero',0,0,[0,0,0,0],0,0,[0,0,16,16]);
      for(const [x,y] of [[32767,2],[2,32767],[-32768,2],[2,-32768]]) {
        clipBox([0,0,16,16]);call('pixel',[dc,x,y]);
        assert.deepEqual(pair().map(v=>v&65535),[65535,65535],'outside surface returns -1');
      }
      const clip=call('clip',[1,1,12,12]);assert(clip);assert.equal(call('selectClip',[dc,clip]),2);
      clipBox([1,1,12,12]);fill();call('pixel',[dc,0,0]);assert.deepEqual(pair().map(v=>v&65535),[65535,65535],'outside explicit clip returns -1');
      pixel('inside explicit clip',3,5,[0,0,0,0],3,5,[1,1,12,12]);
      line('explicit clip',[0,4],[15,4],[0,0,0,0],Array.from({length:11},(_,i)=>[i+1,4]));
      line('minimum X explicit clip',[-32753,4],[-32768,4],[-1,0,32767,0],Array.from({length:11},(_,i)=>[i+1,4]),[-32767,1,-32756,12]);
      line('minimum Y explicit clip',[4,-32753],[4,-32768],[0,-1,0,32767],Array.from({length:11},(_,i)=>[4,i+1]),[1,-32767,12,-32756]);
      assert.equal(call('selectClip',[dc,0]),1);assert.equal(call('delete',[clip]),1);
      // Last complete POINT16 in the real 64KiB data descriptor.
      position([0,0],0xfffc);
      position([0,0],0);
    }
    assert.equal(call('select',[dc,old]),bmp);assert.equal(call('delete',[bmp]),1);
    assert.equal(call('deleteDC',[dc]),1);
    assert.equal(e.guest_span_cursor_bytes(),0);
    console.log(JSON.stringify({result:'PASS',calls,queries,lines,pixelChecks,moduleSha256:hash(bytes),fixtureSha256:hash(f.b)}));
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
