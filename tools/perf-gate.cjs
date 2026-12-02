#!/usr/bin/env node
'use strict';

// Proposal only: never writes readiness, the board, or scheduling state.
// node tools/perf-gate.cjs --request=FILE [--comparison=FILE
//   --baseline-suite=DIR --baseline-records=DIR --candidate-suite=DIR
//   --candidate-records=DIR --baseline-commit=SHA --candidate-commit=SHA]
// Request: {apps:[exact app IDs], baselineCommit, currentCommit,
// currentSourcePatchSha256:null|SHA256, activeEmulatorRuns:integer|null,
// lastMeasuredCommit:SHA|null}. Unknown activity defers the proposed job.
// Freshness means exact requested commits AND candidate source patch, not age.
// A retained report is rederived from independently validated retained bytes.
// Hash/schema validation cannot independently establish honest measurement;
// capture review and CPU provenance remain the producer's responsibility.
const fs = require('node:fs');
const { isDeepStrictEqual: equal } = require('node:util');
const compare = require('./perf-compare.cjs');
const { ENGINES } = require('./perf-suite.js');
const check = (ok, message) => { if (!ok) throw new Error(message); };
const commit = x => typeof x === 'string' && /^[a-f0-9]{40}$/.test(x);

function validateRequest(r) {
  check(r && typeof r === 'object' && !Array.isArray(r), 'request object required');
  const keys = ['apps', 'baselineCommit', 'currentCommit', 'currentSourcePatchSha256',
    'activeEmulatorRuns', 'lastMeasuredCommit'];
  check(keys.every(k => Object.hasOwn(r, k)) && Object.keys(r).every(k => keys.includes(k)), 'exact request fields required');
  check(Array.isArray(r.apps) && r.apps.length > 0 && r.apps.every(x =>
    typeof x === 'string' && /^[a-zA-Z0-9][a-zA-Z0-9_-]*$/.test(x)) &&
    new Set(r.apps).size === r.apps.length, 'unique exact app identities required');
  check(commit(r.baselineCommit) && commit(r.currentCommit), 'full commit range required');
  check(r.currentSourcePatchSha256 === null || (typeof r.currentSourcePatchSha256 === 'string' &&
    /^[a-f0-9]{64}$/.test(r.currentSourcePatchSha256)), 'explicit current patch identity required');
  check(r.activeEmulatorRuns === null || (Number.isSafeInteger(r.activeEmulatorRuns) && r.activeEmulatorRuns >= 0), 'invalid active emulator count');
  check(r.lastMeasuredCommit === null || commit(r.lastMeasuredCommit), 'invalid last measured commit');
  return r;
}

// Pure decision; no process inspection, watchdog invocation, job, or mutation.
function schedulingDecision(request) {
  const r = validateRequest(request);
  const reason = r.activeEmulatorRuns === null ? 'activity-unknown'
    : r.activeEmulatorRuns > 0 ? 'active-emulators'
    : r.lastMeasuredCommit === r.currentCommit ? 'unchanged-main' : 'main-moved';
  return { action: reason === 'main-moved' ? 'propose-replay' : 'skip', reason };
}

