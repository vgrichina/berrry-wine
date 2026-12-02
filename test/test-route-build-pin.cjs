'use strict';

// Process-free controller/lock stubs with real strict provenance and real
// hard links in tiny temporary fixtures. No game, WASM execution or timing.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const P = require('../tools/route-build-pin.cjs');
const F = require('../tools/watx-facts.js');
const L = require('../tools/region-layout-hash.js');

function fixture(t) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'wine-route-pin-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  function put(name, bytes) {
    const file = path.join(root, name);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, bytes);
    return file;
  }
  for (const name of ['compiler-parser.js', 'compiler-stages.js', 'compiler-codegen.js', 'compiler.js'])
    put(`tools/watx-src/${name}`, `// synthetic ${name}`);
  for (const name of F.BUILD_FILES) put(name, `// synthetic ${name}`);
  fs.mkdirSync(path.join(root, 'node_modules'));
  for (const name of P.SOURCE_PATHS.filter(name => !['src', 'tools', 'lib', 'node_modules'].includes(name))) put(name, '{}');
  put('src/main.watx', '(include "fixture.wat")');
  put('src/fixture.wat', ';; synthetic');
  put('src/api_table.json', '[]');
  const regions = [{ name: 'SYNTHETIC', base: 0, size: 16 }];
  put('lib/region-map.generated.js', `const LAYOUT_HASH = '${L.layoutHash(regions)}';`);
  put('lib/runtime.js', '// synthetic runtime');
  const agreementFile = put('agreement.json', JSON.stringify({ kind: 'coordinated-source-read-ownership', active: true, cohort: 'synthetic',
    boardReference: 'synthetic owners agree until all scopes close', owners: ['fixture'], paths: P.SOURCE_PATHS }));
  function publish(name, bytes) {
    const file = path.join(root, name);
    if (fs.existsSync(file) && fs.readFileSync(file).equals(bytes)) return;
    put(`${name}.tmp`, bytes);
    fs.renameSync(`${file}.tmp`, file);
  }
  const moduleBytes = L.appendSection(Buffer.from('0061736d01000000', 'hex'), L.layoutHash(regions));
  const doc = { schema: F.SCHEMA, version: F.VERSION, entry: 'src/main.watx', canonical: true,
    compiler: F.compilerFingerprint(root), inputs: F.sourceHashes(path.join(root, 'src')),
    build: F.buildFingerprint(root), artifact: F.moduleFingerprint(moduleBytes), module: { regions: { regions } } };
  publish('build/wine-assembly.wasm', moduleBytes);
  publish('build/watx-facts.json', Buffer.from(JSON.stringify(doc)));
  const config = { root, directory: path.join(root, 'pin'), agreementFile };
  let locked = false;
  const events = [];
  const deps = {
    runLocked: async seal => {
      assert.equal(locked, false); locked = true; events.push('lock');
      try { return seal(); } finally { locked = false; events.push('unlock'); }
    },
    build: () => { assert.equal(locked, true); events.push('FULL');
      return { command: ['bash', 'tools/build.sh'], status: 0, signal: null }; },
    gitEvidence: () => ({ commit: 'synthetic-no-processes' }),
  };
  return { root, put, publish, config, deps, events, doc, moduleBytes, locked: () => locked,
    admit: () => P.admit(config, deps) };
}
function deferred() {
  let resolve, reject;
  const promise = new Promise((a, b) => { resolve = a; reject = b; });
  return { promise, resolve, reject };
}

test('FULL build lock handed off before fake long route closes; original/restore/child pin and cleanup', async t => {
  const f = fixture(t), pin = await f.admit();
  assert.deepEqual(f.events, ['lock', 'FULL', 'unlock']);
  assert.equal(f.locked(), false);
  assert.equal(fs.statSync(pin.manifest.moduleFile).ino, fs.statSync(path.join(f.root, 'build/wine-assembly.wasm')).ino);
  assert.equal(fs.statSync(pin.manifest.factsFile).ino, fs.statSync(path.join(f.root, 'build/watx-facts.json')).ino);
  const original = deferred(), child = deferred(), restore = deferred();
  const launches = [];
  function start(close) {
    return (args, env) => { assert.equal(f.locked(), false); launches.push({ args, env }); return { closed: close.promise }; };
  }
  pin.launch(['--app=synthetic'], start(original));
  pin.launch(['--app=synthetic', '--snapshot-load=synthetic.wasnap'], start(restore));
  pin.launch(['--app=synthetic', '--child-exe=synthetic.exe'], start(child));
  for (const launch of launches) {
    assert.deepEqual(launch.args.slice(0, 2), ['--no-build', `--wasm=${pin.manifest.moduleFile}`]);
    assert.equal(launch.env.WINE_ASSEMBLY_WASM, pin.manifest.moduleFile);
  }
  // Another build is admitted while the fake route remains live.
  await f.deps.runLocked(() => f.events.push('next-build'));
  assert.ok(f.events.includes('next-build'));
  assert.throws(() => pin.cleanup(), /all child scopes closed/);
  original.resolve({ status: 1 }); restore.resolve({ status: 0 }); await Promise.resolve();
  assert.throws(() => pin.cleanup(), /all child scopes closed/);
  assert.ok(fs.existsSync(pin.manifest.moduleFile));
  child.resolve({ status: 1 }); await Promise.resolve();
  pin.postflight(); pin.cleanup(); pin.cleanup();
  assert.equal(fs.existsSync(pin.manifest.moduleFile), false);
  assert.ok(fs.existsSync(path.join(f.root, 'build/wine-assembly.wasm')));
});

