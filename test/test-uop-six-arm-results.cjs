'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const { ARMS, COMMIT, ENGINES, WORKLOADS, consume, table, settings } = require('../tools/uop-six-arm-results.cjs');
const hash = n => n.toString(16).padStart(64, '0');
const qualification = () => ({ status: 'passed', source: 'producer', receiptSha256: hash(10),
  guestState: true, snapRestored: true, strictCrossings: true, endReached: true, eof: true, finalGuestHash: true });
// Entirely authored synthetic receipts. No module, game, replay or timed work runs.
function fixture(repeats = 3) {
  const module = { status: 'qualified', sourceCommit: COMMIT, sha256: hash(1), factsSha256: hash(2), receiptSha256: hash(3) };
  const engines = Object.fromEntries(ENGINES.map((e, i) => [e, { version: `synthetic-${e}`, tier: `synthetic-tier-${e}`, sha256: hash(20 + i),
    native: { status: 'qualified', receiptSha256: hash(22 + i), moduleSha256: module.sha256, engineSha256: hash(20 + i),
      version: `synthetic-${e}`, tier: `synthetic-tier-${e}`, function: '$uop_fast', operations: [114, 115, 116, 117, 118, 119] } }]));
  const workloads = Object.fromEntries(WORKLOADS.map((w, i) => [w, { status: 'qualified',
    identity: { snapshotSha256: hash(30 + i), warpSha256: hash(40 + i), recipeSha256: hash(50 + i), originalModuleSha256: module.sha256 },
    qualification: qualification(),
    work: { presentedFrames: 10, frameMd5: Array.from({ length: 10 }, (_, j) => (i * 10 + j).toString(16).padStart(32, '0')),
      apiCounts: { BitBlt: 20, timeGetTime: 50 }, guestStartMs: 1000, guestEndMs: 3000, fixedWork: { firstBatch: 100, lastBatch: 200 } },
    replayExpected: { marks: 101, firstMark: 100, lastMark: 200, runCalls: 400, counts: { xcalls: 400, icalls: 70, mem: 5, memBytes: 1200, insts: 1 },
      hash: { ok: true, recorded: [123, 456], replayed: [123, 456], spans: 8, getters: ['get_eip'] } } }]));
  const input = { schemaVersion: 1, synthetic: true, requestedCommit: COMMIT, repeats, module, engines, workloads,
    environment: { status: 'qualified', quiet: true, boxId: 'synthetic-no-box', cpuModel: 'synthetic CPU', cores: 4, receiptSha256: hash(60) }, samples: [] };
  const arms = Object.keys(ARMS);
  for (let repeat = 1; repeat <= repeats; repeat++) for (const e of ENGINES) for (const w of WORKLOADS)
    for (let j = 0; j < arms.length; j++) {
      const arm = arms[(j + repeat - 1) % arms.length], original = workloads[w];
      const user = arm === 'control' ? [90000, 100000, 120000, 140000][repeat - 1] :
        [70000, 80000, 90000, 100000][repeat - 1] + arms.indexOf(arm) * 1000;
      input.samples.push({ engine: e, workload: w, arm, repeat, moduleSha256: module.sha256, workloadIdentity: original.identity,
        engineIdentity: { sha256: engines[e].sha256, version: engines[e].version, tier: engines[e].tier }, settings: settings(arm),
        qualification: qualification(), work: original.work,
        replay: { ...original.replayExpected, ok: true, hashMode: 'guest', flushed: true, settings: settings(arm), looseMismatches: {}, pureMs: 999999 },
        engineTermination: { source: 'wait4-child-receipt', status: 'verified', exitCode: 0, signal: null },
        cpu: { source: 'process-user-system', scope: 'whole-process', allThreads: true, descendants: 'none', target: 'engine-process',
          counterApi: 'wait4(child).ru_utime+ru_stime', userMicroseconds: user, systemMicroseconds: arm === 'control' ? 1000 : 500000 } });
    }
  // Real JSON inputs do not share fixture object references.
  return JSON.parse(JSON.stringify(input));
}
function runTests() {
  let cases = 0;
  const test = (name, fn) => { fn(); cases++; console.log(`PASS ${name}`); };
  test('owner six exact numeric masks and zero/mask pairs including control', () => {
    assert.deepEqual(ARMS, { control: 0x26ffdb7, A: 0x66ffdb7, B: 0xa6ffdb7, C: 0x126ffdb7, D: 0x226ffdb7, all: 0x3e6ffdb7 });
    assert.deepEqual(settings('control'), [{ name: 'set_uop_opt', value: 0 }, { name: 'set_uop_opt', value: 0x26ffdb7 }]);
  });
  test('full synthetic 144-sample matrix; user CPU only, raw control spread', () => {
    const input = fixture(), before = structuredClone(input), r = consume(input);
    assert.equal(r.status, 'synthetic'); assert.equal(r.rows.length, 48); assert.equal(r.samples.length, 144);
    assert.equal(r.recommendation, null); assert.deepEqual(input, before);
    const c = r.rows[0], a = r.rows[1];
    assert.equal(c.medianUserMicroseconds, 100000); assert.equal(c.userMsPerFrame, 10);
    assert.deepEqual(c.controlNoise.rawUserMicroseconds, [90000, 100000, 120000]);
    assert.equal(c.controlNoise.minDeviationMicroseconds, -10000); assert.equal(c.controlNoise.maxDeviationMicroseconds, 20000);
    assert.ok(Math.abs(c.controlNoise.minPercent + 10) < 1e-10); assert.ok(Math.abs(c.controlNoise.maxPercent - 20) < 1e-10);
    assert.equal(a.medianUserMicroseconds, 81000); assert.equal(a.userMsPerFrame, 8.1);
    assert.equal(a.medianSystemMicroseconds, 500000); assert.ok(Math.abs(a.percentVsControl + 19) < 1e-10);
    assert.equal(r.rows[5].kind, 'interaction'); assert.match(table(r), /SYNTHETIC/); assert.match(table(r), /all \(interaction\)/);
  });
  test('four repeats use midpoint median', () => {
    const r = consume(fixture(4)); assert.equal(r.status, 'synthetic'); assert.equal(r.rows[0].medianUserMicroseconds, 110000);
  });
  test('non-synthetic receipt aggregation still makes no recommendation or correctness claim', () => {
    const f = fixture(); f.synthetic = false; const r = consume(f);
    assert.equal(r.status, 'aggregated'); assert.equal(r.recommendation, null); assert.match(r.benchmarkCorrectness, /not established/);
  });
  const negatives = [
    ['missing arm', f => { f.samples = f.samples.filter(s => s.arm !== 'D'); }, /missing arm/],
    ['missing repeat', f => f.samples.pop(), /missing arm/],
    ['duplicate repeat', f => f.samples.push(f.samples[0]), /duplicate repeat/],
    ['repeat count below three', f => { f.repeats = 2; }, /three repeats/],
    ['repeat out of range', f => { f.samples[0].repeat = 4; }, /invalid\/duplicate/],
    ['unknown arm', f => { f.samples[0].arm = 'E'; }, /unknown sample/],
    ['wrong branch', f => { f.requestedCommit = 'main'; }, /commit/],
    ['wrong module provenance', f => { f.module.sourceCommit = 'main'; }, /provenance/],
    ['wrong sample module', f => { f.samples[0].moduleSha256 = hash(99); }, /identity mismatch/],
    ['wrong capsule', f => { f.samples[0].workloadIdentity.warpSha256 = hash(99); }, /identity mismatch/],
    ['wrong original module', f => { f.workloads.H2.identity.originalModuleSha256 = hash(99); }, /original workload/],
    ['wrong engine', f => { f.samples[0].engineIdentity.version = 'other'; }, /engine identity/],
    ['wrong native capture', f => { f.engines.sm.native.moduleSha256 = hash(99); }, /native capture/],
    ['wrong native tier', f => { f.engines.sm.native.tier = 'other'; }, /native capture/],
    ['non-alternating arms', f => { const s = f.samples.findIndex(s => s.engine === 'v8' && s.workload === 'H3walk' && s.arm === 'control' && s.repeat === 2); f.samples.splice(1, 0, f.samples.splice(s, 1)[0]); }, /must alternate/],
    ['reversed settings', f => { f.samples[0].settings.reverse(); }, /ordered zero/],
    ['control without reset', f => { f.samples[0].settings.shift(); }, /ordered zero/],
    ['wrong mask', f => { f.samples[0].settings[1].value++; }, /ordered zero/],
    ['replay settings order', f => { f.samples[0].replay.settings.reverse(); }, /replay receipt/],
    ['full hash contradicts settings', f => { f.samples[0].replay.hashMode = 'full'; }, /replay receipt/],
    ['no flush contradicts settings', f => { f.samples[0].replay.flushed = false; }, /replay receipt/],
    ['loose crossing', f => { f.samples[0].replay.looseMismatches = { get_eip: 1 }; }, /replay receipt/],
    ['crossing count mismatch', f => { f.samples[0].replay.counts.icalls++; }, /replay receipt/],
    ['run call count mismatch', f => { f.samples[0].replay.runCalls++; }, /replay receipt/],
    ['final GHASH mismatch', f => { f.samples[0].replay.hash.replayed[0]++; }, /replay receipt/],
    ['failed producer', f => { f.samples[0].qualification.status = 'failed'; }, /producer qualification/],
    ['partial SNAP', f => { delete f.samples[0].qualification.snapRestored; }, /producer qualification/],
    ['partial END', f => { f.samples[0].qualification.endReached = false; }, /producer qualification/],
    ['partial EOF', f => { f.samples[0].qualification.eof = false; }, /producer qualification/],
    ['unqualified final guest hash', f => { f.samples[0].qualification.finalGuestHash = false; }, /producer qualification/],
    ['no producer receipt', f => { delete f.samples[0].qualification.receiptSha256; }, /producer qualification/],
    ['original qualification failed', f => { f.workloads.SC.qualification.guestState = false; }, /original producer/],
    ['zero original frames', f => { f.workloads.H3walk.work.presentedFrames = 0; }, /original work/],
    ['zero frames', f => { f.samples[0].work.presentedFrames = 0; }, /frames\/hashes/],
    ['wrong frames', f => { f.samples[0].work.presentedFrames++; }, /frames\/hashes/],
    ['frame hash mismatch', f => { f.samples[0].work.frameMd5[0] = 'f'.repeat(32); }, /frames\/hashes/],
    ['API mismatch', f => { f.samples[0].work.apiCounts.BitBlt++; }, /frames\/hashes/],
    ['clock mismatch', f => { f.samples[0].work.guestEndMs++; }, /frames\/hashes/],
    ['fixed work mismatch', f => { f.samples[0].work.fixedWork.lastBatch++; }, /frames\/hashes/],
    ['failed termination', f => { f.samples[0].engineTermination.exitCode = 1; }, /termination/],
    ['pureMs substituted', f => { f.samples[0].cpu = { pureMs: 12 }; }, /CPU receipt/],
    ['CPU wrong scope', f => { f.samples[0].cpu.scope = 'window'; }, /CPU receipt/],
    ['negative user CPU', f => { f.samples[0].cpu.userMicroseconds = -1; }, /CPU receipt/],
    ['nonfinite user CPU', f => { f.samples[0].cpu.userMicroseconds = Infinity; }, /CPU receipt/],
    ['NaN system CPU', f => { f.samples[0].cpu.systemMicroseconds = NaN; }, /CPU receipt/],
    ['negative system CPU', f => { f.samples[0].cpu.systemMicroseconds = -1; }, /CPU receipt/],
    ['zero control CPU', f => { f.samples[0].cpu.userMicroseconds = 0; }, /CPU receipt/],
    ['missing raw samples', f => { delete f.samples; }, /raw samples/],
  ];
  for (const [name, mutate, error] of negatives) test(name, () => {
    const f = fixture(); mutate(f); const r = consume(f);
    assert.equal(r.status, 'invalid'); assert.match(r.errors.join(' '), error); assert.equal(r.rows.length, 0); assert.equal(r.recommendation, null);
  });
  for (const [name, mutate] of [
    ['module', f => { f.module = null; }],
    ['SM', f => { delete f.engines.sm; }], ['capsule', f => { f.workloads.H2.status = 'missing'; }],
    ['native capture', f => { delete f.engines.sm.native; }], ['quiet environment', f => { f.environment = null; }],
  ]) test(`missing ${name} remains incomplete`, () => {
    const f = fixture(); mutate(f); const r = consume(f);
    assert.equal(r.status, 'incomplete'); assert.ok(r.missingPrerequisites.length); assert.equal(r.rows.length, 0); assert.equal(r.recommendation, null);
  });
  for (const kind of ['valid string control', 'single array arm', 'adjacent distinct array controls']) test(`${kind}: library and CLI schema/order validation`, () => {
    const f = fixture(), valid = kind === 'valid string control';
    assert.equal(f.samples[0].arm, 'control');
    if (kind === 'adjacent distinct array controls') {
      const i = f.samples.findIndex(s => s.engine === 'v8' && s.workload === 'H3walk' && s.arm === 'control' && s.repeat === 2);
      assert.ok(i > 1);
      f.samples.splice(1, 0, f.samples.splice(i, 1)[0]);
      f.samples[1].arm = ['control'];
    }
    if (!valid) f.samples[0].arm = ['control'];
    if (kind === 'adjacent distinct array controls') {
      assert.notStrictEqual(f.samples[0].arm, f.samples[1].arm);
      assert.deepEqual(f.samples[0].arm, f.samples[1].arm);
      assert.equal(f.samples[0].engine, f.samples[1].engine);
      assert.equal(f.samples[0].workload, f.samples[1].workload);
      assert.notEqual(f.samples[0].repeat, f.samples[1].repeat);
    }
    const verify = r => {
      assert.equal(r.status, valid ? 'synthetic' : 'invalid');
      assert.equal(r.rows.length, valid ? 48 : 0);
      assert.equal(r.samples.length, valid ? 144 : 0);
      if (valid) {
        assert.deepEqual(r.errors, []);
        assert.equal(r.samples[0].arm, 'control');
        assert.deepEqual(r.samples[0].settings, settings('control'));
      } else assert.deepEqual(r.errors, ['unknown sample engine/workload/arm']);
    };
    verify(consume(f));
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'uop-six-arm-schema-'));
    try {
      const file = path.join(dir, 'input.json');
      fs.writeFileSync(file, JSON.stringify(f));
      const r = spawnSync(process.execPath, [path.resolve(__dirname, '../tools/uop-six-arm-results.cjs'), file],
        { encoding: 'utf8', maxBuffer: 8 * 1024 * 1024 });
      assert.ifError(r.error); assert.equal(r.signal, null);
      assert.equal(r.status, valid ? 0 : 1, r.stderr);
      verify(JSON.parse(r.stdout));
    } finally { fs.rmSync(dir, { recursive: true, force: true }); }
  });
  test('CLI JSON/table and exit statuses using temporary authored input', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'uop-six-arm-'));
    try {
      const file = path.join(dir, 'input.json'), prefix = path.join(dir, 'output');
      const invoke = args => spawnSync(process.execPath, [path.resolve(__dirname, '../tools/uop-six-arm-results.cjs'), ...args], { encoding: 'utf8', maxBuffer: 8 * 1024 * 1024 });
      fs.writeFileSync(file, JSON.stringify(fixture()));
      const r = invoke([file, '--out', prefix]); assert.equal(r.status, 0, r.stderr);
      assert.equal(JSON.parse(r.stdout).status, 'synthetic'); assert.match(r.stderr, /User ms\/frame/);
      assert.deepEqual(JSON.parse(fs.readFileSync(prefix + '.json')), JSON.parse(r.stdout));
      assert.equal(fs.readFileSync(prefix + '.md', 'utf8'), r.stderr);
      assert.equal(invoke([file, '--out', prefix]).status, 1);
      const f = fixture(); f.samples = []; fs.writeFileSync(file, JSON.stringify(f)); assert.equal(invoke([file]).status, 1);
      f.module = null; f.engines = null; f.workloads = null; fs.writeFileSync(file, JSON.stringify(f)); assert.equal(invoke([file]).status, 2);
    } finally { fs.rmSync(dir, { recursive: true, force: true }); }
  });
  console.log(`${cases} synthetic consumer tests passed`);
}
if (require.main === module) runTests();
module.exports = { fixture };
