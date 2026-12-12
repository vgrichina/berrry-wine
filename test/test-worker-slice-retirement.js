'use strict';
// Hold the transport reply, not the scheduler: real WorkerLink request
// correlation, slice continuation and retirement race through ThreadManager.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const {Worker} = require('node:worker_threads');
const {WorkerLink} = require('../lib/guest-thread-host');
const {ThreadManager} = require('../lib/thread-manager');
const turn = () => new Promise(resolve => setImmediate(resolve));
async function until(predicate) {
  for (let i = 0; i < 200; i++) { if (predicate()) return; await new Promise(r => setTimeout(r, 2)); }
  throw Error('fixture boundary deadline');
}
const hostContext = {console, URLSearchParams, setTimeout, clearTimeout, setInterval, clearInterval,
  window: {}, location: {search: ''}};
vm.runInNewContext(fs.readFileSync(require.resolve('../host.js'), 'utf8') +
  '\nglobalThis.WineAssembly = WineAssembly;', hostContext);

function fixture(real = false, tid = 1) {
  const logs = [], events = [], sent = [], faults = [];
  const memory = {buffer: new SharedArrayBuffer(65536)};
  const wine = new hostContext.WineAssembly();
  Object.assign(wine, {running: true, memory, instance: {exports: {get_sync_table: () => 0}},
    renderer: null, hostCtx: {}, _mainImports: {host: {}}, _hostImports: {memory},
    logToUI: m => logs.push(m), _deleteOwnSurfacePresentations() {}});
  const tm = new ThreadManager(null, memory, wine.instance, null, {waitNow: () => {
    assert(wine.memory, 'retired scheduler must not poll the process clock');
    return wine._guestAudioClockRawMs(wine.hostCtx?.sharedAudio);
  }});
  tm._log = m => logs.push(m);
  const link = new WorkerLink({slot: tid, typedTiming: false, loaderRetireTimeout: 100});
  const thread = {tid, state: 'active', link, startAddr: 0x401000};
  tm.threads.set(99, thread); wine.threadManager = tm;
  // Production cleanup must never start on a cancelled process slice. Export
  // canaries also catch writes through a retained native instance after release.
  for (const name of ['beep_retire_thread', 'wnd_destroy_thread_windows',
    'reset_thread_message_queue', 'release_cs_owned_by']) wine.instance.exports[name] = () => {
    events.push(name); assert(wine.memory, 'native cleanup after memory release'); return 0;
  };
  const backend = tm.workerBackend = {
    _stopped: false,
    stop() { this._stopped = true; return link.stop(); },
    terminateNow(reason) { return link.terminateNow(reason); },
    dropThread(owner) { assert.equal(owner, link); events.push('drop'); return link.stop(); },
  };
  const receive = m => link._onMessage(m);
  const receipt = m => ({t: 'retired', seq: m.seq, retired: true,
    endpointIdentity: m.endpointIdentity, dllCallbacksRetired: true});
  if (real) {
    // A real OS Worker is necessary to verify the asynchronous terminate join.
    // Only the transport response is controlled; all host lifetime code runs.
    const worker = new Worker(`
      const {parentPort} = require('node:worker_threads');
      parentPort.on('message', m => {
        if (m.t === 'retireScopedLoaders') parentPort.postMessage({t:'retired', seq:m.seq,
          retired:true, endpointIdentity:m.endpointIdentity, dllCallbacksRetired:true});
        else parentPort.postMessage({held:m.t});
      });`, {eval: true});
    const post = worker.postMessage.bind(worker);
    worker.postMessage = m => { sent.push(m); post(m); };
    worker.on('message', m => { if (m.held) events.push('held-' + m.held); else receive(m); });
    worker.on('exit', () => events.push('worker-exit'));
    worker.on('error', e => faults.push(e));
    link.worker = worker;
    const renderWorker = new Worker(`
      const {parentPort} = require('node:worker_threads');
      parentPort.on('message', m => {
        if (m.t === 'render-init') parentPort.postMessage({t:'render-ready'});
        if (m.t === 'render-stop') parentPort.postMessage({t:'render-stopped', heapHead:0});
      });`, {eval: true});
    renderWorker.on('exit', () => events.push('render-exit'));
    renderWorker.on('error', e => faults.push(e));
    const {Manager} = require('../lib/render-worker');
    const manager = new Manager({workerFactory: () => renderWorker, shutdownTimeoutMs: 200});
    wine._renderWorkerManager = manager;
    wine._renderWorkerManagerReady = manager.ready;
    const release = wine._releaseGuestMemory;
    wine._releaseGuestMemory = function() {
      release.call(this);
      if (!this.memory) {
        assert(events.includes('worker-exit'), 'guest join precedes memory release');
        assert(events.includes('render-exit'), 'render join precedes memory release');
        assert.equal(manager.ports.size, 0); assert(manager._finished);
        events.push('memory-release');
      }
    };
  } else {
    // Browser terminate() is synchronous. This is the releaseNow interleaving
    // from original Expendable: promises unwind after host references are gone.
    link.worker = {postMessage(m) {
      sent.push(m);
      if (m.t === 'retireScopedLoaders') receive(receipt(m));
    }, terminate() { events.push('worker-exit'); }};
  }
  return {wine, tm, link, thread, backend, logs, events, sent, faults};
}

