'use strict';
const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');
const Module = require('node:module');
const {apply, inspect, command} = require('./fixture-readiness.cjs');
const hash = bytes => crypto.createHash('sha256').update(bytes).digest('hex');
function tree(t) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'fixture-consumer-'));
  t.after(() => fs.rmSync(root, {recursive: true, force: true}));
  const write = (name, bytes) => { const f = path.join(root, name); fs.mkdirSync(path.dirname(f), {recursive: true}); fs.writeFileSync(f, bytes); };
  const base = 'test/binaries/candidates/cave-story';
  const app = {exe: base + '/game/demo.exe', dlls: [base + '/game/runtime.dll'], files: [], localFileManifest: base + '/.wine-assembly-browser.json'};
  const candidate = {id: 'cave-story', sourcePage: 'https://example.test/original', packages: [
    {url: 'https://example.test/original.zip', type: 'archive', sha256: hash('authored zip fixture pin')}], executables: ['game/demo.exe']};
  const inputs = {root, apps: {cave_story: app}, manifest: {assetRoot: 'test/binaries/candidates', candidates: [candidate]},
    sources: 'test/candidate-corpus/manifest.json'};
  function install(pinned = false) {
    const bytes = {'demo.exe': 'authored demo placeholder', 'runtime.dll': 'authored runtime placeholder'};
    for (const [name, data] of Object.entries(bytes)) write(base + '/game/' + name, data);
    write(app.localFileManifest, JSON.stringify({schemaVersion: 1, files: [
      {url: 'game/runtime.dll', vfsPath: 'c:\\runtime.dll', size: bytes['runtime.dll'].length}]}));
    if (pinned) {
      const inventory = JSON.stringify({schemaVersion: 1, files: Object.entries(bytes).map(([name, data]) => ({path: name, bytes: data.length, sha256: hash(data)}))});
      app.localManifestIntegrity = {inventory: 'test/fixture-inventory.json', sha256: hash(inventory)};
      write(app.localManifestIntegrity.inventory, inventory);
    }
  }
  return {root, inputs, write, app, install};
}
function snapshot(status = 'blocked') {
  const entry = {id: 'cave-story', name: 'Authored fixture', scope: 'game', appIds: ['cave_story'], status,
    productionMembership: 'no', blockers: status === 'blocked' ? [{code: 'fixture', summary: 'missing'}] : [],
    gates: {input: {status: 'unknown'}}, performance: {status: 'not-measured', metric: null, physicalFps: null},
    prospect: 'needs-evidence', summary: 'Prior summary', next: 'Review input.'};
  return {candidates: [{id: entry.id, fixtureStatus: status === 'ready' ? 'present' : 'missing'}],
    releaseReadiness: {entries: [entry], counts: {ready: 0, blocked: 1, 'review-needed': 0, unknown: 0, 'already-production': 0}}, warnings: []};
}
const history = {reviewedAt: '2026-10-02T04:47:49Z', entries: [{id: 'cave-story', fixtureStatus: 'present'}]};
const row = s => s.releaseReadiness.entries[0];
test('real planner separates missing after loss, never acquired and URL-only unknown', t => {
  const f = tree(t);
  for (const [record, availability, status] of [[history, 'missing-after-loss', 'review-needed'],
    [{...history, entries: [{id: 'cave-story', acquisition: {status: 'never-acquired', source: 'Catalog decision'}}]}, 'never-acquired', 'blocked'],
    [{...history, entries: []}, 'acquisition-unknown', 'blocked']]) {
    const s = apply(f.root, snapshot(), {inputs: f.inputs, corpusReview: record});
    assert.equal(row(s).fixture.availability, availability); assert.equal(row(s).status, status);
    assert.equal(row(s).fixture.recovery.routes[0].plannerStatus, 'files-not-local-known-recipe');
    assert.equal(row(s).fixture.recovery.routes[0].recordedPackages[0].sha256, hash('authored zip fixture pin'));
    assert.match(row(s).next, /fetch-fixture\.js 'cave_story'/);
    assert.equal(row(s).performance.metric, null); assert.equal(row(s).gates.input.status, 'unknown');
    assert.equal(s.candidates[0].releaseReadiness, row(s));
  }
  assert.equal(fs.existsSync(path.join(f.root, 'test/binaries')), false, 'read-only planner creates nothing');
});
test('partial sync is preserved and never offered an automatic fetch', t => {
  const f = tree(t); f.write(f.app.exe, 'partial original');
  const before = fs.statSync(path.join(f.root, f.app.exe));
  const s = apply(f.root, snapshot(), {inputs: f.inputs, corpusReview: history});
  const route = row(s).fixture.recovery.routes[0];
  assert.equal(route.plannerStatus, 'local-partial-sync'); assert.equal(route.fetchCommand, null);
  assert.equal(row(s).fixture.availability, 'missing-after-loss');
  assert.deepEqual(fs.statSync(path.join(f.root, f.app.exe)), before);
  assert.match(row(s).next, /--plan/);
});
test('dated partial catalog with observed registered EXE proves partial acquisition, not full payload identity', t => {
  const f = tree(t), s = snapshot();
  const corpusReview = {...history, entries: [{id: 'cave-story', fixtureStatus: 'partial',
    apps: [{id: 'cave_story', executablePresent: true}]}]};
  apply(f.root, s, {inputs: f.inputs, corpusReview});
  assert.equal(row(s).fixture.availability, 'missing-after-loss');
  assert.match(row(s).fixture.acquisition.evidence, /full payload acquisition not asserted/);
  assert.equal(row(s).fixture.payloadVerification, 'incomplete');
  corpusReview.entries[0].apps[0].id = 'unrelated';
  const unrelated = apply(f.root, snapshot(), {inputs: f.inputs, corpusReview});
  assert.equal(row(unrelated).fixture.availability, 'acquisition-unknown');
});
test('present payloads and pinned original distribution cannot promote release readiness', t => {
  const f = tree(t); f.install();
  const s = apply(f.root, snapshot('ready'), {inputs: f.inputs, corpusReview: history});
  assert.equal(row(s).fixture.payloadVerification, 'present-unverified');
  assert.equal(row(s).status, 'review-needed'); assert.equal(row(s).fixture.availability, 'present-unverified');
  assert.equal(s.releaseReadiness.counts.ready, 0);
});
test('actual inventory hashes verify authored closure; same-size corruption and malformed inventory fail closed', t => {
  const f = tree(t); f.install(true);
  let s = apply(f.root, snapshot('ready'), {inputs: f.inputs, corpusReview: history});
  assert.equal(row(s).fixture.payloadVerification, 'verified'); assert.equal(row(s).status, 'ready');
  const data = fs.readFileSync(path.join(f.root, f.app.exe)); data[0] ^= 1; f.write(f.app.exe, data);
  s = apply(f.root, snapshot('ready'), {inputs: f.inputs, corpusReview: history});
  assert.equal(row(s).fixture.availability, 'invalid'); assert.equal(row(s).status, 'blocked');
  assert.match(row(s).next, /identity mismatch/);
  f.write(f.app.localFileManifest, '{');
  assert.equal(inspect('cave_story', f.inputs).payloadVerification, 'invalid');
});
test('runtime blockers and production membership survive recovery classification', t => {
  const f = tree(t), s = snapshot();
  row(s).blockers.push({code: 'gate:input', summary: 'Unsupported guest input path', source: 'review'});
  apply(f.root, s, {inputs: f.inputs, corpusReview: history});
  assert.deepEqual(row(s).blockers.map(b => b.code), ['gate:input']); assert.equal(row(s).status, 'blocked');
  assert.match(row(s).next, /^Review input\./);
  const live = snapshot('already-production'); row(live).productionMembership = 'yes';
  live.candidates[0].fixtureStatus = 'missing';
  apply(f.root, live, {inputs: f.inputs, corpusReview: history});
  assert.equal(row(live).status, 'already-production'); assert.equal(row(live).fixture.availability, 'missing-after-loss');
});
test('undated presence is unknown; unsupported recorded packages stay unsupported', t => {
  const f = tree(t); f.inputs.apps.unsupported = {...f.app};
  const p = inspect('unsupported', f.inputs);
  assert.equal(p.plannerStatus, 'unsupported'); assert.equal(p.fetchCommand, null);
  const s = apply(f.root, snapshot(), {inputs: f.inputs, corpusReview: {...history, reviewedAt: null}});
  assert.equal(row(s).fixture.acquisition.status, 'unknown');
  assert.match(command("a'b"), /'a'\\''b'/);
});
test('consumer separates manual installed verification, package-only pins, and incomplete payload pinsets', t => {
  const f = tree(t), filename = require.resolve('./fixture-readiness.cjs'), original = Module.createRequire(filename);
  let receipt;
  const mod = new Module(filename);
  mod.require = id => id === '../tools/fetch-fixture' ? {plan: () => receipt, loadInputs: () => f.inputs} : original(id);
  mod._compile(fs.readFileSync(filename, 'utf8'), filename);
  receipt = {status: 'local-complete', local: {complete: true, verification: 'all-25-historical-installed-size-sha256-identities', missing: []},
    recovery: {package: {sha256: null, localState: 'absent'}, records: ['historical original installation'], historicalAcquisition: 'original acquired'}};
  assert.equal(mod.exports.inspect('game', f.inputs).payloadVerification, 'verified', 'missing recovery installer does not invalidate installed pins');
  receipt.local.verification = 'source-sha1-and-historical-package-size-sha256';
  assert.equal(mod.exports.inspect('installer', f.inputs).payloadVerification, 'present-unverified', 'installer identity does not verify installed game');
  receipt.local = {complete: false, verification: 'incomplete-installed-payload-pinset', missing: []};
  const s = mod.exports.apply(f.root, snapshot('ready'), {inputs: f.inputs, corpusReview: history});
  assert.equal(row(s).fixture.availability, 'present-unverified', 'complete presence with incomplete provenance is not media loss');
  assert.equal(row(s).fixture.localMissing, false);
  assert.equal(row(s).status, 'review-needed');
});
test('unregistered candidate exposes maintained manual instructions without acquisition inference', t => {
  const f = tree(t), s = snapshot(); row(s).appIds = [];
  f.inputs.manifest.candidates[0].manual = 'Recover retained original to its documented destination; verify recorded identity.';
  apply(f.root, s, {inputs: f.inputs, corpusReview: {...history, entries: []}});
  assert.equal(row(s).fixture.availability, 'acquisition-unknown');
  assert.match(row(s).next, /No registered launch or automatic recovery route/);
  assert.match(row(s).next, /Recover retained original/);
  assert.deepEqual(row(s).fixture.recovery.planCommands, []);
});
test('Civ3 preparation is visible without an APPS registration and never promotes installed readiness', t => {
  const {loadInputs} = require('../tools/fetch-fixture');
  const original = loadInputs().manifest.candidates.find(c => c.id === 'civilization-3-demo');
  for (const state of ['missing', 'corrupt', 'matching']) {
    const f = tree(t), candidate = structuredClone(original), bytes = Buffer.from('generated original package fixture');
    Object.assign(candidate.preparation.package, {size: bytes.length,
      sha256: hash(bytes), sha1: crypto.createHash('sha1').update(bytes).digest('hex')});
    f.inputs.manifest.candidates.push(candidate);
    if (state !== 'missing') f.write(candidate.preparation.package.destination,
      state === 'matching' ? bytes : Buffer.alloc(bytes.length));
    const s = snapshot('ready'); row(s).id = candidate.id; row(s).appIds = [];
    s.candidates[0].id = candidate.id; s.candidates[0].fixtureStatus = state === 'missing' ? 'missing' : 'present';
    apply(f.root, s, {inputs: f.inputs, inspectAll: true, corpusReview: {...history, entries: []}});
    const entry = row(s), route = entry.fixture.recovery.routes[0];
    assert.deepEqual(entry.appIds, []); assert.equal(f.inputs.apps.civilization_3_demo_preparation, undefined);
    assert.equal(route.registeredPreparation, true); assert.equal(route.registeredApp, false);
    assert.equal(route.installedComplete, false); assert.equal(route.fetchCommand, null);
    assert.equal(entry.fixture.acquisition.status, 'previously-acquired');
    assert.equal(entry.fixture.acquisition.recordedAt, '2026-11-27T07:46:48Z');
    assert.equal(entry.fixture.availability, state === 'missing' ? 'missing-after-loss' : state === 'corrupt' ? 'invalid' : 'present-unverified');
    assert.equal(route.package.localState, state === 'matching' ? 'verified' : state === 'missing' ? 'absent' : 'invalid');
    assert.notEqual(entry.status, 'ready'); assert.notEqual(entry.fixture.payloadVerification, 'verified');
    assert.match(entry.next, /civilization_3_demo_preparation/);
    assert.equal(entry.performance.metric, null); assert.equal(entry.performance.physicalFps, null);
  }
});
test('registry refresh observes current metadata and restores the foreign module cache entry', t => {
  const f = tree(t), filename = require.resolve('./fixture-readiness.cjs'), original = Module.createRequire(filename);
  f.write('lib/apps.js', "module.exports = {marker:'before'};\n");
  const file = path.join(f.root, 'lib/apps.js'), cached = require(file);
  t.after(() => delete require.cache[file]);
  const mod = new Module(filename);
  mod.require = id => id === '../tools/fetch-fixture' ? {
    loadInputs: root => ({root, apps: require(path.join(root, 'lib/apps.js')), manifest: {candidates: []}}),
    plan: (id, inputs) => ({status: 'unsupported', reason: inputs.apps.marker,
      local: {complete: false, missing: ['missing-original']}}),
  } : original(id);
  mod._compile(fs.readFileSync(filename, 'utf8'), filename);
  f.write('lib/apps.js', "module.exports = {marker:'after'};\n");
  const s = mod.exports.apply(f.root, snapshot(), {corpusReview: history});
  assert.equal(row(s).fixture.recovery.routes[0].reason, 'after');
  assert.equal(require(file), cached); assert.equal(cached.marker, 'before');
});
test('real server state pipeline applies consumer after performance overlay', async t => {
  const f = tree(t), value = snapshot(); let applied = false;
  const filename = require.resolve('./server'), original = Module.createRequire(filename);
  const mocks = {'./readers': {createReader: () => ({root: f.root, emulatorRoot: f.root, snapshot: async () => value})},
    './analytics': {createAnalytics: () => () => ({})}, './task-store': {createTaskStore: () => ({})},
    './terminal-server': {createTerminalBridge: () => ({list: async () => [], approvals: async () => [], close: () => {}})},
    './emulator-server': {createEmulatorHandler: () => async () => false}, './toyvm-server': {createToyvmHandler: () => async () => false},
    './performance-readiness.cjs': {apply: (root, s) => {s.performanceApplied = true; return s;}},
    './fixture-readiness.cjs': {apply: (root, s) => {assert.equal(s.performanceApplied, true); applied = true;
      return apply(root, s, {inputs: f.inputs, corpusReview: history});}}};
  const mod = new Module(filename); mod.require = id => mocks[id] || original(id);
  mod._compile(fs.readFileSync(filename, 'utf8'), filename);
  const server = mod.exports.createServer();
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  t.after(() => new Promise(resolve => server.close(resolve)));
  const response = await fetch(`http://127.0.0.1:${server.address().port}/api/state`);
  assert.equal(response.status, 200); const s = await response.json();
  assert.equal(applied, true); assert.equal(row(s).fixture.availability, 'missing-after-loss');
  assert.match(row(s).next, /fetch-fixture\.js/);
});
