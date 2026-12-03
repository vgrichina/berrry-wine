'use strict';

// Disposable synthetic inputs only: no game, module instantiation or retained
// run. The generator regression compiles a tiny closure with the real compiler.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const F = require('../tools/watx-facts.js');
const perf = require('../tools/perf-suite.js');

function fixture(t) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'wine-build-provenance-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const put = (name, bytes) => {
    const file = path.join(root, name);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, bytes);
    return file;
  };
  for (const name of ['compiler-parser.js', 'compiler-stages.js', 'compiler-codegen.js', 'compiler.js'])
    put(`tools/watx-src/${name}`, `// SYNTHETIC ${name}\n`);
  for (const name of F.BUILD_FILES) put(name, `// SYNTHETIC ${name}\n`);
  put('src/main.watx', '(include "00-regions.wat")\n');
  put('src/00-regions.wat', ';; SYNTHETIC compiler input\n');
  const bytes = Buffer.from('0061736d01000000', 'hex');
  put('modules/existing.wasm', bytes);
  const doc = { schema: F.SCHEMA, version: F.VERSION, entry: 'src/main.watx', canonical: true,
    compiler: F.compilerFingerprint(root), inputs: F.sourceHashes(path.join(root, 'src')),
    build: F.buildFingerprint(root),
    artifact: F.moduleFingerprint(bytes), module: {} };
  const save = () => put('records/facts.json', JSON.stringify(doc));
  save();
  const options = { root, file: 'records/facts.json', moduleFile: 'modules/existing.wasm' };
  return { root, put, doc, save, options, verify: () => F.verifyBuildProvenance(options) };
}

// Version 1 accepts additive fields, so omitted regionShake remains supported.
// Every present shake value must agree with the canonical producer's null.
for (const [label, canonical, regionShake, accepted, reason] of [
  ['canonical null shake', true, null, true],
  ['canonical omitted shake', true, undefined, true],
  ['string false canonical', 'false', null, false, /canonical/],
  ['string true canonical', 'true', null, false, /canonical/],
  ['numeric canonical', 1, null, false, /canonical/],
  ['object canonical', {}, null, false, /canonical/],
  ['array canonical', [], null, false, /canonical/],
  ['false shaken canonical', false, 'reverse', false, /non-canonical/],
  ...['reverse', 0, false, {}, []].map(shake =>
    [`canonical with non-null shake ${JSON.stringify(shake)}`, true, shake, false, /regionShake/]),
]) test(`canonical metadata: ${label} through cache, strict verifier and preparation`, t => {
  const f = fixture(t);
  f.doc.canonical = canonical;
  if (regionShake === undefined) delete f.doc.regionShake;
  else f.doc.regionShake = regionShake;
  f.save();
  const pin = relative => ({ path: relative, sha256: perf.sha256(fs.readFileSync(path.join(f.root, relative))) });
  f.put('suite/synthetic/recipe.json', JSON.stringify({
    schemaVersion: 1, kind: 'game-preparation', app: 'synthetic', commit: 'a'.repeat(40),
    limitations: ['SYNTHETIC identity bytes only; no gameplay or timing'],
    buildProvenance: { facts: pin('records/facts.json'), module: pin('modules/existing.wasm') },
  }));
  const prepare = () => perf.loadRecipe(path.join(f.root, 'suite/synthetic'),
    { allowPreparations: true, repositoryRoot: f.root });
  const loaded = F.loadFacts(f.options);
  if (accepted) {
    assert.ok(loaded.facts);
    assert.equal(loaded.reason, null);
    assert.equal(f.verify().inputCount, 2);
    assert.equal(prepare().preparation, true);
  } else {
    assert.equal(loaded.facts, null);
    assert.match(loaded.reason, reason);
    assert.throws(f.verify, reason);
    assert.throws(prepare, reason);
  }
});

test('omitted shake and absent provenance preserve only legacy declaration-cache policy', t => {
  const f = fixture(t);
  delete f.doc.regionShake;
  delete f.doc.build;
  delete f.doc.artifact;
  f.save();
  assert.ok(F.loadFacts(f.options).facts);
  assert.throws(f.verify, /transformation\/configuration fingerprint missing/);
  f.doc.regionShake = 'reverse'; f.save();
  assert.equal(F.loadFacts(f.options).facts, null);
  assert.throws(f.verify, /regionShake/);
});

test('VFS basenames resolve under repository src from an unrelated cwd and facts directory', t => {
  const f = fixture(t), cwd = process.cwd();
  try {
    process.chdir(os.tmpdir());
    const result = f.verify();
    assert.equal(result.inputCount, 2);
    assert.equal(result.moduleFile, path.join(f.root, 'modules/existing.wasm'));
    assert.equal(result.sha256, f.doc.artifact.sha256);
    assert.ok(F.loadFreshFacts({ root: f.root, file: 'records/facts.json' }));
  } finally { process.chdir(cwd); }
});

