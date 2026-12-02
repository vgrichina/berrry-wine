'use strict';

// Every identity, counter and artifact here is SYNTHETIC TEST DATA. Only Node
// builtins and pure validation/parsing run. No game, PE, WASM or engine executes.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const perf = require('../tools/perf-suite.js');
const census = require('../tools/perf-census.cjs');
const hash = perf.sha256;
const clone = x => JSON.parse(JSON.stringify(x));
const synthetic = { synthetic: true };

function fixture() {
  const suite = ['synthetic-light', 'synthetic-heavy'].map(app => {
    const artifact = name => ({ path: name, sha256: hash(`SYNTHETIC ${app} ${name}`) });
    const recipe = { schemaVersion: 1, kind: 'game-measurement', app, commit: 'a'.repeat(40), sourcePatch: null,
      batch: { requested: 1700, slide: 200, actual: 1712 },
      input: artifact('inputs.txt'), snapshot: artifact('state.wasnap'), wasm: artifact('module.wasm'),
      replay: artifact('window.warp'), evidence: artifact('capture.json'),
      work: { startBatch: 1712, endBatch: 2712, replayCalls: 1000, guestMilliseconds: 10000,
        presentedFrames: app === 'synthetic-light' ? 100 : 300,
        guestClock: 'virtual', presentSource: 'presentation-events' } };
    return { recipe, recipeSha256: hash(JSON.stringify(recipe)) };
  });
  const records = suite.flatMap((l, i) => perf.ENGINES.map(engine => ({
    schemaVersion: 1, kind: 'synthetic-test', synthetic: true,
    app: l.recipe.app, commit: l.recipe.commit, recipeSha256: l.recipeSha256,
    ...Object.fromEntries(['input', 'snapshot', 'wasm', 'replay'].map(k => [`${k}Sha256`, l.recipe[k].sha256])),
    sourcePatchSha256: null, runnerSha256: hash('SYNTHETIC runner'),
    engine: { name: engine, version: 'SYNTHETIC-v1', tier: 'SYNTHETIC-tier', architecture: 'SYNTHETIC-arch',
      host: 'SYNTHETIC-host', executableSha256: hash(engine) },
    status: 'complete', exitCode: 0, signal: null, replayVerified: true, snapshotRestored: true,
    work: clone(l.recipe.work),
    engineTermination: { status: 'verified', source: 'wait4-child-receipt', exitCode: 0, signal: null },
    cpu: { source: 'process-user-system', scope: 'whole-process', allThreads: true,
      descendants: 'none', counterApi: 'wait4(child).ru_utime+ru_stime', target: 'engine-process',
      userMicroseconds: (i ? 9 : 1) * (engine === 'd8' ? 1000000 : 2000000), systemMicroseconds: 0 },
  })));
  const receiptHashes = Object.fromEntries(records.map(r => [`${r.app}/${r.engine.name}`, hash(JSON.stringify(r))]));
  const profiles = records.map(r => {
    const heavy = r.app === 'synthetic-heavy';
    return {
      binding: { schemaVersion: 1, kind: 'retained-count-profile', synthetic: true,
        app: r.app, engine: r.engine.name, receiptSha256: receiptHashes[`${r.app}/${r.engine.name}`],
        replaySha256: r.replaySha256, workSha256: census.workHash(r.work), reviewedBy: 'SYNTHETIC reviewer',
        scope: { startBatch: 1712, endBatch: 2712, allThreads: true, execution: 'cooperative', overlap: 'disjoint' },
        sources: { histogram: { path: 'hist.json', sha256: hash('SYNTHETIC histogram') } },
        histogramSha256: hash('SYNTHETIC histogram') },
      histogram: { source: 'run.js', thread: 0, window: { start: 1712, stop: 2712 },
        ops: 100, handlers: [[0, heavy ? 10 : 80], [1, heavy ? 90 : 20]],
        blockHits: 100, distinct: 2, blocks: [['401000', 60], ['402000', 40]], mods: {},
        uop: { blocks: 0, enters: 0 } },
      handlerTable: '  $th_light ;; 0\n  $th_heavy ;; 1\n',
      loopClasses: [{ file: 'hist.json', window: 'hist.json', total: 100, unknownMod: 0,
        byClass: { SELF: 60, none: 40 }, byLoop: { 'exe+0x401000 SELF': 60 } }],
      apiLog: 'SYNTHETIC log\nAPI call counts (top 2 of 2 unique):\n  75  BitBlt\n  25  PeekMessageA\n\nend\n',
    };
  });
  return { suite, records, profiles, receiptHashes };
}
const aggregate = f => census.aggregateCensus(f.suite, f.records, f.profiles, f.receiptHashes, synthetic);

