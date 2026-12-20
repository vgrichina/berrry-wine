'use strict';

// Public NE USER84 rendering with an authored 32px icon, bounded 48px DIB.
// Windows 3.0 SDK DrawIcon: signed logical int X/Y, MM_TEXT, DC mapping.
// https://www.pcjs.org/documents/books/mspl13/win/w3sdkr1/#drawicon
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { createHash } = require('node:crypto');
const { bootRenderHarness } = require('./render-helper');
const { modalImage } = require('./helpers/ne-modal-destroy-image');
const { compileSrcWasm } = require('./compile-src');
const { checkLoadPeEntry } = require('../lib/process-boot');
const hash = b => createHash('sha256').update(b).digest('hex');

function image() {
  const b = Buffer.alloc(0x3200), code = [], relocs = [], entries = {};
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
    ['loadIcon',174,[0x300,0x302,0x304],1],
    ['createIcon',407,Array.from({length:9},(_,i)=>0x300+2*i),1],
    ['destroyIcon',457,[0x300],1], ['draw',84,[0x300,0x302,0x304,0x306],1],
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
  // Two real NE resources: RT_GROUP_ICON 1 -> RT_ICON 2. All opaque,
  // constant BGR 0x224466; zero AND mask. No external asset or oracle.
  b.writeUInt16LE(0xd0,0x80+0x24);
  let t=0x150; b.writeUInt16LE(4,t);t+=2;
  for(const [type,offset,length,id] of [[14,0x1e00,32,1],[3,0x2000,4272,2]]) {
    b.writeUInt16LE(0x8000|type,t);b.writeUInt16LE(1,t+2);t+=8;
    [offset/16,length/16,0,0x8000|id,0,0].forEach((v,i)=>b.writeUInt16LE(v,t+2*i));t+=12;
  }
  b.writeUInt16LE(0,t);
  b.writeUInt16LE(1,0x1e02);b.writeUInt16LE(1,0x1e04);
  b[0x1e06]=32;b[0x1e07]=32;b.writeUInt16LE(1,0x1e0a);
  b.writeUInt16LE(32,0x1e0c);b.writeUInt32LE(4264,0x1e0e);b.writeUInt16LE(2,0x1e12);
  [40,32,64,1|(32<<16),0,0,0,0,0,0].forEach((v,i)=>b.writeUInt32LE(v>>>0,0x2000+4*i));
  for(let i=0;i<1024;i++)b.writeUInt32LE(0x224466,0x2028+4*i);
  return { b, entries, relocs };
}

