'use strict';
// test-snapshot-send-dll-lookup.js -- a DLL lookup inside a cross-thread send
// callback is settled at a save point, not refused.
//
//   tl;dr
//   Sender S sends to B (scripted link). B's WndProc hits LoadLibrary inside
//   the callback (yield 3): the host resolver looks the DLL up (60 ms by wall
//   clock, local VFS/provider data in real runs), maps it, then sees its
//   publication (a second yield 3) and only then is the load finished. Then
//   B blocks twice (yield 6) and returns 7.
//   - settle starts while the lookup is in flight: the drive loop does NOT
//     park until the load is finished, then parks at the next step boundary;
//     quiesce is null and the saved record holds no loader state;
//   - a restore rebuilt from the records replays exactly A's commands after
//     the park point and returns the same LRESULT;
//   - a lookup that has not finished keeps settle waiting (no bound: a
//     hermetic lookup always finishes) and a quiesce meanwhile is an invariant
//     break; a network wait in a callback (yield 8) is refused as not hermetic.
const assert = require('node:assert/strict');
const { GuestThreadHost } = require('../lib/guest-thread-host');

function makeLink(slot, name, script, log, at = 0) {
  const link = {
    slot, name, at, _pending: new Map(), threadSendDepth: 0, _waveOffer: null,
    async dispatchThreadSend(args) { log.push(`${name} dispatch ${args.msg} f${args.frameToken}`); return link.next(); },
    async resumeThreadSendDispatch(value, token, epoch) {
      log.push(`${name} resume f${token} e${epoch}`);
      return link.next(value);
    },
    async acknowledgeThreadSendResume(token, epoch) { log.push(`${name} ack f${token} e${epoch}`); return {}; },
    async abortThreadSendDispatch() { log.push(`${name} abort`); return { aborted: true }; },
    async completeThreadSend(result) { log.push(`${name} complete ${result}`); return {}; },
    next() { return script[link.at++]; },
  };
  return link;
}
const scriptB = [
  { blocked: true, yield: 3, waitEpoch: 1 },        // LoadLibrary: lookup + map
  { blocked: true, yield: 3, waitEpoch: 2 },        // its publication
  { blocked: true, yield: 6, waitEpoch: 3 },
  { blocked: true, yield: 6, waitEpoch: 4 },
  { done: true, result: 7 },
];

// Shaped like ThreadManager._resolveScopedThreadSendYield's state records.
function makeResolver(log, lookupMs) {
  return async (link, r, state) => {
    if (r.yield === 3 && r.waitEpoch === 1) {
      const record = state.callbackYield = { key: '1:1' };
      (state.callbackLoaders || (state.callbackLoaders = new Map())).set('1:1', record);
      log.push('lookup start');
      record.work = new Promise(resolve => { if (lookupMs !== Infinity) setTimeout(resolve, lookupMs); })
        .then(() => { record.done = true; log.push('lookup done'); });
      await record.work;
      return 'resume';
    }
    if (r.yield === 3) {
      state.callbackLoaders.get('1:1').finished = true;
      log.push('load published');
      return 'resume';
    }
    return 'resume';
  };
}

function makeHost(links, resolver) {
  return Object.assign(Object.create(GuestThreadHost.prototype), {
    _stopped: false, _startingLinks: new Set(), _retirementLinks: null, _nestedWaitActive: 0,
    _localSendFrames: [], _localSendWaits: { rootSend: null }, _localLink: null, link: null,
    threadLinks: new Map(links.map(l => [l.slot, l])), slotTid: new Map([[1, 1], [2, 2]]),
    threadManager: null, threadSendYieldResolver: resolver,
  });
}
const request = { targetTid: 3, hwnd: 5, msg: 0x401, wparam: 0, lparam: 0, postKind: 0 };

(async () => {
  // --- A: settle during the lookup -----------------------------------------
  const logA = [];
  const S = makeLink(1, 'S', [], logA), B = makeLink(2, 'B', scriptB, logA);
  const hostA = makeHost([S, B], makeResolver(logA, 60));
  const root = { request, child: null };
  let saved = null, parkAt = -1;
  const origDispatch = B.dispatchThreadSend;
  B.dispatchThreadSend = async args => {
    const reply = await origDispatch(args);
    setTimeout(async () => {
      assert.ok(logA.includes('lookup start') && !logA.includes('lookup done'), 'settle starts inside the lookup');
      await hostA.snapshotSettle();
      assert.equal(hostA.snapshotQuiesce(), null, 'no refusal once the load finished');
      assert.ok(logA.includes('load published'), 'the loop parked only after the load was published');
      parkAt = logA.length;
      saved = JSON.parse(JSON.stringify({ B: hostA._sendStateOut(B), root, at: B.at }));
      hostA.snapshotReleaseSends();
    }, 10);
    return reply;
  };
  const resultA = await hostA.resolveThreadSend(S, request, root);
  assert.equal(resultA, 7);
  assert.ok(saved, 'saved inside the send');
  const recB = saved.B.sendDrivers[0];
  assert.equal(recB.r.yield, 6, 'parked at the yield-6 step after the load');
  assert.deepEqual(Object.keys(recB.yieldState).sort(), ['waitPolls', 'waitStartedAt'], 'no loader state is saved');
  const tailA = logA.slice(parkAt);

  // --- R: rebuilt from the records -----------------------------------------
  const logR = [];
  const S2 = makeLink(1, 'S', [], logR), B2 = makeLink(2, 'B', scriptB, logR, saved.at);
  const hostR = makeHost([S2, B2], makeResolver(logR, 60));
  hostR._sendStateIn(B2, saved.B);
  assert.equal(await hostR.resumeThreadSend(S2, saved.root), resultA, 'same LRESULT');
  assert.deepEqual(logR, tailA, 'the restored driver replays A after the park point');

  // --- a lookup still running: settle waits, never refuses -----------------
  const logS = [];
  const S3 = makeLink(1, 'S', [], logS), B3 = makeLink(2, 'B', scriptB, logS);
  const hostS = makeHost([S3, B3], makeResolver(logS, Infinity));
  hostS.resolveThreadSend(S3, request, { request, child: null });
  while (!logS.includes('lookup start')) await new Promise(resolve => setTimeout(resolve, 1));
  let settledS = false;
  hostS.snapshotSettle().then(() => { settledS = true; });
  await new Promise(resolve => setTimeout(resolve, 50));
  assert.equal(settledS, false, 'settle waits for the lookup');
  assert.throws(() => hostS.snapshotQuiesce(), /snapshot invariant: a DLL lookup\/load or read fill inside a cross-thread send callback is still running after settle/);
  hostS.snapshotReleaseSends();

  // --- a network wait in a callback: not hermetic --------------------------
  const net = { phase: 'response', r: { blocked: true, yield: 8 }, yieldState: {}, child: null };
  const hostN = makeHost([], null);
  hostN._sendLoops = new Set([net]);
  hostN._sendPark = { parked: new Set([net]), released: Promise.resolve(), release() {}, processSend: false };
  assert.match(hostN.snapshotQuiesce(), /^not hermetic \(network-wait\): /);
  console.log('PASS a DLL lookup inside a send callback settles, then the frame parks and round-trips');
  process.exit(0);
})().catch(error => { console.error(error); process.exit(1); });
