#!/usr/bin/env node
'use strict';
// Emulator-internal physical ownership, guest visibility, and snapshot lifecycle.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { Worker, isMainThread, parentPort, workerData } = require('node:worker_threads');
const { bootRenderHarness } = require('./render-helper');
const { REGIONS: R } = require('../lib/region-map.generated');
const state = require('../lib/snapshot/wasm-state');
const MB = 1024 * 1024;
const EXTRA = `
(func (export "pa_lock") (call $lock_acquire (global.get $LOCK_VIRTUAL_MAP)))
(func (export "pa_unlock") (call $lock_release (global.get $LOCK_VIRTUAL_MAP)))

(func (export "pa_alloc") (param $size i32) (result i32)
  (i32.store offset=16 (global.get $reg_base) (i32.const 0x00500000))
  (call $handle_VirtualAlloc (i32.const 0) (local.get $size) (i32.const 0x3000)
    (i32.const 4) (i32.const 0) (i32.const 0))
  (i32.load (global.get $reg_base)))
(func (export "pa_api_free") (param $g i32) (result i32)
  (i32.store offset=16 (global.get $reg_base) (i32.const 0x00500000))
  (call $handle_VirtualFree (local.get $g) (i32.const 0) (i32.const 0x8000)
    (i32.const 0) (i32.const 0) (i32.const 0))
  (i32.load (global.get $reg_base)))
(func (export "pa_query") (param $g i32) (result i32)
  (i32.store offset=16 (global.get $reg_base) (i32.const 0x00500000))
  (call $handle_VirtualQuery (local.get $g) (i32.const 0x00510000) (i32.const 28)
    (i32.const 0) (i32.const 0) (i32.const 0))
  (call $g2w (i32.const 0x00510000)))

(func (export "pa_arena") (result i32) (global.get $uop_arena))
(func (export "pa_code") (result i32) (global.get $uop_code_bytes))
(func (export "pa_owner") (result i32) (region.addr $UOP_PRIVATE_OWNER 0))
(func (export "pa_commit") (param $g i32) (param $n i32) (result i32)
  (call $virtual_map_commit (local.get $g) (local.get $n)))
(func (export "pa_free") (param $g i32) (result i32)
  (local $answer i32)
  (call $lock_acquire (global.get $LOCK_VIRTUAL_MAP))
  (local.set $answer (call $virtual_map_release_locked (local.get $g)))
  (call $lock_release (global.get $LOCK_VIRTUAL_MAP)) (local.get $answer))
(func (export "pa_plan") (param $a i32) (param $b i32) (param $n i32) (result i32)
  (local $answer i32)
  (call $lock_acquire (global.get $LOCK_VIRTUAL_MAP))
  (local.set $answer (call $virtual_backing_plan_window (local.get $a) (local.get $b) (local.get $n)))
  (call $lock_release (global.get $LOCK_VIRTUAL_MAP)) (local.get $answer))
(func (export "pa_conflict") (param $a i32) (param $n i32) (result i32)
  (local $answer i32)
  (call $lock_acquire (global.get $LOCK_VIRTUAL_MAP))
  (local.set $answer (call $virtual_backing_conflicts (local.get $a) (local.get $n)
    (i32.load (global.get $VIRTUAL_MAP_STATE))))
  (call $lock_release (global.get $LOCK_VIRTUAL_MAP)) (local.get $answer))
(func (export "pa_ext") (param $n i32) (result i32)
  (local $answer i32)
  (call $lock_acquire (global.get $LOCK_VIRTUAL_MAP))
  (local.set $answer (call $virtual_backing_ext_take (local.get $n)))
  (call $lock_release (global.get $LOCK_VIRTUAL_MAP)) (local.get $answer))
(func (export "pa_nextva") (result i32) (global.get $virtual_alloc_top))
`;
// Test-only exports do not enter the shipped API.
async function worker() {
  const h = await bootRenderHarness({ fonts: 'none', memory: workerData.memory, prebuiltModule: workerData.module });
  const e = h.exports;
  e.init_thread(1, 0x400000, 0x401000, 0x410000, 0x7500000, 0x7501000, 0, 0);
  assert.equal(e.get_current_thread_id(), 2, 'distinct actual guest Worker lock identity');
  const arena = e.pa_arena();
  for (const n of [12, 0, 4, -1]) assert.equal(e.set_uop_arena_mb(n), 0);
  assert.equal(e.pa_arena(), arena);
  const guest = 0x68000000;
  const gate = new Int32Array(workerData.gate);
  parentPort.postMessage({ ready: true });
  while (Atomics.load(gate, 1) === 0) Atomics.wait(gate, 1, 0);
  Atomics.store(gate, 2, 1);
  assert.equal(e.pa_commit(guest, 4096) >>> 0, guest);
  Atomics.store(gate, 3, 1);
  assert.equal(e.pa_free(guest), 1);
  for (let i = 0; i < 80; i++) {
    assert.equal(e.pa_commit(guest, 4096) >>> 0, guest);
    e.guest_write32(guest, i + 1);
    assert.equal(e.guest_read32(guest), i + 1);
    assert.equal(e.pa_free(guest), 1);
  }
  parentPort.postMessage({ passed: true });
}
function startWorker(module, memory) {
  const gate = new SharedArrayBuffer(16);
  const w = new Worker(__filename, { workerData: { module, memory, gate } });
  let signalReady;
  const ready = new Promise(resolve => { signalReady = resolve; });
  let message = null;
  const done = new Promise((resolve, reject) => {
    w.on('message', m => { if (m.ready) signalReady(); else message = m; });
    w.once('error', reject);
    w.once('exit', code => code === 0 && message?.passed ? resolve() : reject(Error('Worker exit ' + code)));
  });
  return { w, done, ready, gate: new Int32Array(gate) };
}
async function main() {
  const artifact = require('./render-artifact');
  const helperSource = fs.readFileSync(require.resolve('./render-helper'));
  const options = { extraWat: EXTRA, tailCalls: true };
  if (process.env.WINE_RENDER_ARTIFACT_PREPARE) {
    artifact.prepareArtifact(process.env.WINE_RENDER_ARTIFACT_PREPARE, options, helperSource);
    console.log('PREPARATION ONLY private arena'); return;
  }
  const raw = process.env.WINE_RENDER_ARTIFACT
    ? artifact.consumeArtifact(process.env.WINE_RENDER_ARTIFACT, options, helperSource)
    : artifact.compileHarness(options, helperSource).bytes;
  delete process.env.WINE_RENDER_ARTIFACT;
  const snapshotBytes = state.prepareModuleBytes(raw);
  const globals = state.mutableGlobals(snapshotBytes);
  const module = await WebAssembly.compile(snapshotBytes);
  const h = await bootRenderHarness({ fonts: 'none', prebuiltModule: module,
    memory: new WebAssembly.Memory({ initial: 16384, maximum: 16384, shared: true }) });
  let { exports: e } = h;
  const { memory } = h;
  const bytes = new Uint8Array(memory.buffer), view = new DataView(memory.buffer);
  const take = name => Buffer.from(bytes.slice(R[name].base, R[name].end));
  const guestNames = ['VIRTUAL_MAP_STATE', 'VIRTUAL_MAP_TABLE', 'VIRTUAL_RESERVE_TABLE',
    'MAPPED_VIEW_TABLE', 'GUEST_PAGE_TABLE'].filter(name => R[name]);
  assert.ok(guestNames.length >= 4);
  const guest = () => ({ regions: guestNames.map(name => [name, take(name)]), nextVA: e.pa_nextva() });
  const same = (before, label) => assert.deepEqual(guest(), before, label);
  const owner = () => [view.getUint32(e.pa_owner(), true), view.getUint32(e.pa_owner() + 4, true)];
  const home = e.pa_arena() >>> 0;
  // Actual guest API operations retain addresses, PTEs and query results
  // across a complete state round trip with and without the arena knob.
  const apiMemory = state.saveMemory(memory).data;
  const apiGlobals = state.saveGlobals([e], globals);
  function apiArm(mb) {
    if (mb) assert.ok(e.set_uop_arena_mb(mb));
    const va = e.pa_alloc(8192) >>> 0;
    assert.ok(va);
    e.guest_write32(va, 0x64201234);
    const q = e.pa_query(va) >>> 0;
    const result = { va, query: Buffer.from(bytes.slice(q, q + 28)), allocation: guest(), data: e.guest_read32(va) };
    assert.equal(e.pa_api_free(va), 1);
    result.freed = guest();
    e.set_uop_arena_mb(0);
    return result;
  }
  const plainAPI = apiArm(0);
  state.restoreMemory(memory, apiMemory); state.restoreGlobals([e], globals, apiGlobals);
  const privateAPI = apiArm(12);
  assert.deepEqual(privateAPI, plainAPI, 'actual VirtualAlloc/Query/Free exact with private knob');
  state.restoreMemory(memory, apiMemory); state.restoreGlobals([e], globals, apiGlobals);
  const baseVA = 0x60000000;
  assert.equal(e.pa_commit(baseVA, 8192) >>> 0, baseVA);
  e.guest_write32(baseVA, 0x19386420);
  const before = guest();
  const a = e.set_uop_arena_mb(12) >>> 0;
  assert.ok(a, 'real 12 MiB arena allocation');
  same(before, 'setter must preserve every registry byte, PTE/protection and nextVA');
  assert.deepEqual(owner(), [a, 12 * MB]);
  assert.equal(e.pa_arena() >>> 0, a);
  assert.ok(e.pa_code() > 11 * MB, '12 MiB capacity really usable, after layout metadata');
  assert.equal(e.guest_read32(baseVA) >>> 0, 0x19386420);
  assert.equal(e.pa_conflict(a, 4096), 1);
  assert.equal(e.pa_plan(a, a + 12 * MB, 4096), 0, 'planner cannot allocate private bytes');
  const gen = e.uop_gen();
  assert.equal(e.set_uop_arena_mb(4) >>> 0, a, 'shrink in place');
  assert.equal(e.uop_gen(), gen + 1, 'resize flushes translations');
  assert.deepEqual(owner(), [a, 4 * MB]);
  assert.equal(e.set_uop_arena_mb(12) >>> 0, a, 'grow in place');
  same(before, 'shrink/grow preserve guest state');
  for (const n of [-1, 4096, 2048, 1024]) {
    const globals = [e.pa_arena(), e.pa_code(), e.uop_gen(), ...owner()];
    const arena = Buffer.from(bytes.slice(a, a + 12 * MB));
    assert.equal(e.set_uop_arena_mb(n), 0, 'invalid/too-large resize rejected');
    assert.deepEqual([e.pa_arena(), e.pa_code(), e.uop_gen(), ...owner()], globals);
    assert.ok(arena.equals(Buffer.from(memory.buffer, a, 12 * MB)));
    same(before, 'failed resize atomic guest state');
  }
  // Native Worker shares the physical owner but never main's layout globals.
  const child = startWorker(h.module, memory);
  try {
    await Promise.race([child.ready, child.done.then(() => { throw Error('Worker ended before ready'); })]);
    e.pa_lock();
    try {
      Atomics.store(child.gate, 1, 1); Atomics.notify(child.gate, 1);
      const deadline = Date.now() + 5000;
      while (!Atomics.load(child.gate, 2)) {
        assert.ok(Date.now() < deadline, 'Worker reached blocked allocation');
        await new Promise(resolve => setTimeout(resolve, 1));
      }
      await new Promise(resolve => setTimeout(resolve, 20));
      assert.equal(Atomics.load(child.gate, 3), 0, 'Worker allocation blocked by actual main virtual-map lock');
    } finally { e.pa_unlock(); }
    for (let i = 0; i < 80; i++) {
      assert.ok(e.set_uop_arena_mb(i % 2 ? 12 : 4));
      assert.equal(e.pa_conflict(owner()[0], owner()[1]), 1);
    }
    await child.done; // natural exit is the actual Worker join
  } finally { await child.w.terminate(); }
  assert.equal(e.guest_read32(baseVA) >>> 0, 0x19386420);
  // Production memory/global capture and restore, including a fresh main
  // instance and a cold translation reset. No fixture snapshots are needed.
  bytes[a + 100] = 0x64;
  const savedMemory = state.saveMemory(memory).data;
  const savedGlobals = state.saveGlobals([e], globals);
  e.set_uop_arena_mb(0);
  const restored = await bootRenderHarness({ fonts: 'none', prebuiltModule: module, memory });
  state.restoreMemory(memory, savedMemory);
  state.restoreGlobals([restored.exports], globals, savedGlobals);
  e = restored.exports;
  assert.deepEqual(state.saveGlobals([e], globals), savedGlobals, 'all saved globals restored');
  assert.ok(state.saveMemory(memory).data.equals(savedMemory), 'entire memory round trip');
  assert.deepEqual(owner(), [a, 12 * MB]);
  assert.equal(bytes[a + 100], 0x64, 'private bytes restored');
  const snapGuest = guest();
  e.xlat_reset();
  same(snapGuest, 'cold retranslation preserves guest state and private owner');
  assert.deepEqual(owner(), [a, 12 * MB]);
  assert.equal(e.pa_plan(a, a + 12 * MB, 4096), 0);
  assert.ok(e.set_uop_arena_mb(4));
  assert.ok(e.set_uop_arena_mb(12));
  // Consume the primary window with real guest commits, forcing the main
  // fallback scan to skip private ownership and use the extension instead.
  const low = R.VIRTUAL_BACKING_BASE.base, high = R.VIRTUAL_BACKING_BASE.end;
  const primaryRest = owner()[0] - (low + 8192);
  assert.equal(e.pa_commit(0x30000000, primaryRest) >>> 0, 0x30000000);
  assert.equal(e.pa_commit(0x70000000, 16 * MB) >>> 0, 0x70000000);
  const ext = e.guest_read32(0x70000000); // mapped and zero, no private alias
  assert.equal(ext, 0);
  assert.deepEqual(owner(), [a, 12 * MB]);
  // Fill the extension too. A valid larger resize must fail atomically with
  // the existing private 12 MiB still usable (no temporary guest mappings).
  const extStart = R.THREAD_RPC.end;
  const extBytes = memory.buffer.byteLength - extStart;
  assert.equal(e.pa_commit(0x80000000, extBytes - 16 * MB) >>> 0, 0x80000000);
  const full = guest(), fullGen = e.uop_gen();
  bytes[a + 100] = 0xA7;
  assert.equal(e.set_uop_arena_mb(24), 0, 'fragmented/exhausted physical resize fails');
  same(full, 'exhaustion failure preserves all guest metadata');
  assert.equal(e.uop_gen(), fullGen);
  assert.deepEqual(owner(), [a, 12 * MB]);
  assert.equal(bytes[a + 100], 0xA7);
  for (const g of [0x80000000, 0x70000000, 0x30000000]) assert.equal(e.pa_free(g), 1);
  // Real free does not rewind away the private owner even after guest-map
  // count falls to zero. Repeated private allocation/free reuses its span.
  assert.equal(e.pa_free(baseVA), 1);
  const empty = guest();
  for (let i = 0; i < 12; i++) {
    const old = owner()[0];
    assert.equal(e.set_uop_arena_mb(0) >>> 0, home);
    assert.deepEqual(owner(), [0, 0]);
    assert.ok(bytes.subarray(old, old + 12 * MB).every(v => v === 0), 'release scrubs private bytes');
    assert.equal(e.pa_conflict(old, 12 * MB), 0);
    assert.equal(e.set_uop_arena_mb(12) >>> 0, a, 'no private backing leak');
    same(empty, 'private churn leaves guest state unchanged');
  }
  // Force the private owner into the extension; both stale-cursor and gap
  // paths of ext_take must skip it without touching its bytes.
  e.set_uop_arena_mb(0);
  assert.equal(e.pa_commit(0x30000000, high - low) >>> 0, 0x30000000);
  const x = e.set_uop_arena_mb(12) >>> 0;
  assert.ok(x >= extStart);
  view.setUint32(R.VIRTUAL_MAP_STATE.base + 24, x, true);
  assert.equal(e.pa_ext(4096) >>> 0, extStart, 'stale extension bump skips private owner');
  assert.equal(e.set_uop_arena_mb(0) >>> 0, home);
  assert.equal(e.pa_free(0x30000000), 1);
  assert.deepEqual(owner(), [0, 0]);
  console.log('PASS private uop arena: exact guest state, real capacity, allocation failures, all placement scans, Worker isolation/join, concurrent churn, full snapshot round trip/cold reset and release');
}
if (!isMainThread) worker().catch(e => { console.error(e); process.exitCode = 1; });
else main().catch(e => { console.error(e); process.exitCode = 1; });
