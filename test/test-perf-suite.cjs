'use strict';

// Every byte/identity/counter in this file is SYNTHETIC TEST DATA. These tests
// execute only Node builtins and perf-suite's validation/aggregation functions.
// They never load a module, launch an adapter/engine, or measure a game. The
// protocol-shaped on-disk capture tests are not retained gameplay evidence.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const perf = require('../tools/perf-suite.js');
const clone = value => JSON.parse(JSON.stringify(value));
const hash = value => perf.sha256(value);

test('coverage requires exact declared app identities, never a count minimum', () => {
  const measured = Array.from({ length: 25 }, (_, i) => `test-only-${i}`);
  assert.equal(perf.coverage(measured).targetMet, false);
  assert.equal(perf.coverage(measured).targetGames, null);
  assert.deepEqual(perf.coverage(measured, ['required-game']).missingApps, ['required-game']);
  assert.equal(perf.coverage(measured, ['required-game']).targetMet, false);
  assert.equal(perf.coverage(['required-game'], ['required-game']).targetMet, true);
  assert.equal(perf.coverage(['required-game'], ['required-game'], true).targetMet, false);
  for (const invalid of [[], ['x', 'x'], [''], 'x', [null]])
    assert.throws(() => perf.coverage(measured, invalid), /required app identities/);
  assert.deepEqual(perf.parseArgs(['run', '--required-apps=a,b']).options.requiredApps, ['a', 'b']);
  assert.throws(() => perf.parseArgs(['run', '--required-apps=a', '--required-apps=b']), /duplicate/);
});

function recipe(app = 'synthetic-game') {
  const artifact = name => ({ path: name, sha256: hash(`SYNTHETIC ${name}`) });
  return {
    schemaVersion: 1, kind: 'game-measurement', app, commit: 'a'.repeat(40), sourcePatch: null,
    batch: { requested: 1700, slide: 200, actual: 1712 },
    input: artifact('inputs.txt'), snapshot: artifact('state.wasnap'), wasm: artifact('module.wasm'),
    replay: artifact('window.warp'), evidence: artifact('capture.json'),
    work: { startBatch: 1712, endBatch: 2712, replayCalls: 1000, guestMilliseconds: 10000,
      presentedFrames: 200, guestClock: 'virtual', presentSource: 'presentation-events' },
  };
}
function loaded(app) {
  const r = recipe(app);
  return { recipe: r, recipeSha256: hash(JSON.stringify(r)) };
}
function record(item, engine, user = 900000, system = 100000) {
  const r = item.recipe;
  return {
    schemaVersion: 1, kind: 'synthetic-test', synthetic: true,
    app: r.app, commit: r.commit, recipeSha256: item.recipeSha256,
    wasmSha256: r.wasm.sha256, replaySha256: r.replay.sha256,
    snapshotSha256: r.snapshot.sha256, inputSha256: r.input.sha256, sourcePatchSha256: null,
    engine: { name: engine, version: 'SYNTHETIC-v1', tier: 'SYNTHETIC-tier', architecture: 'SYNTHETIC-arch',
      host: 'SYNTHETIC-host', executableSha256: hash(engine) },
    runnerSha256: hash('SYNTHETIC adapter'), status: 'complete', exitCode: 0, signal: null,
    replayVerified: true, snapshotRestored: true, work: clone(r.work),
    engineTermination: { status: 'verified', source: 'wait4-child-receipt', exitCode: 0, signal: null },
    cpu: { source: 'process-user-system', scope: 'whole-process', allThreads: true,
      descendants: 'none', counterApi: 'wait4(child).ru_utime+ru_stime', target: 'engine-process',
      userMicroseconds: user, systemMicroseconds: system },
  };
}
const synthetic = { synthetic: true };

test('recipe schema describes every required reproducibility field', () => {
  assert.equal(perf.RECIPE_SCHEMA.additionalProperties, false);
  assert.deepEqual(perf.validateRecipe(recipe()), recipe());
  for (const key of perf.RECIPE_SCHEMA.required) {
    const r = recipe(); delete r[key];
    assert.throws(() => perf.validateRecipe(r), /missing/);
  }
});

