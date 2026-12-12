'use strict';
// Authored endpoint transport; production bridge and host Stop/release.
// No guest binaries, native exports, GPU pixels or external endpoints.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { Bridge } = require('../lib/gpu-stream-host');
const { CONST } = require('../lib/gpu-stream');
const deferred = () => {
  let resolve, reject;
  const promise = new Promise((yes, no) => { resolve = yes; reject = no; });
  return { promise, resolve, reject };
};
const flush = async () => { for (let i = 0; i < 30; i++) await Promise.resolve(); };
function endpoint(id) {
  const finish = deferred(), listeners = [];
  return { id, ready: Promise.resolve(), terminated: 0, requests: [], finish, listeners,
    addEventListener(_type, listener) { listeners.push(listener); },
    request(message) { const result = deferred(); this.requests.push({ message, result }); return result.promise; },
    terminate() { this.terminated++; return finish.promise; },
  };
}
async function opened(ep = endpoint(1)) {
  const bridge = new Bridge({ api: 'glide', createRenderEndpoint: async () => ep });
  bridge._openWorker(); await bridge.endpointReady;
  return { bridge, ep };
}
const sandbox = { console, URLSearchParams, setTimeout, clearTimeout, setInterval, clearInterval,
  window: {}, location: { search: '' } };
vm.runInNewContext(fs.readFileSync(path.join(__dirname, '../host.js'), 'utf8') +
  '\nglobalThis.WineAssembly = WineAssembly;', sandbox);
