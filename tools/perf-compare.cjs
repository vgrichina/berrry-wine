#!/usr/bin/env node
'use strict';

// Retained evidence only. No engine execution, scheduling, readiness or board writes.
// CLI: node tools/perf-compare.cjs --baseline-suite=DIR --baseline-records=DIR
//   --candidate-suite=DIR --candidate-records=DIR --baseline-commit=SHA --candidate-commit=SHA
// Exit: 0 full pass, 1 invalid evidence, 2 regression, 3 incomplete/no measurements.
// --required-apps=APP1,APP2,... declares coverage. No count substitutes for identities.
const fs = require('node:fs');
const { isDeepStrictEqual: equal } = require('node:util');
const perf = require('./perf-suite.js');
function check(ok, message) { if (!ok) throw new Error(message); }
function identity(loaded, record) {
  const r = loaded.recipe;
  return { commit: r.commit, sourcePatchSha256: r.sourcePatch?.sha256 ?? null,
    wasmSha256: r.wasm.sha256, runnerSha256: record.runnerSha256,
    recipeSha256: loaded.recipeSha256, captureEvidenceSha256: r.evidence.sha256 };
}
function validateSide(side, commit, synthetic, cpuMetric) {
  check(side && Array.isArray(side.suite) && Array.isArray(side.records), 'suite and records arrays required');
  const apps = new Set();
  for (const loaded of side.suite) {
    check(!loaded.preparation, 'preparation is not a measurement');
    perf.validateRecipe(loaded.recipe);
    check(loaded.recipe.commit === commit, 'suite commit differs from explicit commit range');
    check(!apps.has(loaded.recipe.app), 'duplicate suite app');
    apps.add(loaded.recipe.app);
  }
  if (!side.suite.length) {
    check(!side.records.length, 'receipts without games');
    return null;
  }
  return perf.aggregate(side.suite, side.records, { synthetic, cpuMetric });
}

// Pure core for already loaded evidence. Use compareRetained for disk evidence:
// loadSuite/readRecords verify each side's original artifacts and retained logs.
// synthetic=true is exclusively for tests; it can never return a passing gate.
function compareMeasurements(baseline, candidate, options = {}) {
  const { baselineCommit, candidateCommit, synthetic = false } = options;
  // Median producers attach an explicit metric to BOTH sides. The gate's
  // loaded-evidence API preserves those sides without forwarding options.
  const declared = [baseline?.cpuMetric, candidate?.cpuMetric];
  check(declared.every(x => x === undefined) ||
    (declared.every(x => x !== undefined) && declared[0] === declared[1]), 'comparison side CPU metric mismatch');
  const cpuMetric = perf.cpuMetric(options.cpuMetric === undefined ? declared[0] : options.cpuMetric);
  check(declared[0] === undefined || declared[0] === cpuMetric, 'selected/median CPU metric mismatch');
  check(typeof synthetic === 'boolean', 'synthetic must be boolean');
  for (const commit of [baselineCommit, candidateCommit]) {
    check(typeof commit === 'string' && /^[a-f0-9]{40}$/.test(commit), 'explicit full commit range required');
  }
  const b = validateSide(baseline, baselineCommit, synthetic, cpuMetric);
  const c = validateSide(candidate, candidateCommit, synthetic, cpuMetric);
  const report = { schemaVersion: 1,
    kind: synthetic ? 'synthetic-test-only' : 'retained-game-comparison',
    synthetic, commitRange: { baseline: baselineCommit, candidate: candidateCommit,
      range: `${baselineCommit}..${candidateCommit}` },
    cpuScope: 'whole-process', cpuMetric, regressionThresholdPercent: 3,
    ...perf.coverage([], options.requiredApps, synthetic),
    games: 0, status: 'no-measurements', comparisonStatus: 'not-measured', rows: [] };
  if (!b || !c) {
    report.status = !b && !c ? 'no-measurements' : 'incomplete';
    return report;
  }
  const apps = side => side.suite.map(x => x.recipe.app).sort();
  check(equal(apps(baseline), apps(candidate)), 'missing/extra game between revisions');
  const index = side => new Map(side.suite.map(x => [x.recipe.app, x]));
  const bi = index(baseline), ci = index(candidate);
  for (const row of b.rows) {
    const app = row.app, engine = row.engine;
    const before = bi.get(app), after = ci.get(app);
    // Compare canonical schema keys, independent of JSON property order.
    for (const key of Object.keys(before.recipe.work)) {
      check(before.recipe.work[key] === after.recipe.work[key], `${app}: fixed work/denominator drift: ${key}`);
    }
    check(equal(before.recipe.batch, after.recipe.batch), `${app}: original capture batch drift`);
    for (const key of ['input', 'snapshot', 'replay']) {
      check(before.recipe[key].sha256 === after.recipe[key].sha256, `${app}: original ${key} identity drift`);
    }
    const receipt = side => side.records.find(r => r.app === app && r.engine.name === engine);
    const br = receipt(baseline), cr = receipt(candidate);
    check(equal(br.engine, cr.engine), `${app}/${engine}: engine/host/version/tier/executable scope drift`);
    const next = c.rows.find(r => r.app === app && r.engine === engine);
    const delta = key => ({ baseline: row[key], candidate: next[key],
      delta: next[key] - row[key], deltaPercent: (next[key] / row[key] - 1) * 100 });
    // Integer microseconds and equal frame denominators make the strict >3%
    // boundary exact; floating-point ratios must not turn exactly 3% into a flag.
    const cpu = r => BigInt(perf.selectedCpuMicroseconds(r.cpu, cpuMetric));
    const regression = cpu(cr) * 100n > cpu(br) * 103n;
    report.rows.push({ app, engine, cpuMetric, environment: { ...br.engine }, work: { ...before.recipe.work },
      originalCapture: Object.fromEntries(['input', 'snapshot', 'replay'].map(k => [`${k}Sha256`, before.recipe[k].sha256])),
      identities: { baseline: identity(before, br), candidate: identity(after, cr) },
      cpuMsPerPresentedFrame: delta('cpuMsPerPresentedFrame'),
      cpuMsPerGuestSecond: delta('cpuMsPerGuestSecond'), regression });
    // Components can legitimately be zero, so retain figures without ratios.
    for (const key of ['userCpuMilliseconds', 'systemCpuMilliseconds']) {
      report.rows.at(-1)[key] = { baseline: row[key], candidate: next[key] };
    }
  }
  report.games = b.games;
  Object.assign(report, perf.coverage(apps(baseline), options.requiredApps, synthetic));
  report.comparisonStatus = report.rows.some(r => r.regression) ? 'regression' : 'no-regression';
  report.status = report.comparisonStatus === 'regression' ? 'regression' : report.targetMet ? 'pass' : 'incomplete';
  return report;
}

