'use strict';

// ALL fixtures, counters, bytes, commits and protocol-shaped capture assertions
// below are TEST ONLY. No game, WASM, WARP, compiler or engine is executed.
// Disk fixtures exercise the real retained-file parser, not real performance.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const perf = require('../tools/perf-suite.js');
const compare = require('../tools/perf-compare.cjs');
const hash = perf.sha256;
const clone = x => structuredClone(x);
const options = { baselineCommit: 'a'.repeat(40), candidateCommit: 'b'.repeat(40), synthetic: true };
function side(commit, count = 1, total = 1000000) {
  const suite = Array.from({ length: count }, (_, n) => {
    const artifact = name => ({ path: name, sha256: hash(`TEST ONLY ${name}`) });
    const recipe = { schemaVersion: 1, kind: 'game-measurement', app: `test-only-${n}`, commit,
      sourcePatch: null, batch: { requested: 1700, slide: 200, actual: 1712 },
      input: artifact('input.txt'), snapshot: artifact('state.wasnap'), replay: artifact('window.warp'),
      wasm: artifact(`test-only-${commit}.wasm`), evidence: artifact(`test-only-${commit}.json`),
      work: { startBatch: 1712, endBatch: 2712, replayCalls: 1000, guestMilliseconds: 10000,
        presentedFrames: 200, guestClock: 'virtual', presentSource: 'presentation-events' } };
    return { recipe, recipeSha256: hash(JSON.stringify(recipe)) };
  });
  const records = suite.flatMap(loaded => perf.ENGINES.map(name => {
    const r = loaded.recipe;
    return { schemaVersion: 1, kind: 'synthetic-test', synthetic: true, app: r.app, commit,
      recipeSha256: loaded.recipeSha256, sourcePatchSha256: null,
      ...Object.fromEntries(['input', 'snapshot', 'replay', 'wasm'].map(k => [`${k}Sha256`, r[k].sha256])),
      runnerSha256: hash(`TEST ONLY runner ${commit}`),
      engine: { name, version: 'TEST-ONLY-v1', tier: 'TEST-ONLY-tier', host: 'TEST-ONLY-host',
        architecture: 'TEST-ONLY-arch', executableSha256: hash(`TEST ONLY engine ${name}`) },
      status: 'complete', exitCode: 0, signal: null, replayVerified: true, snapshotRestored: true,
      work: clone(r.work), engineTermination: { status: 'verified', source: 'wait4-child-receipt', exitCode: 0, signal: null },
      cpu: { source: 'process-user-system', scope: 'whole-process', allThreads: true,
        descendants: 'none', counterApi: 'wait4(child).ru_utime+ru_stime', target: 'engine-process',
        userMicroseconds: total - 100, systemMicroseconds: 100 } };
  }));
  return { suite, records };
}
function pair(count = 1, total = 1000000) {
  return [side(options.baselineCommit, count), side(options.candidateCommit, count, total)];
}
function run(b, c) { return compare.compareMeasurements(b, c, options); }
function syncRecipe(s, app = 0) {
  const loaded = s.suite[app], r = loaded.recipe;
  loaded.recipeSha256 = hash(JSON.stringify(r));
  for (const record of s.records.filter(x => x.app === r.app)) {
    record.recipeSha256 = loaded.recipeSha256;
    record.work = clone(r.work);
    record.sourcePatchSha256 = r.sourcePatch?.sha256 ?? null;
    for (const key of ['input', 'snapshot', 'replay', 'wasm']) record[`${key}Sha256`] = r[key].sha256;
  }
}

