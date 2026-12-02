'use strict';

// Every artifact and counter below is an honest TEST ONLY schema control.
// Protocol-shaped false synthetic flags exercise retained validation, never
// claim a real capture/engine/CPU result. No compiler or game is executed.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const perf = require('../tools/perf-suite.js');
const compare = require('../tools/perf-compare.cjs');
const gate = require('../tools/perf-gate.cjs');
const A = 'a'.repeat(40), B = 'b'.repeat(40);
const clone = x => structuredClone(x);
function request(count = 1) {
  return { apps: Array.from({ length: count }, (_, i) => `test-only-${i}`),
    baselineCommit: A, currentCommit: B, currentSourcePatchSha256: null,
    activeEmulatorRuns: 0, lastMeasuredCommit: A };
}
function fixture(t, count = 1, candidateCpu = 1000000) {
  const root = fs.mkdtempSync('/tmp/perf-gate-test-only-');
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const options = { baselineCommit: A, candidateCommit: B, requiredApps: request(count).apps };
  const write = (dir, name, bytes) => {
    fs.writeFileSync(path.join(dir, name), bytes);
    return { path: name, sha256: perf.sha256(bytes) };
  };
  for (const [prefix, commit, cpu] of [['baseline', A, 1000000], ['candidate', B, candidateCpu]]) {
    const suite = path.join(root, `${prefix}-suite`), records = path.join(root, `${prefix}-records`);
    fs.mkdirSync(suite); fs.mkdirSync(records);
    options[`${prefix}Suite`] = suite; options[`${prefix}Records`] = records;
    for (const app of request(count).apps) {
      const dir = path.join(suite, app); fs.mkdirSync(dir);
      const recipe = { schemaVersion: 1, kind: 'game-measurement', app, commit, sourcePatch: null,
        batch: { requested: 10, slide: 5, actual: 12 },
        work: { startBatch: 12, endBatch: 112, replayCalls: 100, guestMilliseconds: 10000,
          presentedFrames: 200, guestClock: 'virtual', presentSource: 'presentation-events' } };
      for (const [key, file] of [['input', 'input.txt'], ['snapshot', 'state.wasnap'], ['replay', 'window.warp'], ['wasm', 'module.wasm']]) {
        recipe[key] = write(dir, file, `TEST ONLY inert ${app} ${key} ${key === 'wasm' ? commit : ''}`);
      }
      const hashes = Object.fromEntries(['input', 'snapshot', 'replay', 'wasm'].map(k => [`${k}Sha256`, recipe[k].sha256]));
      const evidence = { schemaVersion: 1, kind: 'game-capture', synthetic: false, route: 'gameplay',
        verification: 'reviewed', snapshotRestored: true, replayVerified: true, hermetic: true,
        captureCommand: 'TEST ONLY inert protocol fixture; no execution', reviewedBy: 'TEST ONLY',
        app, commit, sourcePatchSha256: null, work: recipe.work, ...hashes,
        logs: [write(dir, 'capture.log', 'TEST ONLY no capture')] };
      recipe.evidence = write(dir, 'capture.json', JSON.stringify(evidence));
      const recipeArtifact = write(dir, 'recipe.json', JSON.stringify(recipe));
      for (const engine of perf.ENGINES) {
        const record = { schemaVersion: 1, kind: 'game-measurement', synthetic: false,
          app, commit, recipeSha256: recipeArtifact.sha256, sourcePatchSha256: null, ...hashes,
          runnerSha256: perf.sha256('TEST ONLY runner'),
          engine: { name: engine, version: 'TEST-ONLY', tier: 'TEST-ONLY', host: 'TEST-ONLY',
            architecture: 'TEST-ONLY', executableSha256: perf.sha256(`TEST ONLY ${engine}`) },
          status: 'complete', exitCode: 0, signal: null, replayVerified: true, snapshotRestored: true,
          work: recipe.work, engineTermination: { status: 'verified', source: 'wait4-child-receipt', exitCode: 0, signal: null },
          cpu: { source: 'process-user-system', scope: 'whole-process', allThreads: true,
            descendants: 'none', counterApi: 'wait4(child).ru_utime+ru_stime', target: 'engine-process',
            userMicroseconds: cpu - 100, systemMicroseconds: 100 },
          logs: [write(records, `${app}.${engine}.log`, 'TEST ONLY no engine')] };
        write(records, `${app}.${engine}.json`, JSON.stringify(record));
      }
    }
  }
  const report = compare.compareRetained(options);
  options.comparison = path.join(root, 'comparison.json');
  fs.writeFileSync(options.comparison, JSON.stringify(report));
  return { root, options, report, request: request(count) };
}
function modifyRecord(f, change) {
  const file = path.join(f.options.candidateRecords, 'test-only-0.d8.json');
  const record = JSON.parse(fs.readFileSync(file)); change(record);
  fs.writeFileSync(file, JSON.stringify(record));
}

