'use strict';

// Public Win16 USER.61 signed INT deltas; guest emulator API correctness.
// SDK3 ScrollWindow is void; AX=1 is existing emulator policy, not BOOL.
// https://www.pcjs.org/documents/books/mspl13/win/w3sdkr1/#scrollwindow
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
    ['scroll',61,[0x300,0x302,0x304,0x306,0x308,0x30a,0x30c],1],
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
      const windowLifecycle = name === 'createWindow' || name === 'destroyWindow' || name === 'setPos' || name === 'scroll';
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
    const failures=[];
    function verify(fn){try{fn();}catch(error){if(!process.argv.includes('--collect')||error.code!=='ERR_ASSERTION')throw error;failures.push(error.message);console.log('SEMANTIC RED '+error.message);}}
    Buffer.from('STATIC\0').forEach((v,i)=>e.guest_write8(data+0x500+i,v));
    function create(x,y,parent=0,width=16,height=12){
      const hwnd=call('createWindow',[ds,0x500,0,0,parent?0x4000:0x8000,0,x,y,width,height,parent,0,0,0,0]);
      assert(hwnd,'public hidden window creation');return hwnd;
    }
    function rect(hwnd,expected){
      for(let i=-8;i<16;i++)e.guest_write8(data+0x600+i,0xa5);
      assert.equal(call('windowRect',[hwnd,ds,0x600]),1);
      assert.deepEqual(readBytes(data+0x5f8,8),Buffer.alloc(8,0xa5),'GetWindowRect lower guard');
      assert.deepEqual(readBytes(data+0x608,8),Buffer.alloc(8,0xa5),'GetWindowRect upper guard');
      assert.deepEqual(readBytes(data+0x600,8),encode(expected),'public GetWindowRect literal geometry '+JSON.stringify(expected));
    }
    const parent=create(10,10),child=create(10,10,parent,6,4);
    rect(parent,[10,10,26,22]);rect(child,[20,20,26,24]);
    let scrolls=0;
    function position(x,y){assert.equal(call('setPos',[child,0,x,y,6,4,0x14]),1);rect(child,[x+10,y+10,x+16,y+14]);}
    function geometry(expected,label){
      verify(()=>rect(child,[expected[0]+10,expected[1]+10,expected[0]+16,expected[1]+14]));
      for(let i=-8;i<12;i++)e.guest_write8(data+0x740+i,0xa5);
      write16(data+0x740,0);write16(data+0x742,0);
      const packed=call('mapPoints',[child,parent,ds,0x740,1]);
      assert.deepEqual(readBytes(data+0x738,8),Buffer.alloc(8,0xa5),'MapWindowPoints lower guard');
      assert.deepEqual(readBytes(data+0x744,8),Buffer.alloc(8,0xa5),'MapWindowPoints upper guard');
      verify(()=>assert.equal(packed,((expected[1]&65535)*65536+(expected[0]&65535))>>>0,label+' public packed DX:AX geometry'));
      verify(()=>assert.deepEqual(readBytes(data+0x740,4),encode(expected),label+' public MapWindowPoints child origin'));
    }
    function scroll(dx,dy,expected,rc=null,clip=null,off=0x801,sel=ds){
      assert([dx,dy,...expected,expected[0]+10,expected[1]+10,expected[0]+16,expected[1]+14].every(v=>Number.isInteger(v)&&v>=-32768&&v<=32767),'literal no-overflow deltas and public geometry');
      const snapshots=[];
      function pointer(values,at){
        if(values===null)return [0,0];
        assert(at>=0&&at+8<=65536,'complete far RECT span');
        const lo=Math.max(0,at-8),hi=Math.min(65536,at+16),base=e.win16_far_to_guest(sel,lo),p=e.win16_far_to_guest(sel,at);
        assert(p);for(let i=0;i<hi-lo;i++)e.guest_write8(base+i,0xa5);
        encode(values).forEach((v,i)=>e.guest_write8(p+i,v));
        snapshots.push([base,readBytes(base,hi-lo)]);return [sel,at];
      }
      const r=pointer(rc,off),c=pointer(clip,off===65528?0x901:off+32);
      assert.equal(call('scroll',[parent,dx,dy,...r,...c]),1,'existing AX policy only; SDK return void');
      for(const [p,b]of snapshots)assert.deepEqual(readBytes(p,b.length),b,'input RECT bytes and perimeter unchanged');
      // Even though the call32 bridge uses scratch, the original public Pascal
      // argument words and all caller registers/selectors must survive.
      assert.deepEqual(Array.from({length:7},(_,i)=>read16(stack-14+2*i)),[parent,dx,dy,...r,...c].reverse().map(v=>v&65535),'all fourteen Pascal argument bytes');
      geometry(expected,'delta '+dx+','+dy);rect(parent,[10,10,26,22]);scrolls++;
    }
    position(10,10);scroll(-2,3,[8,13]);scroll(2,-3,[10,10]);scroll(0,0,[10,10]);
    console.log('ORDINARY public USER61 +/-/zero PASS; parent10,10 child10,10 sizes16x12/6x4');
    assert.equal(encode([-32758,10]).toString('hex'),'0a800a00');
    assert.equal(encode([10,-32758]).toString('hex'),'0a000a80');
    position(10,10);scroll(-32768,0,[-32758,10]);
    position(10,10);scroll(0,-32768,[10,-32758]);
    if(failures.length)assert.equal(failures.length,0,'separate public minimum delta axes');
    // Reverse where signed INT and all intermediate screen coordinates fit.
    scroll(0,32767,[10,9]);scroll(0,1,[10,10]);
    position(-20,-20);scroll(32767,0,[32747,-20]);scroll(-32767,0,[-20,-20]);
    position(-20,-20);scroll(0,32767,[-20,32747]);scroll(0,-32767,[-20,-20]);
    position(10,10);scroll(-32768,-32768,[-32758,-32758]);scroll(32767,32767,[9,9]);scroll(1,1,[10,10]);
    for(const [dx,dy]of [[-17,0],[0,-19],[7,11],[-7,-11],[0,0]]){position(10,10);scroll(dx,dy,[10+dx,10+dy]);}
    // NULL clip, finite clip, and empty clip all retain NULL-scroll child rule.
    for(const clip of [[0,0,8,7],[4,4,4,7],[-2,-3,8,7]]){
      position(10,10);scroll(-32768,0,[-32758,10],null,clip);
      position(10,10);scroll(0,-32768,[10,-32758],null,clip);
    }
    // An explicit nonempty or empty scroll RECT never moves the child.
    // Exercise public far RECT at zero, odd, last-full and allocated selector.
    for(const off of [0,1,65528])for(const rc of [[0,0,16,12],[4,4,4,8],[-2,-3,8,7]]){
      position(10,10);scroll(-32768,0,[10,10],rc,null,off);
      scroll(0,-32768,[10,10],rc,[0,0,8,7],off);
    }
    const sel=call('globalAlloc',[0,0,65535]);assert(sel);assert.notEqual(sel,ds);
    try{position(10,10);scroll(-32768,0,[10,10],[0,0,16,12],[0,0,8,7],1,sel);
      scroll(0,-32768,[10,-32758],null,[4,4,4,7],1,sel);
    }finally{assert.equal(call('globalFree',[sel]),0);}
    const defaultWindow=call('createWindow',[ds,0x500,0,0,0x00cf,0,-32768,0,-32768,17,0,0,0,0,0]);assert(defaultWindow);
    rect(defaultWindow,[20,20,500,341]);
    for(const hwnd of [child,parent,defaultWindow])assert.equal(call('destroyWindow',[hwnd]),1);
    assert.equal(live.size,0,'public HWND lifetimes closed');assert.equal(e.guest_span_cursor_bytes(),0,'guest spans closed');
    console.log(JSON.stringify({result:'PASS',calls,scrolls,moduleSha256:hash(bytes),fixtureSha256:hash(f.b)}));
  }finally{h.hostCtx.stopAudio?.();}
}
async function main(){const tailCalls=!process.argv.includes('--compat');const bytes=process.argv.includes('--source')?compileSrcWasm(undefined,{tailCalls}):fs.readFileSync(tailCalls?'build/wine-assembly.wasm':'build/wine-assembly.compat.wasm');await run(bytes);}
if(require.main===module)main().catch(e=>{console.error(e);process.exitCode=1;});
module.exports={image,run};
