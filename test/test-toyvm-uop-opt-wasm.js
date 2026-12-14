'use strict';
// The µop optimizer's passes in wasm (tools/toyvm/uop-opt-wasm.js) against
// their JS twins in uop-opt.js: every build of the uop test suites below runs
// each moved pass both ways, the JS one on a copy of the program, and a
// difference in any op, terminator, vreg count or stat throws (and is
// counted: a build that throws is only an unbuilt head to the live tier, so
// the count is what this test reads). Passes: no difference anywhere, every
// suite exact as it is without the copy, and the module ran the pass (a
// table overflow or an encoding bail runs the JS pass instead, and a suite
// where that is all that happened proves nothing). Moved so far: constprop,
// the last dce, forwardFlags (uop-opt-flags.js), addrfold.
//
// The game corpus runs the same check on the bench box (docs/toyvm-jit-levers.md,
// eighth round): NODE_OPTIONS=-r test/toyvm-opt-diff-preload.js on a route.
const { spawnSync } = require('child_process');
const path = require('path');
const assert = require('assert');

const ROOT = path.join(__dirname, '..');
const SUITES = ['test-toyvm-uop-live.js', 'test-toyvm-uop-limits.js', 'test-toyvm-uop-irq.js', 'test-toyvm-uop-only.js'];
let wasm = 0;
const byPass = {};
for (const s of SUITES) {
  const p = spawnSync(process.execPath, ['-r', path.join(__dirname, 'toyvm-opt-diff-preload.js'), path.join(__dirname, s)],
    { cwd: ROOT, encoding: 'utf8', maxBuffer: 1 << 28, env: { ...process.env, TOYVM_OPT_WASM: '1' } });
  const m = /^OPT-WASM-STATS (.*)$/m.exec(p.stdout || '');
  assert(m, `${s}: no stats line (rc ${p.status})\n${(p.stderr || '').slice(-2000)}`);
  const st = JSON.parse(m[1]);
  console.log(`${s}: rc ${p.status} ${JSON.stringify(st)}`);
  assert.strictEqual(p.status, 0, `${s} failed under the differential\n${(p.stdout || '').slice(-2000)}${(p.stderr || '').slice(-2000)}`);
  assert.strictEqual(st.diffs, 0, `${s}: the module's pass differs from the JS pass`);
  wasm += st.wasm;
  for (const [k, v] of Object.entries(st.by || {})) byPass[k] = (byPass[k] || 0) + v.wasm;
}
assert(wasm > 0, 'no build ran a pass in the module');
// Every moved pass ran in the module at least once (a pass that always fell
// back to JS would pass the differential and prove nothing).
for (const p of ['opt_constprop', 'opt_dce', 'flags', 'opt_addrfold']) assert(byPass[p] > 0, `${p} never ran in the module`);
console.log(`passes in the module: ${JSON.stringify(byPass)}`);
console.log(`PASS test-toyvm-uop-opt-wasm: ${wasm} passes in the module, identical to the JS passes`);
