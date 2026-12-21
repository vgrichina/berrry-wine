'use strict';

// Public NE USER62/63/64/65 signed INT regression. All ranges have span<=32767.
// Windows 3.0 SDK vol1 SetScrollPos/Range and vol2 Windows Data Types:
// https://www.pcjs.org/documents/books/mspl13/win/w3sdkr1/#setscrollrange
// https://www.pcjs.org/documents/books/mspl13/win/w3sdkr2/
// --observe adds truthful handler-entry argument observations in test-only RAM.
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
    ['setScrollPos',62,[0x300,0x302,0x304,0x306],1],
    ['getScrollPos',63,[0x300,0x302],1],
    ['setScrollRange',64,[0x300,0x302,0x304,0x306,0x308],1],
    ['getScrollRange',65,[0x300,0x302,0x304,0x306,0x308,0x30a],1],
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

async function run(bytes, { observe = false } = {}) {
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

    const ds=e.get_sreg_ds(), short=v=>(v<<16)>>16;
    assert.equal(e.win16_seg_limit(ds>>>3),65536,'full far data descriptor');
    const readBytes=(p,n)=>Array.from({length:n},(_,i)=>e.guest_read8(p+i));
    let queries=0;
    const failures=[];
    const verify=fn=>{if(!process.argv.includes("--collect"))return fn();try{fn();}catch(e){if(e.code!=="ERR_ASSERTION")throw e;failures.push(e.message);console.log("SEMANTIC RED "+e.message);}};
    function range(hwnd,bar,expected,lo=0x601,hi=0x611){
      const offsets=[lo,hi];
      for(const off of offsets)for(let i=-1;i<3;i++)if(off+i>=0&&off+i<65536)e.guest_write8(data+off+i,0xa5);
      const decoy=e.win16_far_to_guest(savedSegments[0],lo&0x7ff),before=readBytes(decoy,2);
      call('getScrollRange',[hwnd,bar,ds,lo,ds,hi]);
      verify(()=>assert.deepEqual([short(read16(data+lo)),short(read16(data+hi))],expected,'public signed range hwnd='+hwnd+' bar='+bar));
      assert.deepEqual(readBytes(decoy,2),before,'far output uses supplied selector');
      for(const off of offsets){if(off>0)assert.equal(e.guest_read8(data+off-1),0xa5,'output prefix');if(off+2<65536)assert.equal(e.guest_read8(data+off+2),0xa5,'output suffix');}
      queries++;
    }
    function setRange(h,b,lo,hi){
      assert(hi>=lo&&hi-lo<=32767,'SDK-valid signed range span');
      call('setScrollRange',[h,b,lo,hi,0]);range(h,b,[lo,hi]);
      if(observe)assert.deepEqual([e.test_scroll_arg2(),e.test_scroll_arg3()],[lo,hi],'signed range delegation');
    }
    function position(h,b,value,previous){
      const result=call('setScrollPos',[h,b,value,0]);
      const old=short(result);
      verify(()=>assert.equal(result,previous&65535,'full EAX contains only INT result WORD'));
      verify(()=>assert.equal(old,previous,'public previous position')); 
      verify(()=>assert.equal(short(call('getScrollPos',[h,b])),value,'public signed position')); 
      if(observe)assert.equal(e.test_scroll_arg2(),value,'signed position delegation');
    }
    for(const [off,name]of [[0x500,'STATIC'],[0x520,'SCROLLBAR']])Buffer.from(name+'\0').forEach((v,i)=>e.guest_write8(data+off+i,v));
    const create=(style,klass=0x500,parent=0)=>{const h=call('createWindow',[ds,klass,0,0,style>>>16,style&65535,3,5,16,12,parent,0,0,0,0]);assert(h,'public window created');return h;};
    const mapsBefore=e.win16_handle_map_used();
    const parent=create(0x80000000),other=create(0x80000000);
    const horizontal=create(0x40000000,0x520,parent),vertical=create(0x40000001,0x520,parent);
    assert(e.win16_handle_map_used()>=mapsBefore+4,'real wide native HWND mappings');
    // Ordinary public control first; no minimum sentinel required here.
    setRange(parent,0,-17,123);position(parent,0,7,0);position(parent,0,-9,7);
    // Selectors permit independent RED probes before any production change.
    const probe=process.argv.find(v=>v.startsWith('--probe='))?.split('=')[1];
    if(probe==='pos'){setRange(parent,0,-32768,-1);position(parent,0,-32768,-9);position(parent,0,-7,-32768);}
    else if(probe==='hi'){setRange(parent,0,-32768,-32768);position(parent,0,-32768,-9);}
    else {setRange(parent,0,-32768,-1);position(parent,0,-32768,-9);position(parent,0,-7,-32768);}
    for(const [h,b]of [[parent,0],[parent,1],[other,0],[other,1],[horizontal,2],[vertical,2]]){
      let previous=short(call('getScrollPos',[h,b]));
      for(const [lo,hi,values]of [
        [-32768,-1,[-32768,-30000,-1]],[-32768,-32768,[-32768]],
        [-31,37,[-31,-1,0,19,37]],[0,32767,[0,23,32767]],[-32767,0,[-32767,-7,0]]]){
        setRange(h,b,lo,hi);
        for(const value of values){position(h,b,value,previous);previous=value;}
      }
      setRange(h,b,0,100);position(h,b,29,previous);
    }
    const isolated=[[parent,0,-13,17,7],[parent,1,-29,41,-9],
      [other,0,0,32767,32767],[other,1,-32768,-1,-32768],
      [horizontal,2,-32768,-32768,-32768],[vertical,2,-7,11,3]];
    for(const [h,b,lo,hi,value]of isolated){setRange(h,b,lo,hi);position(h,b,value,29);}
    for(const [h,b,lo,hi,value]of isolated){
      range(h,b,[lo,hi]);assert.equal(short(call('getScrollPos',[h,b])),value,'distinct bar/window isolation');
    }
    range(parent,0,[-13,17],0,65534);
    // Independent nullable far outputs retain the other two-byte result/guards.
    write16(data+0x650,0xa5a5);call('getScrollRange',[parent,0,0,0,ds,0x650]);assert.equal(short(read16(data+0x650)),17);
    write16(data+0x650,0xa5a5);call('getScrollRange',[parent,0,ds,0x650,0,0]);assert.equal(short(read16(data+0x650)),-13);
    // Allocate a real separate selector: hard-coding DS cannot satisfy this.
    const output=call('globalAlloc',[0,0,64]);assert(output);assert.notEqual(output,ds);
    const out=e.win16_far_to_guest(output,0);assert(out);
    for(let i=0;i<64;i++)e.guest_write8(out+i,0xa5);
    const dsBefore=readBytes(data+1,20);
    call('getScrollRange',[parent,0,output,1,output,11]);
    assert.deepEqual([short(read16(out+1)),short(read16(out+11))],[-13,17],'independent allocated far selector');
    assert.deepEqual(readBytes(data+1,20),dsBefore,'caller DS output decoy untouched');
    for(let i=0;i<64;i++)if(![1,2,11,12].includes(i))assert.equal(e.guest_read8(out+i),0xa5,'allocated output perimeter');
    assert.equal(call('globalFree',[output]),0,'public output allocation released');
    call('destroyWindow',[horizontal]);
    for(const h of [0,0x42,0xffff,horizontal]){
      assert.equal(call('setScrollPos',[h,0,-32768,0]),0,'invalid/deleted previous position existing policy');
      call('setScrollRange',[h,0,-32768,-1,0]);
      assert.equal(call('getScrollPos',[h,0]),0,'invalid/deleted position existing policy');
      range(parent,0,[-13,17]);range(other,1,[-32768,-1]);
    }
    call('destroyWindow',[vertical]);call('destroyWindow',[other]);call('destroyWindow',[parent]);
    assert.equal(e.guest_span_cursor_bytes(),0);
    assert.equal(failures.length,0,'collected semantic failures');
    console.log(JSON.stringify({result:'PASS',calls,queries,moduleSha256:hash(bytes),fixtureSha256:hash(f.b)}));
  }finally{h.hostCtx.stopAudio?.();}
}
function observation(file, source) {
  if(file==='13-exports.wat')return source+'\n(global $test_scroll_arg2 (mut i32) (i32.const 0))\n(func (export "test_scroll_arg2") (result i32) (global.get $test_scroll_arg2))\n(global $test_scroll_arg3 (mut i32) (i32.const 0))\n(func (export "test_scroll_arg3") (result i32) (global.get $test_scroll_arg3))\n';
  if(file==='09a5b-handlers-window-late.wat')for(const name of ['SetScrollPos','SetScrollRange']){
    const start=source.indexOf('(func $handle_'+name+' '),at=source.indexOf('    ;; NULL',start);
    assert(start>=0&&at>start,'observed real handler found');
    source=source.slice(0,at)+'    (global.set $test_scroll_arg2 (local.get $arg2))\n    (global.set $test_scroll_arg3 (local.get $arg3))\n'+source.slice(at);
  }
  return source;
}
async function main(){const observe=process.argv.includes('--observe');assert(!observe||process.argv.includes('--source'),'observation requires current source');const tailCalls=!process.argv.includes('--compat');const bytes=process.argv.includes('--source')?compileSrcWasm(observe?observation:undefined,{tailCalls}):fs.readFileSync(tailCalls?'build/wine-assembly.wasm':'build/wine-assembly.compat.wasm');await run(bytes,{observe});}
if(require.main===module)main().catch(e=>{console.error(e);process.exitCode=1;});
module.exports={image,run,observation};