test('TEST ONLY USER verdict ignores SYS delta and exposes USER regression despite SYS drop', () => {
  const [b, c] = pair();
  for (const s of [b, c]) {
    s.suite[0].recipe.work.presentedFrames = 7; syncRecipe(s);
    for (const r of s.records) { r.cpu.userMicroseconds = 1000000; r.cpu.systemMicroseconds = 0; r.pureMs = 0.001; }
  }
  for (const r of c.records) r.cpu.systemMicroseconds = 40000;
  const user = () => compare.compareMeasurements(b, c, {...options, cpuMetric:'user'});
  assert.equal(user().cpuMetric, 'user');
  assert.equal(user().rows.length, 2);
  for (const row of user().rows) {
    assert.equal(row.regression, false);
    assert.equal(row.cpuMetric, 'user');
    assert.equal(row.cpuMsPerPresentedFrame.candidate, 1000/7);
    assert.deepEqual(row.systemCpuMilliseconds, {baseline:0,candidate:40});
    assert.deepEqual(row.userCpuMilliseconds, {baseline:1000,candidate:1000});
  }
  assert(run(b,c).rows.every(r=>r.regression));
  assert.deepEqual(run(b,c),compare.compareMeasurements(b,c,{...options,cpuMetric:'user+system'}));
  for (const r of b.records) r.cpu.systemMicroseconds=100000;
  for (const r of c.records) { r.cpu.userMicroseconds=1040000; r.cpu.systemMicroseconds=0; }
  assert(user().rows.every(r=>r.regression));
  assert(run(b,c).rows.every(r=>!r.regression));
  for (const r of c.records) r.cpu.userMicroseconds=1030000;
  assert(user().rows.every(r=>!r.regression));
  c.records[0].cpu.userMicroseconds++;
  assert(user().rows[0].regression);
});

test('TEST ONLY explicit median-side contract survives gate API and rejects mismatched selection', () => {
  const [b,c]=pair(); b.cpuMetric=c.cpuMetric='user';
  const gate=require('../tools/perf-gate.cjs');
  const report=gate.evaluateMeasurements(b,c,{apps:[b.suite[0].recipe.app],baselineCommit:options.baselineCommit,
    currentCommit:options.candidateCommit,currentSourcePatchSha256:null,activeEmulatorRuns:null,lastMeasuredCommit:null},{synthetic:true});
  assert(report.entries[0].performance.engines.every(r=>r.cpuMetric==='user'));
  assert.throws(()=>compare.compareMeasurements(b,c,{...options,cpuMetric:'user+system'}),/median CPU metric mismatch/);
  c.cpuMetric='user+system'; assert.throws(()=>run(b,c),/side CPU metric mismatch/);
  delete c.cpuMetric; assert.throws(()=>run(b,c),/side CPU metric mismatch/);
});

for (const value of [0,-1,NaN,Infinity,1.5,'100',null,undefined]) {
  test(`TEST ONLY USER rejects invalid selected counter ${String(value)} with positive SYS`,()=>{
    const [b,c]=pair(); c.records[0].cpu.userMicroseconds=value; c.records[0].cpu.systemMicroseconds=1000000;
    assert.throws(()=>compare.compareMeasurements(b,c,{...options,cpuMetric:'user'}),/CPU/);
    if(value===0) assert.equal(run(b,c).cpuMetric,'user+system');
  });
}

test('TEST ONLY metric options validate even without measurements',()=>{
  const empty={suite:[],records:[]};
  for(const cpuMetric of ['',null,'USER','system','pureMs']) {
    assert.throws(()=>compare.compareMeasurements(empty,empty,{...options,cpuMetric}),/cpuMetric/);
    assert.throws(()=>perf.parseArgs(['run','--cpu-metric='+cpuMetric]),/cpuMetric/);
  }
  assert.equal(perf.parseArgs(['run','--cpu-metric=user']).options.cpuMetric,'user');
  assert.throws(()=>perf.parseArgs(['run','--cpu-metric=user','--cpu-metric=user']),/duplicate/);
  assert.throws(()=>compare.parseArgs(['--cpu-metric=user','--cpu-metric=user']),/duplicate/);
  assert.throws(()=>compare.parseArgs(['--cpu-metric=USER']),/cpuMetric/);
});

