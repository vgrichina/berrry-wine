'use strict';

// SCW-imported public Win16 GDI58 and GDI441 bridges, authored NE only.
// Win3 SDK COLORREF is DWORD; BITMAPINFOHEADER uses the existing 40-byte layout.
// https://www.pcjs.org/documents/books/mspl13/win/w3sdkr1/#createhatchbrush
// https://www.pcjs.org/documents/books/mspl13/win/w3sdkr1/#getdibits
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
  b.writeUInt16LE(3,0x80+0x1e); b.writeUInt16LE(12,0x80+0x94);
  b[0x80+0xbc]=3; b.write('GDI',0x80+0xbd);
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
    ['hatch',58,[0x300,0x302,0x304],3],
    ['getObject',82,[0x300,0x302,0x304,0x306],3],
    ['delete',69,[0x300],3],
    ['createDib',442,Array.from({length:10},(_,i)=>0x300+i*2),3],
    ['getDib',441,Array.from({length:9},(_,i)=>0x300+i*2),3],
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
      assert.equal(e.win16_thunk_module(off), {1:2,2:1,3:3}[r.module], 'public module binding');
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

    const ds=e.get_sreg_ds(),read=(p,n)=>Buffer.from(Array.from({length:n},(_,i)=>e.guest_read8(p+i)));
    function fill(off,n,v=0xa5){for(let i=0;i<n;i++)e.guest_write8(data+off+i,v);}
    for(const style of [0,1,2,3,4,5]){
      const color=0x00123456+style*0x00110101;
      const brush=call('hatch',[style,color>>>16,color&65535]);assert(brush&&brush<=65535);
      fill(0x5f8,24);
      assert.equal(call('getObject',[brush,8,ds,0x600]),8);
      const expected=Buffer.alloc(8);expected.writeUInt16LE(2);expected.writeUInt32LE(color,2);expected.writeUInt16LE(style,6);
      assert.deepEqual(read(data+0x600,8),expected,'real LOGBRUSH style/COLORREF/hatch');
      assert.deepEqual(read(data+0x5f8,8),Buffer.alloc(8,0xa5));
      assert.deepEqual(read(data+0x608,8),Buffer.alloc(8,0xa5));
      assert.equal(call('delete',[brush]),1,'returned mapped brush can be deleted');
    }
    for(const style of [6,0xffff])assert.equal(call('hatch',[style,0,0x1234]),0,'invalid hatch style rejected by native GDI');
    const info=Buffer.alloc(40);info.writeUInt32LE(40);info.writeInt32LE(2,4);info.writeInt32LE(2,8);
    info.writeUInt16LE(1,12);info.writeUInt16LE(24,14);
    const pixels=Buffer.from('1122334455660000778899aabbcc0000','hex');
    info.forEach((v,i)=>e.guest_write8(data+0x600+i,v));pixels.forEach((v,i)=>e.guest_write8(data+0x680+i,v));
    const bitmap=call('createDib',[0,ds,0x600,0,4,ds,0x680,ds,0x600,0]);assert(bitmap&&bitmap<=65535);
    for(const [start,count,expected] of [[0,2,pixels],[1,1,pixels.subarray(8)]]){
      fill(0x6f8,32);fill(0x5f8,8);fill(0x628,8);
      assert.equal(call('getDib',[0,bitmap,start,count,ds,0x700,ds,0x600,0]),count,'actual scanlines copied');
      // DIB row padding has no pixel meaning and is unspecified. Compare
      // six BGR bytes per row; the outer guards still bound the complete DIB.
      for(let row=0;row<count;row++)assert.deepEqual(read(data+0x700+row*8,6),
        expected.subarray(row*8,row*8+6),'public bitmap pixel readback');
      assert.deepEqual(read(data+0x6f8,8),Buffer.alloc(8,0xa5));
      assert.deepEqual(read(data+0x700+expected.length,8),Buffer.alloc(8,0xa5));
      assert.deepEqual(read(data+0x5f8,8),Buffer.alloc(8,0xa5));
      assert.deepEqual(read(data+0x628,8),Buffer.alloc(8,0xa5));
      assert.equal(e.guest_read32(data+0x600),40);assert.equal(e.guest_read32(data+0x604),2);
      assert.equal(read16(data+0x60e),24);
    }
    assert.equal(call('getDib',[0,0,0,2,ds,0x700,ds,0x600,0]),0,'invalid bitmap rejected');
    assert.equal(call('delete',[bitmap]),1);
    assert.equal(e.guest_span_cursor_bytes(),0);
    console.log(JSON.stringify({result:'PASS',calls,moduleSha256:hash(bytes),fixtureSha256:hash(f.b)}));
  }finally{h.hostCtx.stopAudio?.();}
}
async function main(){const tailCalls=!process.argv.includes('--compat');const bytes=process.argv.includes('--source')?compileSrcWasm(undefined,{tailCalls}):fs.readFileSync(tailCalls?'build/wine-assembly.wasm':'build/wine-assembly.compat.wasm');await run(bytes);}
if(require.main===module)main().catch(e=>{console.error(e);process.exitCode=1;});
module.exports={image,run};
