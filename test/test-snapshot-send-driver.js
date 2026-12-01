'use strict';
// test-snapshot-send-driver.js -- the Worker-backend cross-thread send driver
// is plain records plus one step function, so a save point inside a send
// (with a nested send open) is data, and a restore re-enters it.
//
//   tl;dr
//   Sender S (slot 1) sends to B (slot 2, tid 3). B's WndProc makes a NESTED
//   send to C (slot 3, tid 4), and C's WndProc blocks twice (yield 6) before
//   returning 40; B then blocks once and returns the nested LRESULT + 2.
//   The "Workers" are scripted links that log every command they receive.
//   Run A: the real GuestThreadHost driver. While C's frame is open, settle
//          parks every drive loop at a step boundary; quiesce accepts it;
//          the records (link.sendDrivers on B and C), the root record and
//          the scripted Workers' positions are saved; release lets A finish.
//   Run R: a fresh host rebuilt from the saved records (_sendStateIn) and
//          fresh links at the saved positions; resumeThreadSend re-enters
//          the root. R must issue exactly A's commands after the park, end
//          with the same LRESULT, unwind every frame and complete the sender.
const assert = require('node:assert/strict');
const { GuestThreadHost } = require('../lib/guest-thread-host');

// One scripted receiver Worker: replies by position, logs every command.
function makeLink(slot, name, script, log, at = 0) {
  const link = {
    slot, name, at, _pending: new Map(), threadSendDepth: 0, _waveOffer: null,
    async dispatchThreadSend(args) { log.push(`${name} dispatch ${args.msg} f${args.frameToken}`); return link.next(); },
    async resumeThreadSendDispatch(value, token, epoch) {
      log.push(`${name} resume ${value === undefined ? '-' : value} f${token} e${epoch}`);
      return link.next(value);
    },
    async acknowledgeThreadSendResume(token, epoch) { log.push(`${name} ack f${token} e${epoch}`); return {}; },
    async abortThreadSendDispatch() { log.push(`${name} abort`); return { aborted: true }; },
    async completeThreadSend(result) { log.push(`${name} complete ${result}`); return {}; },
    next(value) { const step = script[link.at++]; return typeof step === 'function' ? step(value) : step; },
  };
  return link;
}
const scriptB = [
  { nested: true, targetTid: 4, hwnd: 7, msg: 0x402, wparam: 0, lparam: 0, postKind: 0, waitEpoch: 1, yield: 10 },
  { blocked: true, yield: 6, waitEpoch: 2 },
  v => ({ done: true, result: 42 }),
];
const scriptC = [
  { blocked: true, yield: 6, waitEpoch: 1 },
  { blocked: true, yield: 6, waitEpoch: 2 },
  { done: true, result: 40 },
];

function makeHost(links) {
  const host = Object.create(GuestThreadHost.prototype);
  Object.assign(host, {
    _stopped: false, _startingLinks: new Set(), _retirementLinks: null, _nestedWaitActive: 0,
    _localSendFrames: [], _localSendWaits: { rootSend: null }, _localLink: null, link: null,
    threadLinks: new Map(links.map(l => [l.slot, l])), slotTid: new Map([[1, 1], [2, 2], [3, 3]]),
    threadManager: null,
    // Every blocked yield in this script is a resumable one (yield 6).
    threadSendYieldResolver: async () => 'resume',
  });
  return host;
}

(async () => {
  // --- run A ---------------------------------------------------------------
  const logA = [];
  const S = makeLink(1, 'S', [], logA), B = makeLink(2, 'B', scriptB, logA), C = makeLink(3, 'C', scriptC, logA);
  const hostA = makeHost([S, B, C]);
  const root = { request: { targetTid: 3, hwnd: 5, msg: 0x401, wparam: 0, lparam: 0, postKind: 0 }, child: null };
  let saved = null, parkAt = -1;
  // Park while C's first reply is being handled: B is in 'nested', C is open.
  C.dispatchThreadSend = async args => {
    logA.push(`C dispatch ${args.msg} f${args.frameToken}`);
    const reply = C.next();
    setTimeout(async () => {
      await hostA.snapshotSettle(Date.now() + 2000);
      assert.equal(hostA.snapshotQuiesce(), null, 'parked frames are data');
      parkAt = logA.length;
      saved = JSON.parse(JSON.stringify({
        B: hostA._sendStateOut(B), C: hostA._sendStateOut(C), root,
        at: { B: B.at, C: C.at } }));
      hostA.snapshotReleaseSends();
    }, 0);
    return reply;
  };
  const resultA = await hostA.resolveThreadSend(S, root.request, root);
  assert.equal(resultA, 42);
  assert.ok(saved, 'the save point was reached inside the send');
  assert.equal(saved.B.sendDrivers.length, 1);
  assert.equal(saved.B.sendDrivers[0].phase, 'nested', 'B waits on its nested send');
  assert.deepEqual(saved.B.sendDrivers[0].child, { slot: 3, frameToken: 1 });
  assert.equal(saved.C.sendDrivers.length, 1, 'the nested frame is open on C');
  assert.equal(saved.C.threadSendDepth, 1);
  assert.deepEqual(saved.root.child, { slot: 2, frameToken: 1 });
  assert.equal(B.sendDrivers.length + C.sendDrivers.length, 0, 'A unwound every frame');
  const tailA = logA.slice(parkAt);

  // --- run R: rebuild from the records and re-enter ------------------------
  const logR = [];
  const S2 = makeLink(1, 'S', [], logR);
  const B2 = makeLink(2, 'B', scriptB, logR, saved.at.B), C2 = makeLink(3, 'C', scriptC, logR, saved.at.C);
  const hostR = makeHost([S2, B2, C2]);
  hostR._sendStateIn(B2, saved.B);
  hostR._sendStateIn(C2, saved.C);
  const resultR = await hostR.resumeThreadSend(S2, saved.root);
  assert.equal(resultR, resultA, 'same LRESULT');
  assert.deepEqual(logR, tailA, 'the restored driver issues exactly the commands A issued after the park');
  assert.equal(B2.sendDrivers.length + C2.sendDrivers.length, 0, 'R unwound every frame');
  assert.equal(B2.threadSendDepth + C2.threadSendDepth, 0);
  assert.equal(C2.nextThreadSendFrameToken, 1, 'tokens continue from the saved counter');
  assert.ok(logR.includes('S complete 42'), 'the sender is completed');
  console.log(`PASS send driver records round-trip through a park point (${tailA.length} commands after it)`);
})().catch(error => { console.error(error); process.exit(1); });