test('empty actual input is explicitly not-measured, no proposed board line', () => {
  const r = gate.gateRetained(request());
  assert.equal(r.status, 'not-measured'); assert.equal(r.entries[0].gate.status, 'unknown');
  assert.deepEqual(r.entries[0].performance.engines, []); assert.deepEqual(r.boardLines, []);
  assert.equal(r.entries[0].performance.physicalFps, null);
});
test('pure scheduling decisions validate inputs and never mutate them', () => {
  for (const [activity, last, reason] of [[null, A, 'activity-unknown'], [1, A, 'active-emulators'],
    [0, B, 'unchanged-main'], [0, A, 'main-moved']]) {
    const r = { ...request(), activeEmulatorRuns: activity, lastMeasuredCommit: last }, before = clone(r);
    assert.deepEqual(gate.schedulingDecision(r), { action: reason === 'main-moved' ? 'propose-replay' : 'skip', reason });
    assert.deepEqual(r, before);
  }
});
test('TEST ONLY full retained protocol uses comparator and suite validators, proposes compatible gate', t => {
  const f = fixture(t, 25), before = JSON.stringify(f);
  const r = gate.gateRetained(f.request, f.options);
  assert.equal(r.status, 'passed'); assert.equal(r.entries.length, 25);
  assert.equal(r.entries[0].gate.status, 'passed');
  assert.equal(r.entries[0].performance.engines.length, 2);
  assert.equal(r.entries[0].performance.engines[0].cpuMsPerPresentedFrame.candidate, 5);
  assert.equal(r.entries[0].performance.engines[0].work.presentedFrames, 200);
  assert.equal(r.entries[0].performance.engines[0].identities.candidate.commit, B);
  assert.equal(JSON.stringify(f), before);
});
for (const [cpu, status] of [[1030000, 'passed'], [1030001, 'regression']]) {
  test(`TEST ONLY retained strict threshold ${cpu}, explicit coverage has no count minimum`, t => {
    const f = fixture(t, 1, cpu), r = gate.gateRetained(f.request, f.options);
    assert.equal(r.status, status);
    assert.equal(r.entries[0].gate.status, status === 'regression' ? 'blocked' : 'passed');
    assert.equal(r.boardLines.length, status === 'regression' ? 2 : 0);
    for (const line of r.boardLines) { assert.ok(line.includes(`${A}..${B}`)); assert.match(line, />3%/); }
  });
}
for (const [systemMicroseconds, status] of [[1030000, 'passed'], [1030001, 'regression']]) {
  test(`TEST ONLY system-only CPU boundary ${systemMicroseconds} uses actual presentations`, t => {
    const f = fixture(t);
    for (const [prefix, total] of [['baseline', 1000000], ['candidate', systemMicroseconds]]) {
      for (const engine of perf.ENGINES) {
        const file = path.join(f.options[`${prefix}Records`], `test-only-0.${engine}.json`);
        const r = JSON.parse(fs.readFileSync(file));
        // A valid wait4 receipt may have no user CPU. Neither a positive user
        // counter nor an elapsed replay diagnostic can replace user + system.
        r.cpu.userMicroseconds = 0;
        r.cpu.systemMicroseconds = total;
        r.pureMs = 1;
        r.marks = 9999; // Deliberately differs from 200 actual presentations.
        fs.writeFileSync(file, JSON.stringify(r));
      }
      const suite = perf.loadSuite(f.options[`${prefix}Suite`]);
      const records = perf.readRecords(f.options[`${prefix}Records`], suite);
      const metrics = perf.aggregate(suite, records);
      for (const row of metrics.rows) {
        assert.equal(row.cpuMilliseconds, total / 1000);
        assert.equal(row.presentedFrames, 200);
        assert.equal(row.cpuMsPerPresentedFrame, total / 1000 / 200);
      }
    }
    const { comparison, ...inputs } = f.options;
    fs.writeFileSync(comparison, JSON.stringify(compare.compareRetained(inputs)));
    const result = gate.gateRetained(f.request, f.options);
    assert.equal(result.status, status);
    assert.equal(result.boardLines.length, status === 'regression' ? 2 : 0);
    for (const row of result.entries[0].performance.engines) {
      assert.equal(row.cpuMsPerPresentedFrame.baseline, 5);
      assert.equal(row.cpuMsPerPresentedFrame.candidate, systemMicroseconds / 1000 / 200);
      assert.equal(row.regression, status === 'regression');
    }
  });
}
test('TEST ONLY synthetic full corpus cannot pass or impersonate retained evidence', t => {
  const f = fixture(t, 25), sides = ['baseline', 'candidate'].map(prefix => {
    const suite = perf.loadSuite(f.options[`${prefix}Suite`]);
    const records = perf.readRecords(f.options[`${prefix}Records`], suite);
    for (const r of records) { r.synthetic = true; r.kind = 'synthetic-test'; }
    return { suite, records };
  });
  const r = gate.evaluateMeasurements(...sides, f.request, { synthetic: true });
  assert.equal(r.status, 'incomplete'); assert.ok(r.entries.every(e => e.gate.status !== 'passed'));
  assert.throws(() => gate.evaluateMeasurements(...sides, f.request), /synthetic/);
});
for (const change of [r => { r.currentCommit = 'c'.repeat(40); },
  r => { r.baselineCommit = 'c'.repeat(40); }, r => { r.currentSourcePatchSha256 = 'f'.repeat(64); }]) {
  test('TEST ONLY stale commit/patch cannot pass or post current regressions', t => {
    const f = fixture(t, 1, 1100000); change(f.request);
    const r = gate.gateRetained(f.request, f.options);
    assert.equal(r.status, 'stale'); assert.equal(r.entries[0].gate.status, 'unknown'); assert.deepEqual(r.boardLines, []);
  });
}
test('TEST ONLY missing expected app never passes; wrong app rejects', t => {
  const f = fixture(t, 25); f.request.apps.push('test-only-missing');
  const r = gate.gateRetained(f.request, f.options);
  assert.equal(r.status, 'incomplete'); assert.equal(r.entries.at(-1).state, 'not-measured');
  f.request.apps = ['wrong-app']; assert.throws(() => gate.gateRetained(f.request, f.options), /app identity/);
});
for (const [name, change] of [
  ['synthetic', r => { r.synthetic = true; r.kind = 'synthetic-test'; }],
  ['wrong commit', r => { r.commit = A; }], ['wrong app', r => { r.app = 'wrong'; }],
  ['partial', r => { r.status = 'partial'; }], ['CPU scope', r => { r.cpu.scope = 'wall'; }],
  ['fixed work', r => { r.work.presentedFrames++; }], ['wrong engine', r => { r.engine.name = 'node'; }],
]) test(`TEST ONLY rejects ${name} receipt through existing validators`, t => {
  const f = fixture(t); modifyRecord(f, change);
  assert.throws(() => gate.gateRetained(f.request, f.options));
});
for (const what of ['report', 'malformed-report', 'missing-engine', 'artifact', 'missing-directory', 'preparation', 'log']) {
  test(`TEST ONLY retained ${what} fails closed`, t => {
    const f = fixture(t);
    if (what === 'report') { f.report.rows[0].regression = true; fs.writeFileSync(f.options.comparison, JSON.stringify(f.report)); }
    if (what === 'malformed-report') fs.writeFileSync(f.options.comparison, '{');
    if (what === 'missing-engine') fs.unlinkSync(path.join(f.options.candidateRecords, 'test-only-0.d8.json'));
    if (what === 'artifact') fs.appendFileSync(path.join(f.options.baselineSuite, 'test-only-0/input.txt'), 'TAMPER');
    if (what === 'missing-directory') f.options.baselineSuite = path.join(f.root, 'absent');
    if (what === 'preparation') fs.writeFileSync(path.join(f.options.baselineSuite, 'test-only-0/recipe.json'), JSON.stringify({
      schemaVersion: 1, kind: 'game-preparation', app: 'test-only-0', commit: A, limitations: ['TEST ONLY not measured'] }));
    if (what === 'log') fs.appendFileSync(path.join(f.options.candidateRecords, 'test-only-0.d8.log'), 'TAMPER');
    assert.throws(() => gate.gateRetained(f.request, f.options));
  });
}
for (const change of [r => { delete r.currentSourcePatchSha256; }, r => { r.activeEmulatorRuns = -1; },
  r => { r.apps.push(r.apps[0]); }, r => { r.apps = []; }, r => { r.currentCommit = 'HEAD'; },
  r => { r.lastMeasuredCommit = 'unknown'; }, r => { r.execute = true; },
  r => { r.currentSourcePatchSha256 = ['f'.repeat(64)]; }]) {
  test('malformed/partial request rejects', () => { const r = request(); change(r); assert.throws(() => gate.gateRetained(r)); });
}
test('TEST ONLY actual CLI reads retained inputs and prints proposals, input bytes unchanged', t => {
  const f = fixture(t), file = path.join(f.root, 'request.json');
  fs.writeFileSync(file, JSON.stringify(f.request));
  const args = Object.entries(f.options).map(([k, v]) => `--${k.replace(/[A-Z]/g, c => '-' + c.toLowerCase())}=${v}`);
  const script = path.resolve(__dirname, '../tools/perf-gate.cjs');
  const snapshot = dir => fs.readdirSync(dir, { withFileTypes: true }).sort((a,b) => a.name.localeCompare(b.name)).flatMap(e =>
    e.isDirectory() ? snapshot(path.join(dir, e.name)) : [[path.join(dir, e.name), perf.sha256(fs.readFileSync(path.join(dir, e.name)))]]);
  const before = snapshot(f.root);
  const child = spawnSync(process.execPath, [script, `--request=${file}`, ...args], { encoding: 'utf8', timeout: 10000 });
  assert.equal(child.status, 0, child.stderr); assert.equal(JSON.parse(child.stdout).proposalOnly, true);
  assert.deepEqual(snapshot(f.root), before);
  const empty = spawnSync(process.execPath, [script, `--request=${file}`], { encoding: 'utf8', timeout: 10000 });
  assert.equal(empty.status, 3); assert.equal(JSON.parse(empty.stdout).status, 'not-measured');
  for (const extra of ['--runner=forbidden', '--schedule=true', '--write=true', '--comparison=only', '--comparison=']) {
    const bad = spawnSync(process.execPath, [script, `--request=${file}`, extra], { encoding: 'utf8', timeout: 10000 });
    assert.equal(bad.status, 1); assert.equal(bad.stdout, '');
  }
  assert.throws(() => gate.parseArgs([`--request=${file}`, `--request=${file}`]), /duplicate/);
});

