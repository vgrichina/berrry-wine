'use strict';

// Authored NE imports, no game assets or retained observations. Default: shipped
// module. --source compiles the actual full source closure in RAM; --compat
// selects the other shipped compiler mode. Neither mode writes a module.
// Microsoft Windows 3.1 SDK WINDOWS.H: LONG WINAPI GetMessageTime(void).
// WINAPI = _far _pascal; Microsoft C 6.0 section 12.8: LONG in DX:AX.
// Only the maintained host get_ticks seam is controlled, never message state.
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
    ['query', 120, [], 1], ['query2', 120, [], 1], ['ticks', 13, [], 1],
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
  let ticks = 0x12345678;
  const h = await bootRenderHarness({ fonts: 'none', width: 32, height: 32,
    prebuiltModule: new WebAssembly.Module(bytes),
    extraHostOverrides: { get_ticks: () => ticks },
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
      const before = Buffer.from(Array.from({ length: 34 }, (_, i) => e.guest_read8(msg - 8 + i)));
      assert.equal(call(entry), expected >>> 0, 'full LONG DX:AX timestamp');
      assert.deepEqual(Buffer.from(Array.from({ length: 34 }, (_, i) => e.guest_read8(msg - 8 + i))),
        before, 'no-argument query leaves guarded MSG unchanged');
    }
    function post(message, wp, lp) {
      assert.equal(call('post', [0, message, wp, lp >>> 16, lp & 0xffff]) & 0xffff, 1);
    }
    function retrieve(name, message, remove, expectedTime, wp, lp) {
      for (let i = -8; i < 26; i++) e.guest_write8(msg + i, 0xa5);
      const args = [ds, 0x100, 0, message, message];
      if (name === 'peek') args.push(remove);
      assert.equal(call(name, args) & 0xffff, 1, 'retrieves public queued message');
      assert.equal(read16(msg), 0);
      assert.equal(read16(msg + 2), message);
      assert.equal(read16(msg + 4), wp);
      assert.equal(e.guest_read32(msg + 6) >>> 0, lp >>> 0);
      assert.equal(e.guest_read32(msg + 10) >>> 0, expectedTime >>> 0, 'MSG16 time DWORD');
      for (let i = -8; i < 0; i++) assert.equal(e.guest_read8(msg + i), 0xa5);
      for (let i = 18; i < 26; i++) assert.equal(e.guest_read8(msg + i), 0xa5);
      query(expectedTime);
    }
    // Avoid asserting undefined initial GetMessageTime state. Establish it by
    // actual public PostMessage -> Get/Peek, with opaque full-width payloads.
    post(0x501, 0x7654, 0xfedcba98);
    post(0x502, 0xabcd, 0x12345678);
    ticks = 0x23456789;
    retrieve('peek', 0x501, 0, ticks, 0x7654, 0xfedcba98);
    ticks = 0x3456789a;
    query(0x23456789, 'query2'); query(0x23456789);
    assert.equal(call('ticks'), ticks, 'independent current clock differs from retained timestamp');
    // The existing backend samples time at every successful retrieval, even
    // PM_NOREMOVE. This pins emulator policy, not historical creation-time parity.
    retrieve('peek', 0x501, 0, ticks, 0x7654, 0xfedcba98);
    ticks = 0x89abcdef;
    retrieve('peek', 0x501, 1, ticks, 0x7654, 0xfedcba98);
    ticks = 0x98765432;
    assert.equal(call('peek', [ds, 0x100, 0, 0x501, 0x501, 0]) & 0xffff, 0,
      'removed message is no longer available');
    query(0x89abcdef, 'query2');
    retrieve('get', 0x502, 1, ticks, 0xabcd, 0x12345678);
    ticks = 0xabcdef01;
    query(0x98765432); query(0x98765432, 'query2');
    assert.equal(call('peek', [ds, 0x100, 0, 0x502, 0x502, 1]) & 0xffff, 0);
    query(0x98765432);
    assert.equal(e.get_post_queue_count(), 0, 'both posted messages consumed');
    // Queue partitions are per thread, whereas existing last_msg_time is an
    // instance global. Preserve that backend policy; this is not a Windows
    // per-thread parity claim and does not synthesize private timestamp state.
    for (const stamp of [0x00010000, 0x80000000, 0xffffffff, 0]) {
      post(0x504, 0xfedc, 0x98765432);
      ticks = stamp;
      retrieve('get', 0x504, 1, stamp, 0xfedc, 0x98765432);
      ticks = (stamp + 0x10203) >>> 0;
      query(stamp, 'query2');
    }
    const tid = e.get_current_thread_id(), other = tid === 1 ? 2 : 1;
    e.set_current_thread_id(other);
    query(0);
    post(0x503, 0x3210, 0x76543210);
    e.set_current_thread_id(tid);
    assert.equal(call('peek', [ds, 0x100, 0, 0x503, 0x503, 0]) & 0xffff, 0,
      'another thread queued message is not retrieved');
    query(0);
    e.set_current_thread_id(other);
    ticks = 0xfedcba98;
    retrieve('get', 0x503, 1, ticks, 0x3210, 0x76543210);
    e.set_current_thread_id(tid);
    ticks = 0x10203040;
    query(0xfedcba98, 'query2');
    console.log(JSON.stringify({ result: 'PASS', calls, moduleSha256: hash(bytes),
      fixtureSha256: hash(f.b), source: process.argv.includes('--source'),
      tailCalls: !process.argv.includes('--compat') }));
  } finally { h.hostCtx.stopAudio?.(); }
}
// Existing production PE/NE loader and invocation path proves both public
// consumers observe the same backend state. No private handler export is added.
async function runMixed(bytes) {
  const { MiniPe } = require('./helpers/mini-pe');
  const { neLifecycleImage } = require('./helpers/ne-lifecycle-image');
  const { createNeLifecycle } = require('../lib/ne-lifecycle');
  const { invokeNeEntrySync } = require('../lib/ne-invoke');
  let ticks = 0x1234fedc;
  const h = await bootRenderHarness({ fonts: 'none', width: 16, height: 16,
    prebuiltModule: new WebAssembly.Module(bytes),
    extraHostOverrides: { get_ticks: () => ticks } });
  try {
    const e = h.exports;
    const p = new MiniPe({ imports: { 'USER32.dll':
      ['PostMessageA', 'PeekMessageA', 'GetMessageTime'] } });
    p.data('msg', 28); p.label('entry'); p.ret();
    const pe = p.build('entry');
    new Uint8Array(h.memory.buffer).set(pe, e.get_staging());
    assert(checkLoadPeEntry(e.load_pe(pe.length)));
    const stack = (e.guest_stack_alloc(65536) >>> 0) + 65000;
    const rd = a => e.guest_read32(a) >>> 0;
    const wr = (a,v) => e.guest_write32(a,v >>> 0);
    function api(name, args = []) {
      e.clear_yield(); e.set_esp(stack); wr(stack,0);
      args.forEach((v,i) => wr(stack + 4 + 4*i,v));
      wr(stack + 4 + args.length*4,0xa5a5a5a5);
      e.set_eip(rd(p.iat.get(name)));
      for (let n=0;n<32 && e.get_eip();n++) e.run(64);
      assert.equal(e.get_eip(),0,'public Win32 API returns');
      assert.equal(e.get_esp(),stack + 4 + args.length*4,'Win32 stdcall cleanup');
      assert.equal(rd(stack + 4 + args.length*4),0xa5a5a5a5);
      return e.get_eax() >>> 0;
    }
    const ne = neLifecycleImage({ importEntry: { module: 'USER', symbol: 120 }, importInValue: true });
    const lifecycle = createNeLifecycle(e,h.memory,[['MSGTIME',ne]]);
    e.set_esp(stack);
    const id = lifecycle.load('MSGTIME'), target = lifecycle.lookup(id,'VALUE');
    const ds = e.win16_bridge_module_data(id);
    const query16 = () => invokeNeEntrySync(e,{target,ds,instance:ds||id,heap:0,module:id},
      {maxBlocks:2048,sliceBlocks:64}) >>> 0;
    assert.equal(api('PostMessageA',[0,0x561,0xabcd,0x89abcdef]),1);
    ticks = 0x89ab1234;
    assert.equal(api('PeekMessageA',[p.addr('msg'),0,0x561,0x561,0]),1);
    assert.equal(rd(p.addr('msg')+16),0x89ab1234);
    ticks = 0x76543210;
    assert.equal(query16(),0x89ab1234,'Win16 observes Win32 public retrieval');
    assert.equal(api('GetMessageTime'),0x89ab1234,'Win32 observes retained timestamp after Win16 consumer');
    assert.equal(api('PeekMessageA',[p.addr('msg'),0,0x561,0x561,1]),1);
    assert.equal(query16(),0x76543210,'second Win32 removal updates Win16 consumer');
    ticks = 0xfedcba98;
    assert.equal(query16(),0x76543210,'mixed repeated query does not sample current clock');
    assert.equal(api('GetMessageTime'),0x76543210);
    lifecycle.release(id);
    console.log('PASS mixed public Win32 retrieval/Win16 USER120/Win32 GetMessageTime shared backend');
  } finally { h.hostCtx.stopAudio?.(); }
}
async function main() {
  const tailCalls = !process.argv.includes('--compat');
  const bytes = process.argv.includes('--source') ? compileSrcWasm(undefined, { tailCalls })
    : fs.readFileSync(tailCalls ? 'build/wine-assembly.wasm' : 'build/wine-assembly.compat.wasm');
  await run(bytes);
  await runMixed(bytes);
}
if (require.main === module) main().catch(error => { console.error(error); process.exitCode = 1; });
module.exports = { image, run, runMixed };
