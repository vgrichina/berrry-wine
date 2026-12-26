'use strict';

// Public NE USER170 ArrangeIconicWindows, authored imports only.
// SDK3: minimized children of the supplied parent; WORD row height or zero.
// https://www.pcjs.org/documents/books/mspl13/win/w3sdkr1/#arrangeiconicwindows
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
    ['arrange',170,[0x300],1],
    ['nextTab',228,[0x300,0x302,0x304],1],
    ['createWindow',41,Array.from({length:15},(_,i)=>0x300+i*2),1],
    ['destroyWindow',53,[0x300],1],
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
  const diagnostics = [], backendCalls = [];
  let height = 0;
  const h = await bootRenderHarness({ fonts: 'none', width: 32, height: 32,
    prebuiltModule: new WebAssembly.Module(bytes),
    extraHostOverrides: { arrange_windows: (...args) => { backendCalls.push(args); return height; } },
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
    Buffer.from('STATIC\0').forEach((v,i)=>e.guest_write8(data+0x500+i,v));
    const hwnd=call('createWindow',[ds,0x500,0,0,0x10cf,0,-32768,0,-32768,17,0,0,0,0,0]);
    assert(hwnd&&hwnd<=65535);
    const real=Object.values(h.renderer.windows).find(w=>!w.isChild);
    assert(real&&real.hwnd!==hwnd,'actual public WORD-to-DWORD HWND mapping');
    for(height of [0,28,0x1234,65535,65536,0x12345678]) {
      assert.equal(call('arrange',[hwnd]),height&65535,'WORD height return is narrowed');
      assert.deepEqual(backendCalls.pop(),[2,real.hwnd,0,0,0],'maps parent before call32 stack switch');
    }
    height=28;
    assert.equal(call('arrange',[0]),28);
    assert.deepEqual(backendCalls.pop(),[2,0,0,0,0],'NULL desktop convention preserved');
    // RMTOOLS also imports USER228. Build real native child controls through
    // CreateWindow, then exercise the shared visible/enabled tab-stop walk.
    Buffer.from('BUTTON\0').forEach((v,i)=>e.guest_write8(data+0x520+i,v));
    const child=(id,style=0x5001)=>call('createWindow',[ds,0x520,0,0,style,0,0,0,20,20,hwnd,id,0,0,0]);
    const first=child(101),disabled=child(102,0x5801),last=child(103);
    assert(first&&disabled&&last);
    for(const [from,previous,expected] of [[0,0,first],[first,0,last],[last,0,first],
      [last,1,first],[first,1,last]])
      assert.equal(call('nextTab',[hwnd,from,previous]),expected,'mapped tab stop traversal '+from+' previous '+previous);
    for(const child of [last,disabled,first])assert.equal(call('destroyWindow',[child]),1);
    assert.equal(call('destroyWindow',[hwnd]),1);
    assert.equal(backendCalls.length,0);
    console.log(JSON.stringify({result:'PASS',calls,moduleSha256:hash(bytes),fixtureSha256:hash(f.b)}));
  }finally{h.hostCtx.stopAudio?.();}
}
function hostSemantics(){
  const {createHostImports}=require('../lib/host-imports');
  const commits=[],moves=[],invalidated=[],windows={};
  const renderer={canvas:{width:640,height:480},windows,_computeClientRect(){},
    scheduleRepaint(){},invalidate:h=>invalidated.push(h)};
  const bind=(w)=>{const owner=w.wasm?.exports||{};
    Object.assign(owner,{wnd_lookup_generation:()=>1,wnd_lookup_live:()=>1,wnd_lookup_retired:()=>0});
    w.wasm={exports:owner};w._lookupLifetime={owner,generation:1};return w;};
  const parent=h=>windows[h]=bind({hwnd:h,isChild:false,clientRect:{x:50,y:60,w:320,h:100}});
  parent(200);parent(300);
  function icon(hwnd,parentHwnd,min=true){
    const w=windows[hwnd]={hwnd,parentHwnd,isChild:!!parentHwnd,_minimized:min,visible:true,
      x:11,y:12,w:70,h:20,style:parentHwnd?0x40c00000:0x00c00000};
    w.wasm={exports:{wnd_is_minimized:()=>min,
      ctrl_set_geom:(...args)=>commits.push(args),host_move_commit:(...args)=>moves.push(args)}};
    return bind(w);
  }
  icon(201,200);icon(202,200);icon(203,200);icon(204,200,false);
  icon(301,300);icon(401,0);
  // Every invalid publication is otherwise a minimized child of this parent.
  for(const [h,kind] of [[211,'retired'],[212,'generation'],[213,'exited'],[214,'foreign'],[215,'fallback']]){
    const w=icon(h,200);const owner=w.wasm.exports;
    owner.wnd_is_minimized=()=>{throw Error('query after '+kind);};
    owner.ctrl_set_geom=owner.host_move_commit=()=>{throw Error('write after '+kind);};
    if(kind==='retired')owner.wnd_lookup_retired=()=>1;
    if(kind==='generation')owner.wnd_lookup_generation=()=>2;
    if(kind==='exited')w._lookupProcess={exited:true};
    if(kind==='foreign')w._lookupLifetime.owner={};
    if(kind==='fallback'){delete w.wasm;delete w._lookupLifetime;}
  }
  const rejectedBefore=JSON.stringify([211,212,213,214,215].map(h=>windows[h]));
  const memory=new ArrayBuffer(4096);
  const host=createHostImports({getMemory:()=>memory,renderer,exports:{}}).host;
  const before=JSON.stringify([windows[204],windows[301],windows[401]]);
  assert.equal(host.arrange_windows(2,200,0,0,0),28,'multiple icon rows return ONE row height');
  assert.deepEqual([201,202,203].map(h=>{const w=windows[h];return[w.x,w.y,w.w,w.h];}),
    [[0,72,160,28],[160,72,160,28],[0,44,160,28]],'icons pack inside parent client coordinates');
  assert.equal(JSON.stringify([windows[204],windows[301],windows[401]]),before,
    'ordinary child, other parent and desktop icons untouched');
  assert.deepEqual(commits,[[201,0,72,160,28],[202,160,72,160,28],[203,0,44,160,28]],
    'each child publishes canonical USER geometry through existing seam');
  assert.deepEqual(moves,[[201,0,72],[202,160,72],[203,0,44]],'only selected icons receive move commits');
  assert.equal(host.arrange_windows(2,999,0,0,0),0,'unknown parent does not arrange desktop');
  parent(500);assert.equal(host.arrange_windows(2,500,0,0,0),0,'empty parent returns zero');
  assert.equal(host.arrange_windows(2,0x10000,0,0,0),28,'desktop handle arranges top-level icons');
  assert.deepEqual([windows[401].x,windows[401].y],[0,452]);
  assert.equal(host.arrange_windows(2,0,0,0,0),28,'NULL shares existing desktop convention');
  assert.equal(windows[201]._minimized,true);
  assert.equal(JSON.stringify([211,212,213,214,215].map(h=>windows[h])),rejectedBefore,
    'retired, reused generation, exited, foreign binding and fallback-only publications untouched');
  windows[200]._lookupLifetime.invalid=true;
  assert.equal(host.arrange_windows(2,200,0,0,0),0,'retired parent excludes all children');
  assert.equal(invalidated.length,0,'arrangement does not restore or resize ordinary windows');
  console.log('PASS parent-scoped iconic arrangement, geometry publication, desktop/empty and one-row return');
}
async function main(){hostSemantics();const tailCalls=!process.argv.includes('--compat');const bytes=process.argv.includes('--source')?compileSrcWasm(undefined,{tailCalls}):fs.readFileSync(tailCalls?'build/wine-assembly.wasm':'build/wine-assembly.compat.wasm');await run(bytes);}
if(require.main===module)main().catch(e=>{console.error(e);process.exitCode=1;});
module.exports={image,run,hostSemantics};
