#!/usr/bin/env node
'use strict';
// Small authored fixture only, no retained captures. Default: offline + Node
// recording/replay; --native: actual V8/SM children, caller MUST own a weighted
// slot and native supervisor. Max guest memory 64 KiB; durable files < 2 MiB.
// Schema-only capture assertions below are TEST DATA, never game evidence.
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path'), os = require('node:os');
const zlib = require('node:zlib');
const perf = require('../tools/perf-suite.js');
const runner = require('../tools/perf-warp-runner.cjs');
const adapter = require('../tools/perf-warp-adapter.cjs');
const compare = require('../tools/perf-compare.cjs');
const { compile } = require('../tools/watx.js');
const { gexport } = require('../tools/wasm-replay/gexport.js');
const Recorder = require('../tools/wasm-replay/record.js');
const Replay = require('../tools/wasm-replay/replay-core.js');
const L = require('../tools/wasm-replay/log-format.js');
const Sigs = require('../tools/wasm-replay/wasm-sigs.js');
const { createGzipReader } = require('../tools/wasm-replay/gzip-reader.cjs');
const { runNative } = require('../tools/wasm-replay/gzip-native.cjs');
const { shellScript } = require('../tools/wasm-replay.js');
const out = process.argv.find(a => a.startsWith('--out='))?.slice(6);
const root = out ? path.resolve(out) : fs.mkdtempSync(path.join(os.tmpdir(), 'perf-compressed-'));
if (out) fs.mkdirSync(root);
let checks = 0;
const receipts = [];
function test(name, fn) { fn(); checks++; console.log('PASS ' + name); }
const sha = perf.sha256;
const wasm = gexport(Buffer.from(compile(`
 (import "host" "memory" (memory 1 1 shared))
 (import "host" "input" (func $input (param i32) (result i32)))
 (global $n (mut i32) (i32.const 5))
 (func (export "run") (param $k i32) (effects) (result i32)
  (global.set $n (i32.add (global.get $n) (local.get $k)))
  (i32.store (i32.const 0) (call $input (global.get $n)))
  (i32.load (i32.const 0)))`, new Map(), { mode: 'production' }).wasmBinary)).bytes;
const app = path.join(root, 'fixture'); fs.mkdirSync(app);
const wasmPath = path.join(app, 'module.wasm'); fs.writeFileSync(wasmPath, wasm);
function record(file, compression, segmentBytes) {
  const memory = new WebAssembly.Memory({ initial: 1, maximum: 1, shared: true });
  const b = new Uint8Array(memory.buffer); b[8192] = 17;
  const rec = Recorder.create({ file, wasmBytes: wasm, memory, maxPages: 1,
    compression, segmentBytes, scanThreads: 0, sync: 'all', from: 2, to: 5,
    ...(compression === 'gzip' ? { outputBudget: 1024 * 1024 } : {}) });
  const inst = rec.instantiate(new WebAssembly.Module(wasm), { host: { memory,
    input: k => { b[4096] = k; return k + 1; } } });
  for (let n = 0; n <= 5; n++) {
    rec.mark(1, n, n === 5 ? () => { b[65535] = 99; } : undefined);
    if (n < 5) inst.exports.run(n);
  }
  rec.finish(); assert.ok(!rec.report().error, rec.report().error);
}
const log = path.join(app, 'window.warp.gz'); record(log, 'gzip', 256);
const raw = path.join(app, 'raw.warp'); record(raw, 'none', 0);
const manifestFile = log + '.transport.json';
const manifest = JSON.parse(fs.readFileSync(manifestFile));
assert.ok(manifest.segments.length > 1);
const reader = createGzipReader(log, { maxSegmentBytes: 65536 });
const baseline = Replay.run({ wasm, log: reader.segment(0), segment: n => reader.segment(n),
  now: () => performance.now(), WasmSigs: Sigs, WarpLog: L });