test('TEST ONLY: CPU ratios, deltas and explicit compared identities', () => {
  const [b, c] = pair(2, 900000);
  c.suite[0].recipe.sourcePatch = { path: 'test-only.patch', sha256: hash('TEST ONLY patch') };
  syncRecipe(c);
  const report = run(b, c), row = report.rows[0];
  assert.equal(report.kind, 'synthetic-test-only');
  assert.equal(report.status, 'incomplete');
  assert.equal(report.targetMet, false);
  assert.equal(report.games, 2);
  assert.equal(report.rows.length, 4);
  assert.equal(report.commitRange.range, `${options.baselineCommit}..${options.candidateCommit}`);
  assert.equal(row.cpuMsPerPresentedFrame.baseline, 5);
  assert.equal(row.cpuMsPerPresentedFrame.candidate, 4.5);
  assert.equal(row.cpuMsPerPresentedFrame.delta, -0.5);
  assert.ok(Math.abs(row.cpuMsPerPresentedFrame.deltaPercent + 10) < 1e-10);
  assert.equal(row.cpuMsPerGuestSecond.baseline, 100);
  assert.equal(row.cpuMsPerGuestSecond.candidate, 90);
  assert.equal(row.regression, false);
  assert.notEqual(row.identities.baseline.wasmSha256, row.identities.candidate.wasmSha256);
  assert.notEqual(row.identities.baseline.runnerSha256, row.identities.candidate.runnerSha256);
  assert.equal(row.identities.candidate.sourcePatchSha256, hash('TEST ONLY patch'));
  assert.equal(row.originalCapture.snapshotSha256, b.suite[0].recipe.snapshot.sha256);
});

for (const [cpu, regression] of [[999999, false], [1000000, false], [1029999, false], [1030000, false], [1030001, true]]) {
  test(`TEST ONLY: strict >3% boundary at ${cpu}us`, () => {
    const report = run(...pair(1, cpu));
    assert.equal(report.rows[0].regression, regression);
    assert.equal(report.status, regression ? 'regression' : 'incomplete');
    assert.equal(compare.exitCode(report), regression ? 2 : 3);
  });
}

test('TEST ONLY: no measurements and one absent side cannot pass', () => {
  const empty = { suite: [], records: [] }, [b, c] = pair();
  assert.equal(run(empty, empty).status, 'no-measurements');
  assert.equal(run(b, empty).status, 'incomplete');
  assert.equal(run(empty, c).comparisonStatus, 'not-measured');
  assert.throws(() => run({ suite: [], records: b.records }, c), /without games/);
  assert.equal(run(...pair(25)).status, 'incomplete');
});

test('TEST ONLY: full protocol-shaped corpus can pass, synthetic cannot impersonate it', t => {
  assert.throws(() => compare.compareMeasurements(...pair(25), { ...options, synthetic: false }), /synthetic/);
  // Temporary TEST ONLY schema fixtures pass through the maintained retained-file
  // loaders, including capture evidence and receipt logs. No measurements occur.
  const { opts } = disk(t, 25);
  const [b, c] = ['baseline', 'candidate'].map(prefix => {
    const suite = perf.loadSuite(opts[`${prefix}Suite`]);
    return { suite, records: perf.readRecords(opts[`${prefix}Records`], suite) };
  });
  const requiredApps = b.suite.map(x => x.recipe.app);
  assert.equal(compare.compareMeasurements(b, c, { ...options, synthetic: false }).status, 'incomplete');
  const r = compare.compareMeasurements(b, c, { ...options, synthetic: false, requiredApps });
  assert.equal(r.status, 'pass');
  assert.equal(compare.exitCode(r), 0);
  assert.equal(r.targetMet, true);
  assert.equal(r.rows.length, 50);
  const small = [b, c].map(s => ({ suite: s.suite.slice(0, 1), records: s.records.slice(0, 2) }));
  assert.equal(compare.compareMeasurements(...small, { ...options, synthetic: false, requiredApps }).status, 'incomplete');
  assert.equal(compare.compareMeasurements(...small, { ...options, synthetic: false,
    requiredApps: [requiredApps[0]] }).status, 'pass');
});