async function cancel(real, phase, tid) {
  const f = fixture(real, tid), {tm, link, wine, thread, logs, events, sent} = f;
  const unhandled = [];
  const onUnhandled = e => unhandled.push(e);
  process.on('unhandledRejection', onUnhandled);
  try {
    tm._freeRunDispatch(99, thread, 100, {});
    assert(sent.some(m => m.t === 'slice'), 'actual slice request admitted');
    if (phase === 'clear') {
      const m = sent.find(m => m.t === 'slice');
      link._onMessage({t: 'sliceDone', seq: m.seq, yield: 15, blocks: 1, eip: 0x401000});
      await until(() => sent.some(m => m.t === 'callExport'));
    } else if (phase === 'resolved') {
      const m = sent.find(m => m.t === 'slice');
      // Resolve before stop, but do not let the async slice continuation run.
      link._onMessage({t: 'sliceDone', seq: m.seq, yield: 15, blocks: 1, eip: 0x401000});
    }
    if (real) await until(() => events.includes('held-' + (phase === 'clear' ? 'callExport' : 'slice')));
    wine.stop({repaint: false, releaseNow: !real});
    if (!real) assert.equal(wine.memory, null, 'browser synchronous release path exercised');
    else {
      assert(wine.memory, 'real Worker termination is not a synchronous join');
      await until(() => wine.memory === null);
    }
    await until(() => !thread.freeRunPending); await turn();
    assert.deepEqual(logs, [], 'cancellation cannot become a guest fault');
    assert.equal(unhandled.length, 0, 'retired free-run continuation settled');
    assert.equal(events.filter(x => /retire_thread|windows|queue|owned_by|drop/.test(x)).length, 0,
      'retirement owns cleanup; scheduler cannot start native thread exit');
    assert.equal(thread.inFlight, false); assert.equal(thread.state, 'active', 'no fabricated guest exit');
    assert.equal(link._pending.size, 0); assert(link._retirementComplete);
    assert.equal(f.faults.length, 0); assert(events.includes('worker-exit'));
    assert.equal(wine.memoryPinned, undefined);
    if (real) assert.equal(wine._guestRuntimeForced, undefined);
    else assert.equal(wine._guestRuntimeForced?.message, 'page hidden');
    console.log(`PASS held ${phase}, ${real ? 'actual Worker join' : 'browser synchronous release'}, guest TID ${tid + 1}`);
  } finally {
    await link.stop(); process.off('unhandledRejection', onUnhandled);
  }
}

async function fault(kind, concurrentStop = false) {
  const {wine, tm, link, thread, logs, sent, events} = fixture();
  try {
    const flight = tm._runWorkerThread(99, thread, 100, {});
    const m = sent.find(m => m.t === 'slice');
    if (kind === 'transport') link._transportFailed(Error('active transport fault'));
    else if (kind === 'trap') link._onMessage({t: 'sliceDone', seq: m.seq,
      trapped: 'active guest trap', eip: 0x401000, blocks: 0});
    else link._onMessage({t: 'error', seq: m.seq, message: 'Callback owner retired'});
    if (concurrentStop) wine.stop({repaint: false, releaseNow: true});
    await flight;
    assert(logs.some(m => m.includes(kind === 'trap' ? 'trapped at' : 'slice failed:') &&
      m.includes(kind === 'transport' ? 'active transport fault' : kind === 'trap'
        ? 'active guest trap' : 'Callback owner retired')),
    'real fault stays visible, even with retirement-like text');
    if (!concurrentStop) {
      assert.equal(thread.state, 'exited'); assert.equal(thread.exitCode, 1);
      assert(events.includes('drop')); assert(thread._exitCleanup.complete);
    }
    console.log(`PASS active ${kind} fault${concurrentStop ? ' before same-turn Stop' : ''}`);
  } finally {
    if (link._transportFailure) {
      if (concurrentStop) await link.stop();
      else {
        await assert.rejects(link.stop(), /active transport fault/);
        assert(!link._retirementComplete, 'transport failure is not a join receipt');
      }
    } else await link.stop();
  }
}

(async () => {
  let failures = 0;
  const cases = [];
  for (const phase of ['slice', 'clear', 'resolved']) cases.push(() => cancel(false, phase, 1));
  // Scheduler/native IDs are zero-based; these are actual guest TIDs 1..16.
  for (let tid = 0; tid < 16; tid++) cases.push(() => cancel(false, 'slice', tid));
  cases.push(() => cancel(true, 'slice', 15), () => cancel(true, 'clear', 1));
  for (const kind of ['transport', 'guest', 'trap']) for (const stopping of [false, true]) cases.push(() => fault(kind, stopping));
  for (const run of cases) try { await run(); } catch (e) { failures++; console.error(e.stack); }
  assert.equal(failures, 0, `${failures}/${cases.length} lifetime cases failed`);
})().catch(e => { console.error(e.stack); process.exitCode = 1; });
