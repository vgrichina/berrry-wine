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
//   - a link inside a cross-thread send: settle parks its drive loop at the
//     next step boundary (its command reply lands first), quiesce accepts
//     the parked records, release lets the loop run on;
//     (it used to be left unsettled and refused);
//   - the bound holds: a retirement that never ends returns after it.
const assert = require('node:assert/strict');
const { ThreadManager } = require('../lib/thread-manager');
const { GuestThreadHost } = require('../lib/guest-thread-host');

const host = fields => Object.assign(Object.create(GuestThreadHost.prototype), {
  _stopped: false, _startingLinks: new Set(), _retirementLinks: null, threadLinks: new Map(),
  _localSendFrames: [], _localSendWaits: { rootSend: null }, _nestedWaitActive: 0 }, fields);
const link = fields => Object.assign({ _pending: new Map(), threadSendDepth: 0, _waveOffer: null }, fields);

(async () => {
  // Retiring Worker: Node's terminate() resolves later, by wall clock.
  const retiring = link({});
  const h1 = host({ _retirementLinks: new Set([retiring]) });
  assert.throws(() => h1.snapshotQuiesce(), /snapshot invariant: .*retiring/);
  setTimeout(() => h1._retirementLinks.delete(retiring), 30);
  await h1.snapshotSettle();
  assert.equal(h1.snapshotQuiesce(), null, 'retirement finished during settle');

  // A command reply in flight is waited for, inside a cross-thread send too.
  const busy = link({ _pending: new Map([[1, {}]]) });
  const h2 = host({ threadLinks: new Map([[1, busy]]) });
  setTimeout(() => busy._pending.clear(), 20);
  await h2.snapshotSettle();
  assert.equal(h2.snapshotQuiesce(), null);
  const sending = link({ _pending: new Map([[1, {}]]), threadSendDepth: 1 });
  const rec = { phase: 'resume', yieldState: { waitPolls: 0, waitStartedAt: 0 }, child: null };
  const h3 = host({ threadLinks: new Map([[1, sending]]), _sendLoops: new Set([rec]),
    _localSendWaits: { rootSend: null } });
  // The drive loop's step: its command reply lands, then it reaches the park point.
  let parked = null;
  setTimeout(() => { sending._pending.clear(); parked = h3._sendParkPoint(rec); }, 20);
  const t0 = Date.now();
  await h3.snapshotSettle();
  assert.ok(Date.now() - t0 < 1000, 'the step finished and parked well before the bound');
  assert.equal(h3.snapshotQuiesce(), null, 'a parked send is data');
  let resumed = false;
  parked.then(() => { resumed = true; });
  h3.snapshotReleaseSends();
  await new Promise(resolve => setTimeout(resolve, 0));
  assert.ok(resumed, 'release lets the drive loop run on');
  // No bound: a step that has not reached its park point is waited for
  // (a hermetic step always does); quiesce before that is an invariant break.
  const stuck = { phase: 'resume', yieldState: {}, child: null };
  const h3b = host({ _sendLoops: new Set([stuck]), _localSendWaits: { rootSend: null } });
  let parkedLate = false;
  const s3b = h3b.snapshotSettle().then(() => { parkedLate = true; });
  await new Promise(resolve => setTimeout(resolve, 40));
  assert.equal(parkedLate, false, 'settle still waits for the step');
  assert.throws(() => h3b.snapshotQuiesce(), /snapshot invariant: a cross-thread SendMessage step is still running after settle/);
  h3b._sendPark.parked.add(stuck);
  await s3b;
  assert.equal(h3b.snapshotQuiesce(), null, 'parked: data');
  h3b.snapshotReleaseSends();

  // No bound: a retirement is waited for however long it takes.
  const late = link({});
  const h4 = host({ _retirementLinks: new Set([late]) });
  const t1 = Date.now();
  setTimeout(() => h4._retirementLinks.delete(late), 60);
  await h4.snapshotSettle();
  assert.ok(Date.now() - t1 >= 50);
  assert.equal(h4.snapshotQuiesce(), null);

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
  assert.throws(() => tm.snapshotQuiesce(), /snapshot invariant: thread spawn pending after settle/);
  await tm.snapshotSettle();
  assert.equal(spawned, 1);
  assert.equal(tm.snapshotQuiesce(), null, 'spawned before the save');
  // No Worker backend: nothing to do, no wait.
  const coop = Object.create(ThreadManager.prototype);
  coop.workerBackend = null;
  await coop.snapshotSettle();
  console.log('test-snapshot-thread-settle: ok');
})().catch(error => { console.error(error); process.exit(1); });
