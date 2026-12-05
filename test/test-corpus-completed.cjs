'use strict';
// Synthetic fixtures only; no retained run inputs or engine execution.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const C = require('../tools/corpus-completed.cjs');
const H = require('../tools/corpus-hotpaths.cjs');
const P = require('../tools/wasm-replay-profile.cjs');
const hash = 'a'.repeat(64);
const receipt = (rep, user, system) => ({ rep, cpu: { userMicroseconds: user, systemMicroseconds: system } });
test('median selects one actual combined-CPU receipt, with deterministic ties', () => {
  const ts = [receipt(0, 100, 1), receipt(1, 1, 200), receipt(2, 20, 2), receipt(3, 2, 150), receipt(4, 60, 2)];
  assert.equal(C.medianReceipt(ts), ts[0]);
  assert.equal(C.medianReceipt(Array.from({ length: 5 }, (_, i) => receipt(4-i, 1, 1))).rep, 2);
  assert.throws(() => C.medianReceipt(ts.slice(1)), /odd repeated/);
  assert.throws(() => C.cpu(receipt(0, -1, 10)), /wait4 CPU/);
  assert.throws(() => C.cpu(receipt(0, 0, 0)), /wait4 CPU/);
});
test('CPU decoding uses acknowledged native addresses, retains UNKNOWN and unbound SM labels', () => {
  const map = { moduleSha256: hash, functions: [{ index: 0, imported: false, names: ['$hot'], sourceName: '$hot' }] };
  const r = { enginePid: 12, executableSha256: hash, boundaries: [{ afterMonotonicNs: '1000000000' }, { beforeMonotonicNs: '2000000000' }] };
  const ranges = [{ begin: 0x100n, end: 0x110n, functionIndex: 0, moduleSha256: hash, executableSha256: hash, tier: 'optimized' }];
  const text = 'e 12/12 0.9: 999 cpu-clock:u: 100 [unknown] (jit)\n' +
    'e 12/12 1.1: 10 cpu-clock:u: 101 [unknown] (jit)\n' +
    'e 12/12 1.2: 30 cpu-clock:u: 200 [unknown] ([unknown])\n' +
    'e 12/12 1.3: 20 cpu-clock:u:\n  300 Wasm: x: Function wasm-function[0] [optimized] (WASM:0) (jit)\n';
  const d = C.decode([Buffer.from(text.slice(0, 43)), Buffer.from(text.slice(43))], map, r, ranges);
  assert.equal(d.samples, 3); assert.equal(d.period, 60); assert.equal(d.edgeSamples, 1);
  assert.equal(d.rows.find(x => x.sourceBound).period, 10);
  assert.equal(d.rows.filter(x => !x.sourceBound).reduce((n, x) => n+x.period, 0), 50);
  assert.throws(() => C.decode([Buffer.from(text.replaceAll('12/12', '13/13'))], map, r, ranges), /foreign CPU/);
  assert.throws(() => C.decode([Buffer.from('bad cpu-clock:u:')], map, r, ranges), /unparsed/);
});
test('nested stack frames never become extra CPU or source-exclusive attribution', () => {
  const map = { moduleSha256: hash, functions: [
    { index: 0, imported: false, sourceName: '$uop_fast' },
    { index: 1, imported: false, sourceName: '$handle_Blt' }
  ] };
  const r = { enginePid: 12, executableSha256: hash, boundaries: [{ afterMonotonicNs: '1000000000' }, { beforeMonotonicNs: '2000000000' }] };
  const ranges = [0, 1].map(i => ({ begin: BigInt(0x100 + i * 0x100), end: BigInt(0x110 + i * 0x100),
    functionIndex: i, moduleSha256: hash, executableSha256: hash, tier: 'optimized' }));
  const text = 'e 12/12 1.1: 10 cpu-clock:u: 101 inner (jit)\n  201 ancestor (jit)\n  101 recursive (jit)\n' +
    'e 12/12 1.2: 30 cpu-clock:u:\n  201 physical-leaf (jit)\n  101 ancestor (jit)\n' +
    'e 12/12 1.3: 7 cpu-clock:u: 900 [unknown] ([unknown])\n';
  const d = C.decode([Buffer.from(text)], map, r, ranges);
  assert.equal(d.samples, 3); assert.equal(d.period, 47);
  assert.equal(d.rows.find(r => r.name === '$uop_fast').period, 10);
  assert.equal(d.rows.find(r => r.name === '$handle_Blt').period, 30);
  for (const row of d.rows.filter(r => r.sourceBound)) {
    assert.equal(row.attribution.unit, 'exclusive-physical-leaf-native-owner');
    assert.equal(row.attribution.sourceExclusivePeriod, null);
    assert.equal(row.attribution.sourceInclusivePeriod, null);
    assert.equal(row.attribution.internalPrimitivePeriod, null);
    assert.equal(row.attribution.nativeInlining, 'unresolved');
  }
  assert.equal(d.rows.find(r => r.category === 'unattributed').period, 7);
});

