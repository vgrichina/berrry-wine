'use strict';
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const cp = require('node:child_process');
const a = require('node:assert/strict');
const T = require('../tools/recovery-metadata.cjs');
const {TransferPlanner, verifyPlan} = require('../tools/recovery-transfer-planner.cjs');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'transfer-planner-'));
let serial = 0;
const write = (name, data) => {
  const file = path.join(tmp, name); fs.writeFileSync(file, data); return {...T.pin(file), origin: file};
};
const planner = (files, options = {}) => new TransferPlanner({files,
  cacheDirectory: path.join(tmp, 'cache-' + serial++), ...options});
try {
  const leaf = write('leaf.bin', Buffer.alloc(65536, 7));
  const shared = write('shared.json', T.json({copies: Array(200).fill(leaf)}));
  const root = write('root.json', T.json({copies: Array(300).fill(shared)}));
  const c = planner([root, shared, leaf]); c.validateInputs(); c.add(root);
  a.equal(c.stats.references, 504); a.equal(c.stats.localReads, 3);
  a.equal(c.stats.jsonFiles, 2); a.equal(c.stats.gitReads, 0);
  a.equal(c.stats.bodyReads, 0); a.equal(c.stats.cacheReads, 2);
  a([...c.identities.values()].every(r => r.json === undefined), 'JSON bodies are disk bounded');
  const plan = c.plan(); a.equal(verifyPlan(plan).files, 3);
  a.equal(verifyPlan(plan).stats.jsonFiles, 0, 'output verification is a streaming flat proof');
  const bodyBound = planner([leaf], {maxBodyBytes: 1});
  a.throws(() => bodyBound.readBytes(leaf), /body byte bound/);
  a.throws(() => bodyBound.add(leaf), /failed closure/);
  a.deepEqual(plan.files, [leaf, root, shared].sort((x, y) => x.path < y.path ? -1 : 1));
  a.throws(() => c.add({...leaf, bytes: 0}), /conflicting/);
  a.throws(() => c.plan(), /failed closure/);

  const cyclic = planner([leaf]); const graph = {pin: leaf}; graph.self = graph;
  cyclic.scan(graph); cyclic.scan(graph);
  a.equal(cyclic.stats.localReads, 1); a.equal(cyclic.files.size, 1);
  // An edge seen late still validates its own expectation, even in a cycle.
  a.throws(() => cyclic.scan({graph, bad: {...leaf, sha256: '0'.repeat(64)}}), /conflicting/);
  const changedGraph = planner([leaf]), mutable = {pin: leaf}; mutable.self = mutable;
  changedGraph.scan(mutable); mutable.pin = {...leaf, bytes: 0};
  a.throws(() => changedGraph.scan(mutable), /conflicting/, 'later scans revalidate mutated declarations');
  const late = planner([leaf]); late.add(leaf, false);
  late.resolve = () => path.join(tmp, 'different');
  a.throws(() => late.add(leaf), /origin changed/);
  const expectedOrigin = planner([leaf]); expectedOrigin.resolve = () => path.join(tmp, 'different');
  a.throws(() => expectedOrigin.validateInputs(), /expected origin/);
  const drift = planner([leaf]); drift.add(leaf);
  fs.writeFileSync(leaf.origin, Buffer.alloc(leaf.bytes, 8));
  a.throws(() => drift.plan(), /origin changed after/);
  fs.writeFileSync(leaf.origin, Buffer.alloc(leaf.bytes, 7));
  const frozen = planner([leaf]); frozen.add(leaf);
  fs.utimesSync(leaf.origin, new Date(), new Date('2000-01-01'));
  a.throws(() => frozen.add(leaf), /frozen origin changed/);
  a.equal(frozen.stats.localReads, 1, 'a changed frozen origin is rejected before a second read');

  const raw = write('alias.bin', T.json({pin: leaf}));
  const jsonAlias = path.join(tmp, 'alias.json'); fs.linkSync(raw.origin, jsonAlias);
  const alias = {...raw, path: jsonAlias, origin: jsonAlias};
  const aliases = planner([raw, alias, leaf]); aliases.validateInputs(); aliases.add(alias);
  a.equal(aliases.stats.localReads, 2, 'hardlinked origin aliases freeze once');
  a.equal(aliases.stats.bodyReads, 0); a.equal(aliases.stats.jsonFiles, 1);
  a.throws(() => planner([raw, raw]), /unique exact/);
  const cacheTamper = planner([shared, leaf]); cacheTamper.validateInputs();
  const cached = [...cacheTamper.identities.values()].find(r => r.cacheFile);
  fs.writeFileSync(cached.cacheFile, 'invalid');
  a.throws(() => cacheTamper.add(shared), /JSON cache identity/);
  a.throws(() => planner([leaf], {maxBytes: 1}).validateInputs(), /byte bound/);
  a.throws(() => planner([root, shared, leaf], {maxReferences: 4}).add(root), /reference bound/);
  a.throws(() => planner([root, shared, leaf], {maxNodes: 1}).add(root), /traversal bound/);
  a.throws(() => planner([root, shared, leaf], {maxJsonBytes: 1}).add(root), /JSON byte bound/);
  const expired = planner([leaf]); expired.deadline = 0;
  a.throws(() => expired.add(leaf), /deadline/);

  // Real Git reads, including a non-JSON alias visited first. Argument arrays
  // preserve spaces, quotes, dollar substitutions and newlines literally.
  const repo = path.join(tmp, 'git'); fs.mkdirSync(repo);
  const git = args => cp.execFileSync('git', args, {cwd: repo, encoding: 'utf8'}).trim();
  git(['init', '-q']); git(['config', 'user.email', 'fixture@example.invalid']);
  git(['config', 'user.name', 'Fixture']);
  const hostile = 'name $(touch SENTINEL)\n\'quoted.json';
  fs.writeFileSync(path.join(repo, hostile), T.json({pin: leaf}));
  git(['add', '--', hostile]); git(['commit', '-qm', 'fixture']); const head = git(['rev-parse', 'HEAD']);
  const bytes = fs.readFileSync(path.join(repo, hostile));
  const origin = 'git:' + head + ':' + hostile;
  const g1 = {path: path.join(tmp, 'git.bin'), bytes: bytes.length, sha256: T.sha(bytes), origin};
  const g2 = {...g1, path: path.join(tmp, 'git.json')};
  const gc = planner([g1, g2, leaf], {gitRoot: repo}); gc.validateInputs();
  gc.scan(Array(1000).fill(g2));
  a.equal(gc.stats.gitReads, 1); a.equal(gc.stats.localReads, 1);
  a.equal(gc.stats.bodyReads, 0); a.equal(gc.stats.jsonFiles, 1);
  a(!fs.existsSync(path.join(repo, 'SENTINEL')));
  a.throws(() => planner([{...g1, origin: 'git:' + head + ':../escape'}]), /normalized origin/);
  a.throws(() => planner([{...leaf, path: tmp + '/x/../leaf.bin'}]), /unique exact/);
  const localHostile = write('local $(touch SENTINEL)\n".json', T.json({}));
  const hc = planner([localHostile]); hc.add(localHostile); a.equal(hc.plan().files.length, 1);
  a(!fs.existsSync(path.join(tmp, 'SENTINEL')));
  console.log('PASS recovery transfer planner: DAG, cycles, late identities/origins, disk cache, Git counts, aliases, hostile paths and finite bounds');
} finally { fs.rmSync(tmp, {recursive: true, force: true}); }
