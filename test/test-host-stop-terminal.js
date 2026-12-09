'use strict';
// Issue #43 (lifecycle), host-level regressions:
//   item 1  a guest Worker that never retires is force-terminated at the
//           stop timeout and the memory released; a failed terminate pins.
//   item 2  stop({releaseNow:true}) (pagehide) terminates every agent and
//           drops the Memory in the same task when terminate() is sync.
//   item 3  run() after stop() throws instead of reviving the host.
//   item 4  x86 startup checks for a stop at each await boundary.
//   item 6  release closes the GPU-stream bridges (closeGpsBridges), and
//           ctx.closeGpsBridges closes every bridge the context built.
//   item 8  pinned memory is host state + an onMemoryPinned event.

const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { GuestThreadHost } = require('../lib/guest-thread-host');

const timers = [];
const sandbox = {
  console,
  URLSearchParams,
  setTimeout: (fn, ms) => { timers.push({ fn, ms }); return timers.length; },
  clearTimeout(id) { if (timers[id - 1]) timers[id - 1].fn = null; },
  setInterval: () => 1,
  clearInterval() {},
  window: { WINE_THREADS: true },
  location: { search: '' },
  crossOriginIsolated: true,
  fetch: async () => ({ ok: true, json: async () => ({ sigs: {} }) }),
  GuestThreadHost,
  GuestRpc: require('../lib/guest-rpc.js'),
};
const hostSource = fs.readFileSync(path.join(__dirname, '..', 'host.js'), 'utf8');
vm.runInNewContext(hostSource + '\nglobalThis.WineAssembly = WineAssembly;', sandbox);

function wineHost(extra = {}) {
  const wine = new sandbox.WineAssembly();
  const logs = [];
  Object.assign(wine, {
    running: true,
    renderer: null,
    hostCtx: { retireWaveCallbacks() {} },
    _mainImports: { host: {} },
    instance: { exports: {} },
    memory: { buffer: { byteLength: 512 * 1024 * 1024 } },
    guestWorker: null,
    threadManager: null,
    _hostImports: { memory: {} },
    logToUI: m => logs.push(m),
    _deleteOwnSurfacePresentations: () => {},
  }, extra);
  wine._logs = logs;
  return wine;
}

const flush = async () => { for (let i = 0; i < 20; i++) await Promise.resolve(); };
// Fire every armed timer once (the guest-retirement deadline, the deferred release).
async function fireTimers() {
  for (let round = 0; round < 4; round++) {
    const due = timers.splice(0);
    for (const t of due) if (t.fn) t.fn();
    await flush();
  }
}

