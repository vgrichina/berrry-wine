#!/usr/bin/env node
'use strict';

// With Threads on, booting a guest thread's Worker costs hundreds of ms of
// wall time. Need for Speed II SE resumes a multimedia-timer tick thread and
// gives it 10000/rate ms of GetTickCount to tick; in the browser the boot ate
// that budget, the game tore the timer down (the tick thread returned to
// EIP 0) and its main loop spun forever on a tick counter nothing advanced.
// The guest clock now stands still while a runnable thread is still booting
// and resumes from where it stopped, with no jump.

const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { createRequire } = require('module');
const { ThreadManager } = require('../lib/thread-manager');

// ThreadManager: only a runnable pending thread on the Worker backend counts.
const tm = Object.create(ThreadManager.prototype);
tm.workerBackend = {};
tm._pendingThreads = [];
assert.strictEqual(tm.hasBootingRunnableThread(), false);
tm._pendingThreads.push({ handle: 0xe1002, suspendCount: 1 });
assert.strictEqual(tm.hasBootingRunnableThread(), false, 'CREATE_SUSPENDED is not runnable');
tm._pendingThreads[0].suspendCount = 0;
assert.strictEqual(tm.hasBootingRunnableThread(), true, 'resumed while booting');
tm.workerBackend = null;
assert.strictEqual(tm.hasBootingRunnableThread(), false, 'cooperative backend never holds');

// host.js: the guest tick clock.
const source = fs.readFileSync(path.join(__dirname, '..', 'host.js'), 'utf8');
const context = {
  console, URLSearchParams,
  require: createRequire(path.join(__dirname, '..', 'host.js')),
  performance: { now: () => 0 },
  requestAnimationFrame() { return 1; }, cancelAnimationFrame() {},
  setTimeout() { return 1; }, clearTimeout() {},
};
vm.runInNewContext(source + '\n;globalThis.WineAssembly = WineAssembly;', context);
const wine = Object.create(context.WineAssembly.prototype);
let now = 1000;
let booting = false;
wine._audioSchedulerNow = () => now;
wine._frozen = false;
wine.guestTickPollStride = 1;
wine.threadManager = { hasBootingRunnableThread: () => booting };
const shared = {};
const tick = () => wine._guestTickMs(shared);

wine._beginGuestTickBatch(shared);
now += 100;
assert.strictEqual(tick(), 100);
booting = true;                 // ResumeThread on a thread still booting
now += 30;                      // the hold starts at the next clock read
assert.strictEqual(tick(), 130);
now += 30;
assert.strictEqual(tick(), 130, 'clock holds once the thread is runnable');
now += 400;                     // the Worker boot
wine._beginGuestTickBatch(shared);
assert.strictEqual(tick(), 130, 'a step boundary does not release it');
// Arm g (the default) reads the continuous clock instead of the stepped one.
assert.strictEqual(wine._guestContinuousMs(shared), 130, 'the continuous clock holds too');
booting = false;                // spawn settled
assert.strictEqual(tick(), 130);
now += 5;
assert.strictEqual(tick(), 135, 'resumes without counting the boot');
now += 20;
wine._beginGuestTickBatch(shared);
assert.strictEqual(tick(), 155);

console.log('test-thread-boot-clock-hold: PASS');

// The page's real publication interval keeps firing while hidden. Run that
// callback with authored time, production broker/imports and no Worker or WASM.
(async () => {
  const RPC = require('../lib/guest-rpc');
  const file = path.join(__dirname, '..', 'lib', 'guest-thread-host.js');
  const intervals = new Map();
  const driver = { console, process, module: { exports: {} }, require: createRequire(file),
    setInterval(fn, ms) { const id = { ms }; intervals.set(id, fn); return id; },
    clearInterval(id) { intervals.delete(id); } };
  vm.runInNewContext(fs.readFileSync(file, 'utf8'), driver, { filename: file });
  const page = Object.create(context.WineAssembly.prototype);
  let time = 1000, pendingBoot = false;
  Object.assign(page, { running: true, guestTickPollStride: 1,
    _audioSchedulerNow: () => time, _isAudioHot: () => false, _isNetworked: () => false,
    _cancelDelayedStep() {}, threadManager: { hasBootingRunnableThread: () => pendingBoot } });
  context.document = { hidden: true };
  page._beginGuestTickBatch();
  time = 1100;
  const memory = { buffer: new SharedArrayBuffer(8192 * 65536) };
  const sigs = { get_ticks: { params: [], results: ['i32'] },
    midi_stream_service: { params: ['i32'], results: [] } };
  const owner = new driver.module.exports.GuestThreadHost({ memory, sigs,
    localMainExports: () => ({}), tickMs: () => page._guestTickMs(),
    hostImports: { midi_stream_service() { time += 20; } } });
  try {
    await owner.start();
    assert.strictEqual(owner.clockIntervalMs, 4);
    assert.strictEqual(intervals.size, 1);
    const publish = () => intervals.get(owner._clock)();
    const readers = [0, 1].map(slot => RPC.createWorkerImports(memory, sigs,
      msg => owner.broker.serveRpc(msg.slot), { slot }).imports.host);
    assert.strictEqual(readers[0].get_ticks(), 100);
    readers[0].midi_stream_service(100);
    assert.strictEqual(readers[1].get_ticks(), 100, 'ordinary reply need not refresh TICK');
    publish();
    assert.strictEqual(readers[1].get_ticks(), 120, 'next publication exposes elapsed service time');
    assert.strictEqual(page._maybePauseForHidden(), true);
    for (let i = 0; i < 4; i++) { time += 1000; publish(); }
    assert.strictEqual(readers[0].get_ticks(), 120, 'interval cannot advance hidden guest time');
    assert.strictEqual(page._guestContinuousMs(), 120, 'continuous reader also excludes pause');
    page._resumeFromHidden();
    publish();
    assert.strictEqual(readers[1].get_ticks(), 120, 'resume has no hidden-time jump');
    time += 5; publish();
    assert.strictEqual(readers[0].get_ticks(), 125, 'live clock resumes advancing');

    pendingBoot = true; publish();
    time += 10;
    assert.strictEqual(page._maybePauseForHidden(), true);
    time += 4000; publish();
    page._resumeFromHidden();
    time += 10; pendingBoot = false; publish();
    assert.strictEqual(readers[1].get_ticks(), 125, 'overlapping boot and hidden holds counted once');
    time += 5; publish();
    assert.strictEqual(readers[1].get_ticks(), 130, 'overlap does not stall the resumed clock');
    page._frozen = true;
    time += 4000; publish();
    assert.strictEqual(readers[0].get_ticks(), 130, 'frozen publication stays step-driven');
    page._advanceGuestTickMs(16); publish();
    assert.strictEqual(readers[1].get_ticks(), 146, 'explicit frozen advance is published');
  } finally { await owner.stop(); }
  assert.strictEqual(intervals.size, 0, 'retirement removes publication interval');
  console.log('PASS production interval/RPC publication, hidden resume, overlapping boot and frozen clocks');
})().catch(error => { console.error(error); process.exitCode = 1; });