const expected = { firstMark: 2, lastMark: 5, runCalls: 3,
  hash: baseline.hash.recorded, counts: baseline.counts };
const pin = name => ({ path: name, sha256: sha(fs.readFileSync(path.join(app, name))) });
fs.writeFileSync(path.join(app, 'input.json'), JSON.stringify({ syntheticOnly: true, hostInput: 'byte 4096' }));
fs.writeFileSync(path.join(app, 'state.wasnap'), 'TEST ONLY snapshot provenance placeholder');
fs.writeFileSync(path.join(app, 'capture.log'), 'TEST ONLY schema fixture; NOT game acceptance');
const recipe = { schemaVersion: 1, kind: 'game-measurement', app: 'fixture', commit: 'a'.repeat(40),
  sourcePatch: null, batch: { requested: 2, slide: 0, actual: 2 },
  input: pin('input.json'), snapshot: pin('state.wasnap'), wasm: pin('module.wasm'),
  replay: pin('window.warp.gz'), evidence: { path: 'capture.json', sha256: '0'.repeat(64) },
  work: { startBatch: 2, endBatch: 5, replayCalls: 3, guestMilliseconds: 8000,
    presentedFrames: 1, guestClock: 'virtual', presentSource: 'presentation-events' },
  replayTransport: { compression: 'gzip', manifest: pin('window.warp.gz.transport.json'),
    maxSegmentBytes: 65536, cpuScope: 'transport-host-and-native-shell' } };
// Deliberate schema assertions; the tiny fixture is NOT eight seconds of
// original gameplay. Native checks below use actual replay results ONLY.
const evidence = { schemaVersion: 1, kind: 'game-capture', synthetic: false, route: 'gameplay',
  verification: 'reviewed', snapshotRestored: true, replayVerified: true, hermetic: true,
  captureCommand: 'TEST ONLY schema fixture', reviewedBy: 'TEST ONLY', app: recipe.app,
  commit: recipe.commit, sourcePatchSha256: null, work: recipe.work,
  ...Object.fromEntries(['input', 'snapshot', 'wasm', 'replay'].map(k => [k + 'Sha256', recipe[k].sha256])),
  logs: [pin('capture.log')], replayTransport: recipe.replayTransport, replayWindow: expected };