(async () => {
  // ---- item 3: run() after stop() throws ----
  {
    const wine = wineHost();
    wine.stop({ repaint: false });
    assert.throws(() => wine.run(), /run\(\) after stop\(\)/);
    assert.strictEqual(wine.running, false, 'a refused run() must not set running');
    await fireTimers();
  }

  // ---- item 4: startup cancellation points ----
  {
    const wine = wineHost();
    wine._throwIfStartupStopped('compile'); // not stopped: no throw
    wine._stopped = true;
    assert.throws(() => wine._throwIfStartupStopped('fonts'),
      e => e.name === 'AbortError' && /host stopped during fonts/.test(e.message));
    wine._watAppRequested = true;
    assert.throws(() => wine._throwIfStartupStopped('compile'), /Applet startup canceled/);
    const init = hostSource.slice(hostSource.indexOf('  async init(canvas) {'));
    for (const stage of ['compile', 'fonts', 'instantiate', 'guest worker start'])
      assert(init.includes(`_throwIfStartupStopped('${stage}')`), `init() lost its '${stage}' stop check`);
  }

  // ---- item 1 + 8: forced retirement at the timeout; failed terminate pins ----
  {
    let forced = 0;
    const backend = {
      stop: () => new Promise(() => {}), // parked on a request that never settles
      forceRetire(reason) { forced++; assert(/timed out/.test(reason.message)); return Promise.resolve(); },
    };
    const wine = wineHost({ threadManager: { workerBackend: backend } });
    let settled = 0;
    wine._renderWorkerManager = { settleRequests: () => { settled++; return 0; } };
    wine.stop({ repaint: false });
    assert.strictEqual(settled, 1, 'stop() settles outstanding render requests first');
    await fireTimers();
    assert.strictEqual(forced, 1, 'the stuck guest Worker is force-retired at the timeout');
    assert(wine._guestRuntimeForced, 'forced retirement is recorded');
    assert.strictEqual(wine.memory, null, 'memory released after forced retirement');
    assert.strictEqual(wine.memoryPinned, undefined);
  }
  {
    const backend = {
      stop: () => new Promise(() => {}),
      forceRetire: () => Promise.reject(new Error('terminate failed')),
    };
    const events = [];
    const wine = wineHost({ threadManager: { workerBackend: backend } });
    wine.onMemoryPinned = pinned => events.push(pinned);
    wine.stop({ repaint: false });
    await fireTimers();
    assert(wine.memory, 'a failed terminate keeps the memory');
    assert(wine.memoryPinned, 'pinned memory is host state');
    assert.strictEqual(wine.memoryPinned.owner, 'guest-runtime');
    assert(/terminate failed/.test(wine.memoryPinned.message));
    assert.strictEqual(wine.memoryPinned.bytes, 512 * 1024 * 1024);
    assert.strictEqual(events.length, 1, 'onMemoryPinned fired once');
    assert(wine._logs.some(m => /guest memory stays pinned \(guest-runtime\)/.test(m)));
  }

  // ---- item 2: pagehide releases synchronously ----
  {
    const calls = [];
    const backend = {
      stop: () => new Promise(() => {}),
      terminateNow: reason => { calls.push(['guest', reason.message]); return true; },
    };
    const manager = {
      settleRequests: () => 0,
      terminateNow: () => { calls.push(['render']); return true; },
    };
    const wine = wineHost({ threadManager: { workerBackend: backend } });
    wine.hostCtx.closeGpsBridges = () => { calls.push(['gps']); return Promise.resolve(0); };
    wine._renderWorkerManager = manager;
    wine._renderWorkerManagerReady = Promise.resolve(manager);
    wine.stop({ repaint: false, releaseNow: true });
    assert.strictEqual(wine.memory, null, 'pagehide drops the Memory in the same task');
    assert.strictEqual(wine.instance, null);
    assert.strictEqual(wine.syncReleased, true);
    assert.deepStrictEqual(calls.map(c => c[0]), ['guest', 'render', 'gps']);
    assert.strictEqual(calls[0][1], 'page hidden');
    await fireTimers();
  }
  {
    // A host whose terminate() is asynchronous (Node) keeps the async path.
    const backend = { stop: () => new Promise(() => {}), terminateNow: () => false };
    const wine = wineHost({ threadManager: { workerBackend: backend } });
    wine.stop({ repaint: false, releaseNow: true });
    assert(wine.memory, 'no synchronous release without synchronous termination');
    assert.strictEqual(wine.syncReleased, false);
  }
  {
    // GuestThreadHost.terminateNow: every link terminated before returning.
    const host = Object.create(GuestThreadHost.prototype);
    const terminated = [];
    const link = n => ({ terminateNow: () => { terminated.push(n); return true; } });
    host.stop = () => Promise.resolve();
    host._retirementLinks = new Set([link(1), link(2)]);
    assert.strictEqual(host.terminateNow(new Error('page hidden')), true);
    assert.deepStrictEqual(terminated, [1, 2]);
    host._retirementLinks = new Set([link(3), { terminateNow: () => false }]);
    assert.strictEqual(host.terminateNow(new Error('page hidden')), false);
  }

  // ---- item 6: release closes GPU-stream bridges; no closeGLRender ----
  {
    const closed = [];
    const wine = wineHost();
    wine.hostCtx.closeGpsBridges = () => { closed.push('gps'); return Promise.resolve(1); };
    wine.hostCtx.closeD3DIMRender = () => { closed.push('d3dim'); return Promise.resolve(); };
    wine.hostCtx.closeGLRender = () => { closed.push('legacy'); };
    const manager = { settleRequests: () => 0, stop: () => Promise.resolve() };
    wine._renderWorkerManager = manager;
    wine._renderWorkerManagerReady = Promise.resolve(manager);
    wine.stop({ repaint: false });
    await fireTimers();
    assert.deepStrictEqual(closed.sort(), ['d3dim', 'gps']);
    assert.strictEqual(wine.memory, null);
    assert(!/closeGLRender'/.test(hostSource), 'host.js still names the removed closeGLRender');
  }
  {
    const { createHostImports } = require('../lib/host-imports');
    const mem = new WebAssembly.Memory({ initial: 1 });
    let closes = 0;
    const ctx = { getMemory: () => mem.buffer, sharedAudio: {},
      d3dimBridge: { close() { closes++; } } };
    createHostImports(ctx);
    assert.strictEqual(typeof ctx.closeGpsBridges, 'function');
    assert.strictEqual(await ctx.closeGpsBridges(), 1);
    assert.strictEqual(closes, 1);
    const ctx2 = { getMemory: () => mem.buffer, sharedAudio: {},
      d3dimBridge: { close() { throw new Error('bridge close failed'); } } };
    createHostImports(ctx2);
    await assert.rejects(ctx2.closeGpsBridges(), /bridge close failed/);
  }

  console.log('PASS test-host-stop-terminal');
})().catch(error => { console.error(error); process.exit(1); });
