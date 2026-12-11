'use strict';
const assert = require('node:assert/strict');
const {APPS} = require('../lib/apps');
const {defaultCpuBlocksPerSecond, defaultCliClockMode} = require('../lib/startup-clock');
const {createServiceClock} = require('../lib/batch-clock');
const {createHostImports} = require('../lib/host-imports');

// Original Tachyon: a 100ms TimeProc mixes 22050Hz stereo PCM16, costing
// ~71800 blocks per wake. Main's 20ms menu update costs ~1300 blocks.
// It must catch up before drawing. Both consumers share the modeled CPU.
// Exercise the production voice cursor and shared service ledger, with enough
// ring storage that an overdue refill cannot alias into an apparent success.
function serviceWindow(rate) {
  const clock = createServiceClock(rate);
  function cpu() {
    let blocks = 0;
    return clock.wrapInstance({exports:{get_blocks_now:()=>blocks, run:n=>{blocks+=n;}}}).exports;
  }
  const main = cpu(), timer = cpu();
  const memory = new ArrayBuffer(3 * 1024 * 1024);
  const {host} = createHostImports({getMemory:()=>memory, audioClockMs:()=>clock.getTicks()});
  const voice = host.voice_open(22050, 2, 16);
  try {
    host.voice_play_ring(voice, 4096, 2 * 1024 * 1024, 0, 1);
    const before = host.voice_get_pos(voice);
    for (let i=0; i<5; i++) main.run(1300);
    timer.run(72000);
    const elapsed = clock.getTicks();
    const advanced = host.voice_get_pos(voice) - before;
    assert.equal(clock.retiredBlocks(), 78500n, 'main and timer work remain charged');
    assert.equal(elapsed, Math.floor(78500 * 1000 / rate));
    for (let i=0; i<10; i++) assert.equal(clock.getTicks(), elapsed, 'reads mint no time');
    assert.equal(clock.state.pausedMs, 0, 'capacity injects no pause');
    return {elapsed, advanced};
  } finally {host.voice_close(voice);}
}
assert(serviceWindow(5000).elapsed > 100, 'old CPU cannot pay the 100ms service window');
assert(serviceWindow(500000).advanced > 8820, 'insufficient positive CPU still drains more than 100ms of PCM');
const app = APPS.tachyon_demo;
assert.equal(defaultCliClockMode({appTickMsPerBatch:app.cliTickMsPerBatch, startupClock:app.startupClock}), 'service');
const paid = serviceWindow(defaultCpuBlocksPerSecond({appCpuBlocksPerSecond:app.cliCpuBlocksPerSecond}));
assert(paid.elapsed > 0 && paid.elapsed < 100, 'registered CPU pays mixer and all five menu updates before their deadline');
assert(paid.advanced > 0 && paid.advanced < 8820, 'actual DMA cursor leaves refill headroom');
console.log('PASS Tachyon paid main/timer service capacity and real PCM cursor');