test('simultaneous window validates every instance and embedded API denominator', () => {
  const f = fixture(), p = f.profiles[0], h = p.histogram;
  h.thread = 'all';
  h.collection = { complete: true, allThreads: true, execution: 'cooperative',
    errors: [], window: clone(h.window), instances: [0, 1] };
  h.uop.byInstance = [0, 1].map(tid => ({ tid, blocks: 0, enters: 0, blockDrops: 0, apiCalls: 2 }));
  h.uop.attribution = 'unknown'; h.blockDrops = 0;
  h.api = { window: clone(h.window), total: 4, counterTotal: 4, rows: [['GetLastError', 4]] };
  p.apiLog = null;
  const decode = () => census.decodeSources(p, f.suite[0]);
  assert.equal(decode().api.denominator, 4);
  h.collection.complete = false;
  assert.throws(decode, /incomplete all-instance/); h.collection.complete = true;
  h.api.window.start++;
  assert.throws(decode, /API window mismatch/); h.api.window.start--;
  h.api.counterTotal--;
  assert.throws(decode, /API names\/counter/); h.api.counterTotal++;
  h.uop.byInstance.pop();
  assert.throws(decode, /missing per-instance/);
  h.uop.byInstance.push({ tid: 1, blocks: 0, enters: 0, blockDrops: 0, apiCalls: 2 });
  h.uop.byInstance[1].blocks = 1; h.uop.blocks = 1;
  assert.throws(decode, /unattributed uop work/);
});

test('CPU weights reverse equal-game handler rank; engines and denominators stay separate', () => {
  const f = fixture(), r = aggregate(f);
  assert.equal(r.kind, 'synthetic-test-only'); assert.equal(r.status, 'complete-count-proxies');
  assert.equal(r.actualCpuAttribution, null);
  const handlers = r.rankings.filter(x => x.engine === 'd8' && x.view === 'handler');
  assert.deepEqual(handlers.map(x => x.entry), ['$th_heavy', '$th_light']);
  assert.equal(handlers[0].cpuWeightedCountMilliseconds, 8300);
  assert.equal(handlers[0].measurementCpuDenominatorMilliseconds, 10000);
  assert.equal(handlers[0].cpuWeightedCountPercent, 83);
  assert.equal(handlers[0].actualCpuSharePercent, null);
  assert.deepEqual(handlers[0].apps, ['synthetic-heavy', 'synthetic-light']);
  assert.equal(handlers[0].shared, true);
  assert.equal(handlers[0].rank, 1); assert.equal(handlers[0].sharedRank, 1);
  assert.ok(r.sharedRankings.every(x => x.shared && x.apps.length > 1));
  assert.equal(handlers[0].contributions.find(x => x.app === 'synthetic-heavy').countDenominator, 100);
  assert.equal(r.rankings.find(x => x.engine === 'spidermonkey' && x.entry === '$th_heavy').cpuWeightedCountMilliseconds, 16600);
  assert.equal(r.measurements.find(x => x.app === 'synthetic-heavy').cpuMsPerPresentedFrame, 30);
  // Change CPU only: light game's 80% becomes the leading shared handler.
  f.records[0].cpu.userMicroseconds = 20000000;
  f.receiptHashes['synthetic-light/d8'] = hash(JSON.stringify(f.records[0]));
  f.profiles[0].binding.receiptSha256 = f.receiptHashes['synthetic-light/d8'];
  assert.equal(aggregate(f).rankings.find(x => x.engine === 'd8' && x.view === 'handler').entry, '$th_light');
});

test('shared APIs/classes list actual affected apps; EXE addresses and individual loops stay local', () => {
  const f = fixture();
  f.profiles[0].apiLog = 'API call counts (top 1 of 1 unique):\n  100  LightOnly\n';
  const r = aggregate(f), d8 = r.rankings.filter(x => x.engine === 'd8');
  assert.deepEqual(d8.find(x => x.entry === 'BitBlt').apps, ['synthetic-heavy']);
  assert.equal(d8.find(x => x.entry === 'BitBlt').shared, false);
  assert.equal(d8.find(x => x.entry === 'SELF').shared, true);
  assert.ok(d8.filter(x => ['block', 'loop'].includes(x.view)).every(x => !x.shared));
  const loop = r.attribution.find(x => x.view === 'loop');
  assert.equal(loop.unknownCount, 0); assert.equal(loop.knownNonLoopCount, 40);
});

