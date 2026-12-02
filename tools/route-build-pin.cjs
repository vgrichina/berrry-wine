#!/usr/bin/env node
'use strict';

// Future-controller admission only. See docs/route-build-pin.md for the
// coordinated source ownership prerequisite; checksums are not a read lease.
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { spawn, spawnSync, execFileSync } = require('node:child_process');
const F = require('./watx-facts.js');
const L = require('./region-layout-hash.js');
const ROOT = path.resolve(__dirname, '..');
const SOURCE_PATHS = Object.freeze(['src', 'lib', 'tools', 'node_modules', 'host.js', 'test/run.js',
  'test/main-timing-waits.js', 'test/input-consumption-trace.js', 'test/runner-experiments.js',
  'test/runner-experiment-report.js', 'test/runner-win-census.js', 'test/cli-wave-callback-owner.js',
  'test/public-consumer-observer.js', 'test/main-scheduler-observer.js',
  'api_table.json', 'package.json', 'package-lock.json']);
const digest = bytes => crypto.createHash('sha256').update(bytes).digest('hex');
function identity(file) {
  if (!fs.lstatSync(file).isFile()) throw Error(`regular file required: ${file}`);
  const bytes = fs.readFileSync(file);
  return { bytes: bytes.length, sha256: digest(bytes) };
}
function same(a, b, label) {
  if (JSON.stringify(a) !== JSON.stringify(b)) throw Error(`${label} drift/mismatch`);
}
function relative(root, name) {
  if (!name || path.isAbsolute(name) || name.split(/[\\/]/).includes('..')) throw Error(`unsafe source path: ${name}`);
  return path.join(root, name);
}
function agreementAt(root, file) {
  const agreement = JSON.parse(fs.readFileSync(file));
  if (agreement.kind !== 'coordinated-source-read-ownership' || agreement.active !== true || !agreement.cohort || !agreement.boardReference ||
      !Array.isArray(agreement.owners) || !agreement.owners.length ||
      !Array.isArray(agreement.paths) || SOURCE_PATHS.some(p => !agreement.paths.includes(p)))
    throw Error('explicit coordinated source read-ownership agreement required');
  for (const name of agreement.paths) relative(root, name);
  return agreement;
}
function sources(root, agreement) {
  const files = {};
  function walk(name) {
    const file = relative(root, name), stat = fs.lstatSync(file);
    if (stat.isDirectory()) {
      for (const child of fs.readdirSync(file).sort()) walk(`${name}/${child}`);
    } else if (stat.isSymbolicLink()) {
      // Package executable links are common. Include both resolution and target
      // bytes; directory links refuse rather than creating an unaudited closure.
      files[name] = { link: fs.readlinkSync(file), target: fs.realpathSync(file), ...identity(fs.realpathSync(file)) };
    } else files[name] = identity(file);
  }
  for (const name of [...new Set(agreement.paths)].sort()) walk(name);
  return Object.fromEntries(Object.entries(files).sort(([a], [b]) => a.localeCompare(b)));
}
function runtime() {
  return { execPath: process.execPath, executable: identity(process.execPath), versions: process.versions,
    nodeOptions: process.env.NODE_OPTIONS || '', nodePath: process.env.NODE_PATH || '',
    regionMap: process.env.WINE_REGION_MAP || '' };
}
function mapIdentity(root, moduleFile, facts) {
  const mirror = path.join(root, 'lib/region-map.generated.js');
  if (process.env.WINE_REGION_MAP && path.resolve(process.env.WINE_REGION_MAP) !== mirror)
    throw Error('alternate region map unsupported by route pin');
  const matches = [...fs.readFileSync(mirror, 'utf8').matchAll(/\bconst LAYOUT_HASH = '([a-f0-9]{16})';/g)];
  const stamp = L.readSection(fs.readFileSync(moduleFile));
  if (matches.length !== 1 || stamp !== matches[0][1] ||
      !facts.module?.regions?.regions || L.layoutHash(facts.module.regions.regions) !== stamp)
    throw Error('module/facts/generated map identity mismatch');
  return { path: mirror, ...identity(mirror), layoutHash: stamp };
}
function gitEvidence(root, directory, names) {
  const git = args => execFileSync('git', args, { cwd: root, maxBuffer: 32 * 1024 * 1024 });
  const commit = git(['rev-parse', 'HEAD']).toString().trim();
  fs.writeFileSync(path.join(directory, 'source.diff'), git(['diff', '--binary', 'HEAD', '--', ...names]));
  const untracked = git(['ls-files', '--others', '--exclude-standard', '-z', '--', ...names]).toString().split('\0').filter(Boolean);
  const patches = untracked.map(name => {
    const result = spawnSync('git', ['diff', '--no-index', '--binary', '--', '/dev/null', name],
      { cwd: root, maxBuffer: 32 * 1024 * 1024 });
    if (result.error || result.status !== 1) throw Error(`cannot archive new-file patch: ${name}`);
    return result.stdout;
  });
  fs.writeFileSync(path.join(directory, 'new-files.patch'), Buffer.concat(patches));
  return { commit, diff: identity(path.join(directory, 'source.diff')),
    newFiles: identity(path.join(directory, 'new-files.patch')) };
}