function compareRetained(options) {
  check(!Object.hasOwn(options, 'synthetic'), 'retained CLI/API cannot enable synthetic evidence');
  function load(prefix) {
    const directory = options[`${prefix}Suite`], records = options[`${prefix}Records`];
    check(typeof directory === 'string' && typeof records === 'string', 'retained suite/records directories required');
    // An existing, truly empty pair is explicit no evidence. Missing paths fail.
    const entries = fs.readdirSync(directory);
    if (!entries.length) {
      check(fs.readdirSync(records).length === 0, 'receipts without games');
      return { suite: [], records: [] };
    }
    const suite = perf.loadSuite(directory);
    return { suite, records: perf.readRecords(records, suite) };
  }
  return compareMeasurements(load('baseline'), load('candidate'), options);
}
function parseArgs(argv) {
  const options = {};
  for (const arg of argv) {
    if (arg.startsWith('--cpu-metric=')) {
      check(!Object.hasOwn(options, 'cpuMetric'), 'duplicate cpu metric');
      options.cpuMetric = perf.cpuMetric(arg.slice('--cpu-metric='.length));
      continue;
    }
    if (arg.startsWith('--required-apps=')) {
      check(!Object.hasOwn(options, 'requiredApps'), 'duplicate required apps');
      options.requiredApps = arg.slice('--required-apps='.length).split(',');
      perf.coverage([], options.requiredApps);
      continue;
    }
    const match = /^--(baseline|candidate)-(suite|records|commit)=(.+)$/.exec(arg);
    check(match, `invalid option: ${arg}`);
    const key = match[1] + match[2][0].toUpperCase() + match[2].slice(1);
    check(!Object.hasOwn(options, key), `duplicate option: ${arg}`);
    options[key] = match[3];
  }
  check(['baselineSuite', 'baselineRecords', 'baselineCommit', 'candidateSuite', 'candidateRecords', 'candidateCommit']
    .every(key => Object.hasOwn(options, key)), 'all six baseline/candidate suite, records and commit options required');
  return options;
}
function exitCode(report) {
  return report.status === 'pass' ? 0 : report.status === 'regression' ? 2 : 3;
}
function main(argv = process.argv.slice(2)) {
  const report = compareRetained(parseArgs(argv));
  console.log(JSON.stringify(report, null, 2));
  return exitCode(report);
}
module.exports = { compareMeasurements, compareRetained, parseArgs, exitCode, main };
if (require.main === module) {
  try { process.exitCode = main(); }
  catch (error) { console.error(`perf-compare: ${error.message}`); process.exitCode = 1; }
}