test('absent profile or name source is unknown, never zero percent', () => {
  const f = fixture(); f.profiles.shift();
  const r = aggregate(f);
  assert.equal(r.status, 'incomplete');
  const missing = r.attribution.filter(x => x.app === 'synthetic-light' && x.engine === 'd8');
  assert.equal(missing.length, 5);
  assert.ok(missing.every(x => x.status === 'unknown' && x.countDenominator === null && x.unknownCount === null &&
    x.unknownCpuWeightedCountMilliseconds === 1000 && x.actualAttributedCpuMilliseconds === null));
  const f2 = fixture(); f2.profiles[0].handlerTable = null;
  assert.equal(aggregate(f2).attribution.find(x => x.view === 'handler').status, 'unknown');
});

test('truncated source rows keep residual attribution explicit instead of renormalizing top rows', () => {
  const f = fixture(); f.profiles[0].histogram.handlers = [[0, 20]];
  const r = aggregate(f), a = r.attribution.find(x => x.view === 'handler');
  assert.equal(a.status, 'partial'); assert.equal(a.countDenominator, 100);
  assert.equal(a.unknownCount, 80); assert.equal(a.unknownCpuWeightedCountMilliseconds, 800);
  assert.equal(r.rankings.find(x => x.entry === '$th_light').contributions.find(x => x.app === 'synthetic-light').countShare, 0.2);
  const p = f.profiles[0]; p.histogram.blocks = [['401000', 60]]; p.loopClasses = null;
  assert.equal(aggregate(f).attribution.find(x => x.view === 'block').unknownCount, 40);
});

test('NO-PE class is unknown; none is a known class, not missing work', () => {
  const f = fixture(), l = f.profiles[0].loopClasses[0];
  l.byClass = { SELF: 60, none: 30, 'NO-PE': 10 }; l.unknownMod = 10;
  const r = aggregate(f), a = r.attribution.find(x => x.view === 'loopClass');
  assert.equal(a.status, 'partial'); assert.equal(a.unknownCount, 10);
  assert.equal(a.unknownCpuWeightedCountMilliseconds, 100);
  assert.ok(!r.rankings.some(x => x.entry === 'NO-PE'));
  assert.ok(r.rankings.some(x => x.entry === 'none'));
});