// Called only by the flock child in production. Injection is for disposable
// synthetic tests, never a way for a controller to import an old build receipt.
function pinLocked(config, deps = {}) {
  const root = path.resolve(config.root || ROOT), directory = path.resolve(config.directory);
  const agreementFile = path.resolve(config.agreementFile);
  const agreement = agreementAt(root, agreementFile);
  const disk = fs.statfsSync(root);
  if (disk.bavail * disk.bsize < 6000000000) throw Error('route admission requires at least 6GB free disk');
  fs.mkdirSync(directory); // exclusive: never reuse someone else's directory
  const before = sources(root, agreement), host = runtime();
  const started = new Date().toISOString();
  const log = path.join(directory, 'full-build.log');
  let receipt;
  if (deps.build) receipt = deps.build();
  else {
    const fd = fs.openSync(log, 'wx');
    let result;
    try { result = spawnSync('bash', ['tools/build.sh'], { cwd: root, stdio: ['ignore', fd, fd], timeout: 600000 }); }
    finally { fs.closeSync(fd); }
    receipt = { command: ['bash', 'tools/build.sh'], status: result.status, signal: result.signal,
      error: result.error?.message || null, log: identity(log) };
  }
  receipt = { ...receipt, started, ended: new Date().toISOString(), scope: 'FULL' };
  fs.writeFileSync(path.join(directory, 'full-build.json'), JSON.stringify(receipt, null, 2));
  if (receipt.status !== 0 || receipt.signal || receipt.error ||
      JSON.stringify(receipt.command) !== JSON.stringify(['bash', 'tools/build.sh']))
    throw Error('successful FULL build receipt required');
  same(sources(root, agreement), before, 'source during full build');
  const canonicalModule = path.join(root, 'build/wine-assembly.wasm');
  const canonicalFacts = path.join(root, 'build/watx-facts.json');
  const verified = F.verifyBuildProvenance({ root, file: canonicalFacts, moduleFile: canonicalModule });
  const moduleFile = path.join(directory, 'module.wasm'), factsFile = path.join(directory, 'facts.json');
  for (const file of [canonicalModule, canonicalFacts]) {
    identity(file);
    if (fs.statSync(file).dev !== fs.statSync(directory).dev) throw Error('pin requires same-device hard links');
  }
  fs.linkSync(canonicalModule, moduleFile);
  fs.linkSync(canonicalFacts, factsFile);
  F.verifyBuildProvenance({ root, file: factsFile, moduleFile });
  const manifest = { version: 1, root, directory, agreementFile, agreement: identity(agreementFile),
    receipt, receiptFile: identity(path.join(directory, 'full-build.json')),
    moduleFile, factsFile, module: identity(moduleFile), facts: identity(factsFile),
    compiler: verified.facts.compiler, inputs: verified.facts.inputs, build: verified.facts.build,
    source: before, runtime: host, map: mapIdentity(root, moduleFile, verified.facts),
    git: (deps.gitEvidence || gitEvidence)(root, directory, agreement.paths) };
  same(sources(root, agreement), before, 'source before admission');
  fs.writeFileSync(path.join(directory, 'pin.json'), JSON.stringify(manifest, null, 2), { flag: 'wx' });
  return manifest;
}

