#!/usr/bin/env node
'use strict';
// Full production module; only test exports are appended. Guest SEH code
// runs in the interpreter, never as a modeled translation or host callback.
const { checkLoadPeEntry } = require('../lib/process-boot');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { compileSrcWasm } = require('./compile-src');
const { createHostImports } = require('../lib/host-imports');
const { SharedHeap, BASE } = require('../lib/shared-heap');
const { GUEST_BASE } = require('../lib/region-map.generated');
const extra = `
  (func (export "q_base") (param $v i32) (global.set $image_base (local.get $v)))
  (func (export "q_load") (param $p i32) (result i64) (call $gl64 (local.get $p)))
  (func (export "q_map") (param $p i32) (result i32)
    (call $virtual_map_commit (local.get $p) (i32.const 4096)))
  (func $q_seed_materialized (export "q_seed_materialized")
    (global.set $eip_redirected (i32.const 0))
    (global.set $fpu_top (i32.const 0)) (global.set $fpu_tag (i32.const 255))
    (global.set $fpu_raw_tag (i32.const 0))
    (call $fpu_set_phys (i32.const 0) (f64.const 42))
    ;; Start with coherent physical images, so the context continuation's
    ;; ordinary materialization is not mistaken for a destination update.
    ${Array.from({ length: 8 }, (_, i) => `(call $phys80_materialize (i32.const ${i}))`).join('\n    ')})
  (func (export "q_seed")
    (call $q_seed_materialized)
    (call $phys80_sync))
  (func (export "q_top") (result i32) (global.get $fpu_top))
  (func (export "q_tag") (result i32) (global.get $fpu_tag))
  (func (export "q_value") (result f64) (call $fpu_get (i32.const 0)))
  (func (export "q_redirect") (result i32) (global.get $eip_redirected))
  (func (export "q_set_redirect") (param $v i32) (global.set $eip_redirected (local.get $v)))
  (func (export "q_epoch") (result i32) (global.get $fault_sync_epoch))
  (func (export "q_valloc") (param $p i32) (param $size i32) (param $type i32) (result i32)
    (local $sp i32)
    (local.set $sp (i32.load offset=16 (global.get $reg_base)))
    (call $handle_VirtualAlloc (local.get $p) (local.get $size) (local.get $type)
      (i32.const 4) (i32.const 0) (i32.const 0))
    (i32.store offset=16 (global.get $reg_base) (local.get $sp))
    (i32.load (global.get $reg_base)))
  (func (export "q_vfree") (param $p i32) (result i32)
    (local $sp i32)
    (local.set $sp (i32.load offset=16 (global.get $reg_base)))
    (call $handle_VirtualFree (local.get $p) (i32.const 65536) (i32.const 16384)
      (i32.const 0) (i32.const 0) (i32.const 0))
    (i32.store offset=16 (global.get $reg_base) (local.get $sp))
    (i32.load (global.get $reg_base)))
  (func (export "q_thunk") (param $id i32) (result i32)
    (local $p i32)
    (local.set $p (i32.add (global.get $THUNK_BASE) (i32.mul (global.get $num_thunks) (i32.const 8))))
    (i32.store (local.get $p) (i32.const 0))
    (i32.store offset=4 (local.get $p) (local.get $id))
    (global.set $num_thunks (i32.add (global.get $num_thunks) (i32.const 1)))
    (call $update_thunk_end) (call $w2g (local.get $p)))
`;
async function main() {
  const moduleBytes = compileSrcWasm((n, s) => n === '13-exports.wat' ? s + extra : s);
  console.log('module sha256', require('node:crypto').createHash('sha256').update(moduleBytes).digest('hex'));
  const memory = new WebAssembly.Memory({ initial: 8192, maximum: 8192, shared: true });
  const heap = new SharedHeap();
  const ctx = { exports: null, getMemory: () => memory.buffer,
    sharedHeapOperation: (...args) => heap.call(...args.map(x => x >>> 0)) };
  const h = createHostImports(ctx).host;
  let faults = [], exits = [];
  Object.assign(h, { memory, log() {}, log_i32() {},
    exit(v) { exits.push(v >>> 0); },
    unmapped_trace(a, ip) { faults.push([a >>> 0, ip >>> 0]); } });
  const { instance } = await WebAssembly.instantiate(moduleBytes, { host: h });
  const e = ctx.exports = instance.exports;
  const image = fs.readFileSync(require('node:path').join(__dirname, 'binaries/notepad.exe'));
  new Uint8Array(memory.buffer).set(image, e.get_staging());
  assert(checkLoadPeEntry(e.load_pe(image.length)));
  const base = e.get_image_base() >>> 0, code = base + 0x3000;
  const handler = code + 0x100, filter = code + 0x180, body = code + 0x200;
  const frame = base + 0x2100, scope = frame + 64, fsSlot = frame + 128;
  const marker = frame + 192, sp = base + 0xd00000, sparse = 0x30000000;
  const le = v => [v & 255, v >>> 8 & 255, v >>> 16 & 255, v >>> 24 & 255];
  const poke = (p, v) => e.guest_write32(p, v);
  const put = (p, data) => data.forEach((v, i) => e.guest_write8(p + i, v));
  assert.equal(e.q_map(sparse) >>> 0, sparse);
  // Two mapped pages and an unmapped successor. First-page cases use a
  // separate wholly unmapped range; second-page cases retain a mapped prefix.
  assert.equal(e.q_map(sparse + 4096) >>> 0, sparse + 4096);
  put(filter, [0xb8, ...le(1), 0xc3]);
  put(body, [0xc7, 5, ...le(marker), ...le(1), 0xbc, ...le(sp), 0xc3]);
  const state = () => [e.q_top(), e.q_tag(), e.q_value(), e.get_fpu_cw(),
    e.get_fpu_sw(), e.get_fpu_raw_tags(), ...[
      [e.get_fpu_file_addr(), 128], [e.get_fpu_image_addr(), 20], [e.get_mmx_file_addr(), 64],
    ].map(([p, n]) => Buffer.from(memory.buffer, p >>> 0, n).toString('hex'))];
  // Prove the fixture failure: materialization publishes the bytes but leaves
  // stale bits until sync (also performed by run's epilogue). Only that mask
  // changes; a baseline taken before sync would falsely blame the guest FLD.
  e.q_seed_materialized();
  const materialized = state();
  const metadata = new DataView(memory.buffer, e.get_fpu_image_addr() >>> 0, 20);
  const staleMask = metadata.getUint32(16, true);
  assert(staleMask & 0x100, 'seeded slot remains marked stale after materialization');
  e.fpu_sync_images();
  assert.equal(metadata.getUint32(16, true), staleMask & 255);
  const synced = state();
  assert.deepEqual(synced.slice(0, 7), materialized.slice(0, 7));
  assert.equal(synced[7].slice(0, 32), materialized[7].slice(0, 32));
  assert.equal(synced[8], materialized[8]);
  e.q_seed();
  assert.deepEqual(state(), synced, 'corrected seed starts at the host-visible sync boundary');
  console.log('PASS fixture cause: materialize retains stale metadata; sync clears only stale mask');
  const observe = process.argv.includes('--observe');
  let cases = 0;
  function arm(address, raw) {
    e.set_fault_unmapped(0); e.set_yield_state(0, 0); e.q_seed();
    // FLD qword [absolute], followed by a forbidden marker update.
    put(code, [0xdd, 5, ...le(address), 0xc7, 5, ...le(marker), ...le(7), 0xc3]);
    // Raw handler really executes, writes CONTEXT.Eip, and returns
    // ExceptionContinueExecution. This resumes after the abandoned block.
    put(handler, [0xff, 5, ...le(marker), 0x8b, 0x44, 0x24, 0x0c,
      0xc7, 0x80, ...le(0xb8), ...le(body), 0x31, 0xc0, 0xc3]);
    poke(frame, -1); poke(frame + 4, handler); poke(frame + 8, raw ? 0 : scope);
    poke(frame + 12, raw ? -1 : 0);
    poke(scope, -1); poke(scope + 4, filter); poke(scope + 8, body);
    poke(fsSlot, frame); e.set_fs_base(fsSlot); poke(marker, 0); poke(sp, 0);
    e.set_esp(sp); e.set_eip(code); faults = []; exits = [];
    e.set_fault_unmapped(3);
  }
  for (const raw of [false, true]) for (const decoded of [false, true]) {
    for (const address of [0x6ff00000, ...Array.from({ length: 7 }, (_, i) => 0x6ff01000 - i - 1),
      ...Array.from({ length: 7 }, (_, i) => sparse + 8192 - i - 1)]) {
      arm(address, raw); const before = state();
      let value = null;
      if (decoded) e.run(1); else value = e.q_load(address).toString();
      const row = { raw, decoded, address: address.toString(16), value,
        faults, exits, eip: (e.get_eip() >>> 0).toString(16), state: state() };
      if (observe) console.log(JSON.stringify(row));
      else {
        assert.equal(faults.length, 1, JSON.stringify(row));
        assert.deepEqual(exits, [], JSON.stringify(row));
        assert.equal(e.get_eip() >>> 0, raw ? handler : body, JSON.stringify(row));
        assert.deepEqual(state(), before, 'abandoned FLD preserves x87 destination');
        if (!decoded) assert.equal(value, '0', 'abandoned helper returns zero');
        assert.equal(e.guest_read32(marker), 0, 'abandoned successor never executes');
        e.run(100);
        assert.equal(e.get_eip(), 0);
        assert.equal(faults.length, 1);
        assert.deepEqual(exits, []);
        assert.equal(e.guest_read32(marker), 1, 'guest continuation executes');
        assert.deepEqual(state(), before);
      }
      cases++;
    }
  }
  console.log(`${observe ? 'OBSERVED' : 'PASS'} ${cases} actual-module gl64/decoded FLD first/second-page SEH redirect cases`);
  // Real synchronous guest pager: move a two-page window after an AV,
  // decommitting even the prefix translated before the last-byte probe.
  // The epoch must force fresh translation without mistaking the nested
  // filter's redirect for an asynchronous redirect of this access.
  const R = e.q_valloc(0x31000000, 65536, 0x2000) >>> 0;
  assert.equal(R, 0x31000000);
  const apis = require('../src/api_table.json');
  const slotVA = marker + 16, slotVF = marker + 20;
  poke(slotVA, e.q_thunk(apis.find(x => x.name === 'VirtualAlloc').id));
  poke(slotVF, e.q_thunk(apis.find(x => x.name === 'VirtualFree').id));
  e.set_fault_unmapped(0); e.q_seed();
  put(handler, [
    0x8b, 0x44, 0x24, 4, 0x8b, 0x40, 0x18, // fault address
    0x2d, ...le(R), 0x25, ...le(0xfffff000), 0x89, 0xc6,
    0x68, ...le(0x4000), 0x68, ...le(65536), 0x68, ...le(R), 0xff, 0x15, ...le(slotVF),
    0x6a, 4, 0x68, ...le(0x1000), 0x68, ...le(8192),
    0x8d, 0x86, ...le(R), 0x50, 0xff, 0x15, ...le(slotVA),
    0x8d, 0xbe, ...le(R), 0x89, 0xf0, 0xc1, 0xe8, 12, 0x04, 0x10,
    0xfc, 0xb9, ...le(4096), 0xf3, 0xaa,
    0xfe, 0xc0, 0xb9, ...le(4096), 0xf3, 0xaa, 0x31, 0xc0, 0xc3,
  ]);
  let retries = 0;
  for (const redirected of [0, 1]) for (const secondPage of [false, true]) {
    for (const split of [0, 1, 2, 3, 4, 5, 6, 7]) {
      e.set_fault_unmapped(0); e.q_seed();
      assert.equal(e.q_vfree(R), 1);
      if (secondPage) {
        assert.equal(e.q_valloc(R, 8192, 0x1000) >>> 0, R);
        for (let i = 0; i < 8192; i++) e.guest_write8(R + i, 0x10 + (i >>> 12));
      }
      poke(frame, -1); poke(frame + 4, handler); poke(frame + 8, 0); poke(frame + 12, -1);
      poke(fsSlot, frame); e.set_fs_base(fsSlot); e.set_esp(sp); e.set_eip(code);
      e.q_set_redirect(redirected); e.set_fault_unmapped(5);
      const address = R + (split ? 8192 - split : 8192 + 16);
      const expected = Buffer.from(Array.from({ length: 8 }, (_, i) => 0x10 + ((address + i - R) >>> 12)));
      const epoch = e.q_epoch();
      assert.equal(BigInt.asUintN(64, e.q_load(address)), expected.readBigUInt64LE());
      assert(e.q_epoch() > epoch, 'real guest filter changed the mapping epoch');
      assert.equal(e.q_redirect(), redirected, 'synchronous retry restores entry redirect');
      assert.equal(e.get_eip() >>> 0, code, 'synchronous retry preserves interrupted EIP');
      retries++;
    }
  }
  console.log(`PASS ${retries} synchronous guest pager retries: first/second-page faults, all splits, entry redirect 0/1`);
  // Shared authority still precedes every private image-relative alias.
  // Include a qword spanning guest pages and an authority retirement.
  e.set_fault_unmapped(0); e.q_seed();
  const handle = heap.call(1, 0, 0, 0, 0).value;
  const shared = heap.call(3, handle, 8, 8192, 0).value >>> 0;
  assert.equal(shared, BASE);
  const view = new DataView(memory.buffer), expected = 0x3ff4000000000000n;
  for (const imageBase of [0x7f000000, 0x79000000, 0x80010000]) {
    e.q_base(imageBase);
    for (const address of [shared, shared + 4093]) {
      view.setBigUint64((address - imageBase + GUEST_BASE) >>> 0, 0x4004000000000000n, true);
      heap.call(11, address, 4, Number(expected & 0xffffffffn), 0);
      heap.call(11, address + 4, 4, Number(expected >> 32n), 0);
      assert.equal(e.q_load(address), expected, 'gl64 preserves shared authority over alias');
    }
  }
  assert.equal(heap.call(4, handle, 0, shared, 0).value, 1);
  assert.throws(() => e.q_load(shared), { code: 'ESHAREDHEAP_ACCESS' });
  e.q_base(base);
  console.log('PASS gl64 shared authority: three aliased image bases, page crossing, retired allocation');
}
main().catch(e => { console.error(e); process.exitCode = 1; });
