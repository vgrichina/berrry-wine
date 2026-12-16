'use strict';

const assert = require('node:assert/strict');
const { presentTransport, TRANSPORT } = require('../lib/gpu-stream-render-worker');
const { WARMUP, SAMPLE, PERIOD, MAX_PERIOD } = TRANSPORT;

function harness(cost, fixed) {
  const stats = {};
  const chooser = presentTransport(stats, fixed);
  let frame = 0;
  return { stats, advance(n) {
    return Array.from({ length: n }, () => {
      const mode = chooser.next();
      chooser.record(mode, cost(mode, frame++));
      return mode;
    });
  } };
}

for (const fixed of ['bitmap', 'pixels']) {
  const control = harness(() => 1, fixed);
  assert(control.advance(3 * PERIOD).every(mode => mode === fixed));
  assert.equal(control.stats.presentTransport, fixed);
  assert.equal(control.stats.presentFrames, 3 * PERIOD);
  assert.equal(control.stats.presentMs, 3 * PERIOD);
}

const chromium = harness(mode => mode === 'bitmap' ? 0.05 : 3);
assert(chromium.advance(WARMUP + SAMPLE).every(mode => mode === 'bitmap'));
assert(chromium.advance(50).filter(mode => mode === 'pixels').length < SAMPLE);
assert.equal(chromium.stats.presentTransport, 'auto:bitmap');

const webkit = harness((mode, i) => mode === 'pixels' ? 4 : i % 5 === 0 ? 60 : 1);
webkit.advance(WARMUP + 2 * SAMPLE);
assert.equal(webkit.stats.presentTransport, 'auto:pixels', 'rare long bitmap stalls count');

let bitmapCost = 20;
const retry = harness(mode => mode === 'bitmap' ? bitmapCost : 4);
retry.advance(WARMUP + 2 * SAMPLE);
assert.equal(retry.stats.presentTransport, 'auto:pixels');
const firstRetry = retry.advance(PERIOD).filter(mode => mode === 'bitmap').length;
assert(firstRetry > 0 && firstRetry < SAMPLE, 'an expensive retry ends early');
assert.equal(retry.stats.presentTrialFrames, firstRetry);
assert.equal(retry.stats.presentTrialMs, firstRetry * 20);
assert.equal(retry.stats.presentRetryPeriod, PERIOD * 2, 'a repeated decision backs off');
assert(retry.advance(PERIOD).every(mode => mode === 'pixels'));
bitmapCost = 0.1;
for (let i = 0; i < MAX_PERIOD && retry.stats.presentTransport !== 'auto:bitmap'; i++) retry.advance(1);
assert.equal(retry.stats.presentTransport, 'auto:bitmap', 'a cheaper bitmap is rediscovered');
assert.equal(retry.stats.presentRetryPeriod, PERIOD, 'a new winner resets the backoff');

// A slower incumbent can also demand a new trial before its next deadline.
let pixelsCost = 4;
const slowdown = harness(mode => mode === 'bitmap' ? 20 : pixelsCost);
slowdown.advance(WARMUP + 2 * SAMPLE);
pixelsCost = 40;
slowdown.advance(5 * SAMPLE);
assert.equal(slowdown.stats.presentTransport, 'auto:bitmap');

// A stall late in each 40 bitmap transfers can be missed by the initial
// 30-frame incumbent sample. One isolated stall can still trigger a retry.
let bitmapFrame = 30;
const missedStall = harness(mode => mode === 'pixels' ? 4 : ++bitmapFrame % 40 === 0 ? 180 : 1);
missedStall.advance(WARMUP + SAMPLE + 8);
assert.equal(missedStall.stats.presentTransport, 'auto:bitmap', 'initial sample missed the stall');
missedStall.advance(100);
assert.equal(missedStall.stats.presentTransport, 'auto:pixels', 'rolling mean recovers before a periodic retry');

console.log('test-gps-present-transport: ok');
