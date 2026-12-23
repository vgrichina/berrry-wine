'use strict';
const assert = require('node:assert/strict');

// Dedicated Workers may have empty URLs in Target.getTargets until attached.
// Discover through the exact page session, then check identity inside the
// resulting Worker session. Never select every Worker in the browser by origin.
// retain must durably save the full record before returning; persistProfile
// must save/fsync the unmodified profile before returning its file reference.
function createOwningWorkerProfiler({send, retain, persistProfile, pageTargetId,
  pageSessionId, pageURL, workerURL, proofExpression, verifyProof}) {
  for (const fn of [send, retain, persistProfile, verifyProof]) assert.equal(typeof fn, 'function');
  assert(pageTargetId && pageSessionId && proofExpression);
  const expected = new URL(workerURL), page = new URL(pageURL);
  assert.equal(expected.origin, page.origin);
  const children = new Map();
  let prepared = false, active = null, terminal = null, sequence = 0;
  const live = () => { if (terminal) throw terminal; };
  function event(message) {
    if (message.sessionId !== pageSessionId) return;
    if (!['Target.attachedToTarget', 'Target.detachedFromTarget'].includes(message.method)) return;
    // Keep every descriptor before applying any admission predicate.
    retain('attachment', {sequence: ++sequence, message});
    if (message.method === 'Target.attachedToTarget') {
      const {sessionId, targetInfo} = message.params;
      children.set(sessionId, {...targetInfo, sessionId});
    } else children.delete(message.params.sessionId);
  }
  async function inventory(label) {
    const result = await send('Target.getTargets');
    await retain(label, result);
    const owner = result.targetInfos.find(t => t.targetId === pageTargetId);
    assert.equal(owner?.type, 'page', 'exact owning page target');
    assert.equal(owner.url, pageURL, 'owning page URL changed');
    return result;
  }
  async function prepare() {
    live(); assert(!prepared, 'prepare once');
    try {
      await inventory('inventory-before-attach');
      await send('Target.setAutoAttach', {autoAttach: true, waitForDebuggerOnStart: false,
        flatten: true, filter: [{type: 'worker', exclude: false}, {exclude: true}]}, pageSessionId);
      await inventory('inventory-after-attach');
      prepared = true;
      return {pageTargetId, pageSessionId, attached: [...children.values()]};
    } catch (error) { terminal = error; throw error; }
  }
  async function start({name, intervalUs = 1000}) {
    live(); assert(prepared && !active, 'prepared and no live profile');
    assert.match(name, /^[a-z0-9-]+$/); assert(Number.isInteger(intervalUs) && intervalUs > 0);
    try {
      await inventory('inventory-at-start');
      const candidates = [...children.values()].filter(t => {
        if (t.type !== 'worker') return false;
        // The parent session in attachedToTarget is the ownership evidence.
        // Any supplied parentId must agree as an additional independent check.
        if (t.parentId && t.parentId !== pageTargetId) return false;
        try { const u = new URL(t.url); return u.origin === expected.origin &&
          u.pathname === expected.pathname && u.search === expected.search; } catch { return false; }
      });
      await retain('selection', {name, pageTargetId, pageSessionId,
        attached: [...children.values()], candidates});
      assert(candidates.length > 0, 'owning Worker script present');
      // Guest threads share their main Worker's script URL. Resolve the actual
      // endpoint/slot before asserting uniqueness; URL uniqueness is not
      // process or thread identity.
      const verified = [];
      for (const target of candidates) {
        const proof = await send('Runtime.evaluate', {expression: proofExpression,
          returnByValue: true, awaitPromise: false}, target.sessionId);
        await retain('worker-proof', {name, target, proof});
        assert(!proof.exceptionDetails, 'Worker identity evaluation failed');
        const value = proof.result.value;
        assert.equal(value.url, workerURL, 'actual Worker URL');
        assert.equal(value.dedicated, true, 'actual dedicated Worker global');
        if (verifyProof(value) === true) verified.push(target);
      }
      await retain('verified-selection', {name, verified});
      assert.equal(verified.length, 1, 'one actual owning Worker identity');
      const target = verified[0];
      // Mark the scope before the first profiler request. Partial start errors
      // permanently close this object; callers must preserve UNKNOWN outcomes.
      active = {name, target, intervalUs, requestedAt: Date.now()};
      await send('Profiler.enable', {}, target.sessionId);
      await send('Profiler.setSamplingInterval', {interval: intervalUs}, target.sessionId);
      await send('Profiler.start', {}, target.sessionId);
      active.startedAt = Date.now();
      await retain('started', active);
      return {...active};
    } catch (error) { terminal = error; throw error; }
  }
  async function stop() {
    live(); assert(active?.startedAt, 'one started profile');
    try {
      const scope = active, {profile} = await send('Profiler.stop', {}, scope.target.sessionId);
      const stoppedAt = Date.now();
      const file = await persistProfile(scope, profile);
      assert(profile.nodes?.length && profile.samples?.length, 'nonempty owning-Worker CPU samples');
      assert.equal(profile.samples.length, profile.timeDeltas?.length, 'complete sample timing');
      await send('Profiler.disable', {}, scope.target.sessionId);
      const receipt = {...scope, stoppedAt, file, samples: profile.samples.length,
        startTime: profile.startTime, endTime: profile.endTime};
      await retain('stopped', receipt);
      active = null;
      return receipt;
    } catch (error) { terminal = error; throw error; }
  }
  return {event, prepare, start, stop, get active() { return active !== null; }};
}
module.exports = {createOwningWorkerProfiler};
