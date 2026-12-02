#!/usr/bin/env node
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const runner = require('../tools/perf-warp-runner.cjs');
const { shellResult } = require('../tools/wasm-replay.js');
let checks = 0;
function test(name, fn) { fn(); checks++; console.log('PASS ' + name); }
const counts = { xcalls: 3, icalls: 0, mem: 0, memBytes: 0, insts: 1 };
const expected = { engine: 'd8', firstMark: 2, lastMark: 5, runCalls: 3, hash: [1, 2], counts };
const result = { ok: true, hashMode: 'full', hash: { ok: true, recorded: [1, 2], replayed: [1, 2] },
  settings: [], flushed: false, looseMismatches: {}, firstMark: 2, lastMark: 5, runCalls: 3, marks: 4, counts };
const nested = { engine: 'd8', executable: '/native/v8', status: 0, signal: null, error: null,
  stdout: 'WARP-RESULT ' + JSON.stringify(result) + '\n', stderr: 'CPURUN 123 456 0\n' };
const child = { status: 0, signal: null, stdout: JSON.stringify({ engine: 'd8', engineArgs: '', rep: 0,
  ...shellResult(nested, 'd8') }), stderr: '' };
test('raw nested wait4 receipt agrees with whole-process CPU and full replay', () => {
  const got = runner.verifyReplay(child, nested, expected, nested.executable);
  assert.equal(got.cpu.userMicroseconds, 123); assert.equal(got.cpu.systemMicroseconds, 456);
  assert.equal(got.engineTermination.status, 'verified');
});
for (const [label, change] of [
  ['exit 7 after success text', { status: 7 }],
  ['terminated engine', { status: null, signal: 'SIGTERM' }],
  ['wrong native executable', { executable: '/decoy/v8' }],
  ['different nested CPU', { stderr: 'CPURUN 124 456 0\n' }],
  ['nonzero wait4 exit', { stderr: 'CPURUN 123 456 7\n' }],
  ['missing wait4 receipt', { stderr: '' }],
  ['duplicate wait4 receipt', { stderr: nested.stderr + nested.stderr }],
]) test(label + ' cannot become a measurement', () => assert.throws(() =>
  runner.verifyReplay(child, { ...nested, ...change }, expected, nested.executable)));
test('capture crossing counts must match, even with matching memory hash', () => assert.throws(() =>
  runner.verifyReplay(child, nested, { ...expected, counts: { ...counts, insts: 2 } }, nested.executable)));
test('outer CLI CPU cannot replace engine CPU', () => {
  const r = JSON.parse(child.stdout); r.procUserMs++;
  assert.throws(() => runner.verifyReplay({ ...child, stdout: JSON.stringify(r) }, nested, expected, nested.executable));
});
test('no injectable loader can turn a tiny tooling fixture into a game record', () =>
  assert.throws(() => runner.runJob({ schemaVersion: 1, operation: 'synthetic-test' })));

if (process.argv.includes('--engines')) {
  // An authored tiny module exercises the actual recorder -> CLI -> cpurun ->
  // native shell chain. It is not game evidence and produces no game record.
  const { compile } = require('../tools/watx.js');
  const state = require('../lib/snapshot/wasm-state.js');
  const recorder = require('../tools/wasm-replay/record.js');
  const replay = require('../tools/wasm-replay/replay-core.js');
  const sigs = require('../tools/wasm-replay/wasm-sigs.js');
  const logFormat = require('../tools/wasm-replay/log-format.js');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'perf-live-test-'));
  try {
    const wasm = state.prepareModuleBytes(Buffer.from(compile(`
      (import "host" "memory" (memory 1 1 shared))
      (global $n (mut i32) (i32.const 0))
      (func (export "run") (param $v i32) (effects)
        (global.set $n (i32.add (global.get $n) (local.get $v)))
        (i32.store (i32.const 0) (global.get $n)))
    `, new Map(), { mode: 'production' }).wasmBinary));
    const wasmPath = path.join(dir, 'tiny.wasm'), log = path.join(dir, 'tiny.warp');
    fs.writeFileSync(wasmPath, wasm);
    const memory = new WebAssembly.Memory({ initial: 1, maximum: 1, shared: true });
    const rec = recorder.create({ file: log, wasmBytes: wasm, memory, sync: 'all', scanThreads: 0,
      maxPages: 1, from: 2, to: 5 });
    const instance = rec.instantiate(new WebAssembly.Module(wasm), { host: { memory } });
    for (let b = 0; b < 6; b++) { rec.mark(1, b); instance.exports.run(3); }
    rec.finish();
    const raw = fs.readFileSync(log);
    const baseline = replay.run({ wasm, log: new Uint32Array(raw.buffer, raw.byteOffset, raw.length / 4),
      now: () => performance.now(), WasmSigs: sigs, WarpLog: logFormat });
    for (const [engine, variable] of [['d8', 'WARP_D8'], ['spidermonkey', 'WARP_SM']]) {
      assert.ok(process.env[variable], `${variable} native executable required`);
      test(engine + ' live bridge retains real native CPU and exact work', () => {
        const got = runner.runReplay({ wasm: wasmPath, log, engine, executable: process.env[variable],
          expected: { firstMark: 2, lastMark: 5, runCalls: 3,
            hash: baseline.hash.recorded, counts: baseline.counts } });
        assert.equal(got.observation.engineTermination.status, 'verified');
        assert.equal(got.retained.nested.status, 0);
        assert.ok(got.observation.cpu.userMicroseconds + got.observation.cpu.systemMicroseconds > 0);
        assert.equal(got.observation.correctness.runCalls, 3);
        assert.equal(got.observation.kind, 'warp-cli-observation');
      });
    }
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
}
console.log(`${checks} live-runner controls passed; zero game measurements`);
