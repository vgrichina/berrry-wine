// Helper thread for lib/d3d-raster-tiles.js (EXPERIMENT): a Node
// worker_threads Worker or a browser Web Worker started by the render Worker.
// One more instance of the same module over the same shared memory, with
// inert host imports (it never runs x86 or calls the host), parked in
// d3d_tiles_helper: wait for a job generation, claim tiles, repeat. It
// returns when the coordinator sets the job's stop flag, after counting
// itself out (job +60), and the Worker then ends.
'use strict';
(function () {
  const MATH = {
    math_sin: Math.sin, math_cos: Math.cos, math_tan: Math.tan,
    math_atan2: Math.atan2, math_log2: Math.log2, math_pow: Math.pow,
    math_pow2: x => Math.pow(2, x),
  };
  function run({ module, memory, sigs, job, part }) {
    const host = { memory };
    for (const [name, sig] of Object.entries(sigs)) host[name] = MATH[name] || (sig.results && sig.results.length ? (() => 0) : (() => {}));
    const instance = new WebAssembly.Instance(module, { host });
    instance.exports.d3d_tiles_helper_init(part);
    return instance.exports.d3d_tiles_helper(job, part);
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
