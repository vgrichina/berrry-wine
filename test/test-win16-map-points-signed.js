'use strict';

// Public NE GDI99 LPtoDP / GDI67 DPtoLP signed POINT widening.
// Windows 3 SDK: LPtoDP, DPtoLP and volume 2 POINT/signed INT contracts:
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
  for (const [name, ordinal, count] of [
    ["createDC",52,1],
    ["deleteDC",68,1],
    ["mapMode",3,2],
    ["getMapMode",81,1],
    ["window",11,3],
    ["windowExt",12,3],
    ["viewport",13,3],
    ["viewportExt",14,3],
    ["offsetWindow",15,3],
    ["offsetViewport",17,3],
    ["scaleWindow",16,5],
    ["scaleViewport",18,5],
    ["getViewportExt",94,1],
    ["getViewport",95,1],
    ["getWindowExt",96,1],
    ["getWindow",97,1],
    ["saveDC",30,1],
    ["restoreDC",39,2],
    ["lpdp",99,4],
    ["dplp",67,4],
  ]) {
    const args=Array.from({length:count},(_,i)=>0x300+2*i),module=3;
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
        const packed = /^(get(Window|Viewport)(Ext)?|window(Ext)?|viewport(Ext)?|offset(Window|Viewport)|scale(Window|Viewport))$/.test(name);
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


    const ds=e.get_sreg_ds();
    assert.equal(e.win16_seg_limit(ds>>>3),65536,'full POINT descriptor');
    const dc=call('createDC',[0]);assert(dc);
    const signed=v=>(v<<16)>>16;
    const state={window:[0,0],viewport:[0,0],windowExt:[1,1],viewportExt:[1,1]};
    let queries=0,mappings=0,pointChecks=0,byteChecks=0;
    function queryAll(mode) {
      assert.equal(call('getMapMode',[dc]),mode);queries++;
      for(const [key,value] of Object.entries(state)) {
        call('get'+key[0].toUpperCase()+key.slice(1),[dc]);
        assert.deepEqual([signed(read16(data+0x310)),signed(read16(data+0x314))],value,'public mapping '+key);queries++;
      }
    }
    function setup(mode,window=[0,0],viewport=[0,0],windowExt=[1,1],viewportExt=[1,1]) {
      call('mapMode',[dc,mode]);
      Object.assign(state,{window,viewport,windowExt,viewportExt});
      for(const [key,value] of Object.entries(state))call(key,[dc,...value]);
      queryAll(mode);
    }
    function map(name,input,expected,off=0x581) {
      assert.equal(input.length,expected.length);
      assert(input.length>0&&input.length<=64,'safely sized array');
      assert(off>=0&&off+input.length*4<=65536,'complete far POINT array');
      assert([...input.flat(),...expected.flat()].every(v=>Number.isInteger(v)&&v>=-32768&&v<=32767));
      const encoded=points=>{const b=Buffer.alloc(points.length*4);points.flat().forEach((v,i)=>b.writeInt16LE(v,2*i));return b;};
      const wanted=encoded(expected),initial=encoded(input);
      const guardOffsets=[];
      for(let d=-8;d<initial.length+8;d++)if((d<0||d>=initial.length)&&off+d>=0&&off+d<65536)guardOffsets.push(off+d);
      for(const p of guardOffsets)e.guest_write8(data+p,0xa7);
      initial.forEach((v,i)=>e.guest_write8(data+off+i,v));
      assert.equal(call(name,[dc,ds,off,input.length]),1,'existing success BOOL');
      const actual=Buffer.from(Array.from({length:initial.length},(_,i)=>e.guest_read8(data+off+i)));
      for(const p of guardOffsets)assert.equal(e.guest_read8(data+p),0xa7,'array perimeter guard');
      assert.deepEqual(actual,wanted,name+' literal output POINT bytes input='+JSON.stringify(input));
      mappings++;pointChecks+=input.length;byteChecks+=initial.length;
    }
    setup(1);
    // Both imported APIs pass ordinary positive/negative/zero controls first.
    for(const name of ['lpdp','dplp']) {
      for(const off of [0,0x581,65532])map(name,[[17,-19]],[[17,-19]],off);
      map(name,[[0,0],[-13,17],[19,-23],[32767,-32767]],[[0,0],[-13,17],[19,-23],[32767,-32767]]);
    }
    setup(1,[3,-5],[-7,11]);
    map('lpdp',[[13,-15],[3,-5],[-17,19]],[[3,1],[-7,11],[-27,35]]);
    map('dplp',[[3,1],[-7,11],[-27,35]],[[13,-15],[3,-5],[-17,19]]);
    setup(8,[0,0],[0,0],[2,3],[4,6]);
    map('lpdp',[[3,-5],[0,0],[-7,9]],[[6,-10],[0,0],[-14,18]]);
    map('dplp',[[6,-10],[0,0],[-14,18]],[[3,-5],[0,0],[-7,9]]);
    setup(1);
    if(options.target) {
      console.log(JSON.stringify({phase:'ordinary-controls-PASS',target:options.target,axis:options.axis,calls,queries,mappings}));
      const p=options.axis==='y'?[7,-32768]:[-32768,7];
      map(options.target,[p],[p]);
    } else {
      const mixed=[[17,-19],[-32768,7],[0,0],[7,-32768],[32767,-32768],[-32768,32767],[-23,29],[-32768,-32768]];
      for(const name of ['lpdp','dplp']) {
        for(const off of [0,0x581,65532]) {
          map(name,[[-32768,7]],[[-32768,7]],off);
          map(name,[[7,-32768]],[[7,-32768]],off);
          map(name,[[32767,-32768]],[[32767,-32768]],off);
        }
        for(const off of [0,0x581,65536-mixed.length*4])map(name,mixed,mixed,off);
      }
      // Translation has representable differences, results and intermediates.
      setup(1,[-1,-1]);
      map('lpdp',[[-32768,7],[7,-32768],[0,0],[-17,19]],[[-32767,8],[8,-32767],[1,1],[-16,20]]);
      setup(1,[1,1]);
      map('dplp',[[-32768,7],[7,-32768],[0,0],[-17,19]],[[-32767,8],[8,-32767],[1,1],[-16,20]]);
      // Exact-ratio anisotropy. MIN stays representable; no overflow oracle.
      setup(8,[0,0],[0,0],[2,3],[1,1]);
      map('lpdp',[[-32768,-32766],[0,0],[32766,32766],[-18,21]],[[-16384,-10922],[0,0],[16383,10922],[-9,7]]);
      setup(8,[0,0],[0,0],[1,1],[2,3]);
      map('dplp',[[-32768,-32766],[0,0],[32766,32766],[-18,21]],[[-16384,-10922],[0,0],[16383,10922],[-9,7]]);
      setup(8,[0,0],[0,0],[3,2],[1,1]);
      map('lpdp',[[-32766,-32768],[0,0],[32766,32766],[21,-18]],[[-10922,-16384],[0,0],[10922,16383],[7,-9]]);
      setup(8,[0,0],[0,0],[1,1],[3,2]);
      map('dplp',[[-32766,-32768],[0,0],[32766,32766],[21,-18]],[[-10922,-16384],[0,0],[10922,16383],[7,-9]]);
      // SaveDC restores both queried mapping state and public output bytes.
      setup(1);
      const outer=call('saveDC',[dc]);assert(outer);
      setup(1,[-1,-1]);
      const inner=call('saveDC',[dc]);assert(inner);
      setup(8,[0,0],[0,0],[2,3],[1,1]);
      map('lpdp',[[-32768,-32766]],[[-16384,-10922]]);
      assert.equal(call('restoreDC',[dc,inner]),1);
      Object.assign(state,{window:[-1,-1],viewport:[0,0],windowExt:[1,1],viewportExt:[1,1]});queryAll(1);
      map('lpdp',[[-32768,7]],[[-32767,8]]);
      assert.equal(call('restoreDC',[dc,outer]),1);
      Object.assign(state,{window:[0,0],viewport:[0,0],windowExt:[1,1],viewportExt:[1,1]});queryAll(1);
      map('lpdp',mixed,mixed);map('dplp',mixed,mixed);
    }
    assert.equal(call('deleteDC',[dc]),1);
    assert.equal(e.guest_span_cursor_bytes(),0);
    const result={result:'PASS',calls,queries,mappings,pointChecks,byteChecks,moduleSha256:hash(bytes),fixtureSha256:hash(f.b)};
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
module.exports={run,image};
