'use strict';
// The worker executes the complete production router. Its final seqlock
// increment is held by a finite scheduler gate, not replaced by a test writer.
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { Worker, isMainThread, workerData, parentPort } = require('worker_threads');
const root = path.resolve(__dirname, '..');
const { DESC } = require(path.join(root, 'lib/audio-worklet-host'));
const wait = (gate, value) => {
  const until = Date.now() + 5000;
  while (Atomics.load(gate, 0) !== value) {
    const current = Atomics.load(gate, 0);
    assert(Date.now() < until, `scheduler timeout waiting for ${value}, got ${current}`);
    Atomics.wait(gate, 0, current, 100);
  }
};
const signal = (gate, value) => { Atomics.store(gate, 0, value); Atomics.notify(gate, 0); };

// Exercise every cached field when all four attempts see different even
// sequences. The real producer/processor interleaving below separately covers
// a writer remaining odd across quanta and the resulting audible PCM.
function checkChangingSequence(eq) {
  const control = new SharedArrayBuffer(DESC.STRIDE * 4);
  const i32 = new Int32Array(control), f32 = new Float32Array(control);
  let unstable = false, loads = 0;
  const atomic = Object.create(Atomics);
  atomic.load = (array, index) => {
    const value = Atomics.load(array, index);
    if (unstable && index === DESC.SEQ) {
      loads++;
      if (loads % 2 === 1) Atomics.add(array, index, 2);
    }
    return value;
  };
  const scope = { Atomics: atomic, module: { exports: {} } };
  vm.runInNewContext(fs.readFileSync(path.join(root, 'lib/audio-voice-worklet.js'), 'utf8'), scope);
  const { readDesc } = scope.module.exports;
  const fields = ['flags', 'ptr', 'len', 'rate', 'channels', 'bits', 'freqRatio', 'startByte', 'epoch'];
  const publish = values => {
    Atomics.add(i32, DESC.SEQ, 1);
    fields.forEach((key, n) => {
      const index = DESC[key === 'freqRatio' ? 'FREQ_RATIO' : key === 'startByte' ? 'START_BYTE' : key.toUpperCase()];
      (key === 'freqRatio' ? f32 : i32)[index] = values[n];
    });
    Atomics.add(i32, DESC.SEQ, 1);
  };
  publish([7, 32, 16, 4000, 2, 16, 1, 0, 1]);
  const cached = { valid: false };
  eq(readDesc(i32, f32, 0, cached), true, 'initial stable descriptor accepted');
  const prior = { ...cached };
  publish([15, 64, 8, 8000, 1, 8, .5, 3, 2]);
  unstable = true;
  eq(readDesc(i32, f32, 0, cached), false, 'changing even sequence exhausts retries');
  eq(loads, 8, 'four bounded attempts each validate their sequence');
  eq(cached, prior, 'exhaustion preserves every prior valid field');
  const fresh = { valid: false, epoch: -1 };
  eq(readDesc(i32, f32, 0, fresh), false, 'unstable initial read is rejected');
  eq(fresh, { valid: false, epoch: -1 }, 'unstable initial read caches no fields');
  unstable = false;
  eq(readDesc(i32, f32, 0, cached), true, 'valid publication recovers after exhaustion');
  eq(fields.map(key => cached[key]), [15, 64, 8, 8000, 1, 8, .5, 3, 2],
    'recovery accepts ring, format, flags, frequency, seek and epoch together');
}
if (!isMainThread) {
  (async () => {
    const gate = new Int32Array(workerData.gate);
    let options, armed = false;
    globalThis.AudioWorkletNode = class {
      constructor(ac, name, opts) { options = opts; }
      connect() {} disconnect() {}
    };
    const { createWorkletRouter } = require(path.join(root, 'lib/audio-worklet-host'));
    const router = createWorkletRouter({ rpc: null, maxVoices: 1 });
    const ac = { audioWorklet: { addModule: () => Promise.resolve() }, destination: {} };
    router.ensureModule(ac); await Promise.resolve(); await Promise.resolve();
    const memory = new SharedArrayBuffer(128);
    const bytes = new Uint8Array(memory);
    // Four stereo16 frames. Independent literal signed amplitudes.
    bytes.set([0,0,0,224, 0,32,0,192, 0,64,0,160, 0,96,0,128], 32);
    bytes.set([0,64,0,192, 0,32,0,224], 64); // two stereo16 frames
    const voice = { id: 1, rate: 4000, channels: 2, bits: 16 };
    assert(router.route({}, ac, voice, memory, 32, 16, 0, 1));
    const add = Atomics.add;
    Atomics.add = (array, index, value) => {
      if (armed && index === DESC.SEQ && (Atomics.load(array, index) & 1)) {
        signal(gate, 2); wait(gate, 3); armed = false;
      }
      return add(array, index, value);
    };
    parentPort.postMessage(options);
    wait(gate, 1);
    armed = true;
    assert(router.route({}, ac, voice, memory, 64, 8, 0, 1, true));
    signal(gate, 4);
    parentPort.close();
  })().catch(err => { console.error(err); process.exitCode = 1; });
} else {
  (async () => {
    const gate = new Int32Array(new SharedArrayBuffer(4));
    const worker = new Worker(__filename, { workerData: { gate: gate.buffer } });
    const watchdog = setTimeout(() => { worker.terminate(); throw new Error('finite worker watchdog'); }, 12000);
    const exited = new Promise((resolve, reject) => { worker.once('exit', resolve); worker.once('error', reject); });
    let failures = [], checks = 0;
    const eq = (actual, expected, label) => {
      checks++;
      try { assert.deepStrictEqual(actual, expected, label); }
      catch (err) { failures.push({ label, actual, expected }); }
    };
    try {
      checkChangingSequence(eq);
      const options = await new Promise((resolve, reject) => { worker.once('message', resolve); worker.once('error', reject); });
      let Processor, interleave = false;
      const atomic = Object.create(Atomics);
      atomic.load = (array, index) => {
        const before = Atomics.load(array, index);
        if (interleave && array.buffer === options.processorOptions.control && index === DESC.SEQ) {
          interleave = false;
          signal(gate, 1); wait(gate, 2);
        }
        return before;
      };
      class Port { postMessage() { throw new Error('unexpected processor message'); } }
      vm.runInNewContext(fs.readFileSync(path.join(root, 'lib/audio-voice-worklet.js'), 'utf8'), {
        AudioWorkletProcessor: class { constructor() { this.port = new Port(); } },
        registerProcessor(name, ctor) { assert.strictEqual(name, 'wine-voice'); Processor = ctor; },
        sampleRate: 8000, Atomics: atomic,
      });
      const processor = new Processor(options);
      const quantum = n => {
        const l = new Float32Array(n), r = new Float32Array(n);
        const alive = processor.process([], [[l, r]]);
        return { l: Array.from(l), r: Array.from(r), alive };
      };
      const control = new Int32Array(options.processorOptions.control);
      const progress = new Int32Array(options.processorOptions.progress);
      eq(quantum(7), { l: [0,.125,.25,.375,.5,.625,.75], r: [-.25,-.375,-.5,-.625,-.75,-.875,-1], alive: true }, 'prime to final half-frame');
      eq(control[DESC.CURSOR], 12, 'cursor at last stereo16 frame');
      interleave = true;
      eq(quantum(3), { l: [.375,0,.125], r: [-.625,-.25,-.375], alive: true }, 'unpublished refresh retains last good ring across wrap');
      eq(control[DESC.CURSOR], 4, 'pending refresh uses old frame width');
      eq(progress[DESC.PROGRESS_LO], 20, 'pending refresh preserves old consumption units');
      // Retry while the writer is still paused must also retain the good copy.
      eq(quantum(1), { l: [.25], r: [-.5], alive: true }, 'second pending quantum retains old descriptor');
      signal(gate, 3); wait(gate, 4);
      eq(quantum(3), { l: [.375,.5,.375], r: [-.375,-.5,-.375], alive: true }, 'published new ring wraps with independent channel identity');
      eq(await exited, 0, 'producer exited cleanly');
    } finally {
      signal(gate, 3);
      await worker.terminate();
      clearTimeout(watchdog);
    }
    console.log(JSON.stringify({ checks, failures }, null, 2));
    assert.strictEqual(failures.length, 0, 'ring boundary seqlock PCM regression');
  })().catch(err => { console.error(err); process.exitCode = 1; });
}
