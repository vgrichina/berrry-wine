'use strict';
// All fixtures are tiny synthetic files in an owned disk-backed OS temp dir.
// This tracked test never consumes retained runtime evidence.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const cp = require('node:child_process');
const C = require('../tools/corpus-hotpaths.cjs');
const root = path.resolve(__dirname, '..');
const h = 'a'.repeat(64), moduleHash = 'b'.repeat(64);
function fixture(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'wine-corpus-hotpaths-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const write = (p, x) => { fs.mkdirSync(path.dirname(path.join(dir, p)), { recursive: true }); fs.writeFileSync(path.join(dir, p), typeof x === 'string' ? x : JSON.stringify(x)); };
  const read = p => JSON.parse(fs.readFileSync(path.join(dir, p)));
  const files = new Set();
  const seal = (p, x) => { write(p, x); files.add(p); };
  const manifest = () => write('manifest.json', [...files].map(p => {
    const bytes = fs.readFileSync(path.join(dir, p)); return { path: p, size: bytes.length, sha256: C.sha(bytes) };
  }));
  const map = { moduleSha256: moduleHash, functions: [{ index: 0, imported: false, names: ['$uop_fast'], sourceName: '$uop_fast' }] };
  seal('map.json', map);
  const facts = { compiler: h, inputs: { 'main.watx': h }, module: { functions: [{ index: 0, name: '$uop_fast' }] } };
  seal('compiler-facts.json', facts);
  const binding = { status: 'PASS', moduleSha256: moduleHash, baseSha256: h, nameMapSha256: C.sha(JSON.stringify(map)),
    factsSha256: C.sha(JSON.stringify(facts)), sourceCommit: 'c'.repeat(40), sourcePatchSha256: h,
    compilerSha256: h, allSourceInputsMatch: 1, allOriginalCodeBodiesIdentical: 1 };
  seal('binding.json', binding);
  const plan = { repeats: 1, binding, files: [{ local: '/retained/wasm-replay-profile.cjs', sha256: h }], games: [] };
  const reports = [];
  for (const app of ['alpha', 'beta']) {
    const recipe = { schemaVersion: 1, kind: 'game-measurement', app, work: { startBatch: 1, endBatch: 2 } };
    write('suite/' + app + '/recipe.json', recipe);
    const expected = { firstMark: 1, lastMark: 2, runCalls: 1, hash: [1, 2], counts: { xcalls: 2, icalls: 3, mem: 0, memBytes: 0, insts: 1 } };
    plan.games.push({ app, recipeSha256: C.sha(JSON.stringify(recipe)), moduleSha256: moduleHash, recordingSha256: h, snapshotSha256: h, work: recipe.work, expected });
    for (const engine of ['v8', 'sm']) {
      const label = app + '-' + engine + '-sampled-0', enginePid = 100 + reports.length;
      // Alpha has two samples with differing periods: 25% Wasm, 75% UNKNOWN.
      // Beta has 100 samples: 90% Wasm. Pooled share must be 100/140.
      const wasm = engine === 'v8' ? (app === 'alpha' ? [10] : Array(90).fill(1)) : [];
      const unknown = engine === 'sm' ? [30] : app === 'alpha' ? [30] : Array(10).fill(1);
      const rows = [];
      if (wasm.length) rows.push({ name: '$uop_fast', category: 'wasm', samples: wasm.length, period: wasm.reduce((a, b) => a + b, 0) });
      rows.push({ name: '[unknown]', category: 'unattributed', samples: unknown.length, period: unknown.reduce((a, b) => a + b, 0) });
      const samples = wasm.length + unknown.length, period = rows.reduce((n, r) => n + r.period, 0);
      const raw = 'profiles/' + label + '/samples.txt';
      seal(raw, [...wasm.map(n => [n, 'wasm-function[0]']), ...unknown.map(n => [n, '[unknown]'])].map(([n, name]) =>
        `engine ${enginePid}/${enginePid} 1.500000: ${n} cpu-clock:u: aabb ${name} (jit)`).join('\n') + '\n');
      const receipt = { config: { engine, mode: 'sampled', start: 1, end: 2, instances: 1 }, moduleSha256: moduleHash,
        logSha256: h, collectorSha256: h, enginePid, executableSha256: h,
        boundaries: [{ value: 1, action: 'enable', afterMonotonicNs: '1000000000' }, { value: 2, action: 'disable', beforeMonotonicNs: '2000000000' }],
        custody: Array.from({ length: 2 }, () => ({ pid: enginePid, executableSha256: h, startToken: '42', descendants: [] })),
        termination: { status: 0, signal: null }, replay: { ok: true, hash: { ok: true, recorded: [1, 2], replayed: [1, 2] }, hashMode: 'full',
          settings: [], looseMismatches: {}, flushed: false, ...expected } };
      // The replay hash contract is an object; expected.hash is the two-word plan value.
      receipt.replay.hash = { ok: true, recorded: [1, 2], replayed: [1, 2] };
      seal('profiles/' + label + '/receipt.json', receipt);
      reports.push({ app, engine, samples, period, rows, profiles: [{ label, enginePid, begin: '1000000000', end: '2000000000', edgeSamples: 0, samples, period, rows, raw }] });
    }
  }
  write('suite/prepared/recipe.json', { schemaVersion: 1, kind: 'game-preparation', app: 'prepared' });
  fs.mkdirSync(path.join(dir, 'suite/missing'), { recursive: true });
  seal('plan.json', plan);
  seal('analysis.json', { schemaVersion: 1, kind: 'real-native-cpu-samples', synthetic: false, countWeighting: false, reports });
  seal('verification.json', { status: 'PASS', profileReports: 4, strictTrials: 12 });
  manifest();
  const options = Object.fromEntries(['suite', 'analysis', 'plan', 'map', 'binding', 'manifest', 'verification', 'out'].map(k =>
    [k, path.join(dir, k === 'suite' ? 'suite' : k === 'out' ? 'report.md' : k + '.json')]));
  options.counts = [];
  return { dir, options, read, write, seal, manifest };
}
function change(f, p, mutate) { const x = f.read(p); mutate(x); f.seal(p, x); f.manifest(); }