for (const [name, change] of [
  ['unknown field', r => { r.fps = 60; }],
  ['invalid commit', r => { r.commit = 'HEAD'; }],
  ['invalid hash', r => { r.replay.sha256 = 'unknown'; }],
  ['negative requested batch', r => { r.batch.requested = -1; }],
  ['unbounded slide', r => { r.batch.slide = Infinity; }],
  ['outside slide', r => { r.batch.actual = 1901; }],
  ['before requested', r => { r.batch.actual = 1699; }],
  ['wrong snapshot extension', r => { r.snapshot.path = 'state.json'; }],
  ['work before actual snapshot', r => { r.work.startBatch = 1700; }],
  ['no work', r => { r.work.endBatch = r.batch.actual; }],
  ['wall-clock length', r => { r.work.guestMilliseconds = undefined; r.work.wallSeconds = 10; }],
  ['short window', r => { r.work.guestMilliseconds = 1; }],
  ['long window', r => { r.work.guestMilliseconds = 13000; }],
  ['no presents', r => { r.work.presentedFrames = 0; }],
  ['headless batch presents', r => { r.work.presentSource = 'headless-batches'; }],
  ['wall guest clock', r => { r.work.guestClock = 'wall'; }],
]) test(`recipe rejects ${name}`, () => {
  const r = recipe(); change(r); assert.throws(() => perf.validateRecipe(r));
});

test('synthetic aggregation sums CPU and denominators, never averages ratios', () => {
  const a = loaded('synthetic-a'), b = loaded('synthetic-b');
  b.recipe.work.presentedFrames = 100;
  b.recipe.work.guestMilliseconds = 8000;
  const records = [record(a, 'd8'), record(a, 'spidermonkey', 1800000, 200000),
    record(b, 'd8', 2700000, 300000), record(b, 'spidermonkey', 3600000, 400000)];
  const report = perf.aggregate([a, b], records, synthetic);
  assert.equal(report.kind, 'synthetic-test-only');
  assert.equal(report.targetMet, false);
  assert.equal(report.rows[0].cpuMsPerGuestSecond, 100);
  assert.equal(report.rows[0].cpuMsPerPresentedFrame, 5);
  assert.equal(report.rows[0].cpuScope, 'whole-process');
  assert.equal(report.totals[0].cpuScope, 'whole-process');
  assert.equal(report.totals[0].cpuMilliseconds, 4000);
  assert.equal(report.totals[0].cpuMsPerGuestSecond, 4000 / 18);
  assert.equal(report.totals[0].cpuMsPerPresentedFrame, 4000 / 300);
});

test('normal game aggregation always refuses synthetic records', () => {
  const a = loaded();
  assert.throws(() => perf.aggregate([a], perf.ENGINES.map(engine => record(a, engine))), /synthetic/);
});

test('USER aggregation retains separate counters and pooled fixed denominators for both engines',()=>{
  const a=loaded('synthetic-a'), b=loaded('synthetic-b');
  b.recipe.work.presentedFrames=7;
  const records=[a,b].flatMap(l=>perf.ENGINES.map(e=>record(l,e,1000000,400000)));
  const report=perf.aggregate([a,b],records,{...synthetic,cpuMetric:'user'});
  assert.equal(report.cpuMetric,'user');assert.equal(report.rows.length,4);
  for(const row of report.rows) {
    assert.equal(row.cpuMilliseconds,1000);assert.equal(row.userCpuMilliseconds,1000);assert.equal(row.systemCpuMilliseconds,400);
    assert.equal(row.cpuMsPerPresentedFrame,1000/row.presentedFrames);
  }
  for(const total of report.totals) {
    assert.equal(total.cpuMetric,'user');assert.equal(total.cpuMilliseconds,2000);
    assert.equal(total.userCpuMilliseconds,2000);assert.equal(total.systemCpuMilliseconds,800);
    assert.equal(total.cpuMsPerPresentedFrame,2000/(a.recipe.work.presentedFrames+7));
  }
});

