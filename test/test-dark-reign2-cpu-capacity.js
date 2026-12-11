'use strict';
const assert = require('node:assert/strict');
const {APPS} = require('../lib/apps');
const {defaultCpuBlocksPerSecond, defaultCliClockMode} = require('../lib/startup-clock');
const {createServiceClock} = require('../lib/batch-clock');
const {createHostImports} = require('../lib/host-imports');

// A Miles refill observed in the original demo produces eight 720-byte spans
// between cursor polls, costing about 5756 retired main-instance blocks.
// At 44.1 kHz/stereo/16-bit that is 32.65ms of sound. If the modeled CPU
// takes longer, the DMA advances farther than the mixer writes each cycle.
// Exercise the real headless voice cursor, rather than only testing a rate.
function refill(rate) {
  const clock = createServiceClock(rate);
  let blocks = 0;
  const cpu = clock.wrapInstance({exports:{get_blocks_now:()=>blocks, run:n=>{blocks+=n;}}}).exports;
  const memory = new ArrayBuffer(128 * 1024);
  const ctx = {getMemory:()=>memory, audioClockMs:()=>clock.getTicks()};
  const {host} = createHostImports(ctx);
  const voice = host.voice_open(44100, 2, 16);
  try {
    host.voice_play_ring(voice, 4096, 69120, 0, 1);
    const before = host.voice_get_pos(voice);
    cpu.run(5756);
    const after = host.voice_get_pos(voice);
    assert.equal(clock.retiredBlocks(), 5756n, 'all mixer work is charged');
    assert.equal(clock.state.pausedMs, 0, 'capacity adds no clock pause');
    assert.equal(clock.getTicks(), Math.floor(5756 * 1000 / rate));
    return (after - before + 69120) % 69120;
  } finally {host.voice_close(voice);}
}
assert(refill(5000) > 5760, 'old CPU cannot catch the advancing DMA cursor');
assert(refill(150000) > 5760, 'insufficient positive capacity control');
const app = APPS.dark_reign2_demo;
assert.equal(defaultCliClockMode({appTickMsPerBatch:app.cliTickMsPerBatch, startupClock:app.startupClock}), 'service');
const advance = refill(defaultCpuBlocksPerSecond({appCpuBlocksPerSecond:app.cliCpuBlocksPerSecond}));
assert(advance > 0 && advance < 5760, `registered CPU must let the mixer catch DMA: ${advance} bytes`);
console.log('PASS Dark Reign 2 real voice cursor / paid mixer service capacity');
