'use strict';
// test-snapshot-thread-settle.js -- S8 settle: transient Worker handshakes
// finish at a save point instead of refusing it.
//
//   tl;dr
//   ThreadManager.snapshotSettle starts the pending-thread spawn pass and
//   waits for it, then GuestThreadHost.snapshotSettle waits out Workers that
//   are starting or retiring and command replies in flight. Here both run on
//   stand-in state (the real paths are covered by the sndrec32 corpus row):
//   - a pending thread is spawned and the "thread spawn pending" refusal
//     is gone afterwards;
//   - a retiring link resolving on a wall-clock timer is waited for;
//   - a link inside a cross-thread send is NOT waited for (live state, the
//     quiesce refusal stays);
//   - the bound holds: a retirement that never ends returns after it.
const assert = require('node:assert/strict');
const { ThreadManager } = require('../lib/thread-manager');
const { GuestThreadHost } = require('../lib/guest-thread-host');

const host = fields => Object.assign(Object.create(GuestThreadHost.prototype), {
  _stopped: false, _startingLinks: new Set(), _retirementLinks: null, threadLinks: new Map(),
  _localSendFrames: [], _nestedWaitActive: 0 }, fields);
const link = fields => Object.assign({ _pending: new Map(), threadSendDepth: 0, _waveOffer: null }, fields);

(async () => {
  // Retiring Worker: Node's terminate() resolves later, by wall clock.
  const retiring = link({});
  const h1 = host({ _retirementLinks: new Set([retiring]) });
  assert.match(h1.snapshotQuiesce(), /retiring/);
  setTimeout(() => h1._retirementLinks.delete(retiring), 30);
  await h1.snapshotSettle();
  assert.equal(h1.snapshotQuiesce(), null, 'retirement finished during settle');

  // A command reply in flight is waited for; a cross-thread send is not.
  const busy = link({ _pending: new Map([[1, {}]]) });
  const h2 = host({ threadLinks: new Map([[1, busy]]) });
  setTimeout(() => busy._pending.clear(), 20);
  await h2.snapshotSettle();
  assert.equal(h2.snapshotQuiesce(), null);
  const sending = link({ _pending: new Map([[1, {}]]), threadSendDepth: 1 });
  const h3 = host({ threadLinks: new Map([[1, sending]]) });
  const t0 = Date.now();
  await h3.snapshotSettle();
  assert.ok(Date.now() - t0 < 1000, 'a live send is not waited for');
  assert.match(h3.snapshotQuiesce(), /command in flight|cross-thread send/);

  // Bounded: a retirement that never completes is left to quiesce to refuse.
  const h4 = host({ _retirementLinks: new Set([link({})]) });
  const t1 = Date.now();
  await h4.snapshotSettle(Date.now() + 60);
  assert.ok(Date.now() - t1 >= 50);
  assert.match(h4.snapshotQuiesce(), /retiring/);

  // ThreadManager: a pending thread's spawn completes at the save point.
  const tm = Object.create(ThreadManager.prototype);
  const backend = host({});
  let spawned = 0;
  Object.assign(tm, {
    workerBackend: backend, _pendingThreads: [{ handle: 0xe1000, suspendCount: 0 }], _spawningWorkers: null,
    _backgroundSpawnFlight: null, _workerSpawnError: null, _renderSendContinuations: new Map(), threads: new Map(),
    _spawnPendingWorkersPass: async function () {
      await new Promise(resolve => setTimeout(resolve, 25));   // a Worker boot
      this._pendingThreads.shift(); spawned++;
    },
  });
  assert.equal(tm.snapshotQuiesce(), 'thread spawn pending');
  await tm.snapshotSettle();
  assert.equal(spawned, 1);
  assert.equal(tm.snapshotQuiesce(), null, 'spawned before the save');
  // No Worker backend: nothing to do, no wait.
  const coop = Object.create(ThreadManager.prototype);
  coop.workerBackend = null;
  await coop.snapshotSettle();
  console.log('test-snapshot-thread-settle: ok');
})().catch(error => { console.error(error); process.exit(1); });