test('period normalization retains UNKNOWN and uses periods rather than sample counts', () => {
  const rows = C.normalize([{ category: 'wasm', name: '$f', samples: 3, period: 10 },
    { category: 'unattributed', name: '[unknown]', samples: 1, period: 30 }], 4, 40);
  assert.equal(rows.find(r => r.name === '$f').share, 0.25);
  assert.equal(rows.find(r => r.category === 'unattributed').share, 0.75);
  assert.throws(() => C.normalize(rows.filter(r => r.category !== 'unattributed'), 4, 40), /UNKNOWN/);
  assert.throws(() => C.normalize([{ ...rows[0], share: 1 }, rows[1]], 4, 40), /share/);
  assert.throws(() => C.normalize([{ ...rows[0], share: 0.5 }, { ...rows[0], share: 0.5 }], 2, 60), /duplicate/);
});
test('raw native profiles, pooled periods, unsupported SM and missing suite coverage', t => {
  const f = fixture(t), d = C.load(f.options), report = C.render(d, 'COMMAND');
  assert.equal(d.candidates.length, 1);
  assert.equal(d.candidates[0].score, 100 / 140);
  assert.equal(d.candidates[0].period, 100);
  assert.equal(d.candidates[0].wholePeriod, 140);
  assert.equal(d.candidates[0].affected.length, 2);
  assert.equal(d.reports.filter(r => r.engine === 'sm').every(r => !r.mappingSupported && r.rows[0].share === 1), true);
  assert.equal(d.suite.length, 4);
  assert.match(report, /2 of 4/);
  assert.match(report, /`missing` \| missing recipe/);
  assert.match(report, /`prepared` \| game-preparation.*missing/);
  assert.match(report, /UNKNOWN/);
  assert.match(report, /71.43%/);
  assert.match(report, /2 mapped V8 reports; 2 captures; 140 whole period ns/);
  assert.match(report, /All SpiderMonkey reports and unsupported V8 reports are excluded/);
  assert.match(report, /All supplied frequency dimensions are missing/);
});
test('pooled score includes unobserved leaves as zero and excludes unsupported engines', () => {
  const report = (app, share, observed) => ({ app, engine: 'v8', mappingSupported: true,
    period: 500, profiles: Array(5).fill({}), rows: observed ? [{ name: '$f', category: 'wasm', period: share * 500, share, observed }] : [] });
  const r = C.rankShared([report('a', 0.6, 5), report('b', 0.3, 4), report('c', 0, 0),
    { ...report('d', 1, 5), mappingSupported: false }, { ...report('a', 1, 5), engine: 'sm' }]);
  assert.equal(r.length, 1); assert.equal(r[0].score, 0.3); assert.equal(r[0].wholePeriod, 1500);
  assert.equal(r[0].perGame.length, 3); assert.equal(r[0].perGame[2].period, 0);
  assert.equal(C.rankShared([report('a', 0.6, 5), report('b', 0.3, 3)]).length, 0);
});

