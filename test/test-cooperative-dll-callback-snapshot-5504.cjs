'use strict';
// Independent authored PEs. Real guest CreateThread, TIDs, DllMain, Sleep,
// stdcall RET and DWORD completion; no game, DOM, or Windows oracle.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { image, assembler } = require('./test-browser-dll-gate-admission');
const { checkLoadPeEntry } = require('../lib/process-boot');
const { createHostImports } = require('../lib/host-imports');
const { ThreadManager } = require('../lib/thread-manager');
const dll = require(process.env.WA_DLL_LOADER || '../lib/dll-loader');
const { createSnapshotRegistry } = require('../lib/snapshot/registry');
const wasm = require('../lib/snapshot/wasm-state');
const codec = require('../lib/snapshot/codec');
const M = 0x403000, DWORD = 0xfedcba98;
const u32 = n => [n & 255, n >>> 8 & 255, n >>> 16 & 255, n >>> 24 & 255];
function fixture(count, fault = false, moduleCount = Math.min(count, 3), drain = false) {
  const a = assembler();
  for (let i = 0; i < count; i++) {
    for (const n of [M + i * 4, 0, 0, 0x401500, 0, 0]) a.emit(0x68, ...u32(n));
    a.emit(0xff, 0x15, ...u32(0x402100));
  }
  a.emit(0xeb, 0xfe);
  const exe = image(a.done(), false, ['CreateThread', 'GetCurrentThreadId']);
  // Deliberately seed parent registers; callback changes them across Sleep.
  const body = [0xff, 0x15, ...u32(0x402104), 0xc1, 0xe0, 6,
    0xff, 0x80, ...u32(M + 0x100 + 12), 0xb8, ...u32(DWORD), 0xc2, 4, 0];
  Buffer.from(body).copy(exe, 0x700);
  const modules = [];
  for (let j = 0; j < moduleCount; j++) {
    const d = assembler();
    d.emit(0x53, 0x56, 0x8b, 0x5c, 0x24, 12); // saved EBX/ESI, hModule
    if (drain) {
      d.emit(0x83, 0x7c, 0x24, 16, 0); d.branch([0x0f, 0x84], 'detach');
    }
    d.emit(0x83, 0x7c, 0x24, 16, 2); d.branch([0x0f, 0x85], 'return');
    d.emit(0xff, 0x93, ...u32(0x2100), 0x89, 0xc6, 0xc1, 0xe6, 6, 0x81, 0xc6, ...u32(M + 0x100));
    if (drain) d.emit(0x53, 0xff, 0x93, ...u32(0x2108)); // real FreeLibrary, root held by notification pin
    // Per-thread prefix/middle/suffix counters prove neither replay nor loss.
    d.emit(0xff, 0x06, 0x6a, 80, 0xff, 0x93, ...u32(0x2104), 0xff, 0x46, 4);
    d.emit(0x6a, 40, 0xff, 0x93, ...u32(0x2104));
    if (fault) d.emit(0x0f, 0x0b);
    d.emit(0xff, 0x46, 8);
    // Every module appends its own ordinal to each thread's order DWORD.
    d.emit(0x6b, 0x46, 16, 10, 0x05, ...u32(j + 1), 0x89, 0x46, 16);
    if (drain) {
      d.branch([0xe9], 'return'); d.label('detach');
      d.emit(0xff, 0x93, ...u32(0x2100), 0x89, 0xc6, 0xc1, 0xe6, 6, 0x81, 0xc6, ...u32(M + 0x100));
      d.emit(0xff, 0x46, 20, 0x6a, 80, 0xff, 0x93, ...u32(0x2104), 0xff, 0x46, 24);
    }
    d.label('return'); d.emit(0x5e, 0x5b, 0xb8, ...u32(0x87654321), 0xc2, 12, 0);
    modules.push(image(d.done(), true, ['GetCurrentThreadId', 'Sleep', 'FreeLibrary']));
  }
  return { exe, modules, drain };
}
async function runtime(module, spec) {
  const memory = new WebAssembly.Memory({ initial: 8192, maximum: 8192, shared: true });
  const clock = { now: 1000 }, registry = createSnapshotRegistry();
  let manager;
  const contexts = [];
  const makeImports = () => {
    const ctx = { getMemory: () => memory.buffer, snapshot: registry, guestNowMs: () => clock.now,
      resourceJson: { menus: {}, dialogs: {}, strings: {}, bitmaps: {} }, onExit() {} };
    contexts.push(ctx);
    const imports = createHostImports(ctx); imports.host.memory = memory;
    imports.host.create_thread = (...args) => manager.createThread(...args);
    imports.host.exit_thread = value => manager.exitThread(value);
    imports.__setInstance = instance => { ctx.exports = instance.exports; };
    return imports;
  };
  const imports = makeImports(), instance = await WebAssembly.instantiate(module, imports);
  imports.__setInstance(instance);
  const e = instance.exports;
  new Uint8Array(memory.buffer, e.get_staging(), spec.exe.length).set(spec.exe);
  checkLoadPeEntry(e.load_pe(spec.exe.length));
  manager = new ThreadManager(module, memory, instance, makeImports, { now: () => clock.now, waitNow: () => clock.now });
  manager._log = () => {};
  manager._serviceDllYield = exports => require('../lib/process-boot').serviceLoadLibraryYieldSync({ exports, memoryBuffer: memory.buffer });
  for (const [i, bytes] of spec.modules.entries()) {
    const row = dll.loadDll(e, memory.buffer, bytes, `C:\\snapshot-${i}.dll`);
    const outcome = dll.callDllMain(e, row.loadAddr, row.dllMain, null);
    assert(outcome.completed); dll.finishDllInitialization(e, memory.buffer, row, outcome);
  }
  registry.state('clock', clock);
  require('../lib/snapshot/run-wiring').registerHostSnapshotParts({ snap: { active: true },
    ctx: contexts[0], base: imports, renderer: null });
  manager.registerSnapshot(registry);
  registry.boot();
  const exportsList = () => [e, ...[...manager.threads.values()].filter(t => t.instance).map(t => t.instance.exports)];
  return { e, memory, manager, registry, clock, exportsList, contexts,
    callbacks: spec.modules.length, drain: spec.drain,
    read: addr => e.guest_read32(addr) >>> 0,
    step() {
      const frames = [...manager.threads.values()].filter(t => t._dllAttachOperation?.frame)
        .map(t => [t, t._dllAttachOperation.frame, t._dllAttachOperation]);
      manager.runSlice(1000, { quantumSteps: 1000 });
      for (const [t, frame, op] of frames) {
        if (op.frame || t.state === 'exited') continue;
        const e = t.instance.exports;
        assert.equal(op.lastOutcome.returnValue, 0x87654321, 'actual callback DWORD');
        assert.equal(e.get_eip(), frame.savedEip, 'exact parent EIP');
        assert.equal(e.get_esp(), frame.savedEsp, 'exact parent ESP');
        for (const [reg, value] of [...frame.savedRegs, ...frame.savedControl]) assert.equal(e[`get_${reg}`](), value, reg);
        assert.equal(e.get_yield_reason(), frame.savedYield);
        assert.equal(e.get_yield_flag(), frame.savedYieldFlag);
      }
      clock.now += 10;
    },
    start() { e.run(1000); manager.spawnPending(); } };
}
function records(f, count) {
  return Array.from({ length: count }, (_, i) => Array.from({ length: 5 }, (_, k) => f.read(M + 0x100 + (i + 2) * 64 + k * 4)));
}
function finish(f, count, fault = false) {
  for (let i = 0; i < 2500 && [...f.manager.threads.values()].some(t => t.state !== 'exited'); i++) f.step();
  assert.equal(f.manager.threads.size, count);
  for (const t of f.manager.threads.values()) {
    assert.equal(t.state, 'exited'); assert.equal(t.exitCode >>> 0, fault ? 1 : DWORD);
    assert.equal(t._dllAttachOperation, null);
  }
  const callbacks = f.callbacks, expectedOrder = callbacks === 3 ? 123 : callbacks;
  for (const row of records(f, count)) assert.deepEqual(row, fault ? [1, 1, 0, 0, 0] : [callbacks, callbacks, callbacks, 1, expectedOrder]);
  if (f.drain) for (let tid = 2; tid < count + 2; tid++) {
    assert.equal(f.read(M + 0x100 + tid * 64 + 20), callbacks);
    assert.equal(f.read(M + 0x100 + tid * 64 + 24), callbacks);
  }
  assert.deepEqual(Array.from(new Int32Array(f.memory.buffer, f.e.get_dll_callback_lock(), 2)), [0, 0]);
  return { records: records(f, count), exits: [...f.manager.threads.values()].map(t => t.exitCode >>> 0) };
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
  const instances = [f.e, ...f.manager._snapshotInstances.values()].map(e => e.exports || e);
  wasm.restoreGlobals(instances, globals, snap.globals);
  await f.registry.restore(snap.parts);
  assert.deepEqual(wasm.saveGlobals(f.exportsList(), globals), snap.globals, 'all native CPU globals exact after restore');
  assert.deepEqual(f.registry.save(), snap.parts, 'all registered host/thread/clock parts exact after rebind');
  return f;
}
async function runCase(module, globals, count, boundary, fault = false, moduleCount) {
  const spec = fixture(count, fault, boundary === 'detach' ? 3 : moduleCount, boundary === 'detach');
  const f = await runtime(module, spec); f.start();
  assert.equal(f.e.get_current_thread_id(), 1);
  assert.deepEqual(Array.from({ length: count }, (_, i) => f.read(M + i * 4)), Array.from({ length: count }, (_, i) => i + 2));
  if (boundary !== 'pending') {
    let found = false;
    for (let i = 0; i < 2000; i++) {
      f.step();
      const t = [...f.manager.threads.values()][0];
      if (boundary === 'between' ? t?._dllAttachOperation?.phase === 'ready' && t._dllAttachOperation.cursor === 1 :
          t?._dllAttachOperation?.frame?.phase === 'parked' && t.sleepUntil > f.clock.now &&
          (boundary === 'detach' ? t._dllAttachOperation.frame.reason === 0 && t._dllAttachOperation.drain.cursor === 1 :
            f.read(M + 0x100 + 2 * 64 + 4) === (boundary === 'sleep2' ? 1 : 0))) { found = true; break; }
    }
    assert(found, 'actual callback parked in requested real Sleep');
    const t = [...f.manager.threads.values()][0];
    assert.equal(t.instance.exports.get_current_thread_id(), 2);
    if (boundary !== 'between') assert.equal(t.instance.exports.get_sleep_timeout(), boundary === 'sleep2' ? 40 : 80);
    assert.equal(f.read(M + 0x100 + 2 * 64), boundary === 'detach' ? 3 : 1);
    assert.equal(f.read(M + 0x100 + 2 * 64 + 12), 0);
    assert.equal(t._dllAttachOperation.owner, 2);
  }
  const snap = capture(f, globals), before = records(f, count);
  if (process.env.EVIDENCE_DIR && count === 1 && boundary === 'sleep1' && !fault) {
    const dir = path.join(process.env.EVIDENCE_DIR, 'sleep80-snapshot'); fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, 'memory.bin'), snap.memory);
    fs.writeFileSync(path.join(dir, 'guest.json'), JSON.stringify({ globals: snap.globals, instances: snap.instances }));
    const parts = snap.parts.map(p => ({ ...p, blobs: p.blobs.map((b, i) => {
      const file = p.id + '-' + i + '.bin'; fs.writeFileSync(path.join(dir, file), b); return file;
    }) }));
    fs.writeFileSync(path.join(dir, 'host-parts.json'), JSON.stringify(parts));
  }
  const original = finish(f, count, fault);
  const fresh = await restore(module, spec, snap, globals);
  assert.deepEqual(records(fresh, count), before);
  if (boundary.startsWith('sleep')) {
    const t = [...fresh.manager.threads.values()][0], deadline = t.sleepUntil;
    assert(deadline > fresh.clock.now);
    fresh.manager.runSlice(1000);
    assert.deepEqual(records(fresh, count), before, 'restored Sleep deadline prevents early execution');
    assert.equal(t.sleepUntil, deadline);
  }
  assert.deepEqual(finish(fresh, count, fault), original);
  const complete = capture(fresh, globals);
  const after = await restore(module, spec, complete, globals);
  for (let i = 0; i < 5; i++) after.step();
  assert.deepEqual(records(after, count), original.records, 'completed snapshot never replays notifications');
  console.log('PASS', { count, boundary, fault, original });
  return { snap, spec };
}
async function controls(module, globals) {
  const spec = fixture(1), f = await runtime(module, spec); f.start();
  for (let i = 0; i < 100; i++) {
    f.step();
    if ([...f.manager.threads.values()][0]?._dllAttachOperation?.frame?.phase === 'parked') break;
  }
  const t = [...f.manager.threads.values()][0], op = t._dllAttachOperation;
  assert.equal(op.frame.phase, 'parked');
  const snap = capture(f, globals);
  const copy = () => { const enc = codec.encode(op); return codec.decode(enc.json, enc.blobs); };
  const opts = { exports: t.instance.exports, memoryBuffer: f.memory.buffer };
  for (const [name, change] of [
    ['omitted-phase', s => { delete s.phase; }],
    ['omitted-frame-phase', s => { delete s.frame.phase; }],
    ['stale-owner', s => { s.owner++; }],
    ['gate-depth', s => { s.gateDepth++; }],
    ['cursor', s => { s.cursor++; }],
    ['context', s => { delete s.frame.savedEsp; }],
    ['generation', s => { s.row.generation++; }],
  ]) {
    const s = copy(), before = records(f, 1); change(s);
    assert.throws(() => dll.restoreDllThreadNotification(opts, s), /DLL notification snapshot/, name);
    assert.deepEqual(records(f, 1), before);
  }
  for (const target of [f, await restore(module, spec, snap, globals)]) {
    const [handle, thread] = [...target.manager.threads][0], operation = thread._dllAttachOperation;
    const borrowed = target.manager.cooperativeCallbackExports(thread).get_eip;
    assert.equal(target.manager.terminateThread(handle, 0xdeadbeef), 1);
    assert.equal(thread.state, 'exited'); assert.equal(thread.exitCode >>> 0, 0xdeadbeef);
    assert.equal(thread._dllAttachOperation, null);
    assert.equal(operation.advance(1000).status, 'cancelled');
    assert.throws(borrowed, /caller retired/);
    const saved = records(target, 1);
    for (let i = 0; i < 20; i++) target.step();
    assert.deepEqual(records(target, 1), saved);
    assert.deepEqual(saved, [[1, 0, 0, 0, 0]], 'cancelled prefix cannot publish suffix or enter procedure');
    const after = await restore(module, spec, capture(target, globals), globals);
    for (let i = 0; i < 20; i++) after.step();
    assert.deepEqual(records(after, 1), saved, 'cancelled owner never resurrects on restore');
  }
  const retired = await restore(module, spec, snap, globals), thread = [...retired.manager.threads.values()][0];
  const owner = dll.bindDllCallbackOwner(thread.instance.exports, Object.freeze({ endpoint: 'authored5504' }));
  owner.cancel();
  assert.throws(() => dll.restoreDllThreadNotification({ exports: thread.instance.exports,
    memoryBuffer: retired.memory.buffer }, copy()), /endpoint retired/);
  for (let i = 0; i < 20 && thread.state !== 'exited'; i++) retired.step();
  assert.equal(thread.state, 'exited'); assert.deepEqual(records(retired, 1), [[1, 0, 0, 0, 0]]);
  assert.equal(thread._dllAttachOperation, null);
  assert.equal(owner.receipt().dllCallbacksRetired, true);
  console.log('PASS seven invalid-state controls, original/restored cancel, no late publication, retired endpoint fencing');
}
async function main() {
  const bytes = fs.readFileSync(process.env.WA_TEST_WASM || path.join(__dirname, '../build/wine-assembly.wasm'));
  const twin = wasm.prepareModuleBytes(bytes), globals = wasm.mutableGlobals(twin), module = await WebAssembly.compile(twin);
  const selected = process.argv.find(a => a.startsWith('--case='))?.slice(7);
  for (const [count, boundary, fault, moduleCount] of [[0, 'pending'], [1, 'pending', false, 0], [1, 'pending'], [1, 'sleep1'], [1, 'sleep2'], [3, 'sleep1'], [3, 'between'], [15, 'sleep1'], [1, 'sleep1', true], [1, 'detach']]) {
    if (selected && selected !== `${count}-${boundary}${fault ? '-fault' : ''}`) continue;
    await runCase(module, globals, count, boundary, fault, moduleCount);
  }
  if (!selected || selected === 'controls') await controls(module, globals);
}
if (require.main === module) main().catch(error => { console.error(error); process.exitCode = 1; });
module.exports = { main, fixture, runtime, capture, restore, finish, records };