function host(bridge, extra = {}) {
  const wine = new sandbox.WineAssembly();
  const events = [];
  Object.assign(wine, { running: true, renderer: null, instance: { exports: {} },
    memory: { buffer: new ArrayBuffer(65536) }, _mainImports: { host: {} }, _hostImports: { memory: {} },
    guestWorker: null, threadManager: null, logToUI: m => events.push(m), _deleteOwnSurfacePresentations() {},
    hostCtx: { retireWaveCallbacks() { events.push('callbacks-retired'); }, closeGlide: () => bridge.close(),
      stopAudio() { events.push('audio-stopped'); } }, ...extra });
  return { wine, events };
}
(async () => {
  {
    const { bridge, ep } = await opened();
    const a = bridge.close(), b = bridge.close();
    // Attach before draining: the old code rejects one close with null.terminate.
    const results = Promise.allSettled([a, b]);
    await flush();
    assert.equal(ep.terminated, 1, 'one physical retirement');
    assert.equal(a, b, 'concurrent closes join the same retirement promise');
    assert(bridge.workerClosing, 'retirement remains owned until terminate settles');
    assert.throws(() => bridge._kickWorker(64, CONST.KICK_ASYNC), /closing/);
    ep.finish.resolve();
    assert((await results).every(r => r.status === 'fulfilled'));
    assert.equal(bridge.workerClosing, null);
    await bridge.close(); assert.equal(ep.terminated, 1, 'already retired close is harmless');
    console.log('PASS live/concurrent/already retired close');
  }
  {
    const { bridge, ep } = await opened();
    const done = bridge._kickWorker(64, CONST.KICK_CLOSE);
    await flush(); assert.equal(ep.requests.length, 1);
    const close = bridge.close();
    const joined = Promise.all([done, close]);
    await flush(); assert.equal(ep.terminated, 0, 'queued command must finish first');
    ep.requests[0].result.resolve({ result: 19 });
    await flush(); assert.equal(ep.terminated, 1, 'command close joins process close');
    ep.finish.resolve(); assert.equal((await joined)[0], 19);
    console.log('PASS queued KICK_CLOSE/process close preserves reply and retirement order');
  }
  {
    const starting = deferred();
    const ep = endpoint(8);
    const bridge = new Bridge({ createRenderEndpoint: () => starting.promise });
    bridge._openWorker(); const a = bridge.close(), b = bridge.close();
    assert.equal(a, b); await flush(); assert.equal(ep.terminated, 0);
    starting.resolve(ep); await flush(); assert.equal(ep.terminated, 1);
    ep.finish.resolve(); await a;
    const failure = new Error('authored startup failure');
    const failed = new Bridge({ createRenderEndpoint: () => Promise.reject(failure) });
    failed._openWorker(); const ready = failed.endpointReady;
    await assert.rejects(ready, e => e === failure);
    assert.equal(failed.workerAsyncError, failure, 'startup diagnosis is retained');
    await failed.close(); await failed.close();
    console.log('PASS starting endpoint and failed startup retirement');
  }
  {
    const { bridge, ep } = await opened();
    const oldReady = bridge.endpointReady, oldEpoch = bridge.workerEpoch;
    const oldCallback = ep.listeners[0];
    const close = bridge.close(); await flush(); ep.finish.resolve(); await close;
    const replacement = endpoint(2);
    bridge.options.createRenderEndpoint = async () => replacement;
    bridge._openWorker(); await bridge.endpointReady;
    const epoch = bridge.workerEpoch, ready = bridge.endpointReady;
    let discarded = 0;
    oldCallback({ data: { t: 'frame', frame: { bitmap: { close() { discarded++; } } } } });
    oldCallback({ data: { t: 'gps-error', error: 'stale old fault' } });
    await bridge._retireWorker(oldReady, oldEpoch);
    assert.equal(discarded, 1); assert.equal(bridge.workerAsyncError, null);
    assert.equal(bridge.endpointReady, ready); assert.equal(bridge.workerEpoch, epoch);
    assert.equal(replacement.terminated, 0, 'old continuation cannot retire new endpoint');
    const activeMessage = 'active GPU stream fault';
    replacement.listeners[0]({ data: { t: 'gps-error', error: activeMessage } });
    assert.equal(bridge.workerAsyncError.message, activeMessage, 'live endpoint faults remain diagnostic');
    const active = new Error('active retirement transport fault');
    replacement.finish.reject(active);
    const closing = bridge.close(); await assert.rejects(closing, e => e === active);
    assert.equal(replacement.terminated, 1, 'active failure is not hidden or retried');
    console.log('PASS stale callback/new endpoint fence and active retirement fault');
  }
  {
    const { bridge, ep } = await opened();
    const { wine } = host(bridge);
    // Same product call chain as browser Stop: immediate agent cleanup and
    // immediate guest-memory release both close Glide before microtasks run.
    wine.stop({ repaint: false, releaseNow: true });
    const close = bridge.workerClosing;
    assert(close, 'Stop publishes endpoint retirement synchronously');
    await flush(); assert.equal(ep.terminated, 1);
    ep.finish.resolve(); await close; await bridge.close();
    assert.equal(wine.memory, null); assert.equal(wine._stopped, true);
    console.log('PASS real host synchronous Stop shares endpoint retirement');
  }
  {
    const { bridge, ep } = await opened();
    let managerStopped = false, guestStopped = false, audioStopped = 0;
    const guest = deferred(), render = deferred();
    const manager = { settleRequests() { return 0; }, stop() { managerStopped = true; return render.promise; } };
    const { wine } = host(bridge, {
      threadManager: { workerBackend: { stop() { guestStopped = true; return guest.promise; } } },
      _renderWorkerManager: manager, _renderWorkerManagerReady: Promise.resolve(manager),
    });
    wine._cleanupAudio = () => { audioStopped++; };
    wine.stop({ repaint: false }); wine._releaseGuestMemory();
    await flush(); assert(guestStopped); assert(wine.memory); assert(!managerStopped);
    guest.resolve(); await flush(); assert.equal(ep.terminated, 1);
    assert(wine.memory); assert(!managerStopped, 'heap owner waits for endpoint retirement');
    ep.finish.resolve(); await flush(); assert(managerStopped); assert(wine.memory);
    render.resolve(); await flush(); assert.equal(wine.memory, null);
    assert(audioStopped >= 2, 'audio cleaned before Stop and after worker broker retirement');
    assert.equal(wine._renderWorkerManager, null);
    console.log('PASS memory release waits for guest, endpoint and render manager retirement');
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
