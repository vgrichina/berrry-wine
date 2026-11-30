'use strict';

// Connect the independent UP child before capturing/reviewing the current frame.
// Live validation still precedes arming its short physical-release clock.
// No guest call, native ACK, input poll or runtime state write is introduced.
const assert = require('node:assert/strict');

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
    wait = await release.finish();
  }
  if (error) throw error;
  return {startedAt, validatedAt, downAt, acknowledgementAt, fallback: release.fallback, wait,
    deliveryBoundary: 'ordinary browser transport; no native consumption ACK asserted'};
}

async function prepareDelivery({prepare, now = Date.now}) {
  const startedAt = now(), passive = await prepare(), preparedAt = now();
  assert.equal(typeof passive.arm, 'function');
  assert.equal(typeof passive.finish, 'function');
  let used = false;
  return {
    startedAt, preparedAt,
    async finish() {
      assert(!used, 'prepared delivery already used'); used = true;
      return passive.finish();
    },
    async deliver(options) {
      assert(!used, 'prepared delivery already used'); used = true;
      let finished = false;
      const finish = async () => { finished = true; return passive.finish(); };
      try {
        return await deliver({...options, now, arm: async () => {
          const armed = await passive.arm();
          return {...armed, finish};
        }});
      } finally {
        // Validation/arming failure also closes and actually waits for the
        // already connected child. No fresh image, replay or rebind is made.
        if (!finished) await finish();
      }
    }
  };
}

// Prepare the finite list before its first image. Each action then gets its
// own capture and explicit review; an earlier review is never carried forward.
async function reviewedSequence({steps, startup, prepare, capture, review, act}) {
  assert(Array.isArray(steps) && steps.length > 0 && steps.length <= 16);
  const pending = [], seen = new Set(), results = [];
  try {
    // Backend publication can still be a loading image. Finish the read-only
    // startup observation before preparing children or starting action reviews.
    if (startup) await startup();
    for (const step of steps) pending.push(await prepare(step));
    for (const step of steps) {
      const prepared = pending[0];
      const scene = await capture(step);
      assert(scene && typeof scene.name === 'string' && !seen.has(scene.name), 'fresh capture for each action');
      assert(Number.isFinite(scene.at) && scene.at >= prepared.preparedAt, 'capture follows preparation');
      seen.add(scene.name);
      const reviewed = await review(scene, step);
      assert(reviewed?.review === scene.name && reviewed.observation?.trim(), 'review the current capture');
      // act owns the delivery and its actual wait even when it fails.
      pending.shift();
      results.push(await act(step, prepared, scene, reviewed));
    }
    return results;
  } finally {
    // A failure ends the sequence. Only unused passive preparations are closed.
    for (const prepared of pending) await prepared.finish();
  }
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
