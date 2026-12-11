// Helper thread for lib/d3d-raster-tiles.js (EXPERIMENT): a Node
// worker_threads Worker or a browser Web Worker started by the render Worker.
// One more instance of the same module over the same shared memory, with
// inert host imports (it never runs x86 or calls the host): wait for a job
// generation, claim items under the job's policy and run them, repeat. The
// loop is here rather than in d3d_tiles_helper so each participant can stamp
// its start/end (job +100) with a clock, which the module does not import.
// It returns when the coordinator sets the job's stop flag, after counting
// itself out (job +60), and the Worker then ends. participate() mirrors
// lib/d3d-raster-tiles.js.
'use strict';
(function () {
  const MATH = {
    math_sin: Math.sin, math_cos: Math.cos, math_tan: Math.tan,
    math_atan2: Math.atan2, math_log2: Math.log2, math_pow: Math.pow,
    math_pow2: x => Math.pow(2, x),
  };
  function participate(e, mem, job, part, clock) {
    const v = new DataView(mem), st = v.getUint32(job + 100, true), rec = v.getUint32(job + 104, true);
    const t0 = clock();
    let n = 0;
    if (rec) {
      for (let t; (t = e.d3d_tiles_claim(job, part)) >= 0; n++) {
        const a = clock(); e.d3d_tiles_run_one(job, part, t); const b = clock(), r = rec + t * 24;
        v.setFloat64(r, a, true); v.setFloat64(r + 8, b, true); v.setInt32(r + 16, part, true); v.setInt32(r + 20, n, true);
      }
    } else for (let t; (t = e.d3d_tiles_claim(job, part)) >= 0; n++) e.d3d_tiles_run_one(job, part, t);
    if (st) { const p = st + part * 32; v.setFloat64(p, t0, true); v.setFloat64(p + 8, clock(), true); v.setUint32(p + 16, n, true); }
    e.d3d_tiles_checkout(job);
    return n;
  }
  function run({ module, memory, sigs, job, part }) {
    const host = { memory };
    for (const [name, sig] of Object.entries(sigs)) host[name] = MATH[name] || (sig.results && sig.results.length ? (() => 0) : (() => {}));
    const instance = new WebAssembly.Instance(module, { host });
    const e = instance.exports;
    e.d3d_tiles_helper_init(part);
    const mem = memory.buffer, i32 = new Int32Array(mem, job, 16);
    const clock = typeof performance !== 'undefined' && performance.timeOrigin
      ? () => performance.timeOrigin + performance.now() : () => Date.now();
    let total = 0;
    if (!Atomics.load(i32, 10)) {
      Atomics.or(i32, 11, 1 << part);
      for (let seen = 0; !Atomics.load(i32, 10);) {
        const g = Atomics.load(i32, 8);
        if (g === seen) { Atomics.wait(i32, 8, seen); continue; }
        seen = g;
        if (Atomics.load(i32, 10)) break;
        if (part < Atomics.load(i32, 9)) total += participate(e, mem, job, part, clock);
      }
    }
    Atomics.add(i32, 15, 1); Atomics.notify(i32, 15);
    return total;
  }
  if (typeof importScripts === 'function') {
    self.onmessage = event => {
      self.onmessage = null;
      try { run(event.data); } finally { self.close(); }
    };
    return;
  }
  const { workerData } = require('worker_threads');
  const fs = require('fs'), path = require('path');
  const sigs = JSON.parse(fs.readFileSync(path.join(__dirname, 'host-import-sigs.generated.json'), 'utf8')).sigs;
  run({ ...workerData, sigs });
})();
