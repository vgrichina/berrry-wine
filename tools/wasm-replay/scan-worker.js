// scan-worker.js -- one slice of record.js's memory-vs-shadow comparison.
//
//   tl;dr  main bumps ctl[0] (generation) and notifies; each worker compares
//          its chunks [lo, hi) of linear memory against the shadow, sets
//          flags[chunk] = 1 where they differ, increments ctl[1] (done) and
//          notifies; main waits for done == workers. Only the chunk search
//          is parallel -- main does the byte diff and the copy.
'use strict';
const { workerData } = require('worker_threads');
const { memBuf, shadowBuf, ctlBuf, lo, hi, chunk } = workerData;
const mem = Buffer.from(memBuf), shadow = Buffer.from(shadowBuf);
const ctl = new Int32Array(ctlBuf, 0, 4);
const flags = new Int32Array(ctlBuf, 16);
let gen = 0;
for (;;) {
  Atomics.wait(ctl, 0, gen);
  gen = Atomics.load(ctl, 0);
  if (gen < 0) break;
  for (let c = lo; c < hi; c++) {
    const off = c * chunk;
    if (mem.compare(shadow, off, off + chunk, off, off + chunk) !== 0) flags[c] = 1;
  }
  Atomics.add(ctl, 1, 1);
  Atomics.notify(ctl, 1);
}
