'use strict';
// Pure admission controls only. Runtime statfs is never injected or replaced.
const assert = require('node:assert/strict');
const fixture = require('./test-native-supervisor-leader-exit.cjs');
const floor = 1500000000, headroom = 16 * 1024 * 1024;
let creations = 0;
function admit(free) { fixture.resourceDecision(free); creations++; }
for (const free of [floor - 1, floor, floor + headroom - 1]) {
  assert.throws(() => admit(free), /disk|headroom|resource/i);
  assert.equal(creations, 0, 'refusal precedes any child or write callback');
}
admit(floor + headroom);
assert.equal(creations, 1, 'exact valid floor plus remaining headroom admits tiny fixture');
for (const free of [NaN, Infinity, -1, 1.5])
  assert.throws(() => fixture.resourceDecision(free), /disk|resource/i);
console.log(JSON.stringify({ case: 'resource-decision', passed: true, floor, headroom,
  invalidBeforeCreation: true, validBoundary: true, injectedRuntimeStatfs: false }));
