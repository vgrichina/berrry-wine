'use strict';

// Public NE USER119, authored fixture only; guest API compatibility.
// Windows 3.0 SDK GetMessagePos: last retrieved message screen coordinates.
// https://www.pcjs.org/documents/books/mspl13/win/w3sdkr1/#getmessagepos
// No private message-state writes or handler exports.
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
    ['query', 119, [], 1], ['query2', 119, [], 1],
    ['post', 110, [0x300, 0x302, 0x304, 0x306, 0x308], 1],
    ['peek', 109, [0x300, 0x302, 0x304, 0x306, 0x308, 0x30a], 1],
    ['get', 108, [0x300, 0x302, 0x304, 0x306, 0x308], 1],
  ]) {
    entries[name] = code.length;
    args.forEach(pushMem);
    emit(0x8c, 0x26); word(0x320); emit(0x8c, 0x2e); word(0x322); // FS/GS
    api(ordinal, module);
    emit(0x8c, 0x26); word(0x324); emit(0x8c, 0x2e); word(0x326);
    // Observe only the documented WORD halves of the LONG result, DX:AX.
    emit(0xa3); word(0x310); emit(0x89, 0x16); word(0x312);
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
      assert.equal(e.win16_thunk_module(off), r.module === 1 ? 2 : 3, 'public module binding');
      assert.equal(e.win16_thunk_ordinal(off), r.ordinal, 'public ordinal binding');
    }
    const stack = e.get_esp(), segments = ['cs', 'ds', 'es', 'ss'];
    const savedSegments = segments.map(n => e['get_sreg_' + n]());
    const guards = { ebx: 0x13572468, ecx: 0x24681357,
      ebp: 0x3579468a, esi: 0x468a579b, edi: 0x579b68ac };
    let calls = 0;
    function call(name, args = []) {
      args.forEach((v, i) => write16(data + 0x300 + i * 2, v));
      write16(data + 0x31e, 0);
      e.set_esp(stack); e.set_eax(0xfacea55a); e.set_edx(0x89abcdef);
      for (const [reg, value] of Object.entries(guards)) e['set_' + reg](value);
      // Only args + far return may touch the caller's stack. This leaves an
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
      for (const [reg, value] of Object.entries(guards))
        assert.equal(e['get_' + reg]() >>> 0, value >>> 0, name + ' preserves ' + reg);
      assert.deepEqual(segments.map(n => e['get_sreg_' + n]()), savedSegments, name + ' preserves selectors');
      assert.equal(read16(data + 0x324), read16(data + 0x320), name + ' FS');
      assert.equal(read16(data + 0x326), read16(data + 0x322), name + ' GS');
      for (let i = -48; i < -4 - 2 * args.length; i++)
        assert.equal(e.guest_read8(stack + i), 0xa5, name + ' lower stack canary');
      for (let i = 0; i < 16; i++)
        assert.equal(e.guest_read8(stack + i), 0xa5, name + ' upper stack canary');
      calls++;
      return e.guest_read32(data + 0x310) >>> 0;
    }
    const ds = e.get_sreg_ds(), msg = data + 0x100;
    function query(expected, entry = 'query') {
      const before = Buffer.from(Array.from({length:34},(_,i)=>e.guest_read8(msg-8+i)));
      assert.equal(call(entry), expected >>> 0, 'full packed signed screen point DX:AX');
      assert.deepEqual(Buffer.from(Array.from({length:34},(_,i)=>e.guest_read8(msg-8+i))),before,
        'no-argument query preserves guarded MSG');
    }
    let retrieved=0;
    for (const [packed,x,y] of [[0x002affef,-17,42],[0x80007fff,32767,-32768],
      [0x7fff8000,-32768,32767],[0xffffffff,-1,-1],[0,0,0]]) {
      // A posted WM_MOUSEWHEEL has signed screen coordinates in lParam.
      // Ordinary public retrieval establishes state, never a private export.
      assert.equal(call('post',[0,0x020a,0,packed>>>16,packed&65535])&65535,1);
      for (const [entry,remove] of [['peek',0],['peek',1]]) {
        for(let i=-8;i<26;i++)e.guest_write8(msg+i,0xa5);
        assert.equal(call(entry,[ds,0x100,0,0x020a,0x020a,remove])&65535,1);
        assert.equal(read16(msg+2),0x020a);
        assert.equal(e.guest_read32(msg+6)>>>0,packed>>>0);
        assert.equal((read16(msg+14)<<16)>>16,x,'signed MSG16 point.x');
        assert.equal((read16(msg+16)<<16)>>16,y,'signed MSG16 point.y');
        for(let i=-8;i<0;i++)assert.equal(e.guest_read8(msg+i),0xa5);
        for(let i=18;i<26;i++)assert.equal(e.guest_read8(msg+i),0xa5);
        query(packed);
        h.renderer._setMousePoint(19,23);
        query(packed,'query2');
        h.renderer._setMousePoint(1,2);
        query(packed);
        retrieved++;
      }
      assert.equal(call('peek',[ds,0x100,0,0x020a,0x020a,1])&65535,0);
      query(packed,'query2');
      assert.equal(call('post',[0,0x020a,0,packed>>>16,packed&65535])&65535,1);
      assert.equal(call('get',[ds,0x100,0,0x020a,0x020a])&65535,1);
      query(packed);retrieved++;
    }
    assert.equal(e.get_post_queue_count(),0);
    console.log(JSON.stringify({result:'PASS',calls,retrieved,moduleSha256:hash(bytes),fixtureSha256:hash(f.b)}));
  } finally { h.hostCtx.stopAudio?.(); }
}
async function main(){
  const tailCalls=!process.argv.includes('--compat');
  const bytes=process.argv.includes('--source')?compileSrcWasm(undefined,{tailCalls}):
    fs.readFileSync(tailCalls?'build/wine-assembly.wasm':'build/wine-assembly.compat.wasm');
  await run(bytes);
}
if(require.main===module)main().catch(error=>{console.error(error);process.exitCode=1;});
module.exports={image,run};