for (const [name, mutate] of [
  ['zero handler head attribution', f => { f.profiles[0].histogram.handlers = []; }],
  ['zero handler denominator', f => { f.profiles[0].histogram.ops = 0; }],
  ['zero block attribution', f => { f.profiles[0].histogram.blocks = []; }],
  ['zero block denominator', f => { f.profiles[0].histogram.blockHits = 0; }],
  ['zero row', f => { f.profiles[0].histogram.handlers[0][1] = 0; }],
  ['negative count', f => { f.profiles[0].histogram.handlers[0][1] = -1; }],
  ['fractional count', f => { f.profiles[0].histogram.handlers[0][1] = 0.5; }],
  ['overlapping handlers', f => { f.profiles[0].histogram.handlers.push([0, 1]); }],
  ['excess attribution', f => { f.profiles[0].histogram.handlers[0][1] = 101; }],
  ['missing handler name', f => { f.profiles[0].handlerTable = '$th_missing ;; 99'; }],
  ['duplicate named handlers', f => { f.profiles[0].handlerTable = '$th_same ;; 0\n$th_same ;; 1'; }],
  ['mismatched window', f => { f.profiles[0].histogram.window.start++; }],
  ['worker head only', f => { f.profiles[0].histogram.thread = 1; }],
  ['executed unprofiled uop work', f => { f.profiles[0].histogram.uop.enters = 1; }],
  ['inconsistent distinct blocks', f => { f.profiles[0].histogram.distinct = 3; }],
  ['duplicate block', f => { f.profiles[0].histogram.blocks[1][0] = '401000'; }],
  ['aliasing block address', f => { f.profiles[0].histogram.blocks[1][0] = '00401000'; }],
  ['overflowing block address', f => { f.profiles[0].histogram.blocks[1][0] = '100000001'; }],
  ['malformed block address', f => { f.profiles[0].histogram.blocks[0][0] = 'exe+0x401000'; }],
  ['loop histogram binding', f => { f.profiles[0].binding.histogramSha256 = hash('drift'); }],
  ['loop denominator', f => { f.profiles[0].loopClasses[0].total = 90; }],
  ['missing loop partition', f => { delete f.profiles[0].loopClasses[0].byClass.none; }],
  ['unknown module inconsistency', f => { f.profiles[0].loopClasses[0].unknownMod = 1; }],
  ['overlapping loops', f => { f.profiles[0].loopClasses[0].byLoop.extra = 41; }],
  ['incomplete loops', f => { f.profiles[0].loopClasses[0].byLoop = {}; }],
  ['overlapping windows', f => { f.profiles[0].loopClasses.push(clone(f.profiles[0].loopClasses[0])); }],
  ['loop from truncated source', f => { f.profiles[0].histogram.blocks.pop(); }],
  ['receipt mismatch', f => { f.profiles[0].binding.receiptSha256 = hash('wrong'); }],
  ['replay mismatch', f => { f.profiles[0].binding.replaySha256 = hash('wrong'); }],
  ['work mismatch', f => { f.profiles[0].binding.workSha256 = hash('wrong'); }],
  ['unreviewed', f => { f.profiles[0].binding.reviewedBy = ''; }],
  ['incomplete scope', f => { f.profiles[0].binding.scope.allThreads = false; }],
  ['threaded scope', f => { f.profiles[0].binding.scope.execution = 'threaded'; }],
  ['overlapping scope', f => { f.profiles[0].binding.scope.overlap = 'overlapping'; }],
  ['duplicate app/engine profile', f => { f.profiles.push(clone(f.profiles[0])); }],
  ['unknown profile app', f => { f.profiles[0].binding.app = 'absent'; }],
  ['duplicate suite app', f => { f.suite.push(clone(f.suite[0])); }],
  ['missing game receipt', f => { f.records.pop(); }],
  ['duplicate engine receipt', f => { f.records[1] = clone(f.records[0]); }],
  ['unverified CPU source', f => { f.records[0].cpu.counterApi = 'wall-clock'; }],
  ['zero CPU', f => { f.records[0].cpu.userMicroseconds = 0; }],
  ['changed measured work', f => { f.records[0].work.presentedFrames++; }],
  ['synthetic-as-real profile', f => { f.profiles[0].binding.synthetic = false; }],
]) test(`rejects ${name}`, () => {
  const f = fixture(); mutate(f); assert.throws(() => aggregate(f));
});

test('API parser uses actual retained log contract, including truncated others', () => {
  const a = census.apiCounts('API call counts (top 1 of 3 unique):\n  70  BitBlt\n  30  (2 others)\n\n');
  assert.deepEqual(a, { rows: [['BitBlt', 70]], denominator: 100, unknownCount: 30 });
  const f = fixture(); f.profiles[0].apiLog = 'API call counts (top 1 of 3 unique):\n  70  BitBlt\n  30  (2 others)\n';
  assert.equal(aggregate(f).attribution.find(x => x.view === 'api').unknownCpuWeightedCountMilliseconds, 300);
});
for (const text of [
  '', 'API call counts (top 0 of 0 unique):\n',
  'API call counts (top 1 of 1 unique):\n  0  BitBlt\n',
  'API call counts (top 1 of 2 unique):\n  10  BitBlt\n',
  'API call counts (top 2 of 2 unique):\n  10  BitBlt\n  10  BitBlt\n',
  'API call counts (top 1 of 2 unique):\n  10  BitBlt\n  10  (3 others)\n',
  'API call counts (top 1 of 1 unique):\n  10  BitBlt\n\nAPI call counts (top 1 of 1 unique):\n  10  BitBlt\n',
]) test(`API rejects incomplete/zero/overlap control ${hash(text).slice(0, 8)}`, () => {
  assert.throws(() => census.apiCounts(text));
});

test('empty input is explicitly incomplete, has no invented games/ranks/top15', () => {
  const r = census.aggregateCensus([], [], [], {});
  assert.equal(r.status, 'incomplete'); assert.equal(r.games, 0);
  assert.deepEqual(r.rankings, []); assert.deepEqual(r.measurements, []);
  assert.throws(() => census.aggregateCensus([], [{}], [], {}), /without games/);
});

test('synthetic measurements and profiles cannot enter the genuine core', () => {
  const f = fixture();
  assert.throws(() => census.aggregateCensus(f.suite, f.records, f.profiles, f.receiptHashes), /synthetic/);
  assert.throws(() => census.aggregateCensus(f.suite, f.records, f.profiles, f.receiptHashes, { synthetic: 'true' }));
});