for (const [label, change, reason] of [
  ['missing input', f => fs.unlinkSync(path.join(f.root, 'src/00-regions.wat')), /ENOENT.*src\/00-regions\.wat/],
  ['mutated input', f => f.put('src/00-regions.wat', 'changed'), /input changed: src\/00-regions\.wat/],
  ['added input', f => f.put('src/extra.wat', 'new'), /src\/ changed/],
  ['omitted input', f => { delete f.doc.inputs['00-regions.wat']; f.save(); }, /src\/ changed/],
  ['unsafe input key', f => { f.doc.inputs['../00-regions.wat'] = 'a'.repeat(64); f.save(); }, /invalid compiler input/],
  ['missing compiler', f => fs.unlinkSync(path.join(f.root, 'tools/watx-src/compiler.js')), /provenance unreadable.*ENOENT/],
  ['mutated compiler', f => f.put('tools/watx-src/compiler.js', 'changed'), /compiler sources changed/],
  ['legacy facts without build pin', f => { delete f.doc.build; f.save(); }, /transformation\/configuration fingerprint missing/],
  ['null build pin', f => { f.doc.build = null; f.save(); }, /transformation\/configuration fingerprint invalid/],
  ['unknown build pin version', f => { f.doc.build.version++; f.save(); }, /transformation\/configuration fingerprint invalid/],
  ['invalid build pin', f => { f.doc.build.sha256 = 'invalid'; f.save(); }, /transformation\/configuration fingerprint invalid/],
  ['missing module', f => fs.unlinkSync(path.join(f.root, 'modules/existing.wasm')), /module unreadable.*ENOENT/],
  ['same-size module mutation', f => f.put('modules/existing.wasm', Buffer.from('0061736d01000001', 'hex')), /module fingerprint mismatch/],
  ['module size mismatch', f => f.put('modules/existing.wasm', 'x'), /module fingerprint mismatch/],
  ['legacy facts without module pin', f => { delete f.doc.artifact; f.save(); }, /module fingerprint missing/],
  ['missing facts', f => fs.unlinkSync(path.join(f.root, 'records/facts.json')), /unreadable.*ENOENT/],
  ['invalid module pin', f => { f.doc.artifact.sha256 = 'invalid'; f.save(); }, /module fingerprint missing\/invalid/],
  ['empty input map', f => { f.doc.inputs = {}; f.save(); }, /compiler inputs missing/],
  ['shaken build', f => { f.doc.canonical = false; f.save(); }, /non-canonical/],
]) test(`strict provenance rejects ${label}`, t => {
  const f = fixture(t);
  change(f);
  assert.throws(f.verify, reason);
});

test('legacy declaration-only cache remains usable without a module pin', t => {
  const f = fixture(t);
  delete f.doc.artifact; f.save();
  assert.ok(F.loadFreshFacts(f.options));
  assert.throws(f.verify, /module fingerprint missing/);
});

test('legacy declaration-cache policy does not grant strict build provenance', t => {
  const f = fixture(t);
  delete f.doc.build; f.save();
  f.put('tools/protected-writer-entries.js', 'changed generator');
  assert.ok(F.loadFreshFacts(f.options));
  assert.throws(f.verify, /transformation\/configuration fingerprint missing/);
});

for (const name of F.BUILD_FILES) test(`build provenance binds ${name}`, t => {
  const f = fixture(t);
  f.put(name, 'changed build helper/configuration');
  assert.throws(f.verify, /transformation\/configuration sources changed/);
  assert.equal(F.loadFreshFacts(f.options), null);
});

test('missing build helper fails closed', t => {
  const f = fixture(t);
  fs.unlinkSync(path.join(f.root, 'tools/protected-writer-entries.js'));
  assert.throws(f.verify, /provenance unreadable.*ENOENT/);
});

test('optional preparation pins use the maintained verifier and existing repository module', t => {
  const f = fixture(t);
  const pin = relative => ({ path: relative, sha256: perf.sha256(fs.readFileSync(path.join(f.root, relative))) });
  const recipe = { schemaVersion: 1, kind: 'game-preparation', app: 'synthetic', commit: 'a'.repeat(40),
    limitations: ['SYNTHETIC: no gameplay or timing'],
    buildProvenance: { facts: pin('records/facts.json'), module: pin('modules/existing.wasm') } };
  const save = () => f.put('suite/synthetic/recipe.json', JSON.stringify(recipe));
  save();
  const dir = path.join(f.root, 'suite/synthetic');
  const options = { allowPreparations: true, repositoryRoot: f.root };
  assert.equal(perf.loadRecipe(dir, options).preparation, true);
  assert.throws(() => perf.loadRecipe(dir, { repositoryRoot: f.root }), /preparation only/);
  f.put('src/00-regions.wat', 'changed');
  assert.throws(() => perf.loadRecipe(dir, options), /input changed/);
  f.put('src/00-regions.wat', ';; SYNTHETIC compiler input\n');
  f.put('modules/existing.wasm', 'different module');
  assert.throws(() => perf.loadRecipe(dir, options), /SHA-256 mismatch/);
  recipe.buildProvenance.module = pin('modules/existing.wasm'); save();
  assert.throws(() => perf.loadRecipe(dir, options), /module fingerprint mismatch/);
  recipe.buildProvenance.facts.path = '../outside.json'; save();
  assert.throws(() => perf.loadRecipe(dir, options), /unsafe artifact path/);
});