// Internal projection only. Public entrypoints always obtain the comparison
// through the existing comparator; arbitrary caller reports are not trusted.
function project(report, request, source) {
  const r = validateRequest(request);
  const range = { baseline: r.baselineCommit, candidate: r.currentCommit,
    range: `${r.baselineCommit}..${r.currentCommit}` };
  const stale = report && (!equal(report.commitRange, range) || report.rows.some(row =>
    row.identities.candidate.sourcePatchSha256 !== r.currentSourcePatchSha256));
  if (report) check(report.rows.every(row => r.apps.includes(row.app)), 'unexpected app identity');
  const allApps = report && r.apps.every(app => ENGINES.every(engine =>
    report.rows.some(row => row.app === app && row.engine === engine)));
  const status = !report || report.rows.length === 0 ? 'not-measured' : stale ? 'stale'
    : report.comparisonStatus === 'regression' ? 'regression'
    : report.synthetic || report.status !== 'pass' || !allApps ? 'incomplete' : 'passed';
  const entries = r.apps.map(app => {
    const rows = report?.rows.filter(row => row.app === app) || [];
    const regression = rows.some(row => row.regression);
    const state = !rows.length ? 'not-measured' : stale ? 'stale'
      : regression ? 'regression' : status === 'passed' ? 'passed' : 'incomplete';
    const summary = `${app} ${range.range}: ${state}; whole-process CPU per presented frame; strict >3% regression threshold`;
    return { app, state, commitRange: range, synthetic: report?.synthetic ?? false,
      // Status vocabulary matches ops/release-readiness.js. This is a proposed
      // performance gate only; its reviewed-run/source requirements still apply.
      gate: { status: state === 'regression' ? 'blocked' : state === 'passed' ? 'passed'
        : state === 'incomplete' ? 'review-needed' : 'unknown', summary, source },
      performance: { status: state, metric: 'cpuMsPerPresentedFrame', physicalFps: null,
        cpuScope: 'whole-process', engines: structuredClone(rows) } };
  });
  const boardLines = stale ? [] : entries.flatMap(entry => entry.performance.engines
    .filter(row => row.regression).map(row =>
      `${report.synthetic ? 'SYNTHETIC TEST ONLY ' : ''}PERF REGRESSION ${row.app}/${row.engine} ${range.range}: CPU/frame ${row.cpuMsPerPresentedFrame.baseline} -> ${row.cpuMsPerPresentedFrame.candidate} ms (${row.cpuMsPerPresentedFrame.deltaPercent.toFixed(6)}%; >3%)`));
  return { schemaVersion: 1, kind: 'performance-gate-proposal', proposalOnly: true,
    status, commitRange: range, scheduling: schedulingDecision(r), entries, boardLines };
}

// Pure integration for loaded evidence. Synthetic controls never pass.
function evaluateMeasurements(baseline, candidate, request, { synthetic = false } = {}) {
  validateRequest(request);
  const report = compare.compareMeasurements(baseline, candidate, {
    baselineCommit: request.baselineCommit, candidateCommit: request.currentCommit,
    requiredApps: request.apps, synthetic });
  return project(report, request, 'validated-loaded-comparison');
}

function gateRetained(request, options = null) {
  validateRequest(request);
  if (options === null) return project(null, request, 'no-retained-comparison');
  const { comparison, ...inputs } = options;
  check(typeof comparison === 'string' && comparison.length > 0, 'retained comparison file required');
  const retained = JSON.parse(fs.readFileSync(comparison, 'utf8'));
  const validated = compare.compareRetained(inputs);
  check(equal(retained, validated), 'retained comparison differs from independently validated inputs');
  return project(validated, request, comparison);
}

function parseArgs(argv) {
  let request, comparison;
  const rest = [];
  for (const arg of argv) {
    if (arg.startsWith('--request=')) { check(request === undefined, 'duplicate request'); request = arg.slice(10); check(request, 'empty request path'); }
    else if (arg.startsWith('--comparison=')) { check(comparison === undefined, 'duplicate comparison'); comparison = arg.slice(13); check(comparison, 'empty comparison path'); }
    else rest.push(arg);
  }
  check(request, '--request=FILE required');
  check(Boolean(comparison) === Boolean(rest.length), 'comparison and all retained inputs must be supplied together');
  return { request, options: comparison ? { comparison, ...compare.parseArgs(rest) } : null };
}
function main(argv = process.argv.slice(2)) {
  const args = parseArgs(argv);
  const report = gateRetained(JSON.parse(fs.readFileSync(args.request, 'utf8')), args.options);
  console.log(JSON.stringify(report, null, 2));
  return report.status === 'passed' ? 0 : report.status === 'regression' ? 2 : 3;
}
module.exports = { validateRequest, schedulingDecision, evaluateMeasurements, gateRetained, parseArgs, main };
if (require.main === module) {
  try { process.exitCode = main(); }
  catch (error) { console.error(`perf-gate: ${error.message}`); process.exitCode = 1; }
}