test('unequal multi-game, multi-engine weights conserve physical leaves and render source uncertainty', () => {
  const games = ['alpha', 'beta', 'tomb_raider_2_demo'].map(app => ({ app,
    work: { startBatch: 10, endBatch: 20, guestMilliseconds: 500, replayCalls: 15, presentedFrames: 3 },
    expected: { counts: { insts: 2 } }, moduleSha256: hash, recordingSha256: hash, recipeSha256: hash }));
  const profiles = [], trials = [];
  for (const { app } of games) for (const engine of ['v8', 'sm']) for (let rep = 0; rep < 5; rep++) {
    const period = app === 'tomb_raider_2_demo' ? 10000 : app === 'beta' ? 1000 : 100;
    const apiPeriod = engine === 'v8' ? 10 : 20;
    const rows = [
      { category: 'wasm', sourceBound: true, name: '$handle_Blt', period: apiPeriod, samples: 1 },
      { category: 'wasm', sourceBound: true, name: '$th_load', period: 10, samples: 1 },
      { category: 'wasm', sourceBound: false, name: 'unbound wrapper', period: 5, samples: 1 },
      { category: 'native-or-js-residual', sourceBound: false, name: 'residual', period: 5, samples: 1 },
      { category: 'unattributed', sourceBound: false, name: '[unknown]', period: period - apiPeriod - 20, samples: 1 }
    ];
    profiles.push({ app, engine, rep, period, samples: 5, rows });
    for (const mode of ['plain', 'maps', 'sampled']) trials.push({ app, engine, mode, ...receipt(rep, 1000000, 99) });
  }
  const d = C.summarize(profiles, trials, games, 5);
  for (const ranking of d.rankings) {
    assert.equal(ranking.wholePeriod, 5500); // diagnostic workload is never mixed in
    const api = ranking.candidates.find(c => c.name === '$handle_Blt');
    assert.equal(api.period, ranking.engine === 'v8' ? 100 : 200);
    assert.equal(api.samples, 10);
    assert.equal(api.ownerFamily, 'WinAPI-named-owner');
    assert.equal(api.attribution.sourceExclusivePeriod, null);
    assert.equal(api.attribution.sourceInclusivePeriod, null);
    assert.equal(api.attribution.internalPrimitivePeriod, null);
    const weighted = api.perGame.reduce((n, g) => n + (g.wholePeriod / ranking.wholePeriod) * (g.period / g.wholePeriod), 0);
    assert.ok(Math.abs(api.share - weighted) < 1e-15);
    assert.notEqual(api.share, api.perGame.reduce((n, g) => n + g.period / g.wholePeriod, 0) / 2);
    assert.deepEqual(api.perGame.map(g => g.wholePeriod), [500, 5000]);
  }
  for (const row of d.coverage) {
    assert.equal(Object.values(row.ownerFamilies).reduce((n, f) => n + f.period, 0), row.period);
    assert.equal(Object.values(row.ownerFamilies).reduce((n, f) => n + f.samples, 0), row.samples);
    assert.equal(row.ownerFamilies['wasm-source-unknown'].period, 25);
    assert.equal(row.ownerFamilies['native-or-js-residual'].period, 25);
    assert.ok(row.ownerFamilies.unattributed.period > 0);
  }
  const report = C.render({ ...d, games, enginePins: { v8: { engineVersion: 'historical-v8', executableSha256: hash, flags: ['--no-liftoff'] },
    sm: { engineVersion: 'historical-sm', executableSha256: hash, flags: ['--wasm-compiler=ion'] } }, sourceBindings: [] }, 'offline synthetic command');
  assert.match(report, /Source exclusive \/ inclusive CPU/);
  assert.match(report, /UNKNOWN \/ UNKNOWN/);
  assert.match(report, /Native inlining is unresolved/);
  assert.match(report, /historical-v8/); assert.match(report, /historical-sm/);
  assert.match(report, /9\.091%/); assert.match(report, /90\.909%/);
  assert.match(report, /Startup\/restore\/verification are excluded from sample ranking/);
  assert.match(report, /Guest-block CPU .* unavailable/);
  assert.match(report, /50 \/ 500 \(5; 5\/5\)/);
  const bad = structuredClone(profiles); bad[0].rows.push({ ...bad[0].rows[0] });
  assert.throws(() => C.summarize(bad, trials, games, 5), /overlapping or missing leaf/);
});
test('pooled scores keep every denominator, require 4/5 in two games, exclude diagnostic TR2', () => {
  const games = ['alpha', 'beta', 'gamma', 'tomb_raider_2_demo'].map(app => ({ app }));
  const profiles = [], trials = [];
  for (const { app } of games) for (const engine of ['v8', 'sm']) for (let rep=0; rep<5; rep++) {
    const period = app === 'gamma' ? 1000 : 100;
    const rows = [{ category: 'unattributed', name: '[unknown]', period, samples: 1, sourceBound: false }];
    if (engine === 'v8' && app !== 'gamma' && rep < 4) {
      rows[0].period -= 10;
      rows.push({ category: 'wasm', name: '$hot', period: 10, samples: 1, sourceBound: true });
    }
    profiles.push({ app, engine, rep, period, samples: rows.length, rows });
    for (const mode of ['plain', 'maps', 'sampled']) trials.push({ app, engine, mode, ...receipt(rep, rep+1, 1) });
  }
  const d = C.summarize(profiles, trials, games, 5), v8 = d.rankings[0];
  assert.equal(v8.wholePeriod, 6000); assert.equal(v8.profiles, 15);
  assert.equal(v8.candidates.length, 1); assert.equal(v8.candidates[0].period, 80);
  assert.equal(v8.candidates[0].share, 80/6000);
  assert.deepEqual(v8.candidates[0].affected.map(g => g.app), ['alpha', 'beta']);
  assert.equal(d.rankings[1].candidates.length, 0);
  assert.equal(d.medians.length, 24);
  assert.throws(() => C.summarize(profiles.slice(1), trials, games, 5), /incomplete profile/);
  assert.throws(() => C.summarize(profiles, trials.slice(1), games, 5), /matched controls/);
});
test('verified archive streams exact members and refuses changed archive bytes', t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'wine-completed-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const file = path.join(dir, 'input.txt'), output = path.join(dir, 'closed.wce');
  const bytes = Buffer.from('retained leaf\n'); fs.writeFileSync(file, bytes);
  const v = P.packClosedEvidence({ files: [{ file, path: 'leaf', bytes: bytes.length, sha256: H.sha(bytes) }], output, maxBytes: 10000 });
  const expected = { archiveSha256: v.sha256, archiveBytes: v.bytes };
  const a = C.archive(output, expected);
  assert.deepEqual(Buffer.concat([...a.chunks('leaf')]), bytes);
  assert.throws(() => a.get('absent'), /size limit/);
  fs.appendFileSync(output, 'x'); assert.throws(() => C.archive(output, expected), /size mismatch/);
});
test('completed command dispatches and validates explicit arguments', () => {
  assert.throws(() => H.main(['completed']), /completed requires/);
  assert.throws(() => H.main(['completed', '--inputs=a', '--inputs=b']), /unique/);
  assert.throws(() => H.main(['completed', '--inputs=a', '--out=a', '--json=b']), /overlapping/);
});
test('original receipts require four unchanged custody observations and strict matched work', () => {
  const g = { moduleSha256: hash, recordingSha256: hash, segmentSha256: [], work: { startBatch: 1, endBatch: 2 },
    expected: { counts: { insts: 1 }, hash: [1,2], firstMark: 1, lastMark: 2, runCalls: 1 } };
  const endpoints = { endpoints: [{ value: 1 }, { value: 2 }] }, pin = { executableSha256: hash, engineVersion: 'test', flags: [] };
  const r = { ...receipt(0, 10, 2), moduleSha256: hash, logSha256: hash, executableSha256: hash, engineVersion: 'test', enginePid: 12,
    config: { engine: 'sm', mode: 'sampled', start: 1, end: 2, instances: 1, flags: [], endpoints: endpoints.endpoints, segmentSha256: [] },
    termination: { status: 0, signal: null }, replay: { ok: true, hash: { ok: true, recorded: [1,2], replayed: [1,2] }, hashMode: 'full',
      flushed: false, settings: [], looseMismatches: {}, ...g.expected },
    boundaries: [{ value: 1, action: 'enable', observer: { value: 1, counts: {} }, counts: {} },
      { value: 2, action: 'disable', observer: { value: 2, counts: {} }, counts: {} }],
    custody: Array.from({ length: 4 }, () => ({ pid: 12, executableSha256: hash, startToken: '42', descendants: [] })) };
  r.replay.hash = { ok: true, recorded: [1,2], replayed: [1,2] };
  const validate = x => C.validateReceipt(x, g, { engine: 'sm', mode: 'sampled' }, endpoints, pin);
  validate(r);
  const copy = () => structuredClone(r);
  let bad = copy(); bad.custody.pop(); assert.throws(() => validate(bad), /custody/);
  bad = copy(); bad.custody[3].startToken = '43'; assert.throws(() => validate(bad), /custody/);
  bad = copy(); bad.config.start = 0; assert.throws(() => validate(bad), /fixed work/);
  bad = copy(); bad.replay.hashMode = 'partial'; assert.throws(() => validate(bad), /strict replay/);
  bad = copy(); bad.boundaries[1].observer.value = 3; assert.throws(() => validate(bad), /observer/);
});
test('real CLI completed dispatch reaches loader without circular-export failure', t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'wine-completed-cli-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const f = path.join(dir, 'inputs.json'); fs.writeFileSync(f, JSON.stringify({ schemaVersion: 1, kind: 'completed-corpus-inputs' }));
  const cp = require('node:child_process').spawnSync(process.execPath,
    [path.resolve(__dirname, '../tools/corpus-hotpaths.cjs'), 'completed', '--inputs='+f, '--out='+path.join(dir, 'r.md'), '--json='+path.join(dir, 'r.json')],
    { encoding: 'utf8', timeout: 5000, maxBuffer: 4096 });
  assert.equal(cp.status, 1); assert.match(cp.stderr, /invalid input reference/); assert.doesNotMatch(cp.stderr, /not a function/);
});
test('native binding requires identical code at both acknowledged endpoints', () => {
  const map = { moduleSha256: hash, functions: [{ index: 0, imported: false, names: [], declaredName: null, sourceName: '$hot' }] };
  const binding = { engine: 'sm', tier: 'optimized', pid: 17, moduleSha256: hash, executableSha256: hash,
    observedExecutableSha256: hash, creationSite: '/fixture.js line 4 > WebAssembly.Module' };
  const symbol = 'Wasm: '+binding.creationSite+': Function wasm-function[0] [optimized] (WASM:0)';
  const name = Buffer.from(symbol+'\0'), dump = Buffer.alloc(40+56+name.length+2);
  dump.writeUInt32LE(0x4a695444); dump.writeUInt32LE(1,4); dump.writeUInt32LE(40,8); dump.writeUInt32LE(62,12); dump.writeUInt32LE(17,20);
  dump.writeUInt32LE(56+name.length+2,44); dump.writeUInt32LE(17,56); dump.writeUInt32LE(17,60);
  dump.writeBigUInt64LE(0x1000n,72); dump.writeBigUInt64LE(2n,80); name.copy(dump,96); dump[dump.length-2]=0x90; dump[dump.length-1]=0xc3;
  const stored = P.bindSmRanges(P.parseJitdump(dump), map, binding, '1000-2000 r-xp 0 00:00 0');
  let end = dump;
  const ar = { json: n => n.endsWith('native-binding.json') ? binding : { binding, ranges: stored },
    get: n => n.endsWith('.proc-maps') ? Buffer.from('1000-2000 r-xp 0 00:00 0') : n.includes('/end.') ? end : dump };
  const r = { config: { engine: 'sm' }, enginePid: 17, moduleSha256: hash, executableSha256: hash };
  assert.equal(C.stableRanges(ar,'sampled',map,r).length,1);
  end=Buffer.from(dump); end[end.length-1] ^= 1;
  assert.throws(() => C.stableRanges(ar,'sampled',map,r), /no stable native/);
});
