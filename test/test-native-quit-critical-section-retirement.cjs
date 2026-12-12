'use strict';

// Real compiled WAT, guest x86 and native Workers. A held-section diagnostic
// at process exit is observable state, not evidence that the host crashed.
const { checkLoadPeEntry } = require('../lib/process-boot');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const vm = require('node:vm');
const { Worker } = require('node:worker_threads');
const { spawnSync } = require('node:child_process');
const { createHostImports } = require('../lib/host-imports');
const { ThreadManager } = require('../lib/thread-manager');
const { GuestThreadHost } = require('../lib/guest-thread-host');
const { createGuestMainOwner } = require('../lib/guest-main-owner');
const { makeFixture, iat } = require('../tools/kernel32-native-fixture');
const sigs = require('../lib/host-import-sigs.generated.json').sigs;
const u32 = n => { const b = Buffer.alloc(4); b.writeUInt32LE(n >>> 0); return [...b]; };
const call = (fn, args = []) => [
  ...args.slice().reverse().flatMap(v => [0x68, ...u32(v)]), 0xb8, ...u32(fn), 0xff, 0xd0,
];
const store = (address, value) => [0xc7, 0x05, ...u32(address), ...u32(value)];
const ret = [0xc2, 4, 0];
const turn = () => new Promise(resolve => setImmediate(resolve));
async function untilStopped(predicate) {
  const deadline = Date.now() + 5000;
  while (!predicate() && Date.now() < deadline) await new Promise(resolve => setTimeout(resolve, 2));
  assert(predicate(), 'bounded retirement progress');
}
const hostContext = { console, URLSearchParams, setTimeout, clearTimeout, setInterval, clearInterval,
  window: {}, location: { search: '' } };
vm.runInNewContext(fs.readFileSync(require.resolve('../host.js'), 'utf8') +
  '\nglobalThis.WineAssembly = WineAssembly;', hostContext);