for (const key of ['presentedFrames', 'guestMilliseconds', 'replayCalls', 'endBatch']) {
  test(`TEST ONLY: independently valid recipes still reject changed work ${key}`, () => {
    const [b, c] = pair(); c.suite[0].recipe.work[key]++; syncRecipe(c);
    assert.throws(() => run(b, c), /fixed work\/denominator drift/);
  });
}
for (const key of ['input', 'snapshot', 'replay']) {
  test(`TEST ONLY: independently valid original ${key} drift is rejected`, () => {
    const [b, c] = pair(); c.suite[0].recipe[key].sha256 = hash('TEST ONLY drift'); syncRecipe(c);
    assert.throws(() => run(b, c), /identity drift/);
  });
}
for (const key of ['host', 'architecture', 'version', 'tier', 'executableSha256']) {
  test(`TEST ONLY: cross-revision ${key} drift rejected`, () => {
    const [b, c] = pair();
    for (const r of c.records) r.engine[key] = key === 'executableSha256' ? hash('TEST ONLY drift') : 'TEST ONLY drift';
    assert.throws(() => run(b, c), /scope drift/);
  });
}
for (const [name, mutate] of [
  ['missing engine', c => c.records.pop()],
  ['duplicate receipt', c => { c.records[1] = clone(c.records[0]); }],
  ['duplicate game', c => { c.suite.push(clone(c.suite[0])); }],
  ['different game set', c => { c.suite.pop(); c.records = c.records.slice(0, 2); }],
  ['preparation', c => { c.suite[0].preparation = true; }],
  ['commit drift', c => { c.suite[0].recipe.commit = 'c'.repeat(40); }],
  ['receipt work drift', c => { c.records[0].work.presentedFrames++; }],
  ['CPU scope', c => { c.records[0].cpu.scope = 'replay-only'; }],
  ['unknown termination', c => { c.records[0].engineTermination.status = 'unknown'; }],
  ['mixed environment', c => { c.records[0].engine.host = 'TEST ONLY other'; }],
  ['mixed engine tier across games', c => { c.records[2].engine.tier = 'TEST ONLY other'; }],
]) test(`TEST ONLY: rejects ${name}`, () => {
  const [b, c] = pair(2); mutate(c); assert.throws(() => run(b, c));
});

test('TEST ONLY: JSON property order does not change identities', () => {
  const [b, c] = pair();
  for (const r of c.records) r.engine = Object.fromEntries(Object.entries(r.engine).reverse());
  c.suite[0].recipe.batch = Object.fromEntries(Object.entries(c.suite[0].recipe.batch).reverse());
  assert.equal(run(b, c).comparisonStatus, 'no-regression');
});

test('TEST ONLY: full commit SHAs required and large CPU counters retain exact threshold', () => {
  const [b, c] = pair();
  for (const baselineCommit of [undefined, 'HEAD', 'a'.repeat(39)]) {
    assert.throws(() => compare.compareMeasurements(b, c, { ...options, baselineCommit }), /full commit/);
  }
  for (const r of b.records) r.cpu.userMicroseconds = 8000000000000000 - 100;
  for (const r of c.records) r.cpu.userMicroseconds = 8240000000000000 - 100;
  assert.equal(run(b, c).rows[0].regression, false);
  c.records[0].cpu.userMicroseconds++;
  assert.equal(run(b, c).rows[0].regression, true);
});

