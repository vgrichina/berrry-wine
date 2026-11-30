'use strict';

// Connect the independent UP child before capturing/reviewing the current frame.
// Live validation still precedes arming its short physical-release clock.
// No guest call, native ACK, input poll or runtime state write is introduced.
const assert = require('node:assert/strict');

function cleanupError(primary, error) {
  if (!primary) return error;
  (primary.cleanupErrors ??= []).push(error);
  return primary;
}

async function deliver({validate, arm, down, holdMs = 120, now = Date.now}) {
  assert(Number.isInteger(holdMs) && holdMs >= 50 && holdMs <= 1200, 'finite ordinary hold');
  const startedAt = now();
  await validate();
  const validatedAt = now();
  const release = await arm();
  let downAt = null, acknowledgementAt = null, error = null, wait;
  try {
    assert(Number.isFinite(release.fallback), 'finite prearmed fallback');
    assert(now() + holdMs + 50 < release.fallback, 'NOT_SENT: insufficient prearmed hold window');
    downAt = now();
    await down();
    acknowledgementAt = now();
    release.schedule(Math.min(release.fallback, downAt + holdMs));
  } catch (e) {
    error = e;
  } finally {
    try { wait = await release.finish(); }
    catch (e) { error = cleanupError(error, e); }
  }
  if (error) throw error;
  return {startedAt, validatedAt, downAt, acknowledgementAt, fallback: release.fallback, wait,
    deliveryBoundary: 'ordinary browser transport; no native consumption ACK asserted'};
}

async function prepareDelivery({prepare, now = Date.now}) {
  const startedAt = now(), passive = await prepare(), preparedAt = now();
  assert.equal(typeof passive.arm, 'function');
  assert.equal(typeof passive.finish, 'function');
  let used = false, joined;
  const finish = () => joined ??= Promise.resolve().then(() => passive.finish());
  return {
    startedAt, preparedAt,
    async finish() {
      used = true;
      return finish();
    },
    async deliver(options) {
      assert(!used, 'prepared delivery already used'); used = true;
      let result, error;
      try {
        result = await deliver({...options, now, arm: async () => {
          const armed = await passive.arm();
          return {...armed, finish};
        }});
      } catch (e) { error = e; }
      finally {
        // Validation/arming failure also closes and actually waits for the
        // already connected child. No fresh image, replay or rebind is made.
        try { await finish(); }
        catch (e) { if (error !== e) error = cleanupError(error, e); }
      }
      if (error) throw error;
      return result;
    }
  };
}

// Prepare each action immediately before its own image. Each action gets its
// own capture and explicit review; an earlier review is never carried forward.
async function reviewedSequence({steps, startup, prepare, capture, review, act}) {
  assert(Array.isArray(steps) && steps.length > 0 && steps.length <= 16);
  const pending = [], seen = new Set(), results = [];
  let error;
  try {
    // Backend publication can still be a loading image. Finish the read-only
    // startup observation before preparing children or starting action reviews.
    if (startup) await startup();
    for (const step of steps) {
      const prepared = await prepare(step);
      pending.push(prepared);
      const scene = await capture(step);
      assert(scene && typeof scene.name === 'string' && !seen.has(scene.name), 'fresh capture for each action');
      assert(Number.isFinite(scene.at) && scene.at >= prepared.preparedAt, 'capture follows preparation');
      seen.add(scene.name);
      const reviewed = await review(scene, step);
      assert(reviewed?.review === scene.name && reviewed.observation?.trim(), 'review the current capture');
      results.push(await act(step, prepared, scene, reviewed));
    }
  } catch (e) { error = e; }
  finally {
    // Join EVERY started child, including consumed preparations. finish is
    // idempotent; a failed join never skips another child or masks the cause.
    for (const prepared of pending) {
      try { await prepared.finish(); }
      catch (e) { if (error !== e) error = cleanupError(error, e); }
    }
  }
  if (error) throw error;
  return results;
}

async function observeStartup({capture, inspect, wait, deadline, maxObservations, now = Date.now}) {
  assert(Number.isFinite(deadline) && deadline > now(), 'finite startup deadline');
  assert(Number.isInteger(maxObservations) && maxObservations > 0 && maxObservations <= 16);
  for (let index = 0; index < maxObservations; index++) {
    assert(now() < deadline, 'startup observation deadline');
    const scene = await capture(index);
    const observation = await inspect(scene, index);
    assert(now() < deadline, 'startup observation deadline');
    assert(observation?.scene === scene.name && observation.observation?.trim(), 'inspect current startup image');
    if (observation.state === 'drivable') return scene;
    assert.equal(observation.state, 'loading', 'UNKNOWN startup scene closes scope');
    if (index + 1 < maxObservations) await wait();
  }
  throw Error('finite startup observations exhausted');
}

module.exports = {deliver, prepareDelivery, reviewedSequence, observeStartup};
