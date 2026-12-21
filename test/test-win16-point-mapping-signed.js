'use strict';

// Public Win16 POINT signed INT mapping; guest emulator API correctness.
// SDK3 ClientToScreen/ScreenToClient are void; retain existing emulator AX policy.
// https://www.pcjs.org/documents/books/mspl13/win/w3sdkr1/#clienttoscreen
// https://www.pcjs.org/documents/books/mspl13/win/w3sdkr2/
// https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-mapwindowpoints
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
    ['clientToScreen',28,[0x300,0x302,0x304],1],
    ['screenToClient',29,[0x300,0x302,0x304],1],
    ['mapPoints',258,[0x300,0x302,0x304,0x306,0x308],1],
    ['setPos',232,[0x300,0x302,0x304,0x306,0x308,0x30a,0x30c],1],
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
      const windowLifecycle = name === 'createWindow' || name === 'destroyWindow' || name === 'setPos';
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
        if (!(name === 'mapPoints' && reg === 'edx'))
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
      if (name === 'mapPoints') {
        const dx = e.guest_read32(data + 0x314) >>> 0;
        assert(dx <= 65535 && result <= 65535, 'DX:AX each returned as WORD');
        return (dx * 65536 + result) >>> 0;
      }
      return result;
    }

    const ds=e.get_sreg_ds();
    assert.equal(e.win16_seg_limit(ds>>>3),65536,'full data descriptor');
    const readBytes=(p,n)=>Buffer.from(Array.from({length:n},(_,i)=>e.guest_read8(p+i)));
    const encode=values=>{const b=Buffer.alloc(values.length*2);values.forEach((v,i)=>b.writeInt16LE(v,i*2));return b;};
    const signed=v=>(v<<16)>>16;
    const failures=[];
    function verify(fn){try{fn();}catch(error){if(!process.argv.includes('--collect')||error.code!=='ERR_ASSERTION')throw error;failures.push(error.message);console.log('SEMANTIC RED '+error.message);}}
    Buffer.from('STATIC\0').forEach((v,i)=>e.guest_write8(data+0x500+i,v));
    function create(x,y,parent=0){
      const hwnd=call('createWindow',[ds,0x500,0,0,parent?0x4000:0x8000,0,x,y,12,14,parent,0,0,0,0]);
      assert(hwnd,'public hidden window creation');return hwnd;
    }
    function rect(hwnd,expected){assert.equal(call('windowRect',[hwnd,ds,0x600]),1);assert.deepEqual([0,2,4,6].map(i=>signed(read16(data+0x600+i))),expected,'public geometry establishes window origin');}
    const positive=create(10,10),negative=create(-10,-10),child=create(3,4,positive);
    assert.equal(call('setPos',[negative,0,-10,-10,12,14,0x14]),1);
    rect(positive,[10,10,22,24]);rect(negative,[-10,-10,2,4]);rect(child,[13,14,25,28]);
    let mappings=0;
    function map(name,from,to,input,expected,translation,off=0x701,sel=ds,count=input.length/2){
      assert.equal(input.length%2,0);assert.equal(input.length,expected.length);
      assert(input.concat(expected,translation).every(v=>Number.isInteger(v)&&v>=-32768&&v<=32767),'all signed inputs/outputs and translations representable');
      input.forEach((v,i)=>assert.equal(v+translation[i%2],expected[i],'literal output mathematical no-overflow proof'));
      assert(off>=0&&off+input.length*2<=65536,'complete public far POINT span');
      const p=e.win16_far_to_guest(sel,off);assert(p);
      const lo=Math.max(0,off-8),hi=Math.min(65536,off+input.length*2+8),base=e.win16_far_to_guest(sel,lo);
      for(let i=0;i<hi-lo;i++)e.guest_write8(base+i,0xa5);
      encode(input).forEach((v,i)=>e.guest_write8(p+i,v));
      const wanted=readBytes(base,hi-lo);encode(expected).copy(wanted,off-lo);
      const independent=data+0x781;encode([-13,17,29,43]).forEach((v,i)=>e.guest_write8(independent+i,v));
      const before=readBytes(independent,8),decoy=sel===ds?e.win16_far_to_guest(savedSegments[0],off&0x7ff):data+off,decoyBefore=readBytes(decoy,input.length*2);
      const result=call(name,name==='mapPoints'?[from,to,sel,off,count]:[from,sel,off]);
      verify(()=>assert.deepEqual(readBytes(p,input.length*2),encode(expected),name+' literal POINT bytes '+JSON.stringify({input,expected,actual:readBytes(p,input.length*2).toString('hex')})));
      verify(()=>assert.deepEqual(readBytes(base,hi-lo),wanted,name+' exact POINT/array and perimeter'));
      assert.deepEqual(readBytes(independent,8),before,'independent prior output unchanged');
      assert.deepEqual(readBytes(decoy,input.length*2),decoyBefore,'actual far selector context');
      if(name==='mapPoints')assert.equal(result,((translation[1]&65535)*65536+(translation[0]&65535))>>>0,'literal packed signed translation DX:AX');
      else assert.equal(result,1,'stable existing emulator AX policy; SDK3 return is void');
      mappings++;return readBytes(p,input.length*2);
    }
    map('clientToScreen',positive,0,[-9,7],[1,17],[10,10]);
    map('screenToClient',negative,0,[-9,7],[1,17],[10,10]);
    map('mapPoints',positive,0,[-9,7,5,-11],[1,17,15,-1],[10,10]);
    map('clientToScreen',positive,0,[0,0],[10,10],[10,10]);
    map('clientToScreen',negative,0,[0,0],[-10,-10],[-10,-10]);
    map('clientToScreen',child,0,[0,0],[13,14],[13,14]);
    map('mapPoints',positive,0,[],[],[10,10],0x901,ds,0);
    console.log('ORDINARY public USER28/29/258 PASS; queried origins +10/+10, -10/-10, child13/14');
    assert.equal(encode([-32768,7]).toString('hex'),'00800700','independent minimum-X bytes');
    assert.equal(encode([7,-32768]).toString('hex'),'07000080','independent minimum-Y bytes');
    assert.equal(encode([-32758,17]).toString('hex'),'0a801100','independent mapped minimum-X bytes');
    assert.equal(encode([17,-32758]).toString('hex'),'11000a80','independent mapped minimum-Y bytes');
    for(const [input,expected]of [[[-32768,7],[-32758,17]],[[7,-32768],[17,-32758]]]){
      map('clientToScreen',positive,0,input,expected,[10,10]);
      map('screenToClient',negative,0,input,expected,[10,10]);
      map('mapPoints',positive,0,input,expected,[10,10]);
      map('mapPoints',0,negative,input,expected,[10,10]);
    }
    if(failures.length)assert.equal(failures.length,0,'separate minimum axes for both POINT widening paths');
    // Reverse composition, literal negative/positive extremes, and zero orientation.
    for(const [name,hwnd,from,to,delta]of [
      ['clientToScreen',negative,negative,0,[-10,-10]],
      ['screenToClient',positive,positive,0,[-10,-10]],
      ['mapPoints',0,0,positive,[-10,-10]],
    ]){
      map(name,name==='mapPoints'?from:hwnd,to,[32767,17],[32757,7],delta);
      map(name,name==='mapPoints'?from:hwnd,to,[17,32767],[7,32757],delta);
    }
    for(const name of ['clientToScreen','screenToClient','mapPoints'])
      map(name,name==='screenToClient'?negative:positive,0,[-32768,-32768],[-32758,-32758],[10,10]);
    const first=map('clientToScreen',positive,0,[-32768,7],[-32758,17],[10,10],0x801);
    map('screenToClient',positive,0,[-32758,17],[-32768,7],[-10,-10],0x821);
    assert.deepEqual(readBytes(data+0x801,4),first,'previous output stable after reverse mapping');
    for(const [from,to,delta,input,expected]of [
      [positive,positive,[0,0],[-32768,-32768],[-32768,-32768]],
      [0,0,[0,0],[32767,-32768],[32767,-32768]],
      [child,positive,[3,4],[-32768,-32768],[-32765,-32764]],
      [positive,child,[-3,-4],[-32765,-32764],[-32768,-32768]],
      [negative,positive,[-20,-20],[32767,32767],[32747,32747]],
    ])map('mapPoints',from,to,input,expected,delta);
    // Counts 0/1/2/3, ordered and reversed independent pairs: no RTL policy change.
    map('mapPoints',positive,0,[-32768,7,2,-32768],[-32758,17,12,-32758],[10,10]);
    map('mapPoints',positive,0,[2,-32768,-32768,7],[12,-32758,-32758,17],[10,10]);
    map('mapPoints',positive,0,[-32768,7,2,-32768,-10,0],[-32758,17,12,-32758,0,10],[10,10]);
    // Public far pointers at zero, odd, last-full and a real allocated selector.
    for(const [off,input,expected]of [[0,[-32768,7],[-32758,17]],[1,[7,-32768],[17,-32758]],[65532,[-32768,7],[-32758,17]]]){
      map('clientToScreen',positive,0,input,expected,[10,10],off);
      map('screenToClient',negative,0,input,expected,[10,10],off);
      map('mapPoints',positive,0,input,expected,[10,10],off);
    }
    map('mapPoints',positive,0,[-32768,7,2,-32768,-10,0],[-32758,17,12,-32758,0,10],[10,10],65524);
    const sel=call('globalAlloc',[0,0,65535]);assert(sel);assert.notEqual(sel,ds);
    try{
      map('clientToScreen',positive,0,[-32768,7],[-32758,17],[10,10],1,sel);
      map('screenToClient',negative,0,[7,-32768],[17,-32758],[10,10],1,sel);
      map('mapPoints',positive,0,[-32768,7,2,-32768,-10,0],[-32758,17,12,-32758,0,10],[10,10],1,sel);
    }finally{assert.equal(call('globalFree',[sel]),0);}
    const defaultWindow=call('createWindow',[ds,0x500,0,0,0x00cf,0,-32768,0,-32768,17,0,0,0,0,0]);assert(defaultWindow);
    rect(defaultWindow,[20,20,500,341]);
    for(const hwnd of [child,positive,negative,defaultWindow])assert.equal(call('destroyWindow',[hwnd]),1);
    assert.equal(live.size,0,'all public HWND lifetimes closed');
    assert.equal(e.guest_span_cursor_bytes(),0,'guest spans closed');
    console.log(JSON.stringify({result:'PASS',calls,mappings,moduleSha256:hash(bytes),fixtureSha256:hash(f.b)}));
  }finally{h.hostCtx.stopAudio?.();}
}
async function main(){const tailCalls=!process.argv.includes('--compat');const bytes=process.argv.includes('--source')?compileSrcWasm(undefined,{tailCalls}):fs.readFileSync(tailCalls?'build/wine-assembly.wasm':'build/wine-assembly.compat.wasm');await run(bytes);}
if(require.main===module)main().catch(e=>{console.error(e);process.exitCode=1;});
module.exports={image,run};