async function admit(config, deps = {}) {
  const root = path.resolve(config.root || ROOT);
  const normalized = { ...config, root, directory: path.resolve(config.directory), agreementFile: path.resolve(config.agreementFile) };
  // Only test injection can bypass the real flock+FULL build child.
  if (deps.runLocked) await deps.runLocked(() => pinLocked(normalized, deps));
  else await new Promise((resolve, reject) => {
    const child = spawn('flock', ['-w', '2400', '/tmp/wine-build.lock', process.execPath, __filename,
      '--locked', JSON.stringify(normalized)], { cwd: root, stdio: ['ignore', 'inherit', 'inherit'] });
    child.once('error', reject);
    child.once('close', (code, signal) => code === 0 && !signal ? resolve() : reject(Error(`build admission failed: ${code}/${signal}`)));
  }); // flock process CLOSED before a controller can request a gameplay slot
  return openPin(normalized.directory);
}

function openPin(directory) {
  directory = path.resolve(directory);
  const manifestFile = path.join(directory, 'pin.json');
  const manifestIdentity = identity(manifestFile), manifest = JSON.parse(fs.readFileSync(manifestFile));
  if (manifest.version !== 1 || manifest.directory !== directory) throw Error('invalid pin manifest');
  const pending = new Set();
  let cleaned = false;
  function verify() {
    if (cleaned) throw Error('pin already cleaned');
    same(identity(manifestFile), manifestIdentity, 'manifest');
    same(identity(path.join(directory, 'full-build.json')), manifest.receiptFile, 'FULL build receipt');
    if (manifest.receipt.scope !== 'FULL' || manifest.receipt.status !== 0 || manifest.receipt.signal || manifest.receipt.error)
      throw Error('successful FULL build receipt required');
    same(identity(manifest.agreementFile), manifest.agreement, 'source agreement');
    const agreement = agreementAt(manifest.root, manifest.agreementFile);
    same(sources(manifest.root, agreement), manifest.source, 'source/runtime/map');
    same(runtime(), manifest.runtime, 'Node runtime');
    same(identity(manifest.moduleFile), manifest.module, 'pinned module');
    same(identity(manifest.factsFile), manifest.facts, 'pinned facts');
    const verified = F.verifyBuildProvenance({ root: manifest.root, file: manifest.factsFile, moduleFile: manifest.moduleFile });
    same(mapIdentity(manifest.root, manifest.moduleFile, verified.facts), manifest.map, 'region map');
    return manifest;
  }
  function cliArgs(args) {
    verify();
    if (args.some(a => a === '--wasm' || a.startsWith('--wasm=') || a === '--no-build' || a.startsWith('--no-build=')))
      throw Error('controller must let pin supply --no-build/--wasm');
    return ['--no-build', `--wasm=${manifest.moduleFile}`, ...args];
  }
  // start is synchronous and must register the entire process scope's close
  // promise (children + pipes), not merely its root's exit event.
  function launch(args, start) {
    const pinnedArgs = cliArgs(args);
    const token = {};
    pending.add(token);
    const scope = start(pinnedArgs, { ...process.env, WINE_ASSEMBLY_WASM: manifest.moduleFile });
    if (!scope?.closed || typeof scope.closed.then !== 'function') throw Error('launch requires scope.closed promise');
    // A rejected close does not prove closure: retain the pin, fail closed.
    scope.closed.then(() => pending.delete(token), () => {});
    return scope;
  }
  function cleanup() {
    if (pending.size) throw Error('pin cleanup requires all child scopes closed');
    if (cleaned) return;
    // Only unlink our two names. Never chmod or write their shared inodes.
    for (const file of ['module.wasm', 'facts.json']) fs.unlinkSync(path.join(directory, file));
    cleaned = true;
  }
  verify();
  return { manifest, verify, postflight: verify, cliArgs, launch, cleanup };
}

module.exports = { admit, openPin, SOURCE_PATHS, pinLocked };
if (require.main === module) {
  try {
    if (process.argv.length !== 4 || process.argv[2] !== '--locked') throw Error('Use admit() from a future controller; see docs/route-build-pin.md');
    pinLocked(JSON.parse(process.argv[3]));
  } catch (error) { console.error(error.message); process.exitCode = 1; }
}
