'use strict';
// The GPU-stream render Worker's present transport chooser
// (lib/gpu-stream-render-worker.js presentTransport): a forced mode never
// probes; 'auto' warms up on bitmap frames, times SAMPLE bitmap then SAMPLE
// pixels frames, keeps the one with the lower mean (a rare long stall counts,
// as it does in WebKit's ImageBitmap postMessage), and probes again every
// PERIOD frames, so a cost that changes over the session is followed.
const assert = require('assert');
const { presentTransport, TRANSPORT } = require('../lib/gpu-stream-render-worker');
const { WARMUP, SAMPLE, PERIOD } = TRANSPORT;

function run(chooser, frames, cost) {
  const modes = [];
  for (let i = 0; i < frames; i++) {
    const m = chooser.next();
    modes.push(m);
    chooser.record(m, cost(m, i));
  }
  return modes;
}

// Forced modes: always the same transport, stats say so.
for (const fixed of ['bitmap', 'pixels']) {
  const stats = {};
  const modes = run(presentTransport(stats, fixed), 3 * PERIOD, () => 1);
  assert(modes.every(m => m === fixed), `${fixed} forced`);
  assert.strictEqual(stats.presentTransport, fixed);
  assert.strictEqual(stats.presentFrames, 3 * PERIOD);
  assert.strictEqual(stats.presentMs, 3 * PERIOD);
}

// Chromium-like: bitmap cheap -> stays bitmap after the probe.
{
  const stats = {};
  const modes = run(presentTransport(stats, undefined), WARMUP + 2 * SAMPLE + 50, m => (m === 'bitmap' ? 0.05 : 3));
  assert(modes.slice(0, WARMUP + SAMPLE).every(m => m === 'bitmap'), 'warmup and bitmap sample');
  assert(modes.slice(WARMUP + SAMPLE, WARMUP + 2 * SAMPLE).every(m => m === 'pixels'), 'pixels sample');
  assert(modes.slice(WARMUP + 2 * SAMPLE).every(m => m === 'bitmap'), 'keeps bitmap');
  assert.strictEqual(stats.presentTransport, 'auto:bitmap');
  assert.strictEqual(stats.presentBitmapMs, 0.05);
  assert.strictEqual(stats.presentPixelsMs, 3);
}

// WebKit-like: bitmap mostly 1 ms with a 60 ms stall every 5th frame (mean
// 12.8, median 1) against a steady 4 ms readPixels -> pixels.
{
  const stats = {};
  const modes = run(presentTransport(stats, ''), WARMUP + 2 * SAMPLE + 50,
    (m, i) => (m === 'pixels' ? 4 : i % 5 === 0 ? 60 : 1));
  assert(modes.slice(WARMUP + 2 * SAMPLE).every(m => m === 'pixels'), 'switches to pixels');
  assert.strictEqual(stats.presentTransport, 'auto:pixels');
  assert(stats.presentBitmapMs > stats.presentPixelsMs);
}

// The choice follows a cost that changes: the next probe, PERIOD frames
// after the first, sees bitmap become cheap and switches back.
{
  const stats = {};
  const flip = WARMUP + PERIOD;
  const modes = run(presentTransport(stats, 'auto'), WARMUP + PERIOD + 2 * SAMPLE + 10,
    (m, i) => (m === 'pixels' ? 4 : i < flip ? 20 : 0.1));
  assert.strictEqual(modes[WARMUP + 2 * SAMPLE], 'pixels', 'first probe chose pixels');
  assert.strictEqual(modes[flip - 1], 'pixels');
  assert(modes.slice(flip, flip + SAMPLE).every(m => m === 'bitmap'), 'second probe samples bitmap');
  assert(modes.slice(flip + SAMPLE, flip + 2 * SAMPLE).every(m => m === 'pixels'), 'then pixels');
  assert.strictEqual(modes[modes.length - 1], 'bitmap', 'second probe chose bitmap');
  assert.strictEqual(stats.presentTransport, 'auto:bitmap');
}

console.log('test-gps-present-transport: ok');
