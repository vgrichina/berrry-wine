'use strict';
// test-snapshot-process-send-browser.js -- the Worker-backend (browser)
// cross-process SendMessage is data at a save point: a stepped send polls a
// send table and parks between asks, so a save holds only the sender's root
// wait token, the request and the table row, and a restore re-enters it.
//
//   tl;dr
//   1. main (the in-process local link) sends to another process through a
//      STEPPED resolver (a fake desktop authority: send/reply rows keyed by
//      sender). Settle parks the poll; quiesce is null; `local` carries the
//      root wait; the authority row carries the request. A fresh host
//      restores `local`, re-enters the send (same root wait, no second row),
//      the reply lands in the table, main completes with result + lastError.
//   2. a Worker-thread sender (scripted link with a real ThreadSendWaits)
//      sends through a PROMISE resolver, begun before the session: settle
//      switches it to the host's ProcessSendTable; the save carries the row
//      and the Worker SNAP's root wait. Restored, the reply is put in the
//      restored table row; the sender completes without re-asking the broker.
//   3. a receiver frame's WndProc makes a NESTED cross-process send: the
//      drive-loop record parks in 'nested'; restored, the drive loop asks
//      the same authority row and resumes the frame with its LRESULT.
//   4. the four old refusal strings are gone from lib/.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { GuestThreadHost } = require('../lib/guest-thread-host');
const ThreadSendWaits = require('../lib/thread-send-waits');

const tick = () => new Promise(resolve => setTimeout(resolve, 0));
async function until(cond, what) {
  for (let i = 0; i < 2000; i++) { if (cond()) return; await tick(); }
  throw new Error(`timed out waiting for ${what}`);
}
const clone = v => JSON.parse(JSON.stringify(v));

// A guest instance parked in SendMessage (yield 10).
function fakeExports() {
  const ex = {
    y: 10, lastError: null, completed: null,
    get_yield_reason: () => ex.y,
    set_last_error: v => { ex.lastError = v; },
    complete_thread_send: v => { ex.completed = v; ex.y = 0; },
    clear_yield: () => { ex.y = 0; },
  };
  return ex;
}

// The desktop authority's send table, as lib/process-desktop.js keeps it:
// one row per sender; the first ask queues, a later one collects the reply.
class Authority {
  constructor(state) { this.rows = new Map(state ? state.map(r => [r.key, r]) : []); this.asks = 0; }
  send(key, request) {
    this.asks++;
    const x = this.rows.get(key);
    if (!x) { this.rows.set(key, { key, request: { ...request }, state: 'queued' }); return { pending: true }; }
    if (x.state !== 'done') return { pending: true };
    this.rows.delete(key);
    return { done: true, result: x.result, lastError: x.lastError };
  }
  reply(key, result, lastError) { Object.assign(this.rows.get(key), { state: 'done', result, lastError }); }
  save() { return clone([...this.rows.values()]); }
}
const stepper = auth => (request, link, key) => auth.send(`${key.tid}:${key.frame}`, request);

// A scripted guest-thread Worker that owns a real ThreadSendWaits, with the
// guest-worker.js root-wait handlers and its SNAP's sendWaits.
function workerLink(slot, ex, script = [], log = [], at = 0) {
  const frames = [];
  const waits = new ThreadSendWaits(frames);
  const link = {
    slot, ex, waits, at, _pending: new Map(), threadSendDepth: 0, _waveOffer: null,
    async beginProcessSendWait() { return waits.beginRootSend(ex); },
    async completeProcessSendWait(token, result) { return waits.completeRootSend(token, result, ex); },
    async acknowledgeThreadSendResume(token, epoch) { log.push(`${slot} ack f${token} e${epoch}`); return waits.acknowledgeResume(token, epoch); },
    async callExport(name, ...args) { waits.checkExport(name); return ex[name](...args); },
    async completeThreadSend(result) { log.push(`${slot} complete ${result}`); ex.complete_thread_send(result); return {}; },
    async dispatchThreadSend(args) { log.push(`${slot} dispatch ${args.msg} f${args.frameToken}`); return link.next(); },
    async resumeThreadSendDispatch(value, token, epoch, lastError) {
      log.push(`${slot} resume ${value === undefined ? '-' : value} le${lastError | 0} f${token}`);
      return link.next(value);
    },
    async abortThreadSendDispatch() { log.push(`${slot} abort`); return { aborted: true }; },
    next(value) { const step = script[link.at++]; return typeof step === 'function' ? step(value) : step; },
    // guest-worker.js snapshotSave / snapshotAdopt (the sendWaits part)
    async snapshotSave(probe) {
      if (probe) return { reason: null };
      return { reason: null, snap: { globals: {}, js: { sendWaits: { epoch: waits.epoch, resumes: [...waits.resumes],
        rootSend: waits.rootSend ? { ...waits.rootSend } : null } } } };
    },
    async snapshotAdopt(snap) {
      const sw = snap.js.sendWaits;
      waits.epoch = sw.epoch; waits.resumes = new Map(sw.resumes);
      waits.rootSend = sw.rootSend ? { ...sw.rootSend } : null;
    },
  };
  return link;
}
function bareHost(links, slotTid) {
  const host = new GuestThreadHost({});
  for (const l of links) host.threadLinks.set(l.slot, l);
  for (const [slot, tid] of slotTid) host.slotTid.set(slot, tid);
  return host;
}

