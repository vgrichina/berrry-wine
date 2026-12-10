// Node worker_threads helper for lib/d3d-raster-tiles.js (EXPERIMENT).
// One more instance of the same module over the same shared memory, with
// inert host imports (it never runs x86 or calls the host), parked in
// d3d_tiles_helper: wait for a job generation, claim tiles, repeat.
'use strict';
const { workerData } = require('worker_threads');
const fs = require('fs');
const path = require('path');

const MATH = {
  math_sin: Math.sin, math_cos: Math.cos, math_tan: Math.tan,
  math_atan2: Math.atan2, math_log2: Math.log2, math_pow: Math.pow,
  math_pow2: x => Math.pow(2, x),
};
const { module: wasmModule, memory, job, part } = workerData;
const sigs = JSON.parse(fs.readFileSync(path.join(__dirname, 'host-import-sigs.generated.json'), 'utf8')).sigs;
const host = { memory };
for (const [name, sig] of Object.entries(sigs)) host[name] = MATH[name] || (sig.results && sig.results.length ? (() => 0) : (() => {}));
const instance = new WebAssembly.Instance(wasmModule, { host });
instance.exports.d3d_tiles_helper_init(part);
instance.exports.d3d_tiles_helper(job, part);