for (const [name, change] of [
  ['commit drift', r => { r.commit = 'b'.repeat(40); }],
  ['recipe drift', r => { r.recipeSha256 = hash('drift'); }],
  ['module drift', r => { r.wasmSha256 = hash('drift'); }],
  ['replay drift', r => { r.replaySha256 = hash('drift'); }],
  ['snapshot drift', r => { r.snapshotSha256 = hash('drift'); }],
  ['input drift', r => { r.inputSha256 = hash('drift'); }],
  ['patch drift', r => { r.sourcePatchSha256 = hash('drift'); }],
  ['engine drift', r => { r.engine.name = 'node'; }],
  ['missing engine version', r => { delete r.engine.version; }],
  ['unknown engine tier', r => { r.engine.tier = 'unknown'; }],
  ['missing executable hash', r => { delete r.engine.executableSha256; }],
  ['missing runner hash', r => { delete r.runnerSha256; }],
  ['partial replay', r => { r.status = 'timeout'; }],
  ['nonzero exit', r => { r.exitCode = 1; }],
  ['signalled engine', r => { r.signal = 'SIGKILL'; }],
  ['unverified replay', r => { r.replayVerified = false; }],
  ['unverified restore', r => { r.snapshotRestored = false; }],
  ['changed work', r => { r.work.replayCalls--; }],
  ['changed guest time', r => { r.work.guestMilliseconds--; }],
  ['changed presents', r => { r.work.presentedFrames--; }],
  ['wall time as CPU', r => { r.cpu = { wallMilliseconds: 1000 }; }],
  ['FPS as CPU', r => { r.cpu = { fps: 200 }; }],
  ['wrong CPU scope', r => { r.cpu.scope = 'replay-only'; }],
  ['unknown nested engine exit', r => { r.engineTermination = { status: 'unknown' }; }],
  ['outer exit substituted for engine exit', r => { r.engineTermination.source = 'outer-cli'; }],
  ['failed nested engine exit', r => { r.engineTermination.exitCode = 1; }],
  ['signalled nested engine', r => { r.engineTermination.signal = 'SIGKILL'; }],
  ['missing CPU API', r => { delete r.cpu.counterApi; }],
  ['wall API masquerading as CPU', r => { r.cpu.counterApi = 'performance.now'; }],
  ['adapter CPU masquerading as engine', r => { r.cpu.target = 'adapter-process'; }],
  ['only main-thread CPU', r => { r.cpu.allThreads = false; }],
  ['unmeasured children', r => { r.cpu.descendants = 'unmeasured'; }],
  ['negative CPU', r => { r.cpu.userMicroseconds = -1; }],
  ['nonfinite CPU', r => { r.cpu.userMicroseconds = NaN; }],
  ['fractional CPU', r => { r.cpu.userMicroseconds = 0.1; }],
  ['zero CPU', r => { r.cpu.userMicroseconds = r.cpu.systemMicroseconds = 0; }],
]) test(`receipt rejects ${name}`, () => {
  const a = loaded(), r = record(a, 'd8'); change(r);
  assert.throws(() => perf.validateRecord(r, a, 'd8', synthetic));
});

test('pairing rejects missing, duplicate, extra, and mixed environment receipts', () => {
  const a = loaded('synthetic-a'), b = loaded('synthetic-b');
  const records = [record(a, 'd8'), record(a, 'spidermonkey')];
  assert.throws(() => perf.aggregate([], [], synthetic), /empty/);
  assert.throws(() => perf.aggregate([a], records.slice(1), synthetic), /exactly one/);
  assert.throws(() => perf.aggregate([a], [records[0], records[0]], synthetic), /duplicate/);
  assert.throws(() => perf.aggregate([a], [...records, records[0]], synthetic), /exactly one/);
  const bRecords = [record(b, 'd8'), record(b, 'spidermonkey')];
  bRecords[0].engine.tier = 'SYNTHETIC-other-tier';
  assert.throws(() => perf.aggregate([a, b], [...records, ...bRecords], synthetic), /mixed/);
  records[1].engine.host = 'SYNTHETIC-other-host';
  assert.throws(() => perf.aggregate([a], records, synthetic), /mixed host/);
});

