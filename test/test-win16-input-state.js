'use strict';

// Public imported USER335; Win98 shared USER queue classification.
// https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-getinputstate
// Host check_input is controlled; no private guest input-state writes/exports.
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
    ['query',335,[],1],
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
  let event=0,polls=0;
  const h = await bootRenderHarness({ fonts: 'none', width: 32, height: 32,
    prebuiltModule: new WebAssembly.Module(bytes),
    extraHostOverrides: { check_input:()=>{polls++;const result=event;event=0;return result;},
      check_input_hwnd:()=>0,check_input_lparam:()=>0x00160015 },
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
      return read16(data + 0x310);
    }
    const ds=e.get_sreg_ds();
    assert.equal(call('query'),0,'empty queue');
    assert.equal(call('post',[0,0x500,0x1234,0xabcd,0x5678]),1);
    assert.equal(call('query'),0,'ordinary posted messages are not device input');
    assert.equal(call('peek',[ds,0x100,0,0x500,0x500,1]),1);
    for(const msg of [0x100,0x101,0x104,0x105,0x201,0x202,0x204,0x205]){
      event=(65<<16)|msg;
      assert.equal(call('query'),1,'native keyboard/button pending '+msg);
      const before=polls;
      assert.equal(call('query'),1,'repeated query retains pending input');
      assert.equal(polls,before,'cached input is not destructively probed twice');
      // Actual public retrieval owns removal/routing, with no private reset.
      assert.equal(call('peek',[ds,0x100,0,0,0,1]),1);
      assert.equal(read16(data+0x102),msg,'pending message survives query intact');
      assert.equal(call('query'),0,'input drained by PeekMessage');
    }
    event=0x200;
    assert.equal(call('query'),0,'mouse movement is not Win98 button/keyboard work');
    call('peek',[ds,0x100,0,0,0,1]);
    assert.equal(call('query'),0);
    assert.equal(e.get_post_queue_count(),0);
    console.log(JSON.stringify({result:'PASS',calls,polls,moduleSha256:hash(bytes),fixtureSha256:hash(f.b)}));
  }finally{h.hostCtx.stopAudio?.();}
}
async function main(){const tailCalls=!process.argv.includes('--compat');const bytes=process.argv.includes('--source')?compileSrcWasm(undefined,{tailCalls}):fs.readFileSync(tailCalls?'build/wine-assembly.wasm':'build/wine-assembly.compat.wasm');await run(bytes);}
if(require.main===module)main().catch(e=>{console.error(e);process.exitCode=1;});
module.exports={image,run};
