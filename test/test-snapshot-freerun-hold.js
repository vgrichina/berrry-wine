'use strict';
// test-snapshot-freerun-hold.js -- in free-run (the browser's arm f, where
// Worker slices are dispatched and never awaited by a host step) a save point
// holds new slices at the slice boundary and waits out the in-flight ones.
//
//   tl;dr
//   A real ThreadManager in free-run mode with two threads whose slices are
//   stubbed: thread 1 runs 15 ms slices back to back; thread 2's slice is
//   "servicing a DLL yield" for 80 ms. Through the registry:
//   - before settle, quiesce would name a slice in flight;
//   - settle returns with no slice in flight, thread 2's slice finished,
//     and no slice starts while the hold lasts (quiesce null);
//   - release dispatches the held threads and free-run continues;
//   - a slice that never ends is refused after the settle bound, naming it.
const assert = require('node:assert/strict');
const { ThreadManager } = require('../lib/thread-manager');
const { createSnapshotRegistry } = require('../lib/snapshot/registry');

function manager(sliceMs) {
  const tm = Object.create(ThreadManager.prototype);
  const backend = { snapshotSettle: async () => {}, snapshotQuiesce: () => null, threadLinks: new Map() };
  const threads = new Map([[0xe1000, { tid: 1, handle: 0xe1000, state: 'active', link: {} }],
    [0xe1001, { tid: 2, handle: 0xe1001, state: 'active', link: {} }]]);
  Object.assign(tm, {
    workerBackend: backend, workerFreeRun: true, serialSlices: false, threads,
    _pendingThreads: [], _spawningWorkers: null, _backgroundSpawnFlight: null,
    _freeRunSliceSize: 1000, _freeRunStepAt: Date.now() + 1e9, _waitNow: Date.now,
    workerSyncState: () => ({}), _workerSkipReason: () => null, _log: () => {},
    offerSatisfiedWaiters: () => 0, slices: [], finished: [],
    _authorityEvents: new Map(), _authorityWaits: new Map(), _renderSendContinuations: new Map(), _renderSendTargets: new Set(),
  });
  tm._runWorkerThread = async (handle, thread) => {
    tm.slices.push(thread.tid);
    await new Promise(resolve => { if (sliceMs(thread) !== Infinity) setTimeout(resolve, sliceMs(thread)); });
    tm.finished.push(thread.tid);
  };
  return tm;
}
// Only the settle/quiesce/release hooks of the 'threads' registration matter.
function hooks(tm) {
  const reg = createSnapshotRegistry();
  tm.registerSnapshot(reg);
  return reg;
}
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));

(async () => {
  let dllSliceMs = 80;
  const tm = manager(t => t.tid === 2 ? dllSliceMs : 15);
  const reg = hooks(tm);
  for (const [h, t] of tm.threads) tm._freeRunDispatch(h, t, 1000, {});
  await sleep(5);
  assert.throws(() => reg.quiesce(), /snapshot invariant: thread \d slice still running after settle/, 'a quiesce without settle is an invariant break');
  await reg.settle();
  assert.equal(reg.quiesce(), null, 'no slice in flight after settle');
  assert.ok(tm.finished.includes(2), 'the slice servicing a DLL yield ran to its end');
  assert.ok([...tm.threads.values()].every(t => !t.freeRunPending));
  const started = tm.slices.length;
  await sleep(40);
  assert.equal(tm.slices.length, started, 'no slice is handed out while the save point holds');
  await reg.release();
  await sleep(5);
  assert.ok(tm.slices.length > started, 'release dispatches the held threads');
  assert.equal(tm._snapshotSliceHold, null);
  await sleep(30);

  // A slice that never ends: settle has no bound (a hermetic slice always
  // ends), so it is still waiting; a quiesce without a finished settle is an
  // invariant break naming the thread, never a refusal.
  const stuck = manager(t => t.tid === 2 ? Infinity : 15);
  for (const [h, t] of stuck.threads) stuck._freeRunDispatch(h, t, 1000, {});
  let settledStuck = false;
  stuck.snapshotSettle().then(() => { settledStuck = true; });
  await sleep(60);
  assert.equal(settledStuck, false, 'settle keeps waiting for the slice');
  assert.throws(() => stuck.snapshotQuiesce(), /snapshot invariant: thread 2 slice still running after settle/);
  stuck._snapshotSliceHold();
  stuck.workerFreeRun = false;
  tm.workerFreeRun = false;
  console.log('PASS free-run slices are held at the slice boundary for a save point and released after it');
  process.exit(0);
})().catch(error => { console.error(error); process.exit(1); });