function diskFixture(t) {
  // Disk-backed task-owned temp, even if the caller's TMPDIR points to shm.
  const configured = process.env.TMPDIR && fs.existsSync(process.env.TMPDIR)
    ? fs.realpathSync(process.env.TMPDIR) : '';
  const memoryFilesystems = new Set([0x01021994, 0x858458f6]); // tmpfs / ramfs
  const tempRoot = configured && !memoryFilesystems.has(fs.statfsSync(configured).type)
    ? configured : '/tmp';
  const root = fs.mkdtempSync(path.join(tempRoot, 'perf-suite-synthetic-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const app = 'synthetic-game', directory = path.join(root, app);
  fs.mkdirSync(directory);
  const r = recipe(app);
  for (const key of ['input', 'snapshot', 'wasm', 'replay']) {
    fs.writeFileSync(path.join(directory, r[key].path), `SYNTHETIC ${r[key].path}`);
  }
  const log = { path: 'capture.log', sha256: hash('SYNTHETIC capture log') };
  fs.writeFileSync(path.join(directory, log.path), 'SYNTHETIC capture log');
  const evidence = { schemaVersion: 1, kind: 'game-capture', synthetic: false, route: 'gameplay',
    verification: 'reviewed', snapshotRestored: true, replayVerified: true, hermetic: true,
    captureCommand: 'SYNTHETIC TEST ONLY: NO GAME CAPTURE OCCURRED', reviewedBy: 'SYNTHETIC schema fixture',
    app, commit: r.commit, work: clone(r.work), logs: [log], sourcePatchSha256: null };
  for (const key of ['input', 'snapshot', 'wasm', 'replay']) evidence[`${key}Sha256`] = r[key].sha256;
  function write() {
    const bytes = JSON.stringify(evidence);
    fs.writeFileSync(path.join(directory, 'capture.json'), bytes);
    r.evidence.sha256 = hash(bytes);
    fs.writeFileSync(path.join(directory, 'recipe.json'), JSON.stringify(r));
  }
  write();
  return { root, directory, r, evidence, write };
}

test('loads retained artifacts and rejects changed/missing bytes before aggregation', t => {
  const f = diskFixture(t);
  assert.equal(perf.loadSuite(f.root).length, 1);
  fs.writeFileSync(path.join(f.directory, f.r.replay.path), 'CHANGED SYNTHETIC');
  assert.throws(() => perf.loadSuite(f.root), /SHA-256 mismatch/);
  fs.unlinkSync(path.join(f.directory, f.r.replay.path));
  assert.throws(() => perf.loadSuite(f.root), /ENOENT/);
});

for (const [name, change] of [
  ['unreviewed', e => { e.verification = 'unreviewed'; }],
  ['menu', e => { e.route = 'main-menu'; }],
  ['synthetic capture', e => { e.synthetic = true; }],
  ['nonhermetic state', e => { e.hermetic = false; }],
  ['no logs', e => { e.logs = []; }],
  ['mismatched input', e => { e.inputSha256 = hash('drift'); }],
  ['mismatched work', e => { e.work.endBatch++; }],
]) test(`capture evidence rejects ${name}`, t => {
  const f = diskFixture(t); change(f.evidence); f.write();
  assert.throws(() => perf.loadSuite(f.root));
});

test('artifact containment rejects traversal and symlink escape', t => {
  const f = diskFixture(t);
  f.r.input.path = '../outside'; f.write();
  assert.throws(() => perf.loadSuite(f.root), /unsafe/);
  f.r.input.path = 'inputs.txt'; f.write();
  fs.writeFileSync(path.join(f.root, 'outside'), 'SYNTHETIC outside');
  fs.unlinkSync(path.join(f.directory, 'inputs.txt'));
  fs.symlinkSync(path.join(f.root, 'outside'), path.join(f.directory, 'inputs.txt'));
  assert.throws(() => perf.loadRecipe(f.directory), /escapes/);
});

test('dirty source identity requires a retained hashed patch', t => {
  const f = diskFixture(t);
  const patch = 'SYNTHETIC TEST PATCH';
  f.r.sourcePatch = { path: 'source.patch', sha256: hash(patch) };
  f.evidence.sourcePatchSha256 = hash(patch); f.write();
  assert.throws(() => perf.loadSuite(f.root), /ENOENT/);
  fs.writeFileSync(path.join(f.directory, 'source.patch'), patch);
  assert.equal(perf.loadSuite(f.root).length, 1);
});

test('receipt directory requires exact engine pairs and retained engine logs', t => {
  const f = diskFixture(t), item = perf.loadRecipe(f.directory);
  const directory = path.join(f.root, 'receipts'); fs.mkdirSync(directory);
  for (const engine of perf.ENGINES) {
    const r = record(item, engine);
    const content = `SYNTHETIC ${engine} log`;
    const log = { path: `${engine}.log`, sha256: hash(content) };
    fs.writeFileSync(path.join(directory, log.path), content);
    r.logs = [log];
    fs.writeFileSync(path.join(directory, `${r.app}.${engine}.json`), JSON.stringify(r));
  }
  const records = perf.readRecords(directory, [item]);
  assert.equal(perf.aggregate([item], records, synthetic).kind, 'synthetic-test-only');
  assert.throws(() => perf.aggregate([item], records), /synthetic/);
  fs.writeFileSync(path.join(directory, 'd8.log'), 'tampered');
  assert.throws(() => perf.readRecords(directory, [item]), /SHA-256 mismatch/);
  fs.writeFileSync(path.join(directory, 'extra.json'), '{}');
  assert.throws(() => perf.readRecords(directory, [item]), /unexpected/);
});

test('CLI rejects ambiguous options and unavailable capture support without launching anything', async t => {
  assert.throws(() => perf.parseArgs(['run', '--synthetic=true']), /invalid/);
  assert.throws(() => perf.parseArgs(['run', '--records=x', '--runner=x']), /combined/);
  assert.throws(() => perf.parseArgs(['run', '--suite=x', '--suite=y']), /duplicate/);
  assert.throws(() => perf.parseArgs(['schema', '--runner=x']), /not applicable/);
  const f = diskFixture(t);
  await assert.rejects(perf.main(['run', `--suite=${f.root}`]), /live replay unavailable/);
  await assert.rejects(perf.main(['validate', `--suite=${path.join(f.root, 'missing')}`]), /no authentic/);
});

test('preparations validate separately and cannot enter game measurements', t => {
  const f = diskFixture(t);
  const preparation = { schemaVersion: 1, kind: 'game-preparation', app: f.r.app, commit: f.r.commit,
    limitations: ['SYNTHETIC preparation: no snapshot, replay, module or CPU receipts'] };
  fs.writeFileSync(path.join(f.directory, 'recipe.json'), JSON.stringify(preparation));
  const inventory = perf.loadSuite(f.root, { allowPreparations: true });
  assert.equal(inventory[0].preparation, true);
  assert.throws(() => perf.loadSuite(f.root), /preparation only/);
  assert.throws(() => perf.validateRecord({}, inventory[0], 'd8'), /not a game measurement/);
  preparation.limitations = [];
  fs.writeFileSync(path.join(f.directory, 'recipe.json'), JSON.stringify(preparation));
  assert.throws(() => perf.loadSuite(f.root, { allowPreparations: true }), /nonempty/);
});