async function stopCase(f, handle, owner, waiter, cs, after) {
  const { e, tm, host } = f, link = owner.link;
  const links = [...host.threadLinks.values()];
  const events = [], faults = [], nativeCleanup = [], lateAccess = [], unhandled = [];
  const onUnhandled = error => unhandled.push(String(error));
  const wine = new hostContext.WineAssembly();
  Object.assign(wine, { running: true, memory: f.memory, instance: tm.mainInstance,
    threadManager: tm, renderer: null, hostCtx: f.ctx,
    logToUI: line => f.logs.push(line) });
  const checkLive = name => {
    if (!wine.memory) { lateAccess.push(name); throw Error('post-release ' + name); }
  };
  // Guard the scheduler's retained native instance and memory/clock closures,
  // including calls whose exceptions the production cleanup catches/logs.
  tm.mainInstance = { exports: Object.fromEntries(Object.entries(e).map(([name, value]) =>
    [name, typeof value === 'function' ? (...args) => { checkLive(name); return value(...args); } : value])) };
  tm.memory = { get buffer() { checkLive('scheduler memory'); return f.memory.buffer; } };
  f.ctx.getMemory = () => { checkLive('host import memory'); return f.memory.buffer; };
  const now = tm._waitNow.bind(tm);
  tm._waitNow = () => { checkLive('scheduler clock'); assert(!host._stopped, 'no retired clock polling'); return now(); };
  const mark = tm._markThreadExited.bind(tm);
  tm._markThreadExited = (...args) => {
    nativeCleanup.push(args[3]);
    assert(!host._stopped, 'host cancellation cannot enter native guest-exit cleanup');
    return mark(...args);
  };
  for (const l of links) {
    l.worker.on('exit', () => events.push('guest-exit-' + l.slot));
    l.worker.on('error', error => faults.push(String(error)));
  }
  // A real render agent holds this exact guest Memory, as a renderer does.
  // Its transport is controlled; Manager.stop owns the physical join.
  const renderWorker = new Worker(`
    const {parentPort, workerData} = require('node:worker_threads');
    const view = new Uint8Array(workerData.buffer);
    parentPort.on('message', m => {
      if (m.t === 'render-init') parentPort.postMessage({t:'render-ready'});
      if (m.t === 'render-open') parentPort.postMessage({t:'render-event', endpointId:m.endpointId,
        message:{t:'ready'}});
      if (m.t === 'render-stop') parentPort.postMessage({t:'render-stopped', heapHead:0});
    });`, { eval: true, workerData: { buffer: f.memory.buffer } });
  renderWorker.on('exit', () => events.push('render-exit'));
  renderWorker.on('error', error => faults.push(String(error)));
  const { Manager } = require('../lib/render-worker');
  const manager = new Manager({ workerFactory: () => renderWorker, shutdownTimeoutMs: 1000 });
  wine._renderWorkerManager = manager;
  wine._renderWorkerManagerReady = manager.ready;
  const release = wine._releaseGuestMemory;
  wine._releaseGuestMemory = function() {
    release.call(this);
    if (!this.memory) {
      for (const l of links) {
        assert(events.includes('guest-exit-' + l.slot), 'each real guest joined before release');
        assert(l._retirementComplete); assert.equal(l.worker, null);
        assert.equal(l._pending.size, 0);
      }
      assert(events.includes('render-exit'), 'real render joined before release');
      assert(manager._finished); assert.equal(manager.ports.size, 0);
      assert.equal(host.threadLinks.size, 0); assert.equal(host._retirementLinks, null);
      events.push('memory-release');
    }
  };
  // Retained views below are test oracles only: production closures above may
  // not access released memory. They prove the owner is still recursive and
  // the parked waiter's store never ran; Stop must not unlock a dying process.
  const csView = new Uint8Array(f.memory.buffer, e.guest_to_wasm(cs), 24);
  const csBefore = Buffer.from(csView);
  const afterView = new Uint32Array(f.memory.buffer, e.guest_to_wasm(after), 1);
  const oldStack = owner.stackAlloc, oldSlot = link.slot;
  const detached = new Set(), detach = host.broker.detachWriter.bind(host.broker);
  host.broker.detachWriter = (slot, worker, terminated) => {
    const result = detach(slot, worker, terminated);
    if (terminated) detached.add(slot);
    return result;
  };
  const logStart = f.logs.length;
  process.on('unhandledRejection', onUnhandled);
  try {
    await manager.ready;
    const renderEndpoint = manager.createEndpoint({ api: 'stop-fixture' });
    await renderEndpoint.ready;
    assert.equal(manager.ports.size, 1, 'live render endpoint before Stop');
    tm._freeRunDispatch(handle, owner, 100, tm.workerSyncState());
    assert(owner.inFlight); assert(owner.freeRunPending);
    const request = [...link._pending.entries()].find(([, p]) => p.command === 'slice');
    assert(request, 'actual native guest slice pending at Stop');
    wine.stop({ repaint: false });
    assert(wine.memory, 'Node terminate is an asynchronous join');
    await untilStopped(() => !wine.memory && !owner.freeRunPending);
    await turn();
    assert.deepEqual(nativeCleanup, [], 'no native guest-exit cleanup after host cancellation');
    assert.deepEqual(lateAccess, [], 'no retained export/import/memory access after release');
    assert.deepEqual(unhandled, [], 'retired finalizer cannot poll the clock or escape');
    assert.deepEqual(faults, []);
    // Test a late old-generation reply and both callback/slice admission after
    // physical joins. Neither may resurrect a writer or resume this waiter.
    link._onMessage({ t: 'sliceDone', seq: request[0], yield: 2, eip: 0, blocks: 1 });
    await assert.rejects(link.callExport('test_cs_try_enter', cs), error => link.isRetirementCancellation(error));
    await assert.rejects(link.slice(100, {}), error => link.isRetirementCancellation(error));
    assert.equal(owner.state, 'active', 'host cancellation is not a Windows guest exit');
    assert.equal(waiter.state, 'active'); assert(waiter.parkedCriticalSection);
    assert.equal(owner._exitCleanup, undefined); assert.equal(waiter._exitCleanup, undefined);
    assert.equal(tm.getExitCodeThread(handle), 0x103);
    assert.equal(owner.stackAlloc, oldStack, 'no stack reclamation on host cancellation');
    assert.notEqual(tm._allocWorkerSlot(), owner.tid, 'cancelled owner keeps its scheduler slot');
    assert.equal(host._releaseRpcSlot(link), false, 'stopped host cannot recycle the old RPC writer');
    assert(!host._freeSlots.includes(oldSlot));
    assert.equal(owner.inFlight, false); assert.equal(owner.freeRunPending, false);
    assert.equal(link._pending.size, 0);
    assert(renderEndpoint.closed, 'old render endpoint retired');
    for (const l of links) assert(detached.has(l.slot), 'physical writer detach receipt for each old slot');
    assert.deepEqual(Buffer.from(csView), csBefore, 'Stop preserves abandoned recursive ownership');
    assert.equal(afterView[0], 0, 'stopped real parked waiter never executes');
    assert.deepEqual(f.exits, [], 'no invented ExitProcess import');
    // An actual native reply may race between cancellation and termination.
    // Its removed request can log this exact orphan diagnostic. All other
    // diagnostics (especially faults/exit cleanup) remain test failures.
    const stopLogs = f.logs.slice(logStart);
    assert(stopLogs.every(line => line === `[guest-worker ${oldSlot}] unexpected message sliceDone`),
      'intentional Stop cannot report a guest fault: ' + JSON.stringify(stopLogs));
    assert.equal(wine.memoryPinned, undefined); assert.equal(wine._guestRuntimeForced, undefined);
    return { stopped: true, guestJoins: links.length, renderJoined: true, events,
      noNativeCleanup: true, noLateAccess: true, waiterNeverExecuted: true, slotsRetained: true };
  } finally {
    wine.stop({ repaint: false });
    await host.stop(); await manager.stop();
    process.off('unhandledRejection', onUnhandled);
  }
}

