'use strict';

// The build budget judges the compile by instructions retired where it can
// (tools/build-run-steps.js `instr` + tools/check-build-budget.js). What must
// hold: the counter output parses (macOS /usr/bin/time -l, perf stat -x,) and
// is cut from the step's output; a box without a counter runs the step bare
// and reports null, so the checker falls back to calibration units; a killed
// `instr` step takes its wrapped child down with it. The recorded-platform /
// Node-major rule is covered by check-build-budget.js --self-test, run here.

const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');
const { parseTimeL, parsePerfStat } = require('../tools/build-run-steps.js');

const ROOT = path.join(__dirname, '..');
const RUNNER = path.join(ROOT, 'tools', 'build-run-steps.js');
const node = process.execPath;

// macOS 14 /usr/bin/time -l, after child stderr that itself mentions "real".
const childErr = 'compiler: 1.00 real work done\n';
const TIME_L = `${childErr}       18.12 real        17.50 user         0.80 sys
           366002176  maximum resident set size
                   0  average shared memory size
                   0  signals received
                 512  voluntary context switches
               20034  involuntary context switches
        171234567890  instructions retired
         60123456789  cycles elapsed
           350000000  peak memory footprint
`;
const t = parseTimeL(TIME_L);
assert.ok(t, 'time -l block not found');
assert.strictEqual(t.instructions, 171234567890);
assert.strictEqual(t.cycles, 60123456789);
assert.strictEqual(TIME_L.slice(0, t.start), childErr, 'block offset must leave the child stderr intact');
// Older macOS: the block without an instruction counter is "no count".
assert.strictEqual(parseTimeL('        1.00 real         0.50 user         0.10 sys\n   1146880  maximum resident set size\n'), null);
assert.strictEqual(parseTimeL('no block at all\n'), null);

assert.strictEqual(parsePerfStat('# started on Sat Dec 12\n\n171234567890,,instructions:u,18000000000,100.00,,\n'), 171234567890);
assert.strictEqual(parsePerfStat('<not supported>,,instructions:u,0,100.00,,\n'), null);
assert.strictEqual(parsePerfStat('<not counted>,,instructions,0,0.00,,\n'), null);

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'build-budget-instr-'));
function list(steps) {
  const file = path.join(dir, `list-${Math.random().toString(16).slice(2)}`);
  const tok = [];
  for (const [id, opts, argv] of steps) tok.push('@step', id, ...opts, '--', ...argv);
  fs.writeFileSync(file, tok.map((x) => `${x}\0`).join(''));
  return file;
}
function run(file, env = {}) {
  const e = Object.assign({}, process.env, env);
  delete e.WINE_BUILD_RECORDS;
  const out = path.join(dir, 'steps.json');
  const r = spawnSync(node, [RUNNER, file, `--out=${out}`], { encoding: 'utf8', env: e, timeout: 30000 });
  r.report = fs.existsSync(out) ? JSON.parse(fs.readFileSync(out, 'utf8')) : null;
  return r;
}

try {
  const steps = list([
    ['counted', ['instr'], [node, '-e', "console.log('out-line'); console.error('err-line')"]],
    ['bare', [], [node, '-e', "console.log('bare')"]],
  ]);
  const r = run(steps);
  assert.strictEqual(r.status, 0, r.stderr);
  assert.match(r.stdout, /out-line/);
  assert.match(r.stdout, /err-line/);
  assert.doesNotMatch(r.stdout + r.stderr, /instructions retired|maximum resident set size|\bsys\n/,
    'the counter block must not reach the build log');
  const counted = r.report.steps.find((s) => s.id === 'counted');
  assert.strictEqual(r.report.steps.find((s) => s.id === 'bare').instructions, undefined);
  if (r.report.instrCounter) {
    assert.ok(counted.instructions > 1e6, `counter ${r.report.instrCounter} gave ${counted.instructions}`);
  } else {
    // No counter on this box (GitHub's linux runner has no perf): bare run, null, a reason.
    assert.strictEqual(counted.instructions, null);
    assert.ok(r.report.instrCounterWhy, 'a missing counter must say why');
  }

  // Forced off: same step, no wrapper, null count, the reason recorded.
  const off = run(steps, { WINE_BUILD_INSTR: '0' });
  assert.strictEqual(off.status, 0, off.stderr);
  assert.strictEqual(off.report.instrCounter, null);
  assert.strictEqual(off.report.instrCounterWhy, 'WINE_BUILD_INSTR=0');
  assert.strictEqual(off.report.steps.find((s) => s.id === 'counted').instructions, null);
  assert.match(off.stdout, /out-line/);

  // A failing gate kills an `instr` + `kill` step, and its wrapped child with it.
  const pidFile = path.join(dir, 'pid');
  const t0 = Date.now();
  const bad = run(list([
    ['long', ['kill', 'instr'], [node, '-e', `require('fs').writeFileSync(${JSON.stringify(pidFile)}, String(process.pid)); setTimeout(() => {}, 20000)`]],
    ['gate', [], [node, '-e', 'setTimeout(() => process.exit(2), 1500)']],
  ]), { WINE_BUILD_JOBS: '4' });
  assert.strictEqual(bad.status, 1);
  assert.ok(Date.now() - t0 < 15000, 'kill step was awaited instead of terminated');
  assert.match(bad.stderr, /cancelled after the failure: long/);
  const pid = Number(fs.readFileSync(pidFile, 'utf8'));
  let alive = true;
  for (let i = 0; i < 50 && alive; i++) {
    try { process.kill(pid, 0); spawnSync('sleep', ['0.1']); } catch (_) { alive = false; }
  }
  assert.ok(!alive, `wrapped child ${pid} outlived its cancelled step`);

  const st = spawnSync(node, [path.join(ROOT, 'tools', 'check-build-budget.js'), '--self-test'], { encoding: 'utf8' });
  assert.strictEqual(st.status, 0, st.stderr);
} finally {
  fs.rmSync(dir, { recursive: true, force: true });
}
console.log('test-build-budget-instructions: OK');
