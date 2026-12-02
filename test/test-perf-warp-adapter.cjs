'use strict';
// SYNTHETIC receipts only; no child or engine processes and no wasm execution.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const adapter = require('../tools/perf-warp-adapter.cjs');
const expected = { engine: 'spidermonkey', firstMark: 1700, lastMark: 2700, runCalls: 1000, hash: [12, 34] };
function upstream() {
  return { engine: 'sm', engineArgs: '', rep: 0, ok: true,
    hashMode: 'full', hash: { ok: true, recorded: [12, 34], replayed: [12, 34] },
    marks: 1001, firstMark: 1700, lastMark: 2700, runCalls: 1000,
    counts: { xcalls: 3200, icalls: 230, mem: 20, memBytes: 1234, insts: 1 },
    settings: [], flushed: false, looseMismatches: {},
    procUserMs: 123.456, procSysMs: 6.543,
    windowMs: 9999, pureMs: 8888, totalMs: 11111 };
}
const child = r => ({ status: 0, signal: null, stdout: JSON.stringify(r), stderr: '' });
test('upstream process CPU converts exactly; elapsed fields never become CPU or denominators', () => {
  const result = adapter.parse(child(upstream()), expected);
  assert.equal(result.kind, 'warp-cli-observation');
  assert.equal(result.cpu.scope, 'whole-process');
  assert.equal(result.cpu.userMicroseconds, 123456);
  assert.equal(result.cpu.systemMicroseconds, 6543);
  assert.deepEqual(result.engineTermination, { status: 'unknown' });
  assert.equal(result.guestMilliseconds, undefined);
  assert.equal(result.presentedFrames, undefined);
  assert.equal(result.snapshotRestored, undefined);
  assert.equal(result.engine.version, undefined);
});
test('actual CLI flags map both engines and select executable through upstream env', async () => {
  for (const [name, shell] of [['d8', 'd8'], ['spidermonkey', 'sm']]) {
    const job = { replayCli: '/source/tools/wasm-replay.js', wasm: '/data/m.gexp.wasm',
      log: '/data/r.warp', executable: '/shell with spaces/bin', engine: name };
    let calls = 0;
    const result = await adapter.observe(job, { ...expected, engine: name }, async command => {
      calls++;
      assert.deepEqual(command.args, [job.replayCli, 'replay', '--log=/data/r.warp',
        '--wasm=/data/m.gexp.wasm', `--engine=${shell}`, '--reps=1']);
      assert.deepEqual(command.env, { [`WARP_${shell.toUpperCase()}`]: job.executable });
      const r = upstream(); r.engine = shell; return child(r);
    });
    assert.equal(calls, 1);
    assert.equal(result.engine, name);
  }
});
for (const [name, mutate] of [
  ['different engine', r => { r.engine = 'spidermonkey'; }],
  ['extra repetition', r => { r.rep = 1; }],
  ['extra engine flags', r => { r.engineArgs = '--foo'; }],
  ['failed replay', r => { r.ok = false; }],
  ['missing hash', r => { delete r.hash; }],
  ['false hash', r => { r.hash.ok = false; }],
  ['recorded hash mismatch', r => { r.hash.recorded[0]++; }],
  ['replayed hash mismatch', r => { r.hash.replayed[1]++; }],
  ['malformed hash', r => { r.hash.replayed = [12]; }],
  ['guest hash instead of full', r => { r.hashMode = 'guest'; }],
  ['changed settings', r => { r.settings = [{ name: 'setter', value: 1 }]; }],
  ['flushed code', r => { r.flushed = true; }],
  ['loose mismatches', r => { r.looseMismatches = { get_eip: 1 }; }],
  ['malformed loose metadata', r => { r.looseMismatches = 7; }],
  ['wrong first mark', r => { r.firstMark++; }],
  ['wrong last mark', r => { r.lastMark++; }],
  ['wrong run calls', r => { r.runCalls--; }],
  ['missing marks', r => { r.marks = 1; }],
  ['invalid crossing count', r => { r.counts.xcalls = 0; }],
  ['no instance', r => { r.counts.insts = 0; }],
  ['missing CPU', r => { delete r.procUserMs; }],
  ['negative CPU', r => { r.procSysMs = -1; }],
  ['fractional microsecond', r => { r.procUserMs = 0.0005; }],
  ['CPU string', r => { r.procUserMs = '123'; }],
  ['unsafe CPU', r => { r.procUserMs = 1e30; }],
  ['zero CPU', r => { r.procUserMs = r.procSysMs = 0; }],
]) test(`rejects ${name}`, () => {
  const r = upstream(); mutate(r);
  assert.throws(() => adapter.parse(child(r), expected));
});
test('malformed/duplicate JSON and unknown or failed outer completion refuse, no retries', async () => {
  for (const change of [ { stdout: '{' }, { stdout: '' },
    { stdout: JSON.stringify(upstream()) + '\n' + JSON.stringify(upstream()) },
    { status: null }, { status: 4 }, { signal: 'SIGKILL' }, { error: 'failure' } ]) {
    assert.throws(() => adapter.parse({ ...child(upstream()), ...change }, expected));
  }
  await assert.rejects(adapter.observe({}, expected), /explicit executor required/);
  let calls = 0;
  const job = { replayCli: '/cli', wasm: '/wasm', log: '/log', executable: '/sm', engine: 'spidermonkey' };
  await assert.rejects(adapter.observe(job, expected, async () => {
    calls++; return { ...child(upstream()), status: 1 };
  }), /outer replay CLI failed/);
  assert.equal(calls, 1);
});
test('missing capture expectations and unsupported paths/engines refuse', () => {
  assert.throws(() => adapter.parse(child(upstream()), { ...expected, hash: undefined }), /hash/);
  assert.throws(() => adapter.parse(child(upstream()), undefined));
  assert.throws(() => adapter.invocation({ engine: 'node' }), /unsupported/);
  assert.throws(() => adapter.invocation({ engine: 'd8', replayCli: 'relative' }), /absolute/);
});