async function fixture(module, remote, workerMain = false) {
  const memory = new WebAssembly.Memory({ initial: 8192, maximum: 8192, shared: true });
  const exits = [], logs = [];
  const ctx = { getMemory: () => memory.buffer,
    resourceJson: { menus: {}, dialogs: {}, strings: {}, bitmaps: {} }, onExit: code => exits.push(code) };
  const imports = createHostImports(ctx); imports.host.memory = memory;
  let tm, host;
  imports.host.exit_thread = code => tm.exitThread(code);
  const instance = await WebAssembly.instantiate(module, imports), e = instance.exports;
  ctx.exports = e;
  const pe = makeFixture();
  new Uint8Array(memory.buffer, e.get_staging(), pe.length).set(pe);
  assert(checkLoadPeEntry(e.load_pe(pe.length)));
  if (remote) host = new GuestThreadHost({ module, memory, hostImports: imports.host, sigs,
    workerUrl: path.resolve(__dirname, '../lib/guest-worker.js'), clockIntervalMs: 0,
    localMainExports: workerMain ? undefined : () => e, log: line => logs.push(line) });
  tm = new ThreadManager(module, memory, instance, () => imports, { workerBackend: host });
  tm._log = line => logs.push(line);
  const write = bytes => {
    const a = e.guest_alloc(bytes.length) >>> 0;
    new Uint8Array(memory.buffer, e.guest_to_wasm(a), bytes.length).set(bytes);
    return a;
  };
  const string = s => write([...Buffer.from(s + '\0')]);
  const stack = e.get_esp();
  const invoke = (fn, args) => {
    const code = write([...call(fn, args), 0xc3]);
    e.clear_yield(); e.set_esp(stack); e.call_func(code, 0, 0, 0, 0); e.run(10000);
    assert.equal(e.get_eip(), 0); return e.get_eax() >>> 0;
  };
  const k = invoke(e.guest_read32(iat('LoadLibraryA')), [string('KERNEL32.DLL')]);
  const api = Object.fromEntries(['EnterCriticalSection', 'LeaveCriticalSection', 'ExitThread',
    'ExitProcess', 'Sleep'].map(name => {
    const fn = invoke(e.guest_read32(iat('GetProcAddress')), [k, string(name)]);
    assert(fn, name); return [name, fn];
  }));
  const state = cs => [e.guest_read32(cs + 4) | 0, e.guest_read32(cs + 8), e.guest_read32(cs + 12)];
  return { memory, e, tm, host, exits, logs, write, api, state, ctx };
}

