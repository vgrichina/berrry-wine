'use strict';

const assert = require('node:assert/strict');

// This is an observation allowance, never additional guardian lifetime. Actions
// remain fenced until the predecessor has actually exited and its receipt exists.
const EXIT_OVERLAP_MS = 2000;
const NATURAL_REASON = 'fixed 10800-second resource observer deadline';

function exactIdentity(actual, registered, uid, {zombie = false, historical = false, exiting = false} = {}) {
  assert(actual, 'missing exact guardian identity');
  assert.equal(actual.pid, registered.pid, 'guardian PID');
  assert.equal(actual.start, registered.start, 'guardian start token');
  assert.equal(actual.uid, uid, 'guardian uid');
  if (!historical) assert.equal(typeof actual.state, 'string', 'observable process state required');
  if (!zombie && !exiting) {
    assert(!['Z', 'X', 'x'].includes(actual.state), 'guardian is not running');
    assert(Array.isArray(actual.args) && actual.args.includes(registered.script), 'guardian script identity');
  }
}

function validateReceipt(receipt, registered, ready, now, protectedPIDs) {
  const expiry = Date.parse(registered.expiry), stopped = Date.parse(receipt.stoppedAt);
  assert.equal(receipt.reason, NATURAL_REASON, 'unnatural guardian exit');
  assert.equal(receipt.error, null, 'guardian error');
  assert.equal(receipt.resultWrittenLast, true, 'incomplete natural receipt');
  assert.equal(receipt.startedAt, ready.startedAt, 'receipt start identity');
  assert(Number.isFinite(stopped) && stopped >= expiry && stopped <= now, 'natural receipt time');
  assert(stopped <= expiry + EXIT_OVERLAP_MS, 'natural exit exceeded overlap bound');
  assert(Number.isSafeInteger(receipt.samples) && receipt.samples > 0, 'guardian samples');
  assert(Array.isArray(receipt.signals), 'guardian signals');
  for (const signal of receipt.signals) {
    assert(!protectedPIDs.includes(signal.model) && !protectedPIDs.includes(signal.target), 'own guardian trigger');
  }
}

function observeChain(chain, {now, uid, runtimeDeadline, wholeDeadline, protectedPIDs = []}) {
  assert(Number.isFinite(now), 'observation clock');
  assert(now < runtimeDeadline, 'runtime deadline');
  assert(Array.isArray(chain) && chain.length >= 2, 'guardian chain');
  assert(Date.parse(chain.at(-1).registered.expiry) >= wholeDeadline + 15 * 60000, 'last guardian reserve');
  const transitions = chain.map((row, i) => {
    const {registered, ready, live, priorLiveProof, naturalReceipt} = row;
    const expiry = Date.parse(registered.expiry);
    assert(Number.isFinite(expiry), 'guardian expiry');
    assert.equal(ready.pid, registered.pid);
    assert.equal(ready.durationMs, 10800000);
    assert.equal(Date.parse(ready.startedAt) + ready.durationMs, expiry, 'fixed guardian expiry');
    assert.equal(ready.scriptSHA256, registered.scriptSHA256, 'ready script hash');
    if (i) {
      assert.equal(ready.predecessorIdentity.pid, chain[i - 1].registered.pid, 'predecessor PID');
      assert.equal(ready.predecessorIdentity.start, chain[i - 1].registered.start, 'predecessor start');
    }
    if (naturalReceipt) validateReceipt(naturalReceipt, registered, ready, now, protectedPIDs);
    const zombie = live && ['Z', 'X', 'x'].includes(live.state);
    // Linux may clear cmdline just before publishing Z. This is pending,
    // never proof of exit or a live active guardian.
    const exiting = live && Array.isArray(live.args) && live.args.filter(Boolean).length === 0;
    if (live) exactIdentity(live, registered, uid, {zombie, exiting: exiting && now >= expiry});
    if (now < expiry) {
      assert(live && !zombie && !exiting, 'guardian unexplained early exit');
      assert(!naturalReceipt, 'receipt before expiry');
      return {state: 'live', identity: live};
    }
    assert(i !== chain.length - 1, 'last guardian expired');
    exactIdentity(priorLiveProof, registered, uid, {historical: true});
    if (!live || zombie) {
      if (naturalReceipt) return {state: 'natural-exit', identity: priorLiveProof, processState: zombie ? live.state : 'reaped', receipt: naturalReceipt};
    }
    assert(now < expiry + EXIT_OVERLAP_MS, 'guardian natural-exit transition timed out');
    return {state: 'await-natural-exit', identity: priorLiveProof, processState: live?.state || 'reaped', receipt: naturalReceipt || null, observationDeadline: expiry + EXIT_OVERLAP_MS};
  });
  const pending = transitions.some(t => t.state === 'await-natural-exit');
  const active = pending ? null : transitions.find(t => t.state === 'live')?.identity;
  assert(pending || active, 'no actual active guardian');
  return {safe: true, pending, active: active || null, transitions};
}

// Every read still authenticates scripts, registries, fleet and local resources
// in the caller. Retain positive identities and receipts across successive reads.
function createMonitor({read, guard, now = Date.now, sleep = ms => new Promise(resolve => setTimeout(resolve, ms)), record = () => {}}) {
  const history = new Map();
  let lastNow = -Infinity;
  function inspect() {
    guard();
    const time = now();
    assert(time >= lastNow, 'observation clock moved backwards');
    lastNow = time;
    const {chain, ...options} = read();
    const merged = chain.map(row => {
      const key = row.registered.pid + ':' + row.registered.start, old = history.get(key);
      if (old?.awaitDeadline) assert(time < old.awaitDeadline, 'guardian natural-exit transition observation timed out');
      if (old?.receipt && row.naturalReceipt) assert.deepEqual(row.naturalReceipt, old.receipt, 'natural receipt changed');
      return {...row, priorLiveProof: row.priorLiveProof || old?.identity, naturalReceipt: row.naturalReceipt || old?.receipt};
    });
    const result = observeChain(merged, {...options, now: time});
    merged.forEach((row, i) => {
      const key = row.registered.pid + ':' + row.registered.start;
      const identity = result.transitions[i].state === 'live' ? row.live : row.priorLiveProof;
      history.set(key, {awaitDeadline: result.transitions[i].observationDeadline, identity: structuredClone(identity), receipt: row.naturalReceipt && structuredClone(row.naturalReceipt)});
    });
    record(result);
    return result;
  }
  async function beforeAction() {
    for (;;) {
      const result = inspect();
      if (!result.pending) return result;
      await sleep(20);
    }
  }
  return {inspect, beforeAction};
}

module.exports = {EXIT_OVERLAP_MS, NATURAL_REASON, exactIdentity, validateReceipt, observeChain, createMonitor};
