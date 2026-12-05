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