test('atomic changed and unchanged publication preserves both pinned byte identities', async t => {
  const f = fixture(t), pin = await f.admit();
  for (const [canonical, pinned] of [['wine-assembly.wasm', 'module.wasm'], ['watx-facts.json', 'facts.json']]) {
    const file = path.join(f.root, 'build', canonical), retained = path.join(f.config.directory, pinned);
    const bytes = fs.readFileSync(file), ino = fs.statSync(file).ino;
    f.publish(`build/${canonical}`, bytes);
    assert.equal(fs.statSync(file).ino, ino);
    f.publish(`build/${canonical}`, Buffer.concat([bytes, Buffer.from('changed')]));
    assert.notEqual(fs.statSync(file).ino, ino);
    assert.deepEqual(fs.readFileSync(retained), bytes);
  }
  pin.verify(); // canonical aliases no longer matter to the pinned pair
});

for (const [label, mutate] of [
  ['missing facts', f => fs.unlinkSync(path.join(f.root, 'build/watx-facts.json'))],
  ['corrupt facts', f => f.put('build/watx-facts.json', '{')],
  ['missing module', f => fs.unlinkSync(path.join(f.root, 'build/wine-assembly.wasm'))],
  ['mismatched module', f => f.put('build/wine-assembly.wasm', 'wrong')],
  ['wrong map', f => f.put('lib/region-map.generated.js', "const LAYOUT_HASH = '0000000000000000';")],
  ['source drift', f => f.put('src/fixture.wat', 'changed')],
  ['build driver drift', f => f.put(F.BUILD_FILES[0], 'changed')],
]) test(`admission refuses ${label}`, async t => {
  const f = fixture(t); mutate(f);
  await assert.rejects(f.admit());
  assert.equal(fs.existsSync(path.join(f.config.directory, 'pin.json')), false);
  assert.equal(f.locked(), false);
});

for (const [label, mutate] of [
  ['source', f => f.put('src/fixture.wat', 'drift')],
  ['runtime', f => f.put('lib/runtime.js', 'drift')],
  ['runner support', f => f.put('test/main-timing-waits.js', 'drift')],
  ['installed dependency', f => f.put('node_modules/synthetic/index.js', 'drift')],
  ['map', f => f.put('lib/region-map.generated.js', 'drift')],
  ['new source', f => f.put('lib/new.js', 'drift')],
  ['manifest', f => f.put('src/api_table.json', 'drift')],
  ['agreement', f => f.put('agreement.json', '{}')],
  ['pinned facts', f => f.publish('pin/facts.json', Buffer.from('{}'))],
  ['pinned module', f => f.publish('pin/module.wasm', Buffer.from('drift'))],
  ['build receipt', f => f.put('pin/full-build.json', '{}')],
  ['missing pin', f => fs.unlinkSync(path.join(f.config.directory, 'module.wasm'))],
]) test(`new CLI and postflight refuse ${label} drift`, async t => {
  const f = fixture(t), pin = await f.admit(); mutate(f);
  let launched = false;
  assert.throws(() => pin.launch([], () => { launched = true; }));
  assert.equal(launched, false);
  assert.throws(pin.postflight);
});

test('failed build, non-full receipt, absent agreement, existing directory and midbuild source edits refuse', async t => {
  for (const change of [
    f => { f.deps.build = () => ({ command: ['bash', 'tools/build.sh'], status: 1 }); },
    f => { f.deps.build = () => ({ command: ['node', 'tools/build-compile-wat.js'], status: 0 }); },
    f => { f.put('agreement.json', '{}'); },
    f => { fs.mkdirSync(f.config.directory); },
    f => { const build = f.deps.build; f.deps.build = () => { f.put('lib/runtime.js', 'during build'); return build(); }; },
  ]) {
    const f = fixture(t); change(f);
    await assert.rejects(f.admit());
    assert.equal(fs.existsSync(path.join(f.config.directory, 'pin.json')), false);
  }
});

test('launch argument overrides and uncertain child closure fail closed', async t => {
  const f = fixture(t), pin = await f.admit();
  assert.throws(() => pin.cliArgs(['--wasm=other']), /let pin supply/);
  assert.throws(() => pin.cliArgs(['--no-build']), /let pin supply/);
  const close = deferred(); pin.launch([], () => ({ closed: close.promise }));
  close.reject(Error('closure unknown')); await Promise.resolve();
  assert.throws(pin.cleanup, /all child scopes closed/);
  const g = fixture(t), other = await g.admit();
  assert.throws(() => other.launch([], () => ({})), /scope.closed/);
  assert.throws(other.cleanup, /all child scopes closed/);
});

test('package file links include target identity; directory links refuse', async t => {
  const f = fixture(t);
  f.put('node_modules/package/index.js', 'synthetic package');
  fs.symlinkSync('package/index.js', path.join(f.root, 'node_modules/link.js'));
  const pin = await f.admit(); pin.verify();
  f.put('node_modules/package/index.js', 'dependency drift');
  assert.throws(pin.postflight, /drift/);
  const g = fixture(t);
  fs.symlinkSync('../lib', path.join(g.root, 'node_modules/linked-directory'));
  await assert.rejects(g.admit(), /regular file required/);
});
