'use strict';
const assert = require('node:assert/strict');
const {APPS} = require('../lib/apps');
const {defaultCpuBlocksPerSecond, defaultCliClockMode} = require('../lib/startup-clock');
const {createServiceClock} = require('../lib/batch-clock');

// Original demo: a stationary release becomes a drag after 25 ticks at 30Hz.
// A fresh battlefield's four primary Lock/Unlock frames retired 1,997,090
// main + 935,086 sibling-thread blocks. Pay that whole window, including the sibling
// thread work; changing capacity must not discard work or manufacture time.
function gesture(rate) {
  const clock = createServiceClock(rate);
  function cpu() {
    let blocks = 0;
    return clock.wrapInstance({exports:{get_blocks_now:()=>blocks, run:n=>{blocks+=n;}}}).exports;
  }
  const main = cpu(), sibling = cpu();
  const stamp = () => Math.floor(clock.getTicks() * 30 / 1000);
  const down = stamp();
  main.run(1997090);
  sibling.run(935086);
  const up = stamp();
  assert.equal(clock.retiredBlocks(), 2932176n, 'all main and sibling work is charged');
  assert.equal(clock.getTicks(), Math.floor(2932176 * 1000 / rate));
  const now = clock.getTicks();
  for (let i=0; i<100; i++) assert.equal(clock.getTicks(), now, 'reads cannot mint time');
  assert.equal(clock.state.pausedMs, 0, 'no injected idle or pause');
  return {clock, main, sibling, click:up < down + 25};
}
assert.equal(gesture(5000).click, false, 'old CPU turns even a stationary gesture into a drag');
assert.equal(gesture(1000000).click, false, 'a positive but insufficient CPU still misses the original deadline');
const app = APPS.total_annihilation_demo;
assert.equal(defaultCliClockMode({appTickMsPerBatch:app.cliTickMsPerBatch, startupClock:app.startupClock}), 'service');
const rate = defaultCpuBlocksPerSecond({appCpuBlocksPerSecond:app.cliCpuBlocksPerSecond});
const paid = gesture(rate);
assert.equal(paid.click, true, 'registered CPU pays the full four-frame gesture before the original drag deadline');
// Capacity changes the cost of work, not the timer's deadline or its due state.
// Charge more sibling/main work across an unchanged one-second timer budget.
const deadline = 1000;
assert(paid.clock.getTicks() < deadline);
const remaining = rate - Number(paid.clock.retiredBlocks());
paid.sibling.run(remaining - 1);
assert(paid.clock.getTicks() < deadline, 'timer is not early');
paid.main.run(1);
assert.equal(paid.clock.getTicks(), deadline);
assert.equal(paid.clock.retiredBlocks(), BigInt(rate));
console.log('PASS Total Annihilation paid main/sibling gesture window and service deadline');