test('TEST ONLY existing empty retained directories revalidate as not-measured', t => {
  const f = fixture(t);
  for (const key of ['baselineSuite', 'candidateSuite', 'baselineRecords', 'candidateRecords']) {
    fs.rmSync(f.options[key], { recursive: true }); fs.mkdirSync(f.options[key]);
  }
  const { comparison, ...inputs } = f.options;
  fs.writeFileSync(comparison, JSON.stringify(compare.compareRetained(inputs)));
  assert.equal(gate.gateRetained(f.request, f.options).status, 'not-measured');
});

test('TEST ONLY synthetic regression is explicitly labeled and never passes', t => {
  const f = fixture(t, 1, 1100000);
  const sides = ['baseline', 'candidate'].map(prefix => {
    const suite = perf.loadSuite(f.options[`${prefix}Suite`]);
    const records = perf.readRecords(f.options[`${prefix}Records`], suite);
    for (const r of records) { r.synthetic = true; r.kind = 'synthetic-test'; }
    return { suite, records };
  });
  const r = gate.evaluateMeasurements(...sides, f.request, { synthetic: true });
  assert.equal(r.status, 'regression'); assert.equal(r.entries[0].gate.status, 'blocked');
  assert.ok(r.boardLines.every(line => line.startsWith('SYNTHETIC TEST ONLY')));
});