async function run(bytes) {
  const diagnostics = [];
  const h = await bootRenderHarness({ fonts: 'none', width: 48, height: 48,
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
        const packed = ['getViewport','getWindow','getDCOrg'].includes(name);
        const expected = packed && reg === 'edx' ? read16(data + 0x314) : value >>> 0;
        assert.equal(e['get_' + reg]() >>> 0, expected, name + ' preserves ' + reg);
      }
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
    const dc=call('createDC',[0]);assert(dc);
    [40,48,-48,1|(32<<16),0,0,0,0,0,0].forEach((v,i)=>w(0x500+i*4,v));
    const bmp=call('dib',[dc,ds,0x500,0,ds,0x540,0,0,0,0]);assert(bmp,'48x48 DIB allocated');
    const far=e.guest_read32(data+0x540)>>>0;
    const bits=e.win16_far_to_guest(far>>>16,far&65535);assert(bits);
    const old=call('select',[dc,bmp]);assert(old);
    assert(call('mapMode',[dc,1]));assert.equal(call('getMapMode',[dc]),1);
    function packed(name,expected) {
      const x=call(name,[dc]);
      assert.deepEqual([x,e.guest_read32(data+0x314)>>>0],expected.map(v=>v&65535),name+' queried actual origin');
    }
    packed('getWindow',[0,0]);packed('getViewport',[0,0]);packed('getDCOrg',[0,0]);
    const icon=call('loadIcon',[0,0,1]);assert(icon,'authored NE icon loaded');
    const bg=0x73512f,fg=0x224466;
    const fill=()=>{for(let i=0;i<48*48;i++)e.guest_write32(bits+i*4,bg);};
    const pixels=()=>Array.from({length:48*48},(_,i)=>e.guest_read32(bits+i*4)&0xffffff);
    let renders=0,pixelChecks=0,explicitClip=false;
    function draw(label,x,y,vx,vy,x0,y0,handle=icon,visible=true) {
      const save=call('saveDC',[dc]);assert(save);
      assert.equal(call('viewport',[dc,vx,vy,0,0]),1);
      packed('getViewport',[vx,vy]);packed('getWindow',[0,0]);
      fill();assert.equal(call('draw',[dc,x,y,handle]),1,'existing Win16 return policy');
      const actual=pixels();let changed=0;
      for(let py=0;py<48;py++)for(let px=0;px<48;px++) {
        const inside=visible&&px>=x0&&px<x0+32&&py>=y0&&py<y0+32&&
          (!explicitClip||(px>=5&&px<25&&py>=4&&py<26));
        assert.equal(actual[py*48+px],inside?fg:bg,label+' literal pixel '+px+','+py);
        if(inside)changed++;pixelChecks++;
      }
      assert.equal(call('restoreDC',[dc,save]),1);packed('getViewport',[0,0]);
      renders++;return changed;
    }
    assert.equal(draw('ordinary',3,2,0,0,3,2),1024);
    assert.equal(draw('ordinary negative',-3,-2,0,0,-3,-2),870);
    console.log('POSITIVE CONTROL: public NE loaded icon actual pixels and ordinary negative clip PASS');
    if(!process.argv.includes('--ordinary-only')) {
      const cases=process.argv.includes('--min-y-first')?
        [['minimum Y',2,-32768,0,32767,2,-1],['minimum X',-32768,2,32767,0,-1,2]]:
        [['minimum X',-32768,2,32767,0,-1,2],['minimum Y',2,-32768,0,32767,2,-1]];
      for(const row of cases)assert.equal(draw(...row),992);
      draw('maximum X clipped',32767,2,0,0,32767,2);
      draw('maximum Y clipped',2,32767,0,0,2,32767);
      assert.equal(draw('zero',0,0,0,0,0,0),1024);
      // A fully clipped MIN stays representable; no logical or device wrap.
      draw('minimum clipped',-32768,2,0,0,-32768,2);
    }
    const clip=call('clip',[5,4,25,26]);assert(clip);
    assert.equal(call('selectClip',[dc,clip]),2);
    assert.equal(call('clipBox',[dc,ds,0x580]),2);
    assert.deepEqual([0,2,4,6].map(i=>(read16(data+0x580+i)<<16)>>16),[5,4,25,26]);
    explicitClip=true;assert.equal(draw('explicit clip bounds',3,2,0,0,3,2),440);
    // Preserve the backend's existing NULL-clip return policy.
    explicitClip=false;assert.equal(call('selectClip',[dc,0]),1);
    assert.equal(call('delete',[clip]),1);
    assert.equal(call('destroyIcon',[icon]),1);
    assert.equal(draw('shared resource survives DestroyIcon',3,2,0,0,3,2),1024);
    // Public Win16 CreateIcon currently interns a shared bitmap wrapper.
    // Its DestroyIcon retention is existing policy, not private-retirement proof.
    // All-zero AND mask
    // and identical opaque XOR pixels avoid relying on unimplemented masking.
    for(let i=0;i<1024;i++)w(0x1000+i*4,fg);
    const builtIcon=call('createIcon',[0,32,32,1,32,ds,0x800,ds,0x1000]);assert(builtIcon);
    assert.equal(draw('built icon',3,2,0,0,3,2,builtIcon),1024);
    if(!process.argv.includes('--ordinary-only')) {
      assert.equal(draw('built minimum X',-32768,2,32767,0,-1,2,builtIcon),992);
      assert.equal(draw('built minimum Y',2,-32768,0,32767,2,-1,builtIcon),992);
    }
    assert.equal(call('destroyIcon',[builtIcon]),1);
    assert.equal(draw('existing CreateIcon retention',3,2,0,0,3,2,builtIcon),1024);
    for(const bad of [0,0xffff])draw('invalid icon',3,2,0,0,3,2,bad,false);
    assert.equal(call('select',[dc,old]),bmp);assert.equal(call('delete',[bmp]),1);
    assert.equal(call('deleteDC',[dc]),1);
    assert.equal(e.guest_span_cursor_bytes(),0);
    console.log(JSON.stringify({result:'PASS',calls,renders,pixelChecks,moduleSha256:hash(bytes),fixtureSha256:hash(f.b)}));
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