async function threadCase(module, remote, kind, packed) {
  const f = await fixture(module, remote);
  const { e, tm, host, write, api, state } = f;
  const cs = write(Array(32).fill(0)) + (packed ? 1 : 0), entered = write([0,0,0,0]), after = write([0,0,0,0]);
  e.test_cs_init(cs);
  const ownerCode = write([...call(api.EnterCriticalSection, [cs]),
    ...call(api.EnterCriticalSection, [cs]), ...store(entered, 1),
    ...call(api.Sleep, [100000]),
    ...(kind === 'trap' ? [0x0f, 0x0b] : kind === 'ExitThread' ? call(api.ExitThread, [37]) : [0xb8, ...u32(19), ...ret])]);
  const waiterCode = write([...call(api.EnterCriticalSection, [cs]), ...store(after, 1),
    ...call(api.LeaveCriticalSection, [cs]), ...ret]);
  const step = async () => remote ? tm.runWorkerSlices(100) : tm.runSlice(100, { quantumSteps: 100 });
  const until = async predicate => {
    for (let i = 0; i < 40 && !predicate(); i++) await step();
    assert(predicate(), 'bounded scheduler progress');
  };
  try {
    if (host) await host.start();
    const handle = tm.createThread(ownerCode, 0, 65536, 0, 0);
    await tm.spawnPending(); const owner = tm.threads.get(handle);
    await until(() => e.guest_read32(entered) === 1);
    const ownerId = owner.tid + 1;
    assert.deepEqual(state(cs), [1, 2, ownerId]);
    const waiterHandle = tm.createThread(waiterCode, 0, 65536, 0, 0);
    await tm.spawnPending(); const waiter = tm.threads.get(waiterHandle);
    await until(() => remote ? !!waiter.parkedCriticalSection : waiter.instance.exports.get_cs_waits() > 0);
    assert.equal(e.guest_read32(after), 0, 'live owner excludes real waiter');
    assert.deepEqual(state(cs), [1, 2, ownerId]);
    if (kind === 'STOP') {
      // Process cancellation retires writers, not Windows guest threads.
      // Actual exits below still release recursive sections for live waiters.
      return { remote, kind, packed, ...await stopCase(f, handle, owner, waiter, cs, after), logs: f.logs };
    }
    if (kind === 'TerminateThread') {
      tm.terminateThread(handle, 23);
      // A native writer must be joined before the test can reuse its slot.
      if (host) await host.dropThread(owner.link);
    } else {
      owner.sleepUntil = 0;
      if (remote) await owner.link.callExport('clear_yield'); else owner.instance.exports.clear_yield();
      await until(() => owner.state === 'exited');
    }
    assert.equal(owner.state, 'exited');
    assert.equal(owner.exitCode, kind === 'trap' ? 1 : kind === 'ExitThread' ? 37 : kind === 'TerminateThread' ? 23 : 19);
    assert.equal(owner._exitCleanup.complete, true);
    await until(() => e.guest_read32(after) === 1 && waiter.state === 'exited');
    assert.deepEqual(state(cs), [-1, 0, 0], 'real parked waiter acquired once and released');
    assert.equal(e.release_cs_owned_by(ownerId), 0, 'late duplicate retirement cannot touch another owner');
    const warning = f.logs.filter(line => /ended owning 1 critical section/.test(line));
    assert.equal(warning.length, 1, 'one diagnostic for actual abandoned recursive section');
    const trap = f.logs.some(line => /trap|crash|slice failed/i.test(line));
    if (kind === 'trap') assert(trap, 'genuine trap retains error diagnostics');
    return { remote, kind, packed, exitCode: owner.exitCode, reason: owner._exitCleanup.reason,
      waiterProgress: true, warningCount: warning.length, logs: f.logs };
  } finally { await host?.stop(); f.ctx.stopAudio?.(); }
}