// Authored periods, not measurements. Five captures per game with equal sample
// counts expose the priority reversal hidden by equal-game averaging.
function pooledReports() {
  return [['short', 8, 1, 1], ['long', 10, 70, 20]].map(([app, f, g, unknown]) => {
    const whole = f + g + unknown;
    const rows = [['$f', 'wasm', f], ['$g', 'wasm', g], ['[unknown]', 'unattributed', unknown]]
      .map(([name, category, period]) => ({ name, category, period, samples: 1 }));
    return { app, engine: 'v8', mappingSupported: true, period: whole * 5, samples: 15,
      profiles: Array.from({ length: 5 }, () => ({ period: whole, samples: 3, rows })),
      rows: C.normalize(rows.map(r => ({ ...r, period: r.period * 5, samples: 5 })), 15, whole * 5)
        .map(r => ({ ...r, observed: 5 })) };
  });
}
test('unequal whole periods rank g71/110 above f18/110 across five captures', () => {
  const reports = pooledReports(), candidates = C.rankShared(reports);
  assert.deepEqual(candidates.map(c => c.name), ['$g', '$f']);
  assert.deepEqual(candidates.map(c => c.score), [71 / 110, 18 / 110]);
  assert.deepEqual(candidates.map(c => [c.period, c.wholePeriod]), [[355, 550], [90, 550]]);
  assert.ok((0.8 + 0.1) / 2 > (0.1 + 0.7) / 2, 'old equal-game priority is reversed');
  assert.equal(reports.reduce((n, r) => n + r.rows.find(f => f.category === 'unattributed').period, 0), 105);
  assert.deepEqual(C.rankShared([...reports].reverse()), candidates);
  assert.deepEqual(C.rankShared(reports.map(r => ({ ...r, samples: 15000,
    rows: r.rows.map(f => ({ ...f, samples: f.samples * 1000 })) }))), candidates);
  const d = { suite: reports.map(r => ({ app: r.app, kind: 'game-measurement' })), reports, candidates,
    frequencies: [], repeats: 5, strictTrials: 60, names: new Map([['$f', 0], ['$g', 1]]),
    binding: {}, refs: [] };
  const rendered = C.render(d, 'SYNTHETIC');
  assert.match(rendered, /2 mapped V8 reports; 10 captures; 550 whole period ns/);
  assert.match(rendered, /64.55% \| 355 \/ 550/);
  assert.match(rendered, /16.36% \| 90 \/ 550/);
  assert.doesNotMatch(rendered, /Equal-game mean|Score = arithmetic mean/);
});
test('persistence gates candidates without changing the common denominator; ties use exact name', () => {
  const reports = pooledReports();
  reports[0].rows.find(r => r.name === '$f').observed = 3;
  assert.deepEqual(C.rankShared(reports).map(c => c.name), ['$g']);
  reports[0].rows.find(r => r.name === '$f').observed = 4;
  assert.equal(C.rankShared(reports).length, 2);
  reports[0].rows.find(r => r.name === '$g').period = 8 * 5;
  reports[1].rows.find(r => r.name === '$g').period = 10 * 5;
  assert.deepEqual(C.rankShared(reports).map(c => c.name), ['$f', '$g']);
  assert.deepEqual(C.rankShared([]), []);
});
test('unsupported V8 whole UNKNOWN is disclosed but never silently pooled', t => {
  const f = fixture(t);
  change(f, 'analysis.json', a => {
    const r = a.reports[0], row = { name: '[unknown]', category: 'unattributed', samples: 2, period: 40 };
    r.rows = [row]; r.profiles[0].rows = [row];
  });
  f.seal('profiles/alpha-v8-sampled-0/samples.txt', [10, 30].map(n =>
    `engine 100/100 1.500000: ${n} cpu-clock:u: aabb [unknown] (jit)`).join('\n') + '\n');
  f.manifest();
  const d = C.load(f.options), rendered = C.render(d, 'SYNTHETIC');
  assert.equal(d.reports.find(r => r.app === 'alpha' && r.engine === 'v8').rows[0].share, 1);
  assert.equal(d.candidates.length, 0, 'only one mapped game cannot pass persistence');
  assert.match(rendered, /1 mapped V8 reports; 1 captures; 100 whole period ns/);
  assert.match(rendered, /Unsupported V8 reports excluded from the shared denominator: `alpha` \(40 whole period ns\)/);
  assert.match(rendered, /Unprofiled suite entries have missing coverage and no invented denominator/);
});
test('rejects analysis and raw evidence hash tampering', t => {
  const f = fixture(t); fs.appendFileSync(f.options.analysis, ' ');
  assert.throws(() => C.load(f.options), /unsealed\/size mismatch/);
  f.manifest();
  fs.appendFileSync(path.join(f.dir, 'profiles/alpha-v8-sampled-0/samples.txt'), 'x');
  assert.throws(() => C.load(f.options), /unsealed\/size mismatch/);
});
test('rejects wrong names even when manifest and binding hashes are updated', t => {
  const f = fixture(t), map = f.read('map.json'); map.functions[0].names = ['$wrong']; f.seal('map.json', map);
  const binding = f.read('binding.json'); binding.nameMapSha256 = C.sha(JSON.stringify(map)); f.seal('binding.json', binding);
  const plan = f.read('plan.json'); plan.binding = binding; f.seal('plan.json', plan); f.manifest();
  assert.throws(() => C.load(f.options), /compiler function name mismatch/);
});
for (const [label, file, mutate, pattern] of [
  ['synthetic source', 'analysis.json', a => { a.synthetic = true; }, /analysis schema/],
  ['count-weighted source', 'analysis.json', a => { a.countWeighting = true; }, /analysis schema/],
  ['missing engine', 'analysis.json', a => { a.reports.pop(); }, /missing game\/engine/],
  ['duplicate engine', 'analysis.json', a => { a.reports.push(a.reports[0]); }, /duplicate game\/engine/],
  ['duplicate plan', 'plan.json', a => { a.games.push(a.games[0]); }, /duplicate planned game/],
  ['duplicate capture label', 'analysis.json', a => { a.reports[1].profiles[0].label = a.reports[0].profiles[0].label; }, /duplicate profile label/],
  ['unknown game', 'analysis.json', a => { a.reports[0].app = 'unknown'; }, /unknown report/],
  ['module mismatch', 'profiles/alpha-v8-sampled-0/receipt.json', a => { a.moduleSha256 = h; }, /provenance mismatch/],
  ['non-full hash', 'profiles/alpha-v8-sampled-0/receipt.json', a => { a.replay.hashMode = 'quick'; }, /non-strict/],
  ['wrong hash', 'profiles/alpha-v8-sampled-0/receipt.json', a => { a.replay.hash.replayed = [1, 3]; }, /hash mismatch/],
  ['wrong window', 'profiles/alpha-v8-sampled-0/receipt.json', a => { a.config.end = 3; }, /window mismatch/],
  ['wrong engine identity', 'profiles/alpha-v8-sampled-0/receipt.json', a => { a.custody[1].startToken = '43'; }, /identity mismatch/],
  ['missing UNKNOWN', 'analysis.json', a => { a.reports[0].rows.pop(); }, /UNKNOWN/],
  ['unsafe profile path', 'analysis.json', a => { a.reports[0].profiles[0].raw = '../escape'; }, /raw path mismatch/],
  ['wrong raw attribution', 'analysis.json', a => { a.reports[0].profiles[0].rows[0].name = '$wrong'; }, /raw sample attribution/],
  ['changed measured recipe', 'plan.json', a => { a.games[0].recipeSha256 = h; }, /measured suite recipe/]
]) test('rejects ' + label, t => {
  const f = fixture(t); change(f, file, mutate); assert.throws(() => C.load(f.options), pattern);
});
test('rejects the same PID and boundary observation under a different capture label', t => {
  const f = fixture(t), p = 'profiles/alpha-sm-sampled-0/receipt.json';
  change(f, p, r => { r.enginePid = 100; r.custody.forEach(c => { c.pid = 100; }); });
  change(f, 'analysis.json', a => { a.reports[1].profiles[0].enginePid = 100; });
  assert.throws(() => C.load(f.options), /duplicate profile observation/);
});
test('rejects missing measured recipe and duplicate/app-mismatched suite games', t => {
  const f = fixture(t); fs.unlinkSync(path.join(f.dir, 'suite/alpha/recipe.json'));
  assert.throws(() => C.load(f.options), /measured suite recipe/);
  f.write('suite/z/recipe.json', { schemaVersion: 1, kind: 'game-preparation', app: 'beta' });
  assert.throws(() => C.suiteEntries(f.options.suite), /duplicate suite game/);
});
test('retains independently bound frequency views without affecting CPU ranking', t => {
  const f = fixture(t), before = C.load(f.options).candidates;
  const hist = { window: { start: 1, stop: 2 }, thread: 'all', collection: { complete: true, allThreads: true,
    execution: 'cooperative', errors: [], window: { start: 1, stop: 2 }, instances: [0] }, blockDrops: 0,
    ops: 2, handlers: [[0, 2]], blockHits: 2, blocks: [['1000', 2]], distinct: 1,
    api: { window: { start: 1, stop: 2 }, total: 3, counterTotal: 3, rows: [['ExampleApi', 3]] },
    uop: { attribution: 'unknown', blocks: 0, enters: 0, byInstance: [{ tid: 0, blocks: 0, enters: 0, blockDrops: 0, apiCalls: 3 }] } };
  f.write('counts/histogram.json', hist); f.write('counts/handlers.wat', '$th_example ;; 0\n');
  f.write('counts/snapshot', 'synthetic snapshot bytes'); f.write('counts/replay', 'synthetic replay bytes');
  const ref = p => ({ path: p, sha256: C.sha(fs.readFileSync(path.join(f.dir, 'counts', p))) });
  const binding = { schemaVersion: 1, kind: 'fixed-window-count-source', synthetic: false, app: 'alpha', reviewedBy: 'synthetic test',
    actualCpuAttribution: null, cpuReceipt: null, identity: { snapshotTwin: h },
    scope: { allThreads: true, execution: 'cooperative', overlap: 'disjoint', startBatch: 1, endBatch: 2 },
    snapshot: ref('snapshot'), replay: ref('replay'), sources: { histogram: ref('histogram.json'), handlerTable: ref('handlers.wat'), loopClasses: null, apiLog: null } };
  f.write('counts/manifest.json', { schemaVersion: 1, profiles: [binding] }); f.options.counts = [path.join(f.dir, 'counts/manifest.json')];
  const d = C.load(f.options); assert.deepEqual(d.candidates, before);
  assert.equal(d.frequencies[0].views.api.denominator, 3);
  assert.equal(d.frequencies[0].views.block.rows[0][0], 'alpha:0x1000');
  assert.match(C.render(d, 'COMMAND'), /ExampleApi/);
  f.options.counts.push(f.options.counts[0]); assert.throws(() => C.load(f.options), /duplicate frequency game/);
  f.options.counts.pop(); binding.sources.histogram.sha256 = h;
  f.write('counts/manifest.json', { schemaVersion: 1, profiles: [binding] });
  assert.throws(() => C.load(f.options), /SHA-256 mismatch/);
});
test('deterministic CLI regeneration, explicit paths and input overwrite protection', t => {
  const f = fixture(t), args = Object.entries(f.options).filter(([k]) => k !== 'counts').map(([k, v]) => '--' + k + '=' + v);
  const run = a => cp.spawnSync(process.execPath, ['tools/corpus-hotpaths.cjs', ...a], { cwd: root, encoding: 'utf8', timeout: 10000 });
  const a = run(args); assert.equal(a.status, 0, a.stderr); const first = fs.readFileSync(f.options.out);
  const b = run(args); assert.equal(b.status, 0, b.stderr); assert.deepEqual(fs.readFileSync(f.options.out), first);
  assert.equal(a.stdout, b.stdout);
  const initial = fs.readFileSync(f.options.analysis);
  const c = run(args.map(s => s.startsWith('--out=') ? '--out=' + f.options.analysis : s));
  assert.equal(c.status, 1); assert.match(c.stderr, /overlaps input/); assert.deepEqual(fs.readFileSync(f.options.analysis), initial);
  assert.equal(run(args.filter(s => !s.startsWith('--plan='))).status, 1);
});

