'use strict';

// Public NE window position state regression. Microsoft SDK3 vol1 specifies
// ordinary int X/Y for MoveWindow/SetWindowPos, distinct creation defaults;
// vol2 defines int as signed16. Historical setters return void. No pixels.
// https://www.pcjs.org/documents/books/mspl13/win/w3sdkr1/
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
    ['moveWindow', 56, [0x300,0x302,0x304,0x306,0x308,0x30a], 1],
    ['setPos', 232, [0x300,0x302,0x304,0x306,0x308,0x30a,0x30c], 1],
    ['clientToScreen', 28, [0x300,0x302,0x304], 1],
    ['createWindow', 41, Array.from({ length: 15 }, (_, i) => 0x300 + i * 2), 1],
    ['windowRect', 32, [0x300, 0x302, 0x304], 1],
    ['destroyWindow', 53, [0x300], 1],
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
  const diagnostics = [], moves = [];
  const h = await bootRenderHarness({ fonts: 'none', width: 32, height: 32,
    prebuiltModule: new WebAssembly.Module(bytes),
    beforeInstantiate(ctx, host) {
      host.log_i32 = value => diagnostics.push(value >>> 0);
      const move = host.move_window;
      host.move_window = (...args) => { moves.push(args); return move(...args); };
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
      const movesBefore = moves.length;
      const windowLifecycle = name === 'createWindow' || name === 'destroyWindow' || name === 'moveWindow' || name === 'setPos';
      args.forEach((v, i) => write16(data + 0x300 + i * 2, v));
      write16(data + 0x31e, 0);
      e.set_esp(stack); e.set_eax(0xfacea55a);
      for (const [reg, value] of Object.entries(guards)) e['set_' + reg](value);
      // Query calls may touch only args + far return. This leaves an
      // immediate two-byte guard on each side, plus a larger lower sentinel.
      for (let i = -48; i < 16; i++) e.guest_write8(stack + i, 0xa5);
      // USER lifecycle and geometry setters may reuse consumed argument space.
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
      if (name === 'moveWindow' || name === 'setPos') {
        assert.equal(moves.length - movesBefore, live.has(args[0]) ? 1 : 0,
          'one native geometry commit for live target; invalid/deleted target has none');
        if (live.has(args[0])) {
          const first = name === 'moveWindow' ? 1 : 2;
          // RECT16 can alias signed and zero-extended coordinates. Supplement
          // public geometry with the transparent native import boundary so
          // unsigned conversion cannot masquerade as a correct signed result.
          assert.deepEqual(moves.at(-1).slice(1, 3),
            args.slice(first, first + 2).map(v => (v << 16) >> 16),
            'signed native position arguments');
          assert(moves.at(-1)[5] & 8, 'all position probes suppress repaint');
        }
      }
      const result = e.guest_read32(data + 0x310) >>> 0;
      if (name === 'createWindow' && result) live.add(result);
      if (name === 'destroyWindow') live.delete(args[0]);
      calls++;
      return result;
    }

    const ds=e.get_sreg_ds(), short=v=>(v<<16)>>16;
    assert.equal(e.win16_seg_limit(ds>>>3),65536,'full far-offset data descriptor');
    const readBytes=(p,n)=>Array.from({length:n},(_,i)=>e.guest_read8(p+i));
    let queries=0;
    const rect=(hwnd,expected,off=0x601)=>{
      const p=data+off;for(let i=-8;i<24;i++)e.guest_write8(p+i,0xa5);
      const decoy=e.win16_far_to_guest(savedSegments[0],off & 0x7ff);
      const decoyBefore=readBytes(decoy,8);
      assert.equal(call('windowRect',[hwnd,ds,off]),1,'public geometry query succeeds');
      assert.deepEqual(readBytes(decoy,8),decoyBefore,'RECT uses caller output selector');
      const actual=[0,2,4,6].map(i=>short(read16(p+i)));
      assert.deepEqual(actual,expected,'public RECT hwnd='+hwnd);
      for(let i=-8;i<24;i++)if(i<0||i>=8)assert.equal(e.guest_read8(p+i),0xa5,'RECT guard');
      queries++; return actual;
    };
    Buffer.from('STATIC\0').forEach((v,i)=>e.guest_write8(data+0x500+i,v));
    const create=(style,x,y,w,h,parent=0)=>{
      const hwnd=call('createWindow',[ds,0x500,0,0,style>>>16,style&65535,x,y,w,h,parent,0,0,0,0]);
      assert(hwnd,'created public window');return hwnd;
    };
    // Literal existing default is a public positive control for sentinel handling.
    const def=create(0x00cf0000,-32768,0,-32768,17);
    rect(def,[20,20,500,341]);call('destroyWindow',[def]);
    const mapsBefore=e.win16_handle_map_used();
    const parent=create(0x80000000,41,53,80,70);
    const popup=create(0x80000000,11,13,8,6,parent);
    const child=create(0x40000000,3,5,8,6,parent);
    assert(e.win16_handle_map_used()>=mapsBefore+3,'three wide native HWNDs use real Win16 mapping');
    assert.equal(new Set([parent,popup,child]).size,3);
    rect(parent,[41,53,121,123]);rect(popup,[11,13,19,19]);rect(child,[44,58,52,64]);
    rect(popup,[11,13,19,19],0);rect(popup,[11,13,19,19],65528);
    // A public point conversion independently establishes the parent-client origin.
    write16(data+0x650,0);write16(data+0x652,0);
    call('clientToScreen',[parent,ds,0x650]);
    assert.deepEqual([read16(data+0x650),read16(data+0x652)],[41,53]);
    // Both ordinary controls precede minimum probes, so RED is a setter defect.
    call('moveWindow',[popup,-7,17,8,6,0]);rect(popup,[-7,17,1,23]);
    call('setPos',[popup,0x42,19,-9,21,23,0x1d]);rect(popup,[19,-9,27,-3]);
    let current=[19,-9,27,-3];
    const minFirst=process.argv.includes('--y-first')?[[19,-32768],[-32768,17]]:[[-32768,17],[19,-32768]];
    const probes=[...minFirst,[32767,11],[13,32767],[-23,-31],[29,37],[30000,-30000]];
    for(const api of ['moveWindow','setPos']){
      if(process.argv.includes('--set-first')&&api==='moveWindow')continue;
      for(const [x,y] of probes){
        rect(popup,current,0x701);
        const oldOutput=readBytes(data+0x701,8);
        call(api,api==='moveWindow'?[popup,x,y,8,6,0]:[popup,0x42,x,y,21,23,0x1d]);
        assert.deepEqual(readBytes(data+0x701,8),oldOutput,'setter leaves previously queried RECT unchanged');
        current=[x,y,short(x+8),short(y+6)];rect(popup,current);
      }
    }
    // NOSIZE and NOMOVE each have meaningful ignored values and real position controls.
    call('setPos',[popup,0x42,-32768,32767,2,3,0x1d]);rect(popup,[-32768,32767,-32760,-32763]);
    call('setPos',[popup,0x42,101,103,2,3,0x1f]);rect(popup,[-32768,32767,-32760,-32763]);
    call('setPos',[popup,0x42,101,103,8,6,0x1e]);rect(popup,[-32768,32767,-32760,-32763]);
    for(const api of ['moveWindow','setPos'])for(const [x,y] of [[-32768,17],[19,-32768],[32767,11],[13,32767],[-23,-31],[29,37]]){
      call(api,api==='moveWindow'?[child,x,y,8,6,0]:[child,0x42,x,y,21,23,0x1d]);
      rect(child,[short(41+x),short(53+y),short(49+x),short(59+y)]);
      rect(parent,[41,53,121,123]);rect(popup,[-32768,32767,-32760,-32763]);
    }
    call('moveWindow',[parent,-41,-53,80,70,0]);
    rect(parent,[-41,-53,39,17]);rect(child,[-12,-16,-4,-10]);
    rect(popup,[-32768,32767,-32760,-32763]);
    call('setPos',[parent,0x42,41,53,1,1,0x1d]);rect(parent,[41,53,121,123]);
    rect(child,[70,90,78,96]);
    // Retired target is checked before any creation can reuse its mapping.
    call('destroyWindow',[child]);
    for(const hwnd of [0,0x42,0xffff,child])for(const api of ['moveWindow','setPos']){
      call(api,api==='moveWindow'?[hwnd,-32768,17,8,6,0]:[hwnd,0x42,-32768,17,8,6,0x1d]);
      rect(parent,[41,53,121,123]);rect(popup,[-32768,32767,-32760,-32763]);
    }
    call('destroyWindow',[popup]);call('destroyWindow',[parent]);
    assert.equal(e.guest_span_cursor_bytes(),0);
    console.log(JSON.stringify({result:'PASS',calls,queries,moduleSha256:hash(bytes),fixtureSha256:hash(f.b)}));
  }finally{h.hostCtx.stopAudio?.();}
}
async function main(){const tailCalls=!process.argv.includes('--compat');const bytes=process.argv.includes('--source')?compileSrcWasm(undefined,{tailCalls}):fs.readFileSync(tailCalls?'build/wine-assembly.wasm':'build/wine-assembly.compat.wasm');await run(bytes);}
if(require.main===module)main().catch(e=>{console.error(e);process.exitCode=1;});
module.exports={image,run};