test('retained source bytes are hash-bound; containment and missing sources fail explicitly', t => {
  const directory = fs.mkdtempSync(path.join('/tmp', 'perf-census-synthetic-'));
  t.after(() => fs.rmSync(directory, { recursive: true, force: true }));
  const f = fixture();
  const p = f.profiles[0], b = clone(p.binding); b.sources = {};
  for (const key of ['histogram', 'handlerTable', 'loopClasses', 'apiLog']) {
    const content = typeof p[key] === 'string' ? p[key] : JSON.stringify(p[key]);
    const name = `${key}.txt`; fs.writeFileSync(path.join(directory, name), content);
    b.sources[key] = { path: name, sha256: hash(content) };
  }
  b.histogramSha256 = b.sources.histogram.sha256;
  const write = () => fs.writeFileSync(path.join(directory, 'manifest.json'), JSON.stringify({ schemaVersion: 1, profiles: [b] }));
  write();
  const loaded = census.loadProfiles(directory);
  f.profiles[0] = loaded[0]; assert.equal(aggregate(f).status, 'complete-count-proxies');
  fs.appendFileSync(path.join(directory, 'histogram.txt'), 'tampered');
  assert.throws(() => census.loadProfiles(directory), /SHA-256/);
  b.sources.histogram.path = '../outside'; write();
  assert.throws(() => census.loadProfiles(directory), /unsafe/);
  b.sources.histogram.path = '/etc/hosts'; write();
  assert.throws(() => census.loadProfiles(directory), /unsafe/);
  b.sources.histogram.path = 'missing'; write();
  assert.throws(() => census.loadProfiles(directory), /ENOENT/);
  b.sources.histogram.path = 'escape'; fs.symlinkSync('/etc/hosts', path.join(directory, 'escape')); write();
  assert.throws(() => census.loadProfiles(directory), /escapes/);
});

test('CLI has only retained input options and no synthetic/live/scheduler switches', () => {
  for (const args of [['--synthetic=true'], ['--runner=x'], ['--suite=x'],
    ['--suite=a', '--suite=b'], ['--records=x', '--profiles=y']]) assert.throws(() => census.main(args));
});

test('all-known nonloop work stays known with an empty loop ranking', () => {
  const f = fixture();
  for (const p of f.profiles) {
    p.loopClasses[0].byClass = { none: 100 }; p.loopClasses[0].byLoop = {};
  }
  const r = aggregate(f);
  assert.equal(r.status, 'complete-count-proxies');
  assert.ok(r.attribution.filter(a => a.view === 'loop').every(a => a.knownNonLoopCount === 100 && a.unknownCount === 0));
  assert.ok(!r.rankings.some(a => a.view === 'loop'));
});

