'use strict';

// Public NE USER78 InflateRect signed INT controls; guest API correctness only.
// SDK3 InflateRect is void. Minimum deflation remains unresolved: see task10592 note.
// https://www.pcjs.org/documents/books/mspl13/win/w3sdkr1/#inflaterect
// https://www.pcjs.org/documents/books/mspl13/win/w3sdkr2/
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { createHash } = require('node:crypto');
const { bootRenderHarness } = require('./render-helper');
const { modalImage } = require('./helpers/ne-modal-destroy-image');
const { compileSrcWasm } = require('./compile-src');
const { checkLoadPeEntry } = require('../lib/process-boot');
const hash = b => createHash('sha256').update(b).digest('hex');

function image() {
  const b = Buffer.from(modalImage().b), code = [], relocs = [], entries = {};
  b.fill(0, 0x200);
  // USER/KERNEL retain the common fixture's import module indices.
  const emit = (...v) => code.push(...v);
  const word = v => emit(v & 255, (v >>> 8) & 255);
  const pushMem = off => { emit(0xff, 0x36); word(off); };
  const api = (ordinal, module = 1) => {
    emit(0x9a); relocs.push({ at: code.length, ordinal, module });
    word(0xffff); word(0);
  };
  // Each entry is ordinary guest code with its own relocated public far CALL.
  // Host chooses an entry and supplies argument data, never modifies code.
  for (const [name, ordinal, args, module] of [
    ['inflateRect',78,[0x300,0x302,0x304,0x306],1],
    ['isEmpty',75,[0x300,0x302],1],
    ['equalRect',244,[0x300,0x302,0x304,0x306],1],
    ['windowRect',32,[0x300,0x302,0x304],1],
    ['createWindow',41,Array.from({length:15},(_,i)=>0x300+i*2),1],
    ['destroyWindow',53,[0x300],1],
    ['globalAlloc',15,[0x300,0x302,0x304],2],
    ['globalFree',17,[0x300],2],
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
    emit(0x66, 0x89, 0x16); word(0x314); // full EDX canary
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

async function run(bytes) {
  console.log(JSON.stringify({phase:'public NE',moduleSha256:hash(bytes)}));
  const diagnostics = [];
  const h = await bootRenderHarness({ fonts: 'none', width: 32, height: 32,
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
    const live = new Set();
    function call(name, args) {
      const windowLifecycle = name === 'createWindow' || name === 'destroyWindow';
      args.forEach((v, i) => write16(data + 0x300 + i * 2, v));
      write16(data + 0x31e, 0);
      e.set_esp(stack); e.set_eax(0xfacea55a);
      for (const [reg, value] of Object.entries(guards)) e['set_' + reg](value);
      // Query calls may touch only args + far return. This leaves an
      // immediate two-byte guard on each side, plus a larger lower sentinel.
      for (let i = -48; i < 16; i++) e.guest_write8(stack + i, 0xa5);
      // USER lifecycle calls may reuse consumed argument space.
      // Guard their lower callback perimeter and the complete caller suffix.
      if (windowLifecycle)
        for (let i = -512; i < -480; i++) e.guest_write8(stack + i, 0xa5);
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
        // Creation/destruction clears DX; native geometry/query calls preserve it.
        const expected = (name === 'createWindow' || name === 'destroyWindow') && reg === 'edx' ? 0 : value >>> 0;
        assert.equal(e['get_' + reg]() >>> 0, expected, name + ' preserves ' + reg);
      }
      assert.deepEqual(segments.map(n => e['get_sreg_' + n]()), savedSegments, name + ' preserves selectors');
      assert.equal(read16(data + 0x320), savedSegments[1], name + ' nonzero FS canary');
      assert.equal(read16(data + 0x322), savedSegments[2], name + ' nonzero GS canary');
      assert.notEqual(read16(data + 0x320), 0);
      assert.notEqual(read16(data + 0x322), 0);
      assert.equal(read16(data + 0x324), read16(data + 0x320), name + ' FS');
      assert.equal(read16(data + 0x326), read16(data + 0x322), name + ' GS');
      const lower = windowLifecycle ? [-512, -480] : [-48, -4 - 2 * args.length];
      for (let i = lower[0]; i < lower[1]; i++)
        assert.equal(e.guest_read8(stack + i), 0xa5, name + ' lower stack canary');
      for (let i = 0; i < 16; i++)
        assert.equal(e.guest_read8(stack + i), 0xa5, name + ' upper stack canary');
      if (!windowLifecycle) assert.deepEqual(
        args.map((_, i) => read16(stack - args.length * 2 + i * 2)),
        args.slice().reverse().map(v => v & 65535), name + ' complete Pascal argument words unchanged');
      const result = e.guest_read32(data + 0x310) >>> 0;
      if (name === 'createWindow' && result) live.add(result);
      if (name === 'destroyWindow') live.delete(args[0]);
      calls++;
      return result;
    }

    const ds=e.get_sreg_ds();
    assert.equal(e.win16_seg_limit(ds>>>3),65536,'full documented data descriptor');
    const readBytes=(p,n)=>Buffer.from(Array.from({length:n},(_,i)=>e.guest_read8(p+i)));
    const encode=rect=>{const b=Buffer.alloc(8);rect.forEach((v,i)=>b.writeInt16LE(v,i*2));return b;};
    let inflations=0;
    function inflate(input,x,y,expected,off=0x701,sel=ds){
      const valid=r=>r.every(v=>Number.isInteger(v)&&v>=-32768&&v<=32767)&&
        r[2]>=r[0]&&r[3]>=r[1]&&r[2]-r[0]<=32767&&r[3]-r[1]<=32767;
      assert(valid(input)&&valid(expected),'ordered SDK-bounded input and output');
      assert([x,y].every(v=>Number.isInteger(v)&&v>=-32768&&v<=32767));
      assert.deepEqual([input[0]-x,input[1]-y,input[2]+x,input[3]+y],expected,
        'literal oracle uses representable mathematical coordinates');
      assert(off>=0&&off+8<=65536,'complete RECT within descriptor');
      const p=e.win16_far_to_guest(sel,off);assert(p,'valid public far RECT');
      const lo=Math.max(0,off-8),hi=Math.min(65536,off+16),base=e.win16_far_to_guest(sel,lo);
      for(let i=0;i<hi-lo;i++)e.guest_write8(base+i,0xa5);
      encode(input).forEach((v,i)=>e.guest_write8(p+i,v));
      const wanted=readBytes(base,hi-lo);encode(expected).copy(wanted,off-lo);
      const independent=data+0x781;encode([-13,17,29,43]).forEach((v,i)=>e.guest_write8(independent+i,v));
      const independentBefore=readBytes(independent,8);
      const decoy=sel===ds?e.win16_far_to_guest(savedSegments[0],off&0x7ff):data+off;
      const decoyBefore=readBytes(decoy,8);
      call('inflateRect',[sel,off,x,y]); // void SDK API: no return assertion
      assert.deepEqual(readBytes(p,8),encode(expected),'USER78 literal eight bytes '+JSON.stringify({input,x,y,expected}));
      assert.deepEqual(readBytes(base,hi-lo),wanted,'exact RECT and perimeter');
      assert.deepEqual(readBytes(independent,8),independentBefore,'independent RECT');
      assert.deepEqual(readBytes(decoy,8),decoyBefore,'far selector isolation');
      assert.equal(call('isEmpty',[sel,off]),expected[0]===expected[2]||expected[1]===expected[3]?1:0,
        'public emptiness for ordered zero/nonzero dimensions');
      const eq=data+0x901;encode(expected).forEach((v,i)=>e.guest_write8(eq+i,v));
      assert.equal(call('equalRect',[sel,off,ds,0x901]),1,'independent literal equality');
      e.guest_write8(eq,e.guest_read8(eq)^1);
      assert.equal(call('equalRect',[sel,off,ds,0x901]),0,'literal inequality');
      assert.deepEqual(readBytes(base,hi-lo),wanted,'queries preserve RECT and perimeter');
      inflations++;return [0,2,4,6].map(i=>readBytes(p,8).readInt16LE(i));
    }
    // Ordinary positive, negative, independent axes and zero precede extremes.
    for(const [input,x,y,expected]of [
      [[-9,-7,11,13],3,5,[-12,-12,14,18]],
      [[-9,-7,11,13],-3,-5,[-6,-2,8,8]],
      [[-9,-7,11,13],3,0,[-12,-7,14,13]],
      [[-9,-7,11,13],0,-5,[-9,-2,11,8]],
      [[-9,-7,11,13],0,0,[-9,-7,11,13]],
      [[-9,-7,11,13],-10,0,[1,-7,1,13]],
      [[-9,-7,11,13],0,-10,[-9,3,11,3]],
      [[-9,-7,11,13],-10,-10,[1,3,1,3]],
      [[1,3,1,3],0,0,[1,3,1,3]],
      [[1,3,1,3],2,4,[-1,-1,3,7]],
      [[-32767,10,-32760,20],1,0,[-32768,10,-32759,20]],
      [[10,-32767,20,-32760],0,1,[10,-32768,20,-32759]],
      [[32760,10,32766,20],1,0,[32759,10,32767,20]],
      [[10,32760,20,32766],0,1,[10,32759,20,32767]],
    ])inflate(input,x,y,expected);
    console.log('ORDINARY USER78 positive/negative/zero/ordered-empty controls PASS');
    // Feed actual public output into composition; all intermediate shapes valid.
    let r=inflate([-9,-7,11,13],-3,-5,[-6,-2,8,8]);
    r=inflate(r,3,5,[-9,-7,11,13]);
    inflate(r,0,0,[-9,-7,11,13]);
    for(const off of [0,1,65528])inflate([-9,-7,11,13],-3,5,[-6,-12,8,18],off);
    const allocated=call('globalAlloc',[0,0,65535]);assert(allocated&&allocated!==ds,'real separate selector');
    inflate([-9,-7,11,13],3,-5,[-12,-2,14,8],1,allocated);
    assert.equal(call('globalFree',[allocated]),0,'far RECT allocation released');
    // For X=-32768, output signed width is input width minus 65536.
    // Even the looser SDK2 bound 32768 gives -32768: always inverted.
    // Do not turn a representable inverted result into an undocumented oracle.
    assert.equal(32768+2*(-32768),-32768);
    Buffer.from('STATIC\0').forEach((v,i)=>e.guest_write8(data+0x500+i,v));
    const hwnd=call('createWindow',[ds,0x500,0,0,0x00cf,0,-32768,0,-32768,17,0,0,0,0,0]);assert(hwnd);
    assert.equal(call('windowRect',[hwnd,ds,0x600]),1);
    assert.deepEqual([0,2,4,6].map(i=>(read16(data+0x600+i)<<16)>>16),[20,20,500,341],'public CW_USEDEFAULT creation unchanged');
    assert.equal(call('destroyWindow',[hwnd]),1);
    assert.equal(e.guest_span_cursor_bytes(),0,'guest spans closed');
    console.log(JSON.stringify({result:'PASS',minimumDeflation:'UNRESOLVED: SDK excludes negative dimensions; raw inverted result needs Windows reference',calls,inflations,moduleSha256:hash(bytes),fixtureSha256:hash(f.b)}));
  }finally{h.hostCtx.stopAudio?.();}
}
async function main(){const tailCalls=!process.argv.includes('--compat');const bytes=process.argv.includes('--source')?compileSrcWasm(undefined,{tailCalls}):fs.readFileSync(tailCalls?'build/wine-assembly.wasm':'build/wine-assembly.compat.wasm');await run(bytes);}
if(require.main===module)main().catch(e=>{console.error(e);process.exitCode=1;});
module.exports={image,run};
