'use strict';

// Public Win16 RECT signed INT edges, including -32768; guest API correctness.
// SDK3 OffsetRect is void; all tested input/output rectangles are representable.
// https://www.pcjs.org/documents/books/mspl13/win/w3sdkr1/#offsetrect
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
    ['offsetRect',77,[0x300,0x302,0x304,0x306],1],
    ['inflateRect',78,[0x300,0x302,0x304,0x306],1],
    ['ptInRect',76,[0x300,0x302,0x304,0x306],1],
    ['isEmpty',75,[0x300,0x302],1],
    ['equalRect',244,[0x300,0x302,0x304,0x306],1],
    ['intersectRect',79,[0x300,0x302,0x304,0x306,0x308,0x30a],1],
    ['unionRect',80,[0x300,0x302,0x304,0x306,0x308,0x30a],1],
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

async function run(bytes, { pointOnly = false } = {}) {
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
    const failures=[];
    function verify(fn){try{fn();}catch(error){if(!process.argv.includes('--collect')||error.code!=='ERR_ASSERTION')throw error;failures.push(error.message);console.log('SEMANTIC RED '+error.message);}}
    let offsets=0;
    function offset(input,x,y,expected,off=0x701,sel=ds){
      assert(input.every(v=>Number.isInteger(v)&&v>=-32768&&v<=32767));
      assert([x,y].every(v=>Number.isInteger(v)&&v>=-32768&&v<=32767));
      assert(input.every((v,i)=>{const n=v+(i%2?y:x);return n>=-32768&&n<=32767;}),'mathematical outputs remain representable');
      assert(expected.every(v=>Number.isInteger(v)&&v>=-32768&&v<=32767));
      assert(input[2]>=input[0]&&input[3]>=input[1]&&input[2]-input[0]<=32767&&input[3]-input[1]<=32767,'SDK-valid shape');
      assert.deepEqual([expected[2]-expected[0],expected[3]-expected[1]],[input[2]-input[0],input[3]-input[1]],'literal oracle preserves shape');
      assert(off>=0&&off+8<=65536,'full RECT within descriptor');
      const p=e.win16_far_to_guest(sel,off);assert(p,'valid public far RECT');
      const lo=Math.max(0,off-8),hi=Math.min(65536,off+16),base=e.win16_far_to_guest(sel,lo);
      for(let i=0;i<hi-lo;i++)e.guest_write8(base+i,0xa5);
      encode(input).forEach((v,i)=>e.guest_write8(p+i,v));
      const wanted=readBytes(base,hi-lo);encode(expected).copy(wanted,off-lo);
      // Independent live rectangle and same-offset caller-DS decoy prove isolation.
      const independent=data+0x781;encode([-13,17,29,43]).forEach((v,i)=>e.guest_write8(independent+i,v));
      const independentBefore=readBytes(independent,8);
      const decoy=sel===ds?e.win16_far_to_guest(savedSegments[0],off&0x7ff):data+off;
      const decoyBefore=readBytes(decoy,8);
      call('offsetRect',[sel,off,x,y]); // void SDK API: no invented return-value contract
      const actual=readBytes(p,8),literal=encode(expected);
      verify(()=>assert.deepEqual(actual,literal,'USER77 literal RECT '+JSON.stringify({input,offset:[x,y],expected,actual:[0,2,4,6].map(i=>actual.readInt16LE(i)),bytes:actual.toString('hex')})));
      verify(()=>assert.deepEqual(readBytes(base,hi-lo),wanted,'exact eight RECT bytes and pointer perimeter'));
      assert.deepEqual(readBytes(independent,8),independentBefore,'independent rectangle unchanged');
      assert.deepEqual(readBytes(decoy,8),decoyBefore,'supplied far selector context');
      offsets++;return [0,2,4,6].map(i=>actual.readInt16LE(i));
    }
    // Ordinary control first, before either signed-minimum probe.
    offset([-9,-7,11,13],3,-5,[-6,-12,14,8]);
    console.log('ORDINARY USER77 PASS');
    const xMin=[-32768,-7,-32761,13], yMin=[-7,-32768,13,-32748];
    assert.equal(encode(xMin).toString('hex'),'0080f9ff07800d00','independent literal original eight bytes');
    assert.equal(encode(yMin).toString('hex'),'f9ff00800d001480','independent literal Y bytes');
    const put=(off,r)=>{const p=data+off;encode(r).forEach((v,i)=>e.guest_write8(p+i,v));return p;};
    function point(r,x,y,wanted){
      const p=put(0x901,r),before=readBytes(p,8);
      // A POINT by value pushes y then x; it is not two Pascal INT arguments.
      assert.equal(call('ptInRect',[ds,0x901,y,x]),wanted,'USER76 literal BOOL '+JSON.stringify({r,x,y,wanted}));
      assert.deepEqual(readBytes(p,8),before,'PtInRect input unchanged');
    }
    if(pointOnly){
      if(pointOnly!=='y')point(xMin,-32768,-7,1); if(pointOnly!=='x')point(yMin,-7,-32768,1);
      console.log('MINIMUM POINT CONTROL PASS');return;
    }
    offset(xMin,0,0,xMin); offset(yMin,0,0,yMin);
    offset([-7,-32768,13,-32761],0,0,[-7,-32768,13,-32761]); // transposed 20x7 analogue
    if(failures.length)assert.equal(failures.length,0,'minimum-edge zero-offset failures before composition');
    // Nonempty right/bottom cannot equal MIN with ordered representable edges.
    // Equal edges are valid empty rectangles and cover those fields explicitly.
    for(const r of [xMin,yMin,[-32768,-32768,-32761,-32748],
      [-32768,-7,-32768,13],[-7,-32768,13,-32768]])offset(r,0,0,r);
    let r=offset(xMin,7,0,[-32761,-7,-32754,13]);
    offset(r,-7,0,xMin);
    for(const off of [0,1,65528])offset(xMin,0,0,xMin,off);
    const allocated=call('globalAlloc',[0,0,65535]);assert(allocated&&allocated!==ds,'real separate selector');
    offset(yMin,0,0,yMin,1,allocated);
    assert.equal(call('globalFree',[allocated]),0,'far RECT allocation released');
    for(const r of [xMin,yMin]){
      const p=put(0x901,r);for(let i=-8;i<16;i++)if(i<0||i>=8)e.guest_write8(p+i,0xa5);
      const before=readBytes(p-8,24);
      call('inflateRect',[ds,0x901,0,0]);
      assert.deepEqual(readBytes(p-8,24),before,'USER78 Inflate0 literal RECT and guards');
      assert.equal(call('isEmpty',[ds,0x901]),0,'USER75 nonempty minimum edge');
      put(0x921,r);assert.equal(call('equalRect',[ds,0x901,ds,0x921]),1,'USER244 equal minimum edges');
      const changed=r.slice();changed[2]++;put(0x921,changed);
      assert.equal(call('equalRect',[ds,0x901,ds,0x921]),0,'USER244 unequal');
      point(r,r[0],r[1],1);point(r,r[0]+1,r[1]+1,1);
      point(r,r[2],r[1],0);point(r,r[0],r[3],0);
      if(r[0]>-32768)point(r,r[0]-1,r[1],0);
      if(r[1]>-32768)point(r,r[0],r[1]-1,0);
    }
    for(const r of [[-32768,-7,-32768,13],[-7,-32768,13,-32768]]){
      put(0x901,r);assert.equal(call('isEmpty',[ds,0x901]),1,'USER75 empty minimum fields');
      point(r,r[0],r[1],0);
    }
    for(const [a,b,intersection,union] of [
      [xMin,[-32767,-5,-32760,15],[-32767,-5,-32761,13],[-32768,-7,-32760,15]],
      [yMin,[-5,-32767,15,-32747],[-5,-32767,13,-32748],[-7,-32768,15,-32747]],
      [xMin,[-32761,-7,-32754,13],[0,0,0,0],[-32768,-7,-32754,13]],
    ]){
      put(0x901,a);put(0x921,b);
      for(const [name,wanted,bool]of [['intersectRect',intersection,intersection[2]>intersection[0]?1:0],['unionRect',union,1]]){
        const p=put(0x941,[3,4,5,6]);for(let i=-8;i<16;i++)if(i<0||i>=8)e.guest_write8(p+i,0xa5);
        assert.equal(call(name,[ds,0x941,ds,0x901,ds,0x921]),bool,name+' literal BOOL');
        assert.deepEqual(readBytes(p,8),encode(wanted),name+' literal public bytes');
        for(let i=-8;i<16;i++)if(i<0||i>=8)assert.equal(e.guest_read8(p+i),0xa5,name+' guards');
        assert.deepEqual(readBytes(data+0x901,8),encode(a),name+' source A');
        assert.deepEqual(readBytes(data+0x921,8),encode(b),name+' source B');
      }
    }
    Buffer.from('STATIC\0').forEach((v,i)=>e.guest_write8(data+0x500+i,v));
    const hwnd=call('createWindow',[ds,0x500,0,0,0x00cf,0,-32768,0,-32768,17,0,0,0,0,0]);assert(hwnd);
    assert.equal(call('windowRect',[hwnd,ds,0x600]),1);
    assert.deepEqual([0,2,4,6].map(i=>(read16(data+0x600+i)<<16)>>16),[20,20,500,341],'public CW_USEDEFAULT creation unchanged');
    assert.equal(call('destroyWindow',[hwnd]),1);
    assert.equal(e.guest_span_cursor_bytes(),0,'guest spans closed');
    assert.equal(failures.length,0,'collected semantic failures');
    console.log(JSON.stringify({result:'PASS',calls,offsets,moduleSha256:hash(bytes),fixtureSha256:hash(f.b)}));
  }finally{h.hostCtx.stopAudio?.();}
}
async function main(){const tailCalls=!process.argv.includes('--compat');const bytes=process.argv.includes('--source')?compileSrcWasm(undefined,{tailCalls}):fs.readFileSync(tailCalls?'build/wine-assembly.wasm':'build/wine-assembly.compat.wasm');await run(bytes);}
if(require.main===module)main().catch(e=>{console.error(e);process.exitCode=1;});
module.exports={image,run};