test('real protected-wrapper generator edit invalidates strict verification and preparation until rebuilt', t => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'wine-generator-provenance-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const repo = path.resolve(__dirname, '..');
  const put = (name, bytes) => {
    const file = path.join(root, name);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, bytes);
  };
  // Link the real build helpers, not a second checkout or compiler copy. Only
  // the generator mutation becomes a disposable regular fixture file. Preserve
  // symlink paths in the child so helper ROOTs refer to this tiny fixture.
  for (const name of [...F.BUILD_FILES, ...['compiler-parser.js', 'compiler-stages.js',
    'compiler-codegen.js', 'compiler.js'].map(name => `tools/watx-src/${name}`)]) {
    fs.mkdirSync(path.dirname(path.join(root, name)), { recursive: true });
    fs.symlinkSync(path.join(repo, name), path.join(root, name));
  }
  put('src/main.watx', '(include "fixture.wat")\n');
  put('src/fixture.wat', `
    (memory 1)
    (region.declare-fixed $FIXTURE (base 0) (size 16) (owner "fixture"))
    (global $rep_store_step (mut i32) (i32.const 0))
    (global $value (mut i32) (i32.const 0))
    (func $write (export "write") (param i32)
      (global.set $value (local.get 0)))
  `);
  const rebuild = () => {
    const result = spawnSync(process.execPath, ['--preserve-symlinks', '-e', `
      const { watxSourceClosure, compileClosure } = require('./tools/watx-closure.js');
      const F = require('./tools/watx-facts.js');
      const { layoutHash, appendSection } = require('./tools/region-layout-hash.js');
      const closure = watxSourceClosure();
      const compiled = compileClosure(closure, { tailCalls: true, facts: true });
      if (!compiled.success) throw Error(compiled.error);
      const bytes = appendSection(Buffer.from(compiled.wasmBinary), layoutHash(compiled.regions.regions));
      const doc = F.buildFactsDocument(compiled.facts, closure, null);
      doc.artifact = F.moduleFingerprint(bytes);
      require('fs').mkdirSync('build', { recursive: true });
      require('fs').writeFileSync('build/wine-assembly.wasm', bytes);
      F.writeFacts(doc);
    `], { cwd: root, encoding: 'utf8', timeout: 30000 });
    assert.equal(result.status, 0, `${result.error || ''}\n${result.stdout}\n${result.stderr}`);
  };
  const pin = relative => ({ path: relative, sha256: perf.sha256(fs.readFileSync(path.join(root, relative))) });
  const preparationDir = path.join(root, 'suite/synthetic');
  const repinPreparation = () => put('suite/synthetic/recipe.json', JSON.stringify({
    schemaVersion: 1, kind: 'game-preparation', app: 'synthetic', commit: 'a'.repeat(40),
    limitations: ['SYNTHETIC tiny compilation only; no gameplay or timing'],
    buildProvenance: { facts: pin('build/watx-facts.json'), module: pin('build/wine-assembly.wasm') },
  }));
  const verify = () => F.verifyBuildProvenance({ root });
  const validate = () => perf.loadRecipe(preparationDir, { allowPreparations: true, repositoryRoot: root });
  rebuild(); repinPreparation();
  const before = verify();
  assert.equal(validate().preparation, true);
  assert.ok(before.facts.module.exports.some(entry => entry.name === 'write' && entry.target !== '$write'),
    'the real runtime protection path generated an export wrapper');
  const beforeModule = fs.readFileSync(before.moduleFile);
  const beforeFacts = fs.readFileSync(path.join(root, 'build/watx-facts.json'));
  const generator = 'tools/protected-writer-entries.js';
  const original = fs.readFileSync(path.join(root, generator), 'utf8');
  const anchor = '${guard}\\n (call ${target}';
  assert.equal(original.split(anchor).length, 2, 'unique wrapper-body mutation anchor');
  fs.unlinkSync(path.join(root, generator)); // detach fixture link before writing
  put(generator, original.replace(anchor, '${guard}\\n (nop)\\n (call ${target}'));
  assert.deepEqual(fs.readFileSync(before.moduleFile), beforeModule);
  assert.deepEqual(fs.readFileSync(path.join(root, 'build/watx-facts.json')), beforeFacts);
  assert.deepEqual(F.sourceHashes(path.join(root, 'src')), before.facts.inputs);
  assert.equal(F.compilerFingerprint(root), before.facts.compiler);
  assert.throws(verify, /transformation\/configuration sources changed/);
  assert.throws(validate, /transformation\/configuration sources changed/);
  rebuild();
  assert.notDeepEqual(fs.readFileSync(before.moduleFile), beforeModule, 'generator-only change emitted different module bytes');
  const after = verify();
  assert.notEqual(after.facts.build.sha256, before.facts.build.sha256);
  assert.notEqual(after.sha256, before.sha256);
  assert.throws(validate, /SHA-256 mismatch/, 'preparation must be repinned after rebuild');
  repinPreparation();
  assert.equal(validate().preparation, true);
});
