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

module.exports = {deliver, prepareDelivery};
