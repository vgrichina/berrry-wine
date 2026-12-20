'use strict';

// Public NE deferred-position regression. Microsoft SDK3 vol1 specifies
// ordinary int X/Y for DeferWindowPos, distinct creation defaults;
// vol2 defines int as signed16. Historical End returns void. No pixels.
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
    ['begin',259,[0x300],1],
    ['defer',260,Array.from({length:8},(_,i)=>0x300+i*2),1],
    ['end',261,[0x300],1],
    ['bind',136,[0x300,0x302,0x304,0x306],1],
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
  // One uninterrupted NE caller uses returned AX directly for Defer, then
  // the newest returned HDWP for End. Public queries bracket End in guest code.
  entries.sequence=code.length;
  emit(0x8c,0xd8,0x8e,0xe0,0x8c,0xc0,0x8e,0xe8);
  emit(0x8c,0x26);word(0x320);emit(0x8c,0x2e);word(0x322);
  emit(0x6a,1);api(259);emit(0xa3);word(0x330);
  emit(0x50);for(let i=0;i<7;i++)pushMem(0x300+i*2);
  api(260);emit(0xa3);word(0x332);
  pushMem(0x300);emit(0x1e,0x68);word(0x900);api(32);emit(0xa3);word(0x334);
  pushMem(0x332);api(261);
  pushMem(0x300);emit(0x1e,0x68);word(0x910);api(32);emit(0xa3);word(0x336);
  emit(0x8c,0x26);word(0x324);emit(0x8c,0x2e);word(0x326);
  emit(0x66,0xa3);word(0x310);emit(0x66,0x89,0x16);word(0x314);
  emit(0xc7,0x06);word(0x31e);word(0x600d);emit(0xeb,0xfe);
  entries.callback=code.length;
  // Real far Pascal procedure records notification order and preserves BX/BP.
  emit(0x55,0x89,0xe5,0x53,0x8b,0x1e,0x00,0x08,0x8b,0x46,0x0c,
    0x89,0x87,0x02,0x08,0x83,0xc3,0x02,0x89,0x1e,0x00,0x08,
    0x5b,0x31,0xc0,0x31,0xd2,0x5d,0xca,0x0a,0x00);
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
    function call(name, args) {
      const windowLifecycle = name === 'createWindow' || name === 'destroyWindow' || name === 'end' || name === 'bind' || name === 'sequence';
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
        const expected = (name === 'createWindow' || name === 'destroyWindow' || name === 'sequence' || (name === 'end' && e.guest_read32(data + 0x310) === 1)) && reg === 'edx' ? 0 : value >>> 0;
        if(name==='bind' && reg==='edx') assert.equal(e.get_edx() >>> 16,0,'SetWindowLong returns DX:AX');
        else assert.equal(e['get_' + reg]() >>> 0, expected, name + ' preserves ' + reg);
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
      if(name==='begin'||name==='defer')assert(result<=65535,'public HDWP result is a WORD');
      calls+=name==='sequence'?5:1;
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
    const flags=0x1d; // NOSIZE | NOZORDER | NOREDRAW | NOACTIVATE.
    let current=[11,13,19,19];
    // Every Defer result, rather than its predecessor, supplies the next call.
    const begin=n=>{const b=call('begin',[n]);assert(b,'public Begin returns mapped HDWP');return b;};
    const defer=(b,w,x,y,f=flags)=>call('defer',[b,w,0x42,x,y,2,3,f]);
    const end=b=>call('end',[b]); // SDK3 End is void; BOOL below is existing emulator policy only.
    const minFirst=process.argv.includes('--y-first')?[[19,-32768],[-32768,17]]:[[-32768,17],[19,-32768]];
    for(const [x,y] of [[-7,17],[19,-9],...minFirst,[32767,11],[13,32767],[-23,-31],[29,37]]){
      let b=begin(1);const before=moves.length;
      rect(popup,current,0x701);const old=readBytes(data+0x701,8);
      b=defer(b,popup,x,y);assert(b,'Defer returns next HDWP');
      assert.equal(moves.length,before,'Defer has no native geometry commit');
      // Optional read-only queue observation rules out modulo16 aliasing of
      // unsigned delegation. Public geometry assertions remain independent.
      if(e.test_defer_field) assert.deepEqual([0,1,2,3,4].map(i=>e.test_defer_field(b,i)),
        [x,y,2,3,flags],'signed queued native coordinates and unchanged size/flags');
      rect(popup,current);assert.deepEqual(readBytes(data+0x701,8),old,'Defer preserves old RECT output');
      end(b);
      current=[x,y,short(x+8),short(y+6)];rect(popup,current);
      assert.deepEqual(readBytes(data+0x701,8),old,'End preserves old RECT output');
      assert.deepEqual(moves.at(-1).slice(1,3),[x,y],'signed native deferred position arguments');
      assert(moves.at(-1)[5]&8,'deferred commit suppresses repaint');
    }
    for(const [x,y] of [[-17,23],[-32768,17],[19,-32768]]){
      for(const off of [0x900,0x910])for(let i=-2;i<10;i++)e.guest_write8(data+off+i,0xa5);
      call('sequence',[popup,0x42,x,y,2,3,flags]);
      assert(read16(data+0x330)&&read16(data+0x332),'uninterrupted guest stores both returned HDWPs');
      assert.equal(read16(data+0x334),1);assert.equal(read16(data+0x336),1);
      assert.deepEqual([0,2,4,6].map(i=>short(read16(data+0x900+i))),current,'guest public pre-End RECT');
      current=[x,y,short(x+8),short(y+6)];
      assert.deepEqual([0,2,4,6].map(i=>short(read16(data+0x910+i))),current,'guest public post-End RECT');
      for(const off of [0x900,0x910])for(const i of [-2,-1,8,9])assert.equal(e.guest_read8(data+off+i),0xa5,'guest sequence RECT guards');
      queries+=2;
    }
    // Separate collecting batches, capacity growth, per-entry ordering and independent commit.
    let a=begin(1),b=begin(0);assert.notEqual(a,b);
    a=defer(a,popup,-31,17);a=defer(a,popup,19,-37);b=defer(b,parent,-41,-53);
    rect(popup,current);rect(parent,[41,53,121,123]);
    let before=moves.length;end(a);
    assert.deepEqual(moves.slice(before).map(v=>v.slice(1,3)),[[-31,17],[19,-37]],'queued entry order');
    current=[19,-37,27,-31];rect(popup,current);rect(parent,[41,53,121,123]);
    end(b);rect(parent,[-41,-53,39,17]);rect(child,[-38,-48,-30,-42]);rect(popup,current);
    // Child coordinates are parent-client; owned popup remains screen-relative.
    for(const [x,y] of [...minFirst,[32767,11],[13,32767],[-23,-31],[29,37]]){
      b=begin(1);b=defer(b,child,x,y);end(b);
      rect(child,[short(-41+x),short(-53+y),short(-33+x),short(-47+y)]);rect(popup,current);
    }
    // NOMOVE has distinct ignored position; NOSIZE uses 2x3 inputs against real 8x6.
    b=begin(1);b=defer(b,popup,101,103,flags|2);end(b);rect(popup,current);
    // Empty End, consumed handles and wrong-type handles retain established policy.
    b=begin(0);assert.equal(end(b),1,'existing empty-End success policy');
    assert.equal(end(b),0,'consumed batch rejected before reuse');
    assert.equal(defer(b,popup,7,9),0,'consumed Defer rejected before reuse');
    assert.equal(end(popup),0,'HWND is not HDWP');rect(popup,current);
    assert.equal(defer(popup,popup,7,9),0,'wrong-kind Defer leaves HWND mapping');rect(popup,current);
    assert.equal(call('begin',[-1]),0,'negative count policy unchanged');
    assert.equal(call('begin',[-32768]),0,'minimum count still rejected');
    for(const bad of [0,0x42,0xffff]){
      b=begin(1);b=defer(b,popup,7,9);const original=b;
      assert.equal(defer(b,bad,19,23),0,'invalid HWND aborts batch');
      assert.equal(end(original),0,'aborted HDWP retired');rect(popup,current);
    }
    for(const invalid of [0,0x42,0xffff]){
      assert.equal(end(invalid),0,'invalid HDWP End rejected');
      assert.equal(defer(invalid,popup,7,9),0,'invalid HDWP Defer rejected');rect(popup,current);
    }
    // End validates all entries before committing the first live sibling.
    const sibling=create(0x40000000,13,15,8,6,parent);
    b=begin(1);b=defer(b,sibling,7,9);b=defer(b,child,7,9);call('destroyWindow',[child]);
    before=moves.length;assert.equal(end(b),0,'deleted queued HWND rejects End');
    assert.equal(moves.length,before,'deleted target prevents first live entry commit');rect(popup,current);
    rect(sibling,[-28,-38,-20,-32]);
    const replacement=create(0x40000000,3,5,8,6,parent);
    assert.equal(replacement,child,'existing narrow HWND slot reuse policy');
    rect(replacement,[-38,-48,-30,-42]);call('destroyWindow',[replacement]);
    b=begin(0);const consumed=b;end(b);b=begin(0);
    assert.equal(b,consumed,'existing narrow HDWP slot reuse policy');
    // Once reused, the numeric WORD names the new batch, with no generation promise.
    b=defer(consumed,popup,7,9);assert(b);end(b);current=[7,9,15,15];rect(popup,current);
    call('destroyWindow',[sibling]);
    for(let i=0;i<16;i++){b=begin(0);end(b);} // bounded repository reclaimed.
    // Public subclass installation; ordinary small positions isolate callback ordering.
    write16(data+0x800,0);call('bind',[popup,-4,savedSegments[0],f.entries.callback]);
    b=begin(1);b=defer(b,popup,7,9);b=defer(b,popup,11,13);
    assert.equal(read16(data+0x800),0,'no far callback during collecting');
    end(b);
    assert.deepEqual([0,2,4,6].map(i=>read16(data+0x802+i)),[0x46,0x47,0x46,0x47],
      'each changing/changed callback finishes in queue order before End returns');
    assert.equal(read16(data+0x800),8,'exact callback count');
    rect(popup,[11,13,19,19]);
    call('destroyWindow',[popup]);call('destroyWindow',[parent]);
    assert.equal(e.guest_span_cursor_bytes(),0);
    console.log(JSON.stringify({result:'PASS',calls,queries,moduleSha256:hash(bytes),fixtureSha256:hash(f.b)}));
  }finally{h.hostCtx.stopAudio?.();}
}
const queueObservationWat=`
  (func (export "test_defer_field") (param $handle i32) (param $field i32) (result i32)
    (local $record i32) (local $entries i32)
    (local.set $record (call $hdwp_find (call $win16_h32 (local.get $handle))))
    (local.set $entries (call $gl32 (i32.add (local.get $record) (i32.const 4))))
    (call $gl32 (i32.add (local.get $entries)
      (i32.add (i32.const 8) (i32.shl (local.get $field) (i32.const 2))))))
`;
async function main(){const tailCalls=!process.argv.includes('--compat');const bytes=process.argv.includes('--source')?compileSrcWasm(process.argv.includes('--observe-queue')?(file,s)=>file==='13-exports.wat'?s+queueObservationWat:s:undefined,{tailCalls}):fs.readFileSync(tailCalls?'build/wine-assembly.wasm':'build/wine-assembly.compat.wasm');await run(bytes);}
if(require.main===module)main().catch(e=>{console.error(e);process.exitCode=1;});
module.exports={image,run,queueObservationWat};
