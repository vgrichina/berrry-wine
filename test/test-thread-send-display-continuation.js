#!/usr/bin/env node
'use strict';
// Emulated Windows guest callback/display scheduling. Actual local and Worker
// endpoint commands retain the frame/epoch fence; the display beat is supplied
// explicitly by this small host-control test, without changing guest results.
const assert = require('node:assert/strict');
const ThreadSendWaits = require('../lib/thread-send-waits');
const { fixture, args } = require('./test-thread-send-frame-ownership');
const { context } = require('../tools/repro-thread-send-wait-retirement');
const tick = () => new Promise(resolve => setTimeout(resolve, 1));
async function hostControls() {
  const fs = require('node:fs'), vm = require('node:vm');
  const rafs = new Map(), timers = new Map(); let serial = 0;
  const realm = { console, URLSearchParams, ThreadSendWaits,
    performance: { now: () => 0 },
    requestAnimationFrame(fn) { const id = ++serial; rafs.set(id, fn); return id; },
    cancelAnimationFrame(id) { rafs.delete(id); },
    setTimeout(fn) { const id = ++serial; timers.set(id, fn); return id; },
    clearTimeout(id) { timers.delete(id); } };
  vm.runInNewContext(fs.readFileSync(require.resolve('../host.js'), 'utf8') +
    '\n;globalThis.WineAssembly = WineAssembly;', realm);
  const wine = Object.create(realm.WineAssembly.prototype);
  // A physical screenshot waiter must drain presentation exactly once, and
  // must not create another immutable frame after that drain.
  let drains = 0, redundant = 0, resolved = 0;
  wine.renderer = { repaint() { redundant++; } };
  wine._presentNow = () => { drains++; };
  wine._frozenWaiters = [() => { assert.equal(drains, 1); resolved++; }];
  wine._frozenIdle(); wine._frozenIdle();
  assert.equal(drains, 1); assert.equal(resolved, 1);
  assert.equal(redundant, 0, 'idle caller promise cannot manufacture a publication');
  let ticks = 0, resumes = 0;
  wine.instance = { exports: { vblank_tick() { ticks++; } } };
  wine._awaitVblank(() => resumes++); wine._awaitVblank(() => resumes++);
  assert.equal(rafs.size, 1, 'multiple owners share one real compositor beat');
  const [id, frame] = rafs.entries().next().value; rafs.delete(id); frame(16);
  assert.equal(resumes, 2); assert.equal(ticks, 1, 'one display beat per owning instance');
  assert.equal(timers.size, 0);
  const token = { frameToken: 1, waitEpoch: 2 };
  const rec = { frameToken: 1, yieldState: { callbackDisplay: { ...token, phase: 'parked' } } };
  const link = { sendDrivers: [rec] };
  wine._frozen = true; wine._frozenBudget = 1; wine._frozenSteps = 0; wine._frozenTickMs = 16;
  let clock = 0, publications = 0, idle = 0;
  wine._advanceGuestTickMs = ms => { clock += ms; };
  wine._guestTickMs = () => clock;
  wine._presentNow = () => {};
  wine._frozenWaiters = [() => idle++];
  wine.guestWorker = { sendDisplayLeases: () => [...wine._sendDisplayWaits.pending.values()],
    broker: { publish(row) { publications++; assert.equal(row.tickMs, clock); } } };
  const first = wine._parkThreadSendDisplay(rec, link, token);
  assert.equal(wine._parkThreadSendDisplay(rec, link, token), first);
  assert.throws(() => wine._parkThreadSendDisplay(rec, { sendDrivers: [] }, token), /owner mismatch/);
  assert.throws(() => wine._parkThreadSendDisplay(rec, link, { ...token, waitEpoch: 3 }), /owner mismatch/);
  assert.equal(rafs.size, 0, 'frozen send does not arm a live beat');
  wine._frozenPump(); await first.promise;
  assert.equal(clock, 16); assert.equal(wine._frozenSteps, 1); assert.equal(publications, 1);
  rec.yieldState.callbackDisplay.waitEpoch = 3;
  const second = wine._parkThreadSendDisplay(rec, link, { ...token, waitEpoch: 3 });
  wine._frozenPump(); assert.equal(idle, 1); assert.equal(wine._sendDisplayWaits.pending.size, 1);
  assert.equal(first.cancel(), false);
  wine._frozenBudget = 1; wine._frozenPump(); await second.promise;
  assert.equal(clock, 32); assert.equal(wine._frozenSteps, 2); assert.equal(publications, 2);
  rec.yieldState.callbackDisplay.waitEpoch = 4;
  const retiring = wine._parkThreadSendDisplay(rec, link, { ...token, waitEpoch: 4 });
  wine._cancelVblankWait(); assert.deepEqual(await retiring.promise, { retired: true });
  assert.equal(rafs.size, 0); assert.equal(timers.size, 0);
  wine._frozen = false;
  wine._awaitVblank(() => resumes++);
  const staleFrame = [...rafs.values()][0];
  const staleTimer = [...timers.values()][0];
  wine._cancelVblankWait(); staleFrame(32);
  assert.equal(resumes, 2); assert.equal(ticks, 1, 'cancelled compositor callbacks cannot regain authority');
  wine._awaitVblank(() => resumes++);
  staleTimer(); assert.equal(resumes, 2, 'a stale backstop cannot deliver another owner beat');
  wine._cancelVblankWait();
}
async function until(test) {
  const end = Date.now() + 2000;
  while (!test()) { if (Date.now() >= end) throw Error('display control did not park'); await tick(); }
}
async function queueControls() {
  const q = new ThreadSendWaits.DisplayWaits(), a = {}, b = {};
  const token = { frameToken: 1, waitEpoch: 2 };
  const first = q.wait(a, token), other = q.wait(b, token);
  assert.equal(q.wait(a, token), first);
  assert.throws(() => q.wait(a, { ...token, waitEpoch: 3 }), /another frame or epoch/);
  assert.throws(() => q.wait(a, { ...token, frameToken: 2 }), /another frame or epoch/);
  assert.throws(() => q.wait(null, token), /owner/);
  assert.equal(q.beat(), 2);
  assert.deepEqual(await first.promise, token); assert.deepEqual(await other.promise, token);
  assert.equal(q.beat(), 0, 'duplicate beat cannot deliver a consumed wake');
  const second = q.wait(a, { frameToken: 1, waitEpoch: 3 });
  assert.equal(first.cancel(), false, 'old lease cannot retire the new wait');
  let ready = false; second.promise.then(() => { ready = true; }); await tick();
  assert.equal(ready, false, 'new second wait did not consume the old beat');
  q.retire(); assert.deepEqual(await second.promise, { retired: true });
  assert.throws(() => q.wait(a, token), /retired/);
}
async function endpoints(kind, module) {
  const c = await context(kind, module), q = new ThreadSendWaits.DisplayWaits();
  const { host, manager, link } = c;
  host.threadManager = manager;
  host.awaitThreadSendDisplay = (rec, owner, token) => {
    assert.equal(owner, link); return q.wait(rec, token);
  };
  try {
    await link.callExport('set_next_wait', 13);
    const tickStart = await link.callExport('get_steps');
    const completed = host._dispatchThreadSendToLink(link, args(0, 13), 0, null, { request: {} });
    completed.catch(() => {});
    let result, finished = false, rootPolls = 0;
    completed.then(value => { result = value; finished = true; });
    host.processSendStep = async () => {
      rootPolls++;
      return finished ? { done: true, result, lastError: 0 } : { pending: true };
    };
    const root = host._resolveProcessSend(link, { targetTid: -2 }); root.catch(() => {});
    await until(() => q.pending.size === 1);
    const rec = link.sendDrivers.at(-1), originalPolls = rec.polls;
    const first = structuredClone(rec.yieldState.callbackDisplay);
    await host.snapshotSettle();
    assert.equal(host._sendLoopsQuiet(), true);
    const saved = host._sendStateOut(link);
    assert.deepEqual(saved.sendDrivers.at(-1).yieldState.callbackDisplay, first);
    assert.equal(JSON.stringify(saved).includes('promise'), false);
    assert.equal(await link.callExport('get_yield_reason'), 13);
    assert.equal(await link.callExport('get_steps'), tickStart);
    assert((await link.scopedThreadSendYield({ ...first, waitEpoch: first.waitEpoch + 1 }, true)).ownershipMismatch);
    assert((await link.scopedThreadSendYield({ ...first, frameToken: first.frameToken + 1 }, true)).ownershipMismatch);
    await tick(); assert.equal(rec.polls, originalPolls, 'display parking must not poll/reenter the guest');
    const rootAtPark = rootPolls; await tick();
    assert.equal(rootPolls, rootAtPark, 'the waiting root must also stop polling');
    host.snapshotReleaseSends(); q.beat();
    await until(() => q.pending.size === 1);
    const second = rec.yieldState.callbackDisplay;
    assert.equal(await link.callExport('get_steps'), tickStart + 1);
    assert(second.waitEpoch > first.waitEpoch);
    assert.equal(second.phase, 'parked');
    assert.equal(await link.callExport('get_yield_reason'), 13);
    assert((await link.scopedThreadSendYield(first, true)).ownershipMismatch);
    const secondPolls = rec.polls; await tick(); assert.equal(rec.polls, secondPolls);
    q.beat(); await completed; await root;
    assert.equal(await link.callExport('get_display_ticks'), 2);
    assert.equal(await link.callExport('get_steps'), tickStart, 'callback return restores its caller register context');
    assert.equal(link.sendDrivers.length, 0); assert.equal(q.pending.size, 0);
    assert.equal(await link.callExport('get_depth'), 0);
    // Retirement wakes the live host continuation but never completes a guest
    // yield on behalf of a dead endpoint.
    const retiring = host._dispatchThreadSendToLink(link, args(0, 13), 0, null, { request: {} });
    const rejected = assert.rejects(retiring, /owner retired/);
    await until(() => q.pending.size === 1);
    await host.stop(); await rejected;
    assert.equal(q.pending.size, 0);
  } finally { q.retire(); host.snapshotReleaseSends(); await c.close(); }
}
async function restoredEndpoint(module) {
  let saved, after, sends;
  for (const restoring of [false, true]) {
    const c = await context('Worker', module), q = new ThreadSendWaits.DisplayWaits();
    const { host, link } = c;
    host.threadManager = c.manager;
    host.awaitThreadSendDisplay = (rec, owner, token) => q.wait(rec, token);
    try {
      let completed;
      if (!restoring) {
        await link.callExport('set_next_wait', 13);
        completed = host._dispatchThreadSendToLink(link, args(0, 13), 0, null, { request: {} });
      } else {
        const boot = await link.snapshotSave(); assert.equal(boot.reason, null);
        await link.snapshotAdopt(saved);
        host._sendStateIn(link, structuredClone(sends));
        // This tiny fixture has no logical CPU registry. It must not acquire
        // the browser owner's privileged same-endpoint rollback operation.
        // The real browser regression separately tests authorized rollback.
        await assert.rejects(link.snapshotAdopt(boot.snap, null, { replaceParked: true }), /fences command snapshotAdopt/);
        assert.deepEqual((await link.snapshotSave()).snap, saved);
        assert.equal(q.pending.size, 0);
        const rec = link.sendDrivers.at(-1);
        completed = host._runThreadSendFrame(link, rec, new Set(), { request: {} });
      }
      await until(() => q.pending.size === 1);
      await host.snapshotSettle();
      const snap = await link.snapshotSave(); assert.equal(snap.reason, null); assert(!snap.error);
      if (!restoring) { saved = structuredClone(snap.snap); sends = structuredClone(host._sendStateOut(link)); }
      else { assert.deepEqual(snap.snap, saved); assert.deepEqual(host._sendStateOut(link), sends); }
      host.snapshotReleaseSends(); q.beat();
      await until(() => q.pending.size === 1);
      q.beat(); await completed;
      const end = (await link.snapshotSave()).snap;
      if (!restoring) after = end;
      else assert.deepEqual(end, after, 'all endpoint globals and JS send state must continue exactly');
    } finally { q.retire(); host.snapshotReleaseSends(); await c.close(); }
  }
}
(async () => {
  await hostControls();
  await queueControls();
  const extraWat = `(global $display_ticks (mut i32) (i32.const 0))
    (func (export "get_display_ticks") (result i32) (global.get $display_ticks))
    (func (export "vblank_tick")
      (global.set $display_ticks (i32.add (global.get $display_ticks) (i32.const 1)))
      (global.set $steps (i32.add (global.get $steps) (i32.const 1))))`;
  const module = await fixture({ extraWat });
  for (const kind of ['local', 'Worker']) await endpoints(kind, module);
  await restoredEndpoint(await fixture({ extraWat, transformBytes: require('../lib/snapshot/wasm-state').prepareModuleBytes }));
  console.log('PASS actual local/Worker display parking, two beats/two epochs, exact owned tokens, quiet settle, serializable frame state and retirement; multiple waiters and stale leases');
})().catch(error => { console.error(error); process.exitCode = 1; });