test('retained measurement reader and census reject synthetic receipts after artifact validation', t => {
  const root = fs.mkdtempSync(path.join('/tmp', 'perf-census-retained-synthetic-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const suiteDir = path.join(root, 'suite'), recordsDir = path.join(root, 'records'), profilesDir = path.join(root, 'profiles');
  for (const dir of [suiteDir, recordsDir, profilesDir]) fs.mkdirSync(dir);
  const f = fixture();
  for (const l of f.suite) {
    const r = l.recipe, dir = path.join(suiteDir, r.app); fs.mkdirSync(dir);
    for (const k of ['input', 'snapshot', 'wasm', 'replay']) {
      fs.writeFileSync(path.join(dir, r[k].path), `SYNTHETIC ${r.app} ${r[k].path}`);
    }
    fs.writeFileSync(path.join(dir, 'capture.log'), 'SYNTHETIC capture schema fixture only');
    // Schema-shaped capture metadata, not an actual capture or census claim.
    const evidence = { schemaVersion: 1, kind: 'game-capture', synthetic: false, route: 'gameplay',
      verification: 'reviewed', snapshotRestored: true, replayVerified: true, hermetic: true,
      captureCommand: 'SYNTHETIC TEST ONLY: NO CAPTURE', reviewedBy: 'SYNTHETIC schema fixture',
      app: r.app, commit: r.commit, work: r.work, sourcePatchSha256: null,
      logs: [{ path: 'capture.log', sha256: hash('SYNTHETIC capture schema fixture only') }],
      ...Object.fromEntries(['input', 'snapshot', 'wasm', 'replay'].map(k => [`${k}Sha256`, r[k].sha256])) };
    const bytes = JSON.stringify(evidence); fs.writeFileSync(path.join(dir, 'capture.json'), bytes);
    r.evidence.sha256 = hash(bytes);
    const recipeBytes = JSON.stringify(r); fs.writeFileSync(path.join(dir, 'recipe.json'), recipeBytes);
    for (const record of f.records.filter(x => x.app === r.app)) {
      record.recipeSha256 = hash(recipeBytes);
      const log = `${r.app}.${record.engine.name}.log`;
      fs.writeFileSync(path.join(recordsDir, log), 'SYNTHETIC engine receipt log');
      record.logs = [{ path: log, sha256: hash('SYNTHETIC engine receipt log') }];
      fs.writeFileSync(path.join(recordsDir, `${r.app}.${record.engine.name}.json`), JSON.stringify(record));
    }
  }
  fs.writeFileSync(path.join(profilesDir, 'manifest.json'), JSON.stringify({ schemaVersion: 1, profiles: [] }));
  const loaded = perf.loadSuite(suiteDir), records = perf.readRecords(recordsDir, loaded);
  assert.equal(records.length, 4);
  assert.equal(census.aggregateCensus(loaded, records, [], {}, synthetic).status, 'incomplete');
  assert.throws(() => census.censusRetained({ suite: suiteDir, records: recordsDir, profiles: profilesDir }), /synthetic/);
  fs.writeFileSync(path.join(recordsDir, records[0].logs[0].path), 'TAMPERED');
  assert.throws(() => census.censusRetained({ suite: suiteDir, records: recordsDir, profiles: profilesDir }), /SHA-256/);
});

test('executed uops have a separate, reconciled count proxy without claiming CPU attribution', () => {
  const f = fixture();
  for (const p of f.profiles) {
    const h = p.histogram;
    h.thread = 'all';
    h.collection = { complete: true, allThreads: true, execution: 'cooperative',
      errors: [], window: clone(h.window), instances: [0, 1] };
    const internal = { unit: 'uop-dispatch-visits', complete: true, invalid: 0,
      blocks: 10, enters: 1, total: 25, rows: [[0, 1], [1, 24]] };
    h.uop = { blocks: 20, enters: 2, attribution: 'dispatch-visits-v1',
      byInstance: [0, 1].map(tid => ({ tid, blocks: 10, enters: 1, blockDrops: 0,
        apiCalls: 2, internal: clone(internal) })),
      internal: { ...clone(internal), blocks: 20, enters: 2, total: 50, rows: [[0, 2], [1, 48]] } };
    h.blockDrops = 0;
    h.api = { window: clone(h.window), total: 4, counterTotal: 4, rows: [['GetLastError', 4]] };
    p.apiLog = null;
  }
  const r = aggregate(f);
  assert.equal(r.status, 'complete-count-proxies');
  assert.equal(r.actualCpuAttribution, null);
  assert(r.attribution.filter(a => a.view === 'uop').every(a => a.countDenominator === 50 &&
    a.countUnit === 'uop-dispatch-visits' && a.actualAttributedCpuMilliseconds === null));
  assert(r.rankings.filter(a => a.view === 'uop').every(a => a.actualCpuSharePercent === null));
  const original = clone(f.profiles[0].histogram);
  const negative = (mutate, pattern) => {
    f.profiles[0].histogram = clone(original);
    mutate(f.profiles[0].histogram.uop);
    assert.throws(() => aggregate(f), pattern);
  };
  negative(u => { u.internal.rows.pop(); }, /truncated/);
  negative(u => { u.internal.rows.push([0, 1]); }, /duplicate/);
  negative(u => { u.internal.rows[0][0] = 151; }, /invalid/);
  negative(u => { u.internal.total = Number.MAX_SAFE_INTEGER + 1; }, /overflow/);
  negative(u => { u.byInstance[0].internal.blocks--; }, /unmatched/);
  negative(u => { u.byInstance[0].internal.total--; }, /truncated/);
  // Every row reconciles locally, yet the aggregate disagrees with instances.
  negative(u => { u.internal.rows = [[0, 3], [1, 47]]; }, /instance histogram mismatch/);
  negative(u => { u.byInstance[0].internal = null; }, /missing/);
  negative(u => { u.internal.invalid = 1; }, /incomplete/);
  negative(u => { u.attribution = 'unknown'; }, /unattributed/);
});