function disk(t, count = 1) {
  const root = fs.mkdtempSync('/tmp/perf-compare-test-only-');
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const opts = { baselineCommit: options.baselineCommit, candidateCommit: options.candidateCommit };
  for (const prefix of ['baseline', 'candidate']) {
    const s = side(opts[`${prefix}Commit`], count);
    const suiteDir = path.join(root, `${prefix}-suite`), recordsDir = path.join(root, `${prefix}-records`);
    fs.mkdirSync(suiteDir); fs.mkdirSync(recordsDir);
    opts[`${prefix}Suite`] = suiteDir; opts[`${prefix}Records`] = recordsDir;
    for (const [index, loaded] of s.suite.entries()) {
      const r = loaded.recipe, appDir = path.join(suiteDir, r.app);
      fs.mkdirSync(appDir);
      function artifact(dir, name, bytes) {
        fs.writeFileSync(path.join(dir, name), bytes);
        return { path: name, sha256: hash(bytes) };
      }
      for (const key of ['input', 'snapshot', 'replay', 'wasm']) {
        r[key] = artifact(appDir, r[key].path, `TEST ONLY ${key === 'wasm' ? prefix : ''} ${key}`);
      }
      const log = artifact(appDir, 'capture.log', 'TEST ONLY capture log');
      // Schema-shaped assertions solely to exercise the retained-byte validator.
      const capture = { schemaVersion: 1, kind: 'game-capture', synthetic: false, route: 'gameplay',
        verification: 'reviewed', snapshotRestored: true, replayVerified: true, hermetic: true,
        captureCommand: 'TEST ONLY - no game executed', reviewedBy: 'TEST ONLY schema fixture',
        app: r.app, commit: r.commit, sourcePatchSha256: null, work: r.work, logs: [log],
        ...Object.fromEntries(['input', 'snapshot', 'replay', 'wasm'].map(k => [`${k}Sha256`, r[k].sha256])) };
      r.evidence = artifact(appDir, 'capture.json', JSON.stringify(capture));
      fs.writeFileSync(path.join(appDir, 'recipe.json'), JSON.stringify(r));
      syncRecipe(s, index);
      for (const receipt of s.records.filter(x => x.app === r.app)) {
        receipt.kind = 'game-measurement'; receipt.synthetic = false;
        receipt.logs = [artifact(recordsDir, `${receipt.engine.name}.log`, 'TEST ONLY engine log')];
        fs.writeFileSync(path.join(recordsDir, `${r.app}.${receipt.engine.name}.json`), JSON.stringify(receipt));
      }
    }
  }
  return { root, opts };
}
test('TEST ONLY: retained API and actual Node CLI read both independently validated sides', t => {
  const { opts } = disk(t);
  assert.equal(compare.compareRetained(opts).status, 'incomplete');
  const args = Object.entries(opts).map(([k, v]) => `--${k.replace(/[A-Z]/g, m => '-' + m.toLowerCase())}=${v}`);
  const child = spawnSync(process.execPath, [path.resolve(__dirname, '../tools/perf-compare.cjs'), ...args], { encoding: 'utf8' });
  assert.equal(child.status, 3, child.stderr);
  assert.equal(JSON.parse(child.stdout).rows.length, 2);
  const declared = spawnSync(process.execPath, [path.resolve(__dirname, '../tools/perf-compare.cjs'),
    ...args, '--required-apps=test-only-0'], { encoding: 'utf8' });
  assert.equal(declared.status, 0, declared.stderr);
  assert.deepEqual(JSON.parse(declared.stdout).requiredApps, ['test-only-0']);
  const selected = spawnSync(process.execPath, [path.resolve(__dirname, '../tools/perf-compare.cjs'),
    ...args, '--required-apps=test-only-0', '--cpu-metric=user'], { encoding:'utf8' });
  assert.equal(selected.status,0,selected.stderr);
  assert.equal(JSON.parse(selected.stdout).cpuMetric,'user');
  assert.equal(JSON.parse(selected.stdout).rows[0].cpuMsPerPresentedFrame.baseline,999.9/200);
  const suiteCli=spawnSync(process.execPath,[path.resolve(__dirname,'../tools/perf-suite.js'),'run',
    '--suite='+opts.baselineSuite,'--records='+opts.baselineRecords,'--cpu-metric=user'],{encoding:'utf8'});
  assert.equal(suiteCli.status,0,suiteCli.stderr);
  assert.equal(JSON.parse(suiteCli.stdout).rows[0].cpuMilliseconds,999.9);
  assert.throws(() => compare.parseArgs([...args, '--required-apps=x,x']), /required app identities/);
  assert.throws(() => compare.compareRetained({ ...opts, synthetic: true }), /cannot enable/);
  assert.throws(() => compare.parseArgs([...args, '--runner=forbidden']), /invalid option/);
  assert.throws(() => compare.parseArgs([...args, args[0]]), /duplicate/);
  assert.throws(() => compare.parseArgs(args.slice(1)), /all six/);
  const invalid = spawnSync(process.execPath, [path.resolve(__dirname, '../tools/perf-compare.cjs'), '--runner=forbidden'], { encoding: 'utf8' });
  assert.equal(invalid.status, 1);
  assert.match(invalid.stderr, /invalid option/);
  assert.equal(invalid.stdout, '');
});
test('TEST ONLY: baseline artifacts are independently hash-validated too', t => {
  const { opts } = disk(t);
  fs.appendFileSync(path.join(opts.baselineSuite, 'test-only-0', 'input.txt'), 'TAMPER');
  assert.throws(() => compare.compareRetained(opts), /SHA-256 mismatch/);
});
for (const what of ['input', 'snapshot', 'replay', 'wasm', 'capture', 'missing-capture', 'engine-log', 'synthetic', 'preparation', 'extra-receipt', 'missing-receipt']) {
  test(`TEST ONLY: retained files reject ${what} tampering`, t => {
    const { opts } = disk(t);
    const app = path.join(opts.candidateSuite, 'test-only-0');
    const r = JSON.parse(fs.readFileSync(path.join(app, 'recipe.json')));
    if (['input', 'snapshot', 'replay', 'wasm'].includes(what)) fs.appendFileSync(path.join(app, r[what].path), 'TAMPER');
    else if (what === 'capture') fs.appendFileSync(path.join(app, 'capture.json'), 'TAMPER');
    else if (what === 'missing-capture') fs.unlinkSync(path.join(app, 'capture.json'));
    else if (what === 'engine-log') fs.appendFileSync(path.join(opts.candidateRecords, 'd8.log'), 'TAMPER');
    else if (what === 'preparation') {
      fs.writeFileSync(path.join(app, 'recipe.json'), JSON.stringify({ schemaVersion: 1, kind: 'game-preparation',
        app: r.app, commit: r.commit, limitations: ['TEST ONLY no measurements'] }));
    } else {
      const file = path.join(opts.candidateRecords, 'test-only-0.d8.json');
      if (what === 'missing-receipt') fs.unlinkSync(file);
      if (what === 'extra-receipt') fs.copyFileSync(file, path.join(opts.candidateRecords, 'extra.json'));
      if (what === 'synthetic') {
        const receipt = JSON.parse(fs.readFileSync(file)); receipt.kind = 'synthetic-test'; receipt.synthetic = true;
        fs.writeFileSync(file, JSON.stringify(receipt));
      }
    }
    assert.throws(() => compare.compareRetained(opts));
  });
}
test('TEST ONLY: empty retained directories return no-measurements; missing directories fail', t => {
  const { opts } = disk(t);
  for (const k of ['baselineSuite', 'candidateSuite', 'baselineRecords', 'candidateRecords']) {
    fs.rmSync(opts[k], { recursive: true }); fs.mkdirSync(opts[k]);
  }
  assert.equal(compare.compareRetained(opts).status, 'no-measurements');
  fs.rmdirSync(opts.baselineSuite);
  assert.throws(() => compare.compareRetained(opts), /ENOENT/);
});
