'use strict';
const assert = require('node:assert/strict');
const {assertWorkerLaunchAllowed} = require('../scratch/usage-watch/start-worker.cjs');

// Current owner cap permits the third worker and refuses a fourth.
assert.doesNotThrow(() => assertWorkerLaunchAllowed({availableMB: 4000, liveCount: 2, workerTarget: 3}));
assert.throws(() => assertWorkerLaunchAllowed({availableMB: 4000, liveCount: 3, workerTarget: 3}), /Owner worker cap/);
// Missing policy retains the conservative legacy default; lowering the owner
// cap prevents refilling until the live count drains below it.
assert.throws(() => assertWorkerLaunchAllowed({availableMB: 4000, liveCount: 2}), /target 2/);
assert.throws(() => assertWorkerLaunchAllowed({availableMB: 4000, liveCount: 2, workerTarget: 1}), /target 1/);
assert.doesNotThrow(() => assertWorkerLaunchAllowed({availableMB: 2500, liveCount: 0, workerTarget: 1}));
for (const availableMB of [2499, NaN, Infinity]) {
  assert.throws(() => assertWorkerLaunchAllowed({availableMB, liveCount: 0, workerTarget: 3}), /RAM launch gate/);
}
for (const workerTarget of [0, -1, 8, 2.5, '3', null]) {
  assert.throws(() => assertWorkerLaunchAllowed({availableMB: 4000, liveCount: 0, workerTarget}), /Invalid owner workerTarget/);
}
for (const liveCount of [-1, 0.5, NaN]) {
  assert.throws(() => assertWorkerLaunchAllowed({availableMB: 4000, liveCount, workerTarget: 3}), /Invalid live worker count/);
}
console.log('worker launch cap and RAM admission: PASS');
