'use strict';
// Authored guest TLS compatibility. No game, browser, or host TLS simulation.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const fixture = require('./helpers/pe-tls-threads-5516.cjs');
const { checkLoadPeEntry } = require('../lib/process-boot');
const { createHostImports } = require('../lib/host-imports');
const { ThreadManager } = require('../lib/thread-manager');
const { createSnapshotRegistry } = require('../lib/snapshot/registry');
const wasm = require('../lib/snapshot/wasm-state');

async function runtime(module, spec) {
  const memory = new WebAssembly.Memory({ initial: 8192, maximum: 8192, shared: true });
  const clock = { now: 1000 }, registry = createSnapshotRegistry(), contexts = [];
  let manager;
  const notes = [];
  const makeImports = () => {
    const ctx = { getMemory: () => memory.buffer, snapshot: registry, guestNowMs: () => clock.now,
      resourceJson: { menus: {}, dialogs: {}, strings: {}, bitmaps: {} }, onExit(code) { clock.exit = code >>> 0; } };
    ctx.closeSyncHandle = handle => manager.closeSyncHandle(handle);
    ctx.duplicateSyncHandle = (handle, inherit, options, same) => manager.duplicateKernelReference(handle, inherit, options, same);
    ctx.kernelHandleInformation = (op, handle, packed) => manager.handleInformation(op, handle, packed);
    contexts.push(ctx);
    const imports = createHostImports(ctx), h = imports.host;
    h.memory = memory;
    h.log = (p, n) => notes.push(Buffer.from(memory.buffer, p, n).toString());
    h.create_thread = (...args) => manager.createThread(...args);
    h.exit_thread = value => manager.exitThread(value);
    h.resume_thread = handle => manager.resumeThread(handle);
    h.get_exit_code_thread = handle => manager.getExitCodeThread(handle);
    const processCtl = h.process_ctl;
    h.process_ctl = (op, handle, tid) => {
      if (op === 13 || op === 14) { const q = manager.queryExitCodeThread(handle, tid); return op === 13 ? q.status : q.code; }
      return processCtl(op, handle, tid);
    };
    h.create_event = (manual, initial) => manager.createEvent(manual, initial, null);
    h.set_event = handle => manager.setEvent(handle);
    h.reset_event = handle => manager.resetEvent(handle);
    h.close_event = handle => manager.closeEvent(handle);
    h.wait_single = (handle, timeout) => manager.waitSingle(handle, timeout, manager.currentWin32ThreadId());
    h.duplicate_current_thread = tid => manager.duplicateCurrentThread(tid);
    // Same public DuplicateHandle/CloseHandle face as the ordinary CLI.
    imports.__setInstance = instance => { ctx.exports = instance.exports; };
    return imports;
  };
  const imports = makeImports(), instance = await WebAssembly.instantiate(module, imports), e = instance.exports;
  imports.__setInstance(instance);
  new Uint8Array(memory.buffer, e.get_staging(), spec.bytes.length).set(spec.bytes);
  checkLoadPeEntry(e.load_pe(spec.bytes.length));
  // Dirty unused future low-heap storage, so a missing zero-fill cannot pass
  // merely because newly instantiated linear memory happened to contain zero.
  const unused = e.get_heap_end() >>> 0, dirtyBytes = 16 * 1024 * 1024;
  const wa = e.guest_to_wasm(unused) >>> 0;
  assert.equal(e.guest_to_wasm(unused + dirtyBytes - 1) >>> 0, wa + dirtyBytes - 1);
  new Uint8Array(memory.buffer, wa, dirtyBytes).fill(0xa5);
  manager = new ThreadManager(module, memory, instance, makeImports, { now: () => clock.now, waitNow: () => clock.now });
  manager._log = () => {};
  registry.state('clock', clock);
  require('../lib/snapshot/run-wiring').registerHostSnapshotParts({ snap: { active: true }, ctx: contexts[0], base: imports, renderer: null });
  manager.registerSnapshot(registry); registry.boot();
  const f = { e, memory, manager, registry, clock, spec, notes,
    read: addr => e.guest_read32(addr) >>> 0,
    exportsList: () => [e, ...[...manager.threads.values()].filter(t => t.instance).map(t => t.instance.exports)],
    step() {
      if (clock.exit === undefined && !manager.checkMainYield()) e.run(1000);
      manager.noteMainSleep(); manager.spawnPending();
      const frames = [...manager.threads.values()].filter(t => t._dllAttachOperation?.frame)
        .map(t => [t, t._dllAttachOperation, t._dllAttachOperation.frame]);
      manager.runSlice(1000, { quantumSteps: 1000 });
      assert.equal(e.guest_read32(spec.failure), 0, 'authored guest assertion: ' + spec.failureLabels[(e.guest_read32(spec.failure) >>> 0) - 1]);
      for (const [t, op, frame] of frames) if (!op.frame && op.terminal?.status === 'completed') {
        const e = t.instance.exports;
        assert.equal(e.get_eip(), frame.savedEip, 'exact parent EIP after callback');
        assert.equal(e.get_esp(), frame.savedEsp, 'exact stdcall parent ESP after callback');
        for (const [reg, value] of [...frame.savedRegs, ...frame.savedControl]) assert.equal(e[`get_${reg}`](), value, reg);
        assert.equal(e.get_yield_reason(), frame.savedYield);
        assert.equal(e.get_yield_flag(), frame.savedYieldFlag);
      }
      for (const t of manager.threads.values()) {
        if (t.state === 'exited') {
          assert.equal(t.instance.exports.get_exe_tls_owned_block(), 0, 'owned block freed before signaled completion');
          assert.equal(t._dllAttachOperation, null);
        } else if (t._normalCompletion) {
          const handle = [...manager.threads].find(([, v]) => v === t)[0];
          assert.equal(manager.getExitCodeThread(handle), 259, 'detach suffix precedes public completion');
        }
      }
      clock.now += 10;
    } };
  return f;
}
function capture(f, globals) {
  assert.equal(f.registry.quiesce(), null);
  return { memory: wasm.saveMemory(f.memory).data, globals: wasm.saveGlobals(f.exportsList(), globals),
    parts: f.registry.save(), instances: [...f.manager.threads.values()].filter(t => t.instance).map(t => ({ kind: 'coop', tid: t.tid })) };
}
async function restore(module, spec, snap, globals) {
  const f = await runtime(module, spec);
  f.manager.snapshotCreateInstances(snap.instances);
  wasm.restoreMemory(f.memory, snap.memory);
  wasm.restoreGlobals([f.e, ...f.manager._snapshotInstances.values()].map(e => e.exports || e), globals, snap.globals);
  await f.registry.restore(snap.parts);
  assert.deepEqual(wasm.saveGlobals(f.exportsList(), globals), snap.globals);
  assert.deepEqual(f.registry.save(), snap.parts);
  return f;
}
function finish(f) {
  for (let i = 0; i < 6000 && f.clock.exit === undefined; i++) f.step();
  assert.equal(f.clock.exit, 37, 'guest ABI/data/order/alias assertions: ' + f.notes.join('\n'));
  assert.equal(f.read(f.spec.failure), 0);
  assert.equal(f.read(f.spec.pass), 0x55160001, 'guest completed all assertions');
  return { rows: Array.from({ length: f.spec.count + 1 }, (_, i) => Array.from({ length: 4 }, (_, j) => f.read(f.spec.rows + (i + 1) * 16 + j * 4))), marker: f.read(f.spec.marker) };
}
async function runCase(module, globals, callbacks, count, rounds, boundary) {
  const spec = fixture({ callbacks, count, rounds }), f = await runtime(module, spec);
  if (boundary !== 'pre-init') {
    let found = false;
    for (let i = 0; i < 6000; i++) {
      f.step();
      const t = [...f.manager.threads.values()].find(t => t.state === 'active'), op = t?._dllAttachOperation;
      if (boundary.startsWith('reuse-') && f.read(spec.marker) < 1) continue;
      if (boundary === 'created' ? t && t.suspendCount > 0 && f.manager.waitSingle(f.read(spec.admission), 0) === 0 :
          boundary === 'live' ? t && !op && f.read(spec.rows + 2 * 16 + 8) === 1 && t.sleepUntil > f.clock.now :
          op?.frame?.phase === 'parked' && t.sleepUntil > f.clock.now && op.reason === (boundary.endsWith('detach') ? 3 : 2)) { found = true; break; }
    }
    assert(found, boundary + ' reached by guest event/marker and actual parked Sleep ' + JSON.stringify({ exit: f.clock.exit,
      notes: f.notes, eip: f.e.get_eip(), yield: f.e.get_yield_reason(), rows: Array.from({length: 4}, (_, i) => f.read(spec.rows + 32 + i * 4)),
      threads: [...f.manager.threads.values()].map(t => ({state:t.state, tid:t.tid, sleep:t.sleepUntil, code:t.exitCode,
        op:t._dllAttachOperation?.phase, reason:t._dllAttachOperation?.reason, eip:t.instance?.exports.get_eip(), yield:t.instance?.exports.get_yield_reason()})) }));
  }
  const snap = capture(f, globals), original = finish(f);
  const fresh = await restore(module, spec, snap, globals);
  assert.deepEqual(finish(fresh), original, 'fresh-instance suffixes, data and DWORD completion');
  const after = await restore(module, spec, capture(fresh, globals), globals);
  for (let i = 0; i < 3; i++) after.step();
  assert.deepEqual(finish(after), original, 'completed callback never replays');
  console.log('PASS', { callbacks, count, rounds, boundary });
}
async function controls(module) {
  const spec = fixture({ count: 1 }), f = await runtime(module, spec);
  for (let i = 0; i < 1000; i++) {
    f.step();
    if ([...f.manager.threads.values()][0]?._dllAttachOperation?.frame?.phase === 'parked') break;
  }
  const thread = [...f.manager.threads.values()][0], op = thread._dllAttachOperation;
  assert.equal(op.row.exeTls, true); assert.equal(op.frame.phase, 'parked');
  const codec = require('../lib/snapshot/codec'), dll = require('../lib/dll-loader');
  for (const [name, change] of [
    ['owner', s => { s.owner++; }], ['context', s => { delete s.frame.savedEsp; }],
    ['cursor', s => { s.cursor++; }], ['callback-target', s => { s.row.dllMain++; }],
    ['gate-depth', s => { s.gateDepth++; }], ['frame-phase', s => { s.frame.phase = 'new'; }],
  ]) {
    const encoded = codec.encode(op), copy = codec.decode(encoded.json, encoded.blobs); change(copy);
    assert.throws(() => dll.restoreDllThreadNotification({ exports: thread.instance.exports, memoryBuffer: f.memory.buffer }, copy), /DLL notification snapshot/, name);
  }
  finish(f);
  console.log('PASS six invalid EXE notification snapshot controls');
}
require('./helpers/tls-fixture-cleanup-5864.cjs')(async () => {
  const bytes = fs.readFileSync(process.env.QUERY_WASM || 'build/wine-assembly.wasm');
  const twin = wasm.prepareModuleBytes(bytes), globals = wasm.mutableGlobals(twin), module = await WebAssembly.compile(twin);
  const cases = [[false, 15, 1, 'pre-init'], [true, 1, 1, 'pre-init'], [true, 15, 1, 'created'], [true, 15, 1, 'attach'], [true, 1, 1, 'live'], [true, 1, 1, 'detach'], [false, 1, 4, 'live'], [true, 1, 4, 'detach'], [true, 1, 4, 'reuse-attach'], [true, 1, 4, 'reuse-detach']];
  for (const args of cases) if (!process.env.TLS_CASE || args.join('-') === process.env.TLS_CASE) await runCase(module, globals, ...args);
  if (!process.env.TLS_CASE || process.env.TLS_CASE === 'controls') await controls(module);
}).catch(error => { console.error(error); process.exitCode = 1; });