(async () => {
  const request = { targetTid: -1004, hwnd: 0x20001, msg: 0x401, wparam: 3, lparam: 0xe60001, postKind: 0 };

  // --- 1. main (local link), stepped resolver ------------------------------
  {
    const exA = fakeExports(), auth = new Authority();
    const hostA = new GuestThreadHost({ localMainExports: () => exA });
    hostA.processSendStep = stepper(auth);
    const pA = hostA.resolveThreadSend(hostA._localLink, request);
    await until(() => auth.rows.size === 1, 'the first ask');
    await hostA.snapshotSettle();
    assert.equal(hostA.snapshotQuiesce(), null, 'a parked process-send poll is data');
    const asksAtPark = auth.asks;
    const saved = clone(await hostA.snapshotSave());
    const savedAuth = auth.save();
    assert.deepEqual(saved.local.rootSend, { frameToken: 0, waitEpoch: 1, yield: 10 }, 'main root wait saved with local');
    assert.equal(savedAuth.length, 1);
    assert.equal(savedAuth[0].key, '1:0', 'keyed by sender tid and root frame');
    assert.deepEqual(savedAuth[0].request, request, 'the request is in the send table');
    await tick(); await tick();
    assert.equal(auth.asks, asksAtPark, 'the poll stays parked until release');
    hostA.snapshotReleaseSends();
    auth.reply('1:0', 0x55, 0);
    assert.equal(await pA, 0x55);
    assert.equal(exA.completed, 0x55);
    assert.equal(hostA._localSendWaits.rootSend, null, 'run A consumed its root wait');

    // restore into a fresh host: the instance is still at yield 10 (globals)
    const exR = fakeExports(), authR = new Authority(savedAuth);
    const hostR = new GuestThreadHost({ localMainExports: () => exR });
    await hostR.snapshotCreate({ workers: [], nextSlot: saved.nextSlot, local: saved.local });
    assert.deepEqual(hostR._localSendWaits.rootSend, saved.local.rootSend);
    hostR.processSendStep = stepper(authR);
    // the main loop's resolveMainThreadSend re-enters the same send
    const pR = hostR.resolveThreadSend(hostR._localLink, request);
    await until(() => authR.asks >= 2, 'the restored poll');
    assert.equal(authR.rows.size, 1, 'the restored send asks the same row, it does not queue a second');
    assert.equal(hostR._localSendWaits.epoch, saved.local.epoch, 'beginRootSend re-found the saved wait');
    authR.reply('1:0', 7, 1400);
    assert.equal(await pR, 7);
    assert.equal(exR.completed, 7, 'sender completes with the reply');
    assert.equal(exR.lastError, 1400, 'and its lastError');
    assert.equal(hostR._localSendWaits.rootSend, null, 'root wait consumed');
    console.log('PASS main stepped process send: park, save (local.rootSend + row), restore, reply');
  }

  // --- 2. Worker thread, promise resolver adapted into the send table ------
  {
    const exA = fakeExports(), S = workerLink(1, exA);
    const hostA = bareHost([S], [[1, 5]]);
    let issued = 0, resolveA;
    hostA.processSendResolver = () => { issued++; return new Promise(resolve => { resolveA = resolve; }); };
    const root = { request, toMain: false, sliceSize: 1000, child: null };
    const pA = hostA.resolveThreadSend(S, root.request, root);   // promise route: no session yet
    await until(() => issued === 1, 'the promise issue');
    assert.equal(hostA._processSendTable, undefined, 'no table outside a snapshot session');
    await hostA.snapshotSettle();
    assert.equal(hostA.snapshotQuiesce(), null, 'the switched send is parked data');
    const saved = clone(await hostA.snapshotSave());
    assert.equal(saved.reason, null);
    assert.deepEqual(saved.workers[0].snap.js.sendWaits.rootSend, { frameToken: 0, waitEpoch: 1, yield: 10 },
      'the Worker SNAP carries the root wait');
    const rows = saved.local.processSends.rows;
    assert.equal(rows.length, 1);
    assert.equal(rows[0].key, '1:0');
    assert.deepEqual(rows[0].request, request, 'the request is in the saved table');
    assert.equal(rows[0].state, 'queued');
    hostA.snapshotReleaseSends();
    resolveA(9);
    assert.equal(await pA, 9, 'the adopted promise still answers run A');
    assert.equal(exA.completed, 9);
    assert.equal(issued, 1, 'no second issue in A');

    const exR = fakeExports(), S2 = workerLink(1, exR);
    const hostR = new GuestThreadHost({});
    await hostR.snapshotCreate({ workers: [], nextSlot: saved.nextSlot, local: saved.local });
    hostR.threadLinks.set(1, S2); hostR.slotTid.set(1, 5);
    await S2.snapshotAdopt(saved.workers[0].snap);
    let issuedR = 0;
    hostR.processSendResolver = () => { issuedR++; return new Promise(() => {}); };
    // the reply is delivered in the restored table row
    Object.assign(hostR._processSendTable.rows.get('1:0'), { state: 'done', result: 11, lastError: 6 });
    const resultR = await hostR.resumeThreadSend(S2, clone(root));
    assert.equal(resultR, 11);
    assert.equal(exR.completed, 11, 'restored Worker sender completes');
    assert.equal(exR.lastError, 6, 'with the row lastError');
    assert.equal(issuedR, 0, 'the restored send did not re-ask the broker');
    assert.equal(S2.waits.rootSend, null);
    assert.equal(hostR._processSendTable.rows.size, 0, 'row consumed');

    // a restored row whose reply is not in yet is issued again
    const exQ = fakeExports(), S3 = workerLink(1, exQ);
    const hostQ = new GuestThreadHost({});
    await hostQ.snapshotCreate({ workers: [], nextSlot: saved.nextSlot, local: saved.local });
    hostQ.threadLinks.set(1, S3); hostQ.slotTid.set(1, 5);
    await S3.snapshotAdopt(saved.workers[0].snap);
    hostQ.processSendResolver = req => { assert.deepEqual(req, request); return Promise.reject(Object.assign(new Error('gone'), { code: 'receiver-gone' })); };
    assert.equal(await hostQ.resumeThreadSend(S3, clone(root)), 0);
    assert.equal(exQ.lastError, 1400, 'receiver gone after restore -> ERROR_INVALID_WINDOW_HANDLE');
    console.log('PASS Worker promise process send: switched to the table at settle, saved, restored, reply from the row');
  }

  // --- 3. nested cross-process send inside a receiver drive loop -----------
  {
    const nestedReq = { nested: true, targetTid: -1004, hwnd: 0x20001, msg: 0x402, wparam: 0, lparam: 0, postKind: 0, waitEpoch: 1, yield: 10 };
    const scriptB = [nestedReq, v => ({ done: true, result: v + 1 })];
    const logA = [], auth = new Authority();
    const S = workerLink(1, fakeExports(), [], logA), B = workerLink(2, fakeExports(), scriptB, logA);
    const hostA = bareHost([S, B], [[1, 1], [2, 2]]);
    hostA.threadSendYieldResolver = async () => 'resume';
    hostA.processSendStep = stepper(auth);
    const root = { request: { targetTid: 3, hwnd: 5, msg: 0x401, wparam: 0, lparam: 0, postKind: 0 }, child: null };
    const pA = hostA.resolveThreadSend(S, root.request, root);
    await until(() => auth.rows.size === 1, 'the nested ask');
    await hostA.snapshotSettle();
    assert.equal(hostA.snapshotQuiesce(), null, 'a drive loop parked in a nested process send is data');
    const saved = clone({ B: hostA._sendStateOut(B), root, at: B.at, auth: auth.save() });
    assert.equal(saved.B.sendDrivers.length, 1);
    assert.equal(saved.B.sendDrivers[0].phase, 'nested');
    assert.equal(saved.B.sendDrivers[0].child, null);
    assert.equal(saved.B.sendDrivers[0].nested.targetTid, -1004);
    assert.equal(saved.auth[0].key, '3:1', 'row keyed by the receiver thread and its frame');
    hostA.snapshotReleaseSends();
    const parkAt = logA.length;
    auth.reply('3:1', 40, 0);
    assert.equal(await pA, 41);
    const tailA = logA.slice(parkAt);

    const logR = [], authR = new Authority(saved.auth);
    const S2 = workerLink(1, fakeExports(), [], logR), B2 = workerLink(2, fakeExports(), scriptB, logR, saved.at);
    const hostR = bareHost([S2, B2], [[1, 1], [2, 2]]);
    hostR.threadSendYieldResolver = async () => 'resume';
    hostR._sendStateIn(B2, saved.B);
    hostR.processSendStep = stepper(authR);
    const pR = hostR.resumeThreadSend(S2, saved.root);
    await until(() => authR.asks >= 1, 'the restored nested ask');
    assert.equal(authR.rows.size, 1, 'same row, not a second');
    authR.reply('3:1', 40, 0);
    assert.equal(await pR, 41, 'same LRESULT');
    assert.deepEqual(logR, tailA, 'the restored driver issues exactly what A issued after the park');
    assert.equal(B2.sendDrivers.length, 0);
    console.log('PASS nested cross-process send parks in its drive-loop record and resumes after restore');
  }

  // --- 4. the old refusals are gone ----------------------------------------
  for (const file of ['guest-thread-host.js', 'guest-worker.js']) {
    const text = fs.readFileSync(path.join(__dirname, '../lib', file), 'utf8');
    for (const s of ['a cross-process SendMessage is in flight (process tree)', 'a process-send root wait is open on main (process tree)',
      'is inside a cross-process send (process tree)', 'a process-send root wait is open (process tree)'])
      assert.ok(!text.includes(s), `${file} still refuses: ${s}`);
  }
  console.log('PASS no process-send refusal remains');
})().catch(error => { console.error(error); process.exit(1); });
