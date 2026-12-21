'use strict';

// Public NE GDI63 signed POINT arrays and region bounds/membership.
// Windows 3 SDK: CreatePolygonRgn/GetRgnBox/PtInRegion and POINT/int at
// https://www.pcjs.org/documents/books/mspl13/win/w3sdkr1/
// POINT and signed16 int: https://www.pcjs.org/documents/books/mspl13/win/w3sdkr2/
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
    ['polygon',63,[0x300,0x302,0x304,0x306],3],
    ['query',134,[0x300,0x302,0x304],3],
    ['point',161,[0x300,0x302,0x304],3],
    ['rect',64,[0x300,0x302,0x304,0x306],3],
    ['delete',69,[0x300],3],
    ['alloc',15,[0x300,0x302,0x304],2], ['free',17,[0x300],2],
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
    emit(0x66, 0x89, 0x16); word(0x314); // full preserved EDX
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
        const expected = value >>> 0;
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
    const ds = e.get_sreg_ds();
    assert.equal(e.win16_seg_limit(ds >>> 3), 65536);
    const readBytes = (p, n) => Buffer.from(Array.from({ length:n }, (_, i) => e.guest_read8(p+i)));
    const signed = n => (n << 16) >> 16;
    let queries = 0, memberships = 0, shapes = 0;
    function query(r, off = 0x501) {
      const p = e.win16_far_to_guest(ds, off);
      const lo = Math.max(0, off-8), hi = Math.min(65536, off+16);
      for (let i=lo; i<hi; i++) e.guest_write8(data+i, 0xa7);
      const before = readBytes(data+lo, hi-lo);
      const type = call('query', [r, ds, off]);
      const actual = readBytes(data+lo, hi-lo);
      for (let i=lo; i<hi; i++) if (i<off || i>=off+8)
        assert.equal(actual[i-lo], before[i-lo], 'public RECT perimeter');
      queries++;
      return { type, box:[0,2,4,6].map(i=>signed(read16(p+i))) };
    }
    function point(r, x, y) {
      memberships++;
      return call('point', [r,x,y]) !== 0;
    }
    function polygon(label, points, expectedBox, samples, mode, off=0x681, sel=ds, size=65536, type=2) {
      const p = e.win16_far_to_guest(sel, off), len=points.length*4;
      assert(off>=0 && off+len<=size, 'complete valid far POINT array');
      const lo=Math.max(0,off-8), hi=Math.min(size,off+len+8);
      const base=p-off;
      for(let i=lo;i<hi;i++)e.guest_write8(base+i,0xa9);
      points.forEach(([x,y],i)=>{write16(p+4*i,x);write16(p+4*i+2,y);});
      const before=readBytes(base+lo,hi-lo);
      // Observe adjacent guest bytes without writing beyond the descriptor,
      // including when the valid array starts at zero or ends at its limit.
      const adjacentBefore=readBytes(p-8,8), adjacentAfter=readBytes(p+len,8);
      const r=call('polygon',[sel,off,points.length,mode]);
      assert.deepEqual(readBytes(base+lo,hi-lo),before,label+' immutable POINT input and perimeters');
      assert.deepEqual(readBytes(p-8,8),adjacentBefore,label+' preceding adjacent bytes');
      assert.deepEqual(readBytes(p+len,8),adjacentAfter,label+' following adjacent bytes');
      const got=query(r);
      const actualSamples=samples.map(([x,y])=>point(r,x,y));
      assert.deepEqual(readBytes(base+lo,hi-lo),before,label+' consumers preserve POINT input');
      // Capture the public consumer observations even when creation failed.
      const evidence={label,mode,calls,queries,memberships,r,...got,actualSamples,expectedBox,
        expectedSamples:samples.map(s=>s[2]),moduleSha256:hash(bytes)};
      if(!r || got.type!==type || JSON.stringify(got.box)!==JSON.stringify(expectedBox) ||
          JSON.stringify(actualSamples)!==JSON.stringify(samples.map(s=>s[2])))
        console.log('PUBLIC_REGION_FAILURE '+JSON.stringify(evidence));
      assert(r>0 && r<=65535,label+' mapped nonzero HRGN after ordinary controls');
      assert.equal(got.type,type,label+' public region complexity');
      assert.deepEqual(got.box,expectedBox,label+' literal small signed bounds');
      assert.deepEqual(actualSamples,samples.map(s=>s[2]),label+' literal interior/exterior membership');
      assert.equal(call('delete',[r]),1,label+' public delete');
      assert.equal(point(r,samples[0][0],samples[0][1]),false,'deleted region has no membership');
      assert.equal(query(r).type,0,'deleted region invalid for bounds');
      assert.equal(call('delete',[r]),0,'double delete rejected');
      assert.deepEqual(readBytes(base+lo,hi-lo),before,label+' lifetime calls preserve input');
      assert.deepEqual(readBytes(p-8,8),adjacentBefore,label+' lifetime preceding bytes');
      assert.deepEqual(readBytes(p+len,8),adjacentAfter,label+' lifetime following bytes');
      shapes++;
    }
    function rect(label,box,mode,off=0x681,sel=ds,size=65536,closed=false,reverse=false) {
      const [l,t,r,b]=box;
      let points=[[l,t],[r,t],[r,b],[l,b]];
      if(reverse)points.reverse();
      if(closed)points.push(points[0]);
      const samples=[[l+1,t+1,true],[r-1,b-1,true],[r,t+1,false],[l+1,b,false]];
      // Outside samples use representable coordinates only.
      if(l>-32768)samples.push([l-1,t+1,false]);
      if(t>-32768)samples.push([l+1,t-1,false]);
      polygon(label,points,box,samples,mode,off,sel,size);
    }
    // Independent public CreateRectRgn controls verify both consumer APIs.
    for (const box of [[2,3,7,8],[-9,-8,-4,-3],[0,0,5,5]]) {
      const r=call('rect',box);assert(r);
      assert.deepEqual(query(r),{type:2,box});
      assert.equal(point(r,box[0]+1,box[1]+1),true);
      assert.equal(point(r,box[2],box[1]+1),false);
      assert.equal(call('delete',[r]),1);
    }
    for(const mode of [1,2]) {
      rect('positive control',[2,3,7,8],mode);
      rect('negative control',[-9,-8,-4,-3],mode);
      rect('zero control',[0,0,5,5],mode);
    }
    console.log(JSON.stringify({ordinaryControls:'PASS',calls,queries,memberships,shapes,moduleSha256:hash(bytes)}));
    const extremes={xMin:[-32768,2,-32763,7],yMin:[2,-32768,7,-32763],
      bothMin:[-32768,-32768,-32763,-32763],xMax:[32762,2,32767,7],
      yMax:[2,32762,7,32767],bothMax:[32762,32762,32767,32767]};
    for(const mode of options.mode ? [options.mode] : [1,2]) {
      for(const [label,box] of Object.entries(extremes))
        if(!options.only || options.only===label)rect(label,box,mode);
      if(options.only)continue;
      rect('mixed zero',[-2,-2,3,3],mode);
      for(const off of [0,0x681,65520])rect('far4@'+off,[-32768,2,-32763,7],mode,off);
      for(const off of [0,0x681,65516])rect('far5@'+off,[2,-32768,7,-32763],mode,off,ds,65536,true,true);
      const block=call('alloc',[0,0,64]);assert(block && block!==ds);
      for(const off of [0,1,48])rect('smallGlobal@'+off,[-32768,-32768,-32763,-32763],mode,off,block,64);
      assert.equal(call('free',[block]),0,'public GlobalFree');
      // Small concave L: literal samples avoid the nonrectangular diagonal edges.
      polygon('concaveL',[[2,2],[8,2],[8,4],[4,4],[4,8],[2,8]], [2,2,8,8],
        [[3,3,true],[6,3,true],[3,6,true],[6,6,false],[9,3,false]],mode,0x681,ds,65536,3);
      const live=call('rect',[-7,-6,-2,-1]);assert(live);
      assert.equal(query(0).type,0,'NULL region public error');
      assert.equal(point(0,3,3),false);
      assert.deepEqual(query(live),{type:2,box:[-7,-6,-2,-1]},'invalid queries preserve live region');
      assert.equal(call('delete',[live]),1);
      const r=call('rect',[-7,-6,-2,-1]);assert(r);
      assert.deepEqual(query(r,0),{type:2,box:[-7,-6,-2,-1]});
      assert.deepEqual(query(r,0x503),{type:2,box:[-7,-6,-2,-1]});
      assert.deepEqual(query(r,65528),{type:2,box:[-7,-6,-2,-1]},'last complete RECT');
      assert.equal(call('delete',[r]),1);
    }
    console.log(JSON.stringify({result:'PASS',calls,queries,memberships,shapes,moduleSha256:hash(bytes),fixtureSha256:hash(f.b)}));
  } finally { h.hostCtx.stopAudio?.(); }
}

async function main() {
  const tailCalls=!process.argv.includes('--compat');
  const bytes=process.argv.includes('--source') ? compileSrcWasm(undefined,{tailCalls}) :
    fs.readFileSync(tailCalls?'build/wine-assembly.wasm':'build/wine-assembly.compat.wasm');
  await run(bytes);
}
if(require.main===module)main().catch(e=>{console.error(e);process.exitCode=1;});
module.exports={image,run};