async function mainCase(module, remote, kind) {
  const f = await fixture(module, remote, true);
  const { e, host, write, api, state } = f;
  let link;
  try {
    if (host) { await host.start(); link = host.link; }
    const owner = createGuestMainOwner(remote ? { worker: host } : { localExports: e });
    // Load on the actual main owner, as the native CLI does. Shared data and
    // per-instance registers must not be confused with the idle shadow.
    if (remote) { const pe = makeFixture(); assert(checkLoadPeEntry(await owner.call('load_pe', pe.length))); }
    const cs = await owner.call('guest_alloc', 24), marker = await owner.call('guest_alloc', 4);
    await owner.call('test_cs_init', cs);
    const code = [...call(api.EnterCriticalSection, [cs]), ...store(marker, 1),
      ...(kind === 'ordinaryExit' ? [...call(api.ExitProcess, [0]), ...store(marker, 2), 0x0f, 0x0b]
        : kind === 'trap' ? [0x0f, 0x0b] : [0xc3])];
    const addr = await owner.call('guest_alloc', code.length);
    new Uint8Array(f.memory.buffer, await owner.call('guest_to_wasm', addr), code.length).set(code);
    await owner.call('call_func', addr, 0, 0, 0, 0);
    let error;
    try { const result = await owner.run(1000); if (result?.trapped) error = result.trapped; }
    catch (caught) { error = String(caught); }
    assert.equal(e.guest_read32(marker), 1, 'post-ExitProcess continuation cannot run');
    assert.deepEqual(state(cs), [0, 1, 1], 'held-main diagnostic is reproducible without assuming a crash');
    if (kind === 'trap') { assert(error); assert.deepEqual(f.exits, []); }
    else { assert.ifError(error); assert.deepEqual(f.exits, kind === 'ordinaryExit' ? [0] : []); }
    const terminal = await owner.read(['get_eip', 'get_yield_reason']);
    if (kind === 'ordinaryExit') assert.equal(terminal.get_eip, 0);
    if (host) {
      await host.stop();
      await assert.rejects(link.callExport('test_cs_try_enter', cs), /stopp|retir/i);
      assert(link._retirementComplete); assert.equal(link.worker, null);
    }
    return { remote, kind, heldAtExit: state(cs), exits: f.exits, error: error ? String(error) : null, terminal };
  } finally { await host?.stop(); f.ctx.stopAudio?.(); }
}

async function main() {
  const bytes = require('./compile-src').compileSrcWasm();
  if (process.env.NATIVE_QUIT_CS_MODULE_OUT) fs.writeFileSync(process.env.NATIVE_QUIT_CS_MODULE_OUT, bytes);
  console.log(JSON.stringify({ moduleSHA256: crypto.createHash('sha256').update(bytes).digest('hex'), bytes: bytes.length }));
  const module = await WebAssembly.compile(bytes);
  for (const remote of [false, true]) {
    for (const kind of ['ordinaryExit', 'mainReturn', 'trap']) console.log(JSON.stringify(await mainCase(module, remote, kind)));
    for (const packed of [false, true]) for (const kind of ['return', 'ExitThread', 'trap', 'TerminateThread', ...(remote ? ['STOP'] : [])])
      console.log(JSON.stringify(await threadCase(module, remote, kind, packed)));
  }
  console.log('PASS 24 real compiled-WAT native main/retirement/waiter/STOP/error controls; all Workers joined');
}

if (process.argv.includes('--native-child')) main().catch(error => { console.error(error); process.exitCode = 1; });
else {
  // Independent finite watchdog, including synchronous WAT compilation and
  // blocked native Workers. Workers are threads of this one child process.
  const result = spawnSync(process.execPath, [__filename, '--native-child'], {
    encoding: 'utf8', timeout: 120000, killSignal: 'SIGKILL', maxBuffer: 8 * 1024 * 1024,
  });
  process.stdout.write(result.stdout || ''); process.stderr.write(result.stderr || '');
  if (result.error) console.error(result.error);
  if (result.status !== 0 || result.signal || result.error) process.exitCode = 1;
}