fs.writeFileSync(path.join(app, 'capture.json'), JSON.stringify(evidence)); recipe.evidence = pin('capture.json');
fs.writeFileSync(path.join(app, 'recipe.json'), JSON.stringify(recipe));
function mutation(name, fn, pattern) {
  const dir = path.join(root, name); fs.mkdirSync(dir);
  const r = structuredClone(recipe), m = structuredClone(manifest);
  for (const row of m.segments) fs.copyFileSync(log + (row.index ? '.s' + row.index : ''),
    path.join(dir, r.replay.path + (row.index ? '.s' + row.index : '')));
  const f = path.join(dir, r.replay.path);
  fn(m, f, r);
  if (!name.includes('missing-manifest')) fs.writeFileSync(f + '.transport.json', JSON.stringify(m));
  if (fs.existsSync(f + '.transport.json') && name !== 'manifest-pin')
    r.replayTransport.manifest.sha256 = sha(fs.readFileSync(f + '.transport.json'));
  test(name, () => assert.throws(() => perf.replayTransport(dir, r), pattern));
}
async function main() {
  test('optional compressed recipe validates with strict cap and both identity manifest', () => {
    perf.validateRecipe(recipe); assert.equal(perf.loadRecipe(app).transport.manifest.segments.length, manifest.segments.length);
  });
  test('dispatch carries explicit gzip cap and CPU scope, raw invocation unchanged', () => {
    const job = { replayCli: '/cli', wasm: '/module', log: '/log', engine: 'd8', executable: '/engine' };
    const a = adapter.invocation(job), b = adapter.invocation({ ...job, transport: recipe.replayTransport });
    assert.deepEqual(b.args, [...a.args, '--log-compression=gzip', '--gzip-max-segment-bytes=65536']);
    assert.equal(a.args.length, 6);
    const r = structuredClone(recipe); delete r.replayTransport; perf.validateRecipe(r);
    assert.equal(perf.replayTransport('/not-read-for-raw', r), null);
  });
  for (const cap of [31, 536870913, 1.5, '65536']) test('reject decoder cap ' + cap, () => {
    const r = structuredClone(recipe); r.replayTransport.maxSegmentBytes = cap;
    assert.throws(() => perf.validateRecipe(r));
  });
  test('standalone transport consumer requires explicit cap and transport scope', () => {
    const r = structuredClone(recipe); delete r.replayTransport.maxSegmentBytes;
    assert.throws(() => perf.replayTransport('/never-opened', r), /missing/);
    r.replayTransport.maxSegmentBytes = 65536; r.replayTransport.cpuScope = 'engine-process-forged';
    assert.throws(() => perf.replayTransport('/never-opened', r), /invalid alternative/);
  });
  test('duration guard remains 8..12 seconds', () => {
    const r = structuredClone(recipe); r.work.guestMilliseconds = 700;
    assert.throws(() => perf.validateRecipe(r), /invalid integer/);
  });
  for (const key of ['input', 'snapshot', 'wasm', 'replay', 'evidence'])
    test('compressed recipe preserves ' + key + ' artifact fingerprint', () => {
      const file = path.join(app, recipe[key].path), original = fs.readFileSync(file);
      try {
        const changed = Buffer.from(original); changed[changed.length - 1] ^= 1; fs.writeFileSync(file, changed);
        assert.throws(() => perf.loadRecipe(app));
      } finally { fs.writeFileSync(file, original); }
    });
  test('capture transport assertions must match the pinned recipe', () => {
    const file = path.join(app, 'recipe.json'), original = fs.readFileSync(file);
    const captureFile = path.join(app, 'capture.json'), originalCapture = fs.readFileSync(captureFile);
    try {
      const e = structuredClone(evidence); e.replayTransport.maxSegmentBytes++;
      fs.writeFileSync(captureFile, JSON.stringify(e));
      const r = structuredClone(recipe); r.evidence = pin('capture.json');
      fs.writeFileSync(file, JSON.stringify(r));
      assert.throws(() => perf.loadRecipe(app), /capture replay transport identity mismatch/);
    } finally { fs.writeFileSync(file, original); fs.writeFileSync(captureFile, originalCapture); }
  });
  test('all suite measurement/qualification entrypoints fail closed for compressed recipes', () => {
    const loaded = perf.loadRecipe(app);
    for (const fn of [() => perf.projectCapture(loaded), () => perf.validateRecord({}, loaded, 'd8'),
      () => runner.runJob({ schemaVersion: 1, operation: 'fixed-work-replay', directory: app })])
      assert.throws(fn, /compressed consumer only/);
  });
  mutation('missing-manifest', () => {}, /ENOENT/);
  mutation('missing-segment', (m, f) => fs.unlinkSync(f + '.s1'), /ENOENT/);
  mutation('compressed-identity', m => { m.segments.at(-1).gzipSha256 = '0'.repeat(64); }, /compressed digest/);
  mutation('decoded-identity', m => { m.segments.at(-1).sha256 = '0'.repeat(64); }, /decoded digest/);
  mutation('first-segment-pin', (m, f, r) => { r.replay.sha256 = '0'.repeat(64); }, /identity/);
  mutation('compressed-cap', m => { m.segments.at(-1).gzipBytes = 65537; }, /size limit/);
  mutation('decoded-cap', m => { m.segments.at(-1).bytes = 65540; }, /size limit/);
  mutation('compressed-length', m => { m.segments.at(-1).gzipBytes++; }, /file size/);
  mutation('decoded-length', m => { m.segments.at(-1).bytes += 4; }, /decoded digest\/size/);
  mutation('corrupt-bytes', (m, f) => {
    const row = m.segments.at(-1), p = f + '.s' + row.index, b = fs.readFileSync(p);
    b[0] ^= 1; fs.writeFileSync(p, b); row.gzipSha256 = sha(b);
  }, /header|compression/);
  mutation('truncated-bytes', (m, f) => {
    const row = m.segments.at(-1), p = f + '.s' + row.index, b = fs.readFileSync(p).subarray(0, -5);
    fs.writeFileSync(p, b); row.gzipBytes = b.length; row.gzipSha256 = sha(b);
  }, /unexpected end/);
  mutation('extra-segment', (m, f) => fs.writeFileSync(f + '.s' + m.segments.length, 'extra'), /unmanifested/);
  mutation('manifest-pin', (m, f, r) => { r.replayTransport.manifest.sha256 = '0'.repeat(64); }, /SHA-256/);
  if (process.argv.includes('--native')) {
    for (const [engine, variable] of [['d8', 'WARP_D8'], ['spidermonkey', 'WARP_SM']]) {
      const executable = process.env[variable]; assert.ok(executable, variable + ' required');
      let actual;
      test(engine + ' actual compressed recipe dispatch checks full hash/crossings/input/END', () => {
        // No schema-shaped game receipt is used to establish native success.
        actual = runner.runCompressedRecipe({ directory: app, engine, executable });
        assert.equal(actual.observation.cpu.target, 'transport-host-and-native-shell');
        assert.equal(actual.observation.cpu.descendants, 'waited-native-shell');
        assert.equal(actual.observation.engineTermination.status, 'verified');
        assert.equal(JSON.parse(actual.retained.stdout).rawPersistedBytes, 0);
        assert.equal(actual.measurementReady, false); assert.equal(actual.cpu, null); assert.equal(actual.fps, null);
        assert.equal(actual.identities.wasmSha256, sha(wasm));
        receipts.push({ engine, compressed: actual });
      });
      test(engine + ' raw caller retains engine-only CPU and exact work', () => {
        const got = runner.runReplay({ wasm: wasmPath, log: raw, engine, executable, expected });
        assert.equal(got.observation.cpu.target, 'engine-process');
        assert.equal(got.observation.cpu.descendants, 'none'); receipts.push({ engine, raw: got });
      });
      test(engine + ' scope mismatch never silently relabels receipt', () => {
        const child = { status: 0, signal: null, stdout: actual.retained.stdout, stderr: actual.retained.stderr };
        assert.throws(() => runner.verifyReplay(child, actual.retained.nested, { ...expected, engine }, executable), /scope/);
      });
      test(engine + ' late child failure after genuine result is rejected', () => {
        const child = { status: 0, signal: null, stdout: actual.retained.stdout, stderr: actual.retained.stderr };
        assert.throws(() => runner.verifyReplay(child, { ...actual.retained.nested, status: 7 },
          { ...expected, engine, cpuScope: recipe.replayTransport.cpuScope }, executable), /failed/);
      });
      const shell = engine === 'd8' ? 'd8' : 'sm';
      const script = path.join(root, shell + '-late-child.js');
      fs.writeFileSync(script, shellScript(wasmPath, log, shell, null, { hash: 'full' }, true) +
        "throw Error('authored late native failure');\n");
      const failed = await runNative({ log, maxSegmentBytes: recipe.replayTransport.maxSegmentBytes,
        executable, args: [...(engine === 'd8' ? ['--experimental-wasm-return-call'] : []), script],
        timeoutMs: 30000 });
      test(engine + ' actual native late failure after result/DONE waits both EOFs', () => {
        assert.ok(failed.error && failed.closure.done);
        assert.ok(failed.closure.stdoutEOF && failed.closure.stderrEOF);
        assert.match(failed.stdout, /WARP-RESULT /);
        assert.match(failed.stdout + failed.stderr, /authored late native failure/);
        receipts.push({ engine, lateFailure: failed });
      });
    }
  }
  // Full maintained comparison tests separately cover valid raw aggregation.
  // Fail compressed sides before any CPU comparison or producer access.
  test('comparison rejects unsupported compressed scope before aggregation', () => {
    const loaded = perf.loadRecipe(app);
    const side = { suite: [loaded], records: perf.ENGINES.map(name => ({ app: recipe.app, engine: { name } })) };
    assert.throws(() => compare.compareMeasurements(side, side,
      { baselineCommit: recipe.commit, candidateCommit: recipe.commit }), /compressed consumer only/);
  });
  test('raw comparison rejects mixed or uniformly unsupported CPU targets', () => {
    const r = structuredClone(recipe); delete r.replayTransport;
    const loaded = { recipe: r, recipeSha256: sha(JSON.stringify(r)) };
    const records = perf.ENGINES.map(name => ({ schemaVersion: 1, kind: 'synthetic-test', synthetic: true,
      app: r.app, commit: r.commit, recipeSha256: loaded.recipeSha256, sourcePatchSha256: null,
      ...Object.fromEntries(['input', 'snapshot', 'wasm', 'replay'].map(k => [k + 'Sha256', r[k].sha256])),
      runnerSha256: sha('TEST ONLY'), engine: { name, version: 'TEST ONLY', tier: 'TEST ONLY',
        architecture: 'TEST ONLY', host: 'TEST ONLY', executableSha256: sha(name) },
      status: 'complete', exitCode: 0, signal: null, replayVerified: true, snapshotRestored: true,
      engineTermination: { status: 'verified', source: 'wait4-child-receipt', exitCode: 0, signal: null },
      work: r.work, cpu: { source: 'process-user-system', scope: 'whole-process', allThreads: true,
        descendants: 'none', counterApi: 'wait4(child).ru_utime+ru_stime', target: 'engine-process',
        userMicroseconds: 1, systemMicroseconds: 1 } }));
    const before = { suite: [loaded], records }, after = structuredClone(before);
    const options = { baselineCommit: r.commit, candidateCommit: r.commit, synthetic: true };
    assert.equal(compare.compareMeasurements(before, after, options).rows.length, 2);
    after.records[0].cpu.target = 'transport-host-and-native-shell';
    assert.throws(() => compare.compareMeasurements(before, after, options), /CPU counter API\/engine target/);
    before.records[0].cpu.target = 'transport-host-and-native-shell';
    assert.throws(() => compare.compareMeasurements(before, after, options), /CPU counter API\/engine target/);
  });
  test('compressed dispatch creates no durable decoded file', () => {
    const names = fs.readdirSync(app);
    assert.deepEqual(names.filter(n => n.endsWith('.warp')), ['raw.warp']);
    for (const dir of fs.readdirSync(root)) if (fs.statSync(path.join(root, dir)).isDirectory())
      assert.ok(fs.readdirSync(path.join(root, dir)).every(n => !n.endsWith('.warp') || dir === 'fixture'));
    assert.ok(fs.statSync(raw).size < 65536);
    function walk(dir) {
      for (const n of fs.readdirSync(dir)) {
        const f = path.join(dir, n);
        if (fs.statSync(f).isDirectory()) walk(f);
        else if (f !== raw) {
          const b = fs.readFileSync(f);
          assert.ok(b.length < 4 || b.readUInt32LE(0) !== L.MAGIC, 'decoded WARP persisted: ' + f);
        }
      }
    }
    walk(root);
  });
  fs.writeFileSync(path.join(root, 'checks.json'), JSON.stringify({ checks, native: process.argv.includes('--native'),
    syntheticOnly: true, cpu: null, fps: null, expected, receipts }, null, 2));
  console.log(JSON.stringify({ complete: true, checks, native: process.argv.includes('--native'), cpu: null, fps: null }));
}
main().catch(e => { console.error(e); process.exitCode = 1; }).finally(() => {
  if (!out) fs.rmSync(root, { recursive: true, force: true });
});
