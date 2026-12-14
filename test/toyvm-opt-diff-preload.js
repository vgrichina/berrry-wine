'use strict';
// node -r test/toyvm-opt-diff-preload.js <script>: runs <script> with every
// µop build's moved passes done twice, by the module (uop-opt-wasm.js) and by
// the JS pass on a copy, throwing at the first difference; at exit, one line
// of how many passes ran where (and the most table bytes any pass needed).
// test-toyvm-uop-opt-wasm.js reads that line. TOYVM_OPT_DIFF=0 set by the
// caller keeps only the line: the counts of a normal run.
if (process.env.TOYVM_OPT_DIFF === undefined) process.env.TOYVM_OPT_DIFF = '1';
const OW = require('../tools/toyvm/uop-opt-wasm');
process.on('exit', () => {
  process.stdout.write(`OPT-WASM-STATS ${JSON.stringify(OW.stats)}\n`);
});
