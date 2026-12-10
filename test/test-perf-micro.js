#!/usr/bin/env node
'use strict';
// CI early signal for the perf suite's micro group (tools/perf-micro.js):
// every synthetic hot loop must still compute the right answer (its own check
// and the cross-build checksum in tools/perf-micro-expect.json) and must not
// need many more handler dispatches or block entries per guest x86
// instruction than the recorded expectation. Those two counters are
// deterministic, so the run is load-proof; the threshold is deliberately
// generous (+25% and +0.05 absolute) because this is a tripwire for a tier
// silently switching off, not a benchmark. Timing and hardware counters are
// only printed, never gated: CI runners are shared and often lack perf.
//
// After an intended change in dispatch shape, refresh the expectations:
//   node test/test-perf-micro.js --update
const assert = require('assert/strict');
const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');

const ROOT = path.join(__dirname, '..');
const WASM = path.join(ROOT, 'build', 'wine-assembly.wasm');
const EXPECT = path.join(ROOT, 'tools', 'perf-micro-expect.json');
if (!fs.existsSync(WASM)) { console.log('SKIP test-perf-micro: build/wine-assembly.wasm missing (run tools/build.sh)'); process.exit(0); }

const r = spawnSync(process.execPath, [path.join(ROOT, 'tools', 'perf-micro.js'), `--wasm=${WASM}`, '--json', '--reps=1'],
  { encoding: 'utf8', maxBuffer: 1 << 26 });
assert.equal(r.status, 0, r.stderr);
const rows = JSON.parse(r.stdout.trim().split('\n').pop()).rows;

if (process.argv.includes('--update')) {
  const out = {};
  for (const row of rows) {
    assert.ok(!row.error && row.check === 'ok', `${row.shape}: ${row.error || row.check}`);
    out[row.shape] = { checksum: row.checksum, dispatchesPerInsn: +row.dispatchesPerInsn.toFixed(4), blocksPerInsn: +row.blocksPerInsn.toFixed(4) };
  }
  fs.writeFileSync(EXPECT, `${JSON.stringify(out, null, 1)}\n`);
  console.log(`wrote ${EXPECT}`);
  process.exit(0);
}

const expect = JSON.parse(fs.readFileSync(EXPECT, 'utf8'));
const failures = [];
for (const row of rows) {
  const e = expect[row.shape];
  const line = `${row.shape.padEnd(12)} disp/insn ${row.dispatchesPerInsn?.toFixed(3)} blk/insn ${row.blocksPerInsn?.toFixed(3)} ns/insn ${row.nsPerInsn?.toFixed(2)}`;
  console.log(line);
  if (row.error) { failures.push(`${row.shape}: ${row.error}`); continue; }
  if (row.check !== 'ok') failures.push(`${row.shape}: wrong result: ${row.check}`);
  if (!e) { failures.push(`${row.shape}: no expectation recorded (run --update)`); continue; }
  if (row.checksum !== e.checksum) failures.push(`${row.shape}: guest state checksum ${row.checksum} != expected ${e.checksum}`);
  for (const k of ['dispatchesPerInsn', 'blocksPerInsn']) {
    const limit = e[k] * 1.25 + 0.05;
    if (row[k] > limit) failures.push(`${row.shape}: ${k} ${row[k].toFixed(4)} > ${limit.toFixed(4)} (expected ${e[k]})`);
  }
}
for (const shape of Object.keys(expect)) if (!rows.some(r2 => r2.shape === shape)) failures.push(`${shape}: shape missing from perf-micro`);
assert.deepEqual(failures, [], failures.join('\n'));
console.log(`PASS test-perf-micro (${rows.length} shapes)`);
