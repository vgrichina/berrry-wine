'use strict';

// Public NE GDI11..15/17 signed INT origins, extents and offsets.
// Windows 3 SDK: SetWindowOrg/Ext, SetViewportOrg/Ext, OffsetWindow/ViewportOrg at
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
    assert.equal(e.win16_seg_limit(ds >>> 3),65536,'full POINT16 descriptor');
    const dc=call('createDC',[0]);assert(dc);
    const signed=v=>(v<<16)>>16;
    const pair=()=>[signed(e.guest_read32(data+0x310)),signed(e.guest_read32(data+0x314))];
    const state={window:[0,0],windowExt:[1,1],viewport:[0,0],viewportExt:[1,1]};
    let queries=0,mappings=0,changes=0;
    function query(key,expected=state[key],label='') {
      call('get'+key[0].toUpperCase()+key.slice(1),[dc]);
      assert.deepEqual(pair(),expected,label+' queried '+key);queries++;
    }
    function all() {
      for(const key of Object.keys(state))query(key);
    }
    function change(name,args,key,next,label=name) {
      const previous=state[key].slice();
      call(name,[dc,...args]);
      assert.deepEqual(pair(),previous,label+' previous DX:AX');
      query(key,next,label);
      state[key]=next.slice();all();changes++;
    }
    function set(key,value,label) { change(key,value,key,value,label); }
    function offset(key,delta,label) {
      const next=state[key].map((v,i)=>v+delta[i]);
      assert(next.every(v=>v>=-32768&&v<=32767),'offset result representable');
      change(key==='window'?'offsetWindow':'offsetViewport',delta,key,next,label);
    }
    function scale(name,args,key,next) {
      call(name,[dc,...args]);
      // Existing Win16 adapter returns zero here in baseline and candidate.
      // Its previous-SIZE plumbing is outside this non-scale conversion fix.
      assert.deepEqual(pair(),[0,0],name+' existing packed return (not SDK parity)');
      query(key,next,name);state[key]=next.slice();all();changes++;
    }
    function map(name,input,expected,off=0x581) {
      assert([...input,...expected].every(v=>v>=-32768&&v<=32767),'POINTs representable');
      // These cases use exact integer ratios and representable intermediate
      // differences/products. Literal expectations do not use the inverse API.
      const touched=new Set([off,off+1,off+2,off+3]);
      const guards=[off-2,off-1,off+4,off+5].filter(p=>p>=0&&p<65536&&!touched.has(p));
      for(const p of guards)e.guest_write8(data+p,0xa7);
      write16(data+off,input[0]);write16(data+off+2,input[1]);
      assert.equal(call(name,[dc,ds,off,1]),1);
      assert.deepEqual([signed(read16(data+off)),signed(read16(data+off+2))],expected,name+' literal public POINT');
      for(const p of guards)assert.equal(e.guest_read8(data+p),0xa7,'far POINT perimeter');
      mappings++;
    }
    assert.equal(call('mapMode',[dc,1]),1);all();
    // Ordinary controls for EVERY affected caller precede any minimum probe.
    for(const key of ['window','viewport']) {
      set(key,[13,17]);set(key,[-11,-19]);set(key,[0,0]);
      offset(key,[3,-4]);offset(key,[-3,4]);offset(key,[0,0]);
    }
    for(const key of ['windowExt','viewportExt']) {
      for(const request of [[3,5],[-3,-5],[0,0],[0,7],[7,0]])
        change(key,request,key,[1,1],'MM_TEXT ignores '+key);
    }
    assert.equal(call('mapMode',[dc,8]),1);
    assert.equal(call('getMapMode',[dc]),8);
    for(const key of ['windowExt','viewportExt']) {
      set(key,[1,2]);set(key,[-3,5]);set(key,[7,-9]);
      for(const request of [[0,2],[2,0],[0,0]])
        change(key,request,key,state[key],'zero extent preserves '+key);
      set(key,[1,1]);
    }
    map('lpdp',[3,-4],[3,-4]);map('dplp',[3,-4],[3,-4]);
    scale('scaleWindow',[2,1,3,1],'windowExt',[2,3]);
    scale('scaleViewport',[4,1,6,1],'viewportExt',[4,6]);
    map('lpdp',[3,5],[6,10]);map('dplp',[6,10],[3,5]);
    scale('scaleWindow',[-1,1,-1,1],'windowExt',[-2,-3]);
    scale('scaleViewport',[-1,1,-1,1],'viewportExt',[-4,-6]);
    map('lpdp',[3,5],[6,10]);
    set('windowExt',[1,1]);set('viewportExt',[1,1]);
    if(options.target) {
      const key=options.target.replace(/^offsetW/,'w').replace(/^offsetV/,'v');
      const value=options.axis==='y'?[7,-32768]:[-32768,7];
      console.log(JSON.stringify({phase:'ordinary-controls-PASS',target:options.target,axis:options.axis,calls,queries}));
      if(options.target.startsWith('offset'))offset(key,value,options.target+' minimum');
      else set(key,value,options.target+' minimum');
    } else {
      for(const key of ['window','viewport','windowExt','viewportExt']) {
        for(const value of [[-32768,7],[7,-32768],[32767,-7],[-7,32767]]) {
          const before=JSON.parse(JSON.stringify(state)),save=call('saveDC',[dc]);assert(save);
          set(key,value);
          const minimumSave=call('saveDC',[dc]);assert(minimumSave);
          // The next return must retain the actual minimum in packed DX:AX.
          set(key,key.endsWith('Ext')?[1,1]:[0,0]);
          assert.equal(call('restoreDC',[dc,minimumSave]),1);
          state[key]=value.slice();all();
          if(key.endsWith('Ext')) {
            for(const request of [[0,2],[2,0],[0,0]])
              change(key,request,key,value,'zero preserves extreme '+key);
          }
          assert.equal(call('restoreDC',[dc,save]),1);
          Object.assign(state,before);all();
        }
      }
      for(const key of ['window','viewport']) {
        set(key,[0,0]);offset(key,[-32768,7]);offset(key,[1,-7]);
        set(key,[0,0]);offset(key,[7,-32768]);offset(key,[-7,1]);
        set(key,[-1,-1]);offset(key,[32767,32767]);
        set(key,[1,2]);offset(key,[-32768,0]);
        set(key,[1,2]);offset(key,[0,-32768]);
        set(key,[0,0]);
      }
      set('windowExt',[1,1]);set('viewportExt',[1,1]);
      // MIN origins map only representable POINTs and intermediates.
      set('window',[-32768,0]);set('viewport',[0,0]);
      map('lpdp',[-32767,7],[1,7],0);
      map('dplp',[0,7],[-32768,7],0xfffc);
      set('window',[0,-32768]);map('lpdp',[7,-32767],[7,1]);
      map('dplp',[7,0],[7,-32768]);
      set('window',[0,0]);set('viewport',[-32768,0]);
      map('lpdp',[0,7],[-32768,7]);map('dplp',[-32767,7],[1,7]);
      set('viewport',[0,-32768]);map('lpdp',[7,0],[7,-32768]);
      map('dplp',[7,-32767],[7,1]);set('viewport',[0,0]);
      // Matching negative extents give identity; no inverted rectangle oracle.
      set('windowExt',[-32768,7]);set('viewportExt',[-32768,7]);
      map('lpdp',[1,2],[1,2]);map('dplp',[1,2],[1,2]);
      set('windowExt',[7,-32768]);set('viewportExt',[7,-32768]);
      map('lpdp',[2,1],[2,1]);map('dplp',[2,1],[2,1]);
      set('windowExt',[32767,7]);set('viewportExt',[32767,7]);
      map('lpdp',[1,2],[1,2]);map('dplp',[1,2],[1,2]);
      set('windowExt',[7,32767]);set('viewportExt',[7,32767]);
      map('lpdp',[2,1],[2,1]);map('dplp',[2,1],[2,1]);
      set('window',[32767,0]);map('lpdp',[32766,7],[-1,7]);
      map('dplp',[-1,7],[32766,7]);set('window',[0,0]);
      set('viewport',[0,32767]);map('lpdp',[7,-1],[7,32766]);
      map('dplp',[7,32766],[7,-1]);set('viewport',[0,0]);
      set('windowExt',[-2,3]);set('viewportExt',[4,-6]);
      map('lpdp',[3,5],[-6,-10]);map('dplp',[-6,-10],[3,5]);
      set('windowExt',[6,10]);set('viewportExt',[12,20]);
      map('lpdp',[3,5],[6,10]);map('dplp',[6,10],[3,5]);
      // Ordinary four-argument branch controls only; no scale MIN probes.
      scale('scaleWindow',[2,1,3,1],'windowExt',[12,30]);
      scale('scaleViewport',[1,2,1,2],'viewportExt',[6,10]);
      map('lpdp',[4,6],[2,2]);map('dplp',[2,2],[4,6]);
      scale('scaleWindow',[-1,1,-1,1],'windowExt',[-12,-30]);
      scale('scaleViewport',[-1,1,-1,1],'viewportExt',[-6,-10]);
      map('lpdp',[4,6],[2,2]);
      const saved=JSON.parse(JSON.stringify(state)),save=call('saveDC',[dc]);assert(save);
      set('window',[11,-13]);set('viewport',[-17,19]);
      set('windowExt',[2,3]);set('viewportExt',[4,6]);
      const nested=call('saveDC',[dc]);assert(nested);
      offset('window',[-5,7]);offset('viewport',[7,-5]);
      assert.equal(call('restoreDC',[dc,nested]),1);
      Object.assign(state,{window:[11,-13],viewport:[-17,19]});all();
      assert.equal(call('restoreDC',[dc,save]),1);Object.assign(state,saved);all();
      // MM_TEXT again ignores even signed extremes/zeros after anisotropic.
      assert.equal(call('mapMode',[dc,1]),8);
      // Query actual fixed-mode extent defaults instead of inventing them.
      for(const key of ['windowExt','viewportExt']) {
        call('get'+key[0].toUpperCase()+key.slice(1),[dc]);state[key]=pair();
      }
      for(const key of ['windowExt','viewportExt']) {
        for(const value of [[-32768,7],[7,-32768],[32767,0],[0,32767]])
          change(key,value,key,state[key],'fixed extent request ignored');
      }
      for(const key of ['window','viewport']) {
        set(key,[-32768,7]);set(key,[7,-32768]);set(key,[0,0]);
        offset(key,[-32768,7]);set(key,[0,0]);
        offset(key,[7,-32768]);set(key,[0,0]);
      }
      assert.equal(call('getMapMode',[dc]),1);
    }
    assert.equal(call('deleteDC',[dc]),1);
    assert.equal(e.guest_span_cursor_bytes(),0);
    console.log(JSON.stringify({result:'PASS',calls,queries,changes,mappings,moduleSha256:hash(bytes),fixtureSha256:hash(f.b)}));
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

