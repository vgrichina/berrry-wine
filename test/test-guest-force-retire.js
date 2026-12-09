'use strict';
// Issue #43 lifecycle item 1: the ownership rule at process stop
// (docs/lifecycle.md "Ownership rule at stop").
//
// Real GuestThreadHost / WorkerLink / RenderWorker.Manager; only the Worker
// transports are inert fakes. A guest Worker that never answers the
// scoped-loader retirement ask (it is parked on a request nothing answers):
//   - cooperative stop() alone still never terminates it (pins are honoured),
//   - forceRetire() terminates it, voids its pins, and settles stop(),
//   - a failed terminate() keeps it owned (memory stays pinned).
// And Manager.settleRequests rejects every outstanding endpoint request without
// closing the endpoint or the Worker.
const assert = require('node:assert/strict');
const {GuestThreadHost, WorkerLink} = require('../lib/guest-thread-host');
const RenderWorker = require('../lib/render-worker');

const outcome = p => Promise.resolve(p).then(value => ({value}), error => ({error}));
const tick = () => new Promise(resolve => setTimeout(resolve, 5));

function fixture({terminate} = {}) {
  const host = new GuestThreadHost({hostImports: {}, clockIntervalMs: 0, localMainExports: () => ({})});
  host.broker = {failPublications() {}, awaitingHost: () => true};
  const link = new WorkerLink({slot: 0, typedTiming: false, loaderRetireTimeout: 5});
  // awaitingHost() keeps re-arming the ask timeout: the guest is parked on an
  // import, exactly the --hold-guest browser case. The ask never settles alone.
  link.broker = host.broker;
  const counts = {terminate: 0, asks: 0};
  link.worker = {postMessage(message) { if (message.t === 'retireScopedLoaders') counts.asks++; },
    terminate() { counts.terminate++; return terminate?.(); }};
  link._renderLegacyEndpoint = {terminate() {}};
  link._scopedLoaderUsed = true;
  host.link = link; host.slotTid.set(0, 100);
  return {host, link, counts};
}

const tests = [
  ['cooperative stop never terminates an owner with unanswered pins', async () => {
    const f = fixture();
    let settled = false;
    f.host.stop().then(() => { settled = true; }, () => { settled = true; });
    for (let i = 0; i < 10; i++) await tick();
    assert.equal(settled, false, 'stop() waits for the receipt');
    assert.equal(f.counts.terminate, 0, 'no receipt, no terminate');
    assert(f.counts.asks >= 1);
    // Finish: the process-stop escalation releases the owner.
    await f.host.forceRetire(new Error('test end'));
    assert.equal(settled, true);
  }],
  ['forceRetire terminates, voids pins and settles the pending stop', async () => {
    const f = fixture();
    const stopping = outcome(f.host.stop());
    await tick();
    const cause = new Error('Guest worker retirement timed out');
    await f.host.forceRetire(cause);
    assert.equal(f.counts.terminate, 1);
    assert.equal(f.link._retirementComplete, true);
    assert.equal(f.link._loaderPinsVoided, cause);
    assert.equal(f.link._loaderRetirementReceipt, undefined, 'no receipt was invented');
    assert.equal(f.link.worker, null);
    const r = await stopping;
    assert.equal(r.error, undefined, 'stop() resolves once the owner is terminated');
    assert.equal(f.host._retirementLinks, null);
    await f.host.forceRetire(cause);
    assert.equal(f.counts.terminate, 1, 'idempotent');
  }],
  ['forceRetire before stop() also retires', async () => {
    const f = fixture();
    await f.host.forceRetire(new Error('stop'));
    assert.equal(f.counts.terminate, 1);
    assert.equal(f.link._retirementComplete, true);
  }],
  ['failed terminate keeps the owner (memory stays pinned)', async () => {
    let fail = true;
    const f = fixture({terminate: () => fail ? Promise.reject(new Error('terminate failed')) : undefined});
    const r = await outcome(f.host.forceRetire(new Error('stop')));
    assert.match(String(r.error && (r.error.message || r.error)), /terminate failed|shutdown failures|retirement failures/);
    assert.notEqual(f.link._retirementComplete, true);
    assert.deepEqual([...f.host._retirementLinks], [f.link]);
    fail = false;
    await f.host.forceRetire(new Error('stop'));
    assert.equal(f.link._retirementComplete, true);
  }],
  ['Manager.settleRequests rejects outstanding requests, keeps endpoints open', async () => {
    const posted = [];
    const worker = {postMessage(m) { posted.push(m); }, addEventListener() {}, terminate() {}};
    const manager = new RenderWorker.Manager({workerFactory: () => worker, module: null, memory: null, sigs: {}});
    const a = manager.createEndpoint({api: 'd3dim'}), b = manager.createEndpoint({api: 'd3dim-gps'});
    const ra = outcome(a.request({t: 'x'})), rb = outcome(b.request({t: 'y'})), rb2 = outcome(b.request({t: 'z'}));
    const error = new Error('render request settled: process stopped');
    assert.equal(manager.settleRequests(error), 3);
    for (const r of [ra, rb, rb2]) assert.equal((await r).error, error);
    assert.equal(a.closed, false); assert.equal(b.closed, false); assert.equal(manager.stopped, false);
    // A later request (endpoint close traffic during teardown) still posts.
    const later = outcome(a.request({t: 'later'}));
    const sent = posted.at(-1).message;
    assert.equal(sent.message.t, 'later');
    a._receive({t: 'render-response', requestId: sent.requestId, value: 7});
    assert.equal((await later).value, 7);
    assert.equal(manager.settleRequests(error), 0, 'nothing left outstanding');
  }],
];

(async () => {
  for (const [name, run] of tests) {
    await run();
    console.log('PASS ' + name);
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