test('frozen explicit inventory regenerates independently of later live suite changes', t => {
  const f = fixture(t), inventory = path.join(f.dir, 'inventory.json');
  C.captureInventory(f.options.suite, inventory);
  f.options.suite = inventory;
  const initial = C.render(C.load(f.options), 'COMMAND');
  f.write('suite/later/recipe.json', { schemaVersion: 1, kind: 'game-preparation', app: 'later' });
  f.write('suite/alpha/recipe.json', { schemaVersion: 1, kind: 'game-preparation', app: 'alpha' });
  assert.equal(C.render(C.load(f.options), 'COMMAND'), initial);
  assert.match(initial, /Frozen metadata captured/);
  assert.equal(C.load(f.options).suite.length, 4);
  const x = JSON.parse(fs.readFileSync(inventory)); x.entries.push(x.entries[0]);
  fs.writeFileSync(inventory, JSON.stringify(x));
  assert.throws(() => C.load(f.options), /duplicate\/invalid inventory game/);
});

// Exercise the real packer/verifier contract, with opaque remote member names.
function archiveFixture(f, select = p => p.endsWith('/samples.txt')) {
  const { packClosedEvidence } = require('../tools/wasm-replay-profile.cjs');
  const rows = f.read('manifest.json').filter(e => select(e.path));
  const files = rows.map(e => ({ file: path.join(f.dir, e.path), path: '/closed/trial/' + e.path,
    bytes: e.size, sha256: e.sha256 }));
  const output = path.join(f.dir, 'closed.warpce');
  const v = packClosedEvidence({ files, output, maxBytes: 100000, guardBytes: 1500000000 });
  const spec = { schemaVersion: 1, kind: 'corpus-closed-evidence', archives: [{ path: 'closed.warpce',
    bytes: v.bytes, sha256: v.sha256, members: rows.map(e => ({ path: e.path, member: '/closed/trial/' + e.path })) }] };
  f.write('archives.json', spec); f.options.archives = path.join(f.dir, 'archives.json');
  for (const e of rows) fs.unlinkSync(path.join(f.dir, e.path));
  return { spec, output, save: () => f.write('archives.json', spec) };
}
test('archive-only samples: old disk-only path fails; streaming path preserves exact CPU and UNKNOWN', t => {
  const f = fixture(t), before = C.load(f.options), a = archiveFixture(f);
  assert.throws(() => C.load({ ...f.options, archives: undefined }), /ENOENT/);
  const originalRead = fs.readFileSync;
  let after;
  try {
    fs.readFileSync = function(file, ...args) {
      assert.notEqual(file, a.output, 'archive must use bounded reads');
      assert.ok(!String(file).endsWith('/samples.txt'), 'raw samples must stay absent');
      return originalRead.call(this, file, ...args);
    };
    after = C.load(f.options);
  } finally { fs.readFileSync = originalRead; }
  for (const k of ['reports', 'candidates', 'strictTrials', 'suite', 'frequencies']) assert.deepEqual(after[k], before[k]);
  assert.equal(after.reports.find(r => r.engine === 'sm').rows[0].share, 1);
  assert.ok(after.refs.some(r => r.path === a.output && r.sha256 === a.spec.archives[0].sha256));
  assert.equal(fs.existsSync(path.join(f.dir, 'profiles/alpha-v8-sampled-0/samples.txt')), false);
  const args = Object.entries(f.options).filter(([k]) => k !== 'counts').map(([k, v]) => '--' + k + '=' + v);
  const run = out => cp.spawnSync(process.execPath, ['tools/corpus-hotpaths.cjs', ...args.filter(x => !x.startsWith('--out=')), '--out=' + out],
    { cwd: root, encoding: 'utf8', timeout: 10000 });
  assert.equal(run(f.options.out).status, 0);
  assert.match(fs.readFileSync(f.options.out, 'utf8'), /closed.warpce/);
  const bytes = fs.readFileSync(a.output);
  assert.match(run(a.output).stderr, /overlaps input/);
  assert.deepEqual(fs.readFileSync(a.output), bytes);
});
test('archive metadata members retain binding and facts identity without extracted files', t => {
  const f = fixture(t), before = C.load(f.options);
  archiveFixture(f, () => true);
  assert.deepEqual(C.load(f.options).reports, before.reports);
});
for (const mode of ['missing archive', 'truncated', 'corrupt', 'outer hash', 'outer size', 'missing member', 'wrong member', 'missing mapping', 'duplicate', 'unsafe path', 'logical size', 'logical SHA']) {
  test('archive input rejects ' + mode, t => {
    const f = fixture(t), a = archiveFixture(f), row = a.spec.archives[0];
    if (mode === 'missing archive') fs.unlinkSync(a.output);
    if (mode === 'truncated') fs.truncateSync(a.output, row.bytes - 1);
    if (mode === 'corrupt') { const b = fs.readFileSync(a.output); b[b.length - 1] ^= 1; fs.writeFileSync(a.output, b); row.sha256 = C.sha(b); }
    if (mode === 'outer hash') row.sha256 = h;
    if (mode === 'outer size') row.bytes++;
    if (mode === 'missing member') row.members[0].member = '/absent';
    if (mode === 'wrong member') row.members[0].member = row.members[1].member;
    if (mode === 'missing mapping') row.members.shift();
    if (mode === 'duplicate') row.members.push(row.members[0]);
    if (mode === 'unsafe path') row.members[0].path = '../analysis.json';
    if (mode === 'logical size' || mode === 'logical SHA') {
      const m = f.read('manifest.json'); m.find(e => e.path === row.members[0].path)[mode === 'logical size' ? 'size' : 'sha256'] = mode === 'logical size' ? 1 : h;
      f.write('manifest.json', m);
    }
    a.save(); assert.throws(() => C.load(f.options), /ENOENT|retention|archive/);
  });
}
for (const [label, file, mutate, pattern] of [
  ['incomplete repetitions', 'plan.json', x => { x.repeats = 5; }, /missing profile repetitions/],
  ['missing engine', 'analysis.json', x => { x.reports.pop(); }, /missing game\/engine/],
  ['failed trial', 'profiles/alpha-v8-sampled-0/receipt.json', x => { x.termination.status = 1; }, /failed profile process/],
  ['UNKNOWN trial exit', 'profiles/alpha-v8-sampled-0/receipt.json', x => { x.termination.status = null; }, /failed profile process/],
  ['UNKNOWN omission', 'analysis.json', x => { x.reports[0].rows.pop(); }, /UNKNOWN/],
  ['false attribution', 'analysis.json', x => { x.reports[0].profiles[0].rows[0].name = '$invented'; }, /raw sample attribution/],
  ['foreign PID', 'profiles/alpha-v8-sampled-0/samples.txt', null, /raw sample totals/]
]) test('archive verification cannot promote ' + label, t => {
  const f = fixture(t);
  if (mutate) change(f, file, mutate);
  else { f.seal(file, fs.readFileSync(path.join(f.dir, file), 'utf8').replace('100/100', '999/999')); f.manifest(); }
  archiveFixture(f, p => p.endsWith('/samples.txt') || p.endsWith('/receipt.json'));
  assert.throws(() => C.load(f.options), pattern);
});
test('streaming handles split UTF-8/chunks, next-line leaves, edges and final line without newline', t => {
  const f = fixture(t), p = 'profiles/alpha-v8-sampled-0/samples.txt';
  const old = fs.readFileSync(path.join(f.dir, p), 'utf8');
  // Padding places a multibyte character over the 256KiB archive boundary.
  const padding = '\n'.repeat(256 * 1024 - 1) + 'é\n';
  const text = padding + 'engine 100/100 0.500000: 7 cpu-clock:u: aabb [unknown] (jit)\n' +
    old.replace('cpu-clock:u: aabb wasm', 'cpu-clock:u:\n aabb wasm') +
    'engine 100/100 2.500000: 9 cpu-clock:u: aabb [unknown] (jit)';
  f.seal(p, text); change(f, 'analysis.json', x => { x.reports[0].profiles[0].edgeSamples = 2; });
  const before = C.load(f.options); archiveFixture(f);
  assert.deepEqual(C.load(f.options).reports, before.reports);
});
