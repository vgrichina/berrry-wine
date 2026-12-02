'use strict';

// Synthetic files only: no game, engine, module instantiation or retained run.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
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
  put('src/main.watx', '(include "00-regions.wat")\n');
  put('src/00-regions.wat', ';; SYNTHETIC compiler input\n');
  const bytes = Buffer.from('0061736d01000000', 'hex');
  put('modules/existing.wasm', bytes);
  const doc = { schema: F.SCHEMA, version: F.VERSION, entry: 'src/main.watx', canonical: true,
    compiler: F.compilerFingerprint(root), inputs: F.sourceHashes(path.join(root, 'src')),
    artifact: F.moduleFingerprint(bytes), module: {} };
  const save = () => put('records/facts.json', JSON.stringify(doc));
  save();
  const options = { root, file: 'records/facts.json', moduleFile: 'modules/existing.wasm' };
  return { root, put, doc, save, options, verify: () => F.verifyBuildProvenance(options) };
}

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
