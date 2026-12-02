#!/usr/bin/env node
'use strict';
// Functional tooling controls only: the tiny module is not a game, capture
// provenance or performance measurement. Run under the fleet emulator lock.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const { shellResult, cpuOf } = require('../tools/wasm-replay.js');
const { compile } = require('../tools/watx.js');
const state = require('../lib/snapshot/wasm-state.js');
const { gexport } = require('../tools/wasm-replay/gexport.js');
const sigs = require('../tools/wasm-replay/wasm-sigs.js');
const recorder = require('../tools/wasm-replay/record.js');
const replay = require('../tools/wasm-replay/replay-core.js');
const logFormat = require('../tools/wasm-replay/log-format.js');
let checks = 0;
const test = (name, fn) => { fn(); checks++; console.log('PASS ' + name); };
const child = { status: 0, signal: null, stdout: 'WARP-RESULT {"ok":true}\n', stderr: 'CPURUN 1234 567 0\n' };
test('whole-process CPU and nested termination survive parsing', () => {
  const r = shellResult(child, 'd8');
  assert.equal(r.procUserMs, 1.234); assert.equal(r.procSysMs, 0.567);
  assert.equal(r.engineTermination.status, 'verified');
});
for (const bad of [{ status: 7 }, { status: null, signal: 'SIGTERM' }, { error: new Error('spawn') },
  { stderr: 'CPURUN 1234 567 7\n' }, { stderr: '' },
  { stderr: child.stderr + child.stderr }, { stdout: child.stdout + child.stdout }]) {
  test('success text cannot hide ' + JSON.stringify(bad), () => assert.throws(() => shellResult({ ...child, ...bad }, 'sm')));
}
test('CPU precision is not rounded to wall time', () => assert.deepEqual(cpuOf('CPURUN 1 2 0'), { procUserMs: 0.001, procSysMs: 0.002 }));
test('failed shell preserves stdout diagnostics without accepting success text', () => {
  assert.throws(() => shellResult({ ...child, status: 1,
    stdout: child.stdout + 'Error: snapshot twin module SHA mismatch\n',
    stderr: 'CPURUN 1234 567 1\n' }, 'd8'), error => {
    assert.match(error.message, /replay failed \(exit 1/);
    assert.match(error.message, /stdout:\nWARP-RESULT/);
    assert.match(error.message, /snapshot twin module SHA mismatch/);
    assert.match(error.message, /stderr:\nCPURUN 1234 567 1/);
    return true;
  });
});
if (process.argv.includes('--pure')) {
  console.log(`${checks} parser controls passed; no engine execution`);
  process.exit(0);
}
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'perf-warp-test-'));
try {
  const original = Buffer.from(compile(`
    (import "host" "memory" (memory 1 1 shared))
    (global $n (mut i32) (i32.const 0))
    (func (export "run") (param $v i32) (effects)
      (global.set $n (i32.add (global.get $n) (local.get $v)))
      (i32.store (i32.const 0) (global.get $n)))
  `, new Map(), { mode: 'production' }).wasmBinary);
  const wasm = state.prepareModuleBytes(original);
  test('snapshot twin includes wrapper and differs from ordinary gexport', () => {
    assert.notDeepEqual(wasm, gexport(original).bytes);
    assert.ok(sigs.parse(wasm).exports.some(e => e.name === state.RUN_DEPTH));
  });
  const wasmPath = path.join(dir, 'snapshot.wasm'), log = path.join(dir, 'window.warp');
  fs.writeFileSync(wasmPath, wasm);
  const memory = new WebAssembly.Memory({ initial: 1, maximum: 1, shared: true });
  const rec = recorder.create({ file: log, wasmBytes: wasm, memory, sync: 'all', scanThreads: 0, maxPages: 1, from: 2, to: 5 });
  const instance = rec.instantiate(new WebAssembly.Module(wasm), { host: { memory } });
  for (let b = 0; b < 6; b++) { rec.mark(1, b); instance.exports.run(3); }
  rec.finish();
  const raw = fs.readFileSync(log), words = new Uint32Array(raw.buffer, raw.byteOffset, raw.length / 4);
  test('actual recorder snapshot window replays with exact module identity and work', () => {
    const r = replay.run({ wasm, log: words, now: () => performance.now(), WasmSigs: sigs, WarpLog: logFormat });
    assert.equal(r.ok, true); assert.equal(r.firstMark, 2); assert.equal(r.lastMark, 5);
    assert.equal(r.runCalls, 3); assert.equal(r.hash.ok, true);
    assert.throws(() => replay.run({ wasm: gexport(original).bytes, log: words, now: () => performance.now(), WasmSigs: sigs, WarpLog: logFormat }));
  });
  const cli = path.resolve(__dirname, '../tools/wasm-replay.js');
  const invoke = (engine, extra = [], env = process.env) => spawnSync(process.execPath,
    [cli, 'replay', `--wasm=${wasmPath}`, `--log=${log}`, `--engine=${engine}`, ...extra],
    { encoding: 'utf8', env, timeout: 15000 });
  for (const [engine, executable] of [['d8', process.env.WARP_D8], ['sm', process.env.WARP_SM]]) {
    if (!executable) continue;
    test(engine + ' CLI replays real tiny WARP and retains raw nested process receipt', () => {
      const receipt = path.join(dir, engine + '.json');
      const options = [`--process-receipt=${receipt}`];
      const engineArgs = process.env[engine === 'd8' ? 'WARP_D8_ARGS' : 'WARP_SM_ARGS'];
      if (engineArgs) options.push(`--engine-args=${engineArgs}`);
      const p = invoke(engine, options);
      assert.equal(p.status, 0, p.stderr);
      const r = JSON.parse(p.stdout), nested = JSON.parse(fs.readFileSync(receipt));
      assert.equal(r.ok, true); assert.equal(r.runCalls, 3); assert.equal(r.engineTermination.exitCode, 0);
      assert.equal(nested.status, 0); assert.match(nested.stderr, /^CPURUN \d+ \d+ 0$/m);
    });
  }
  test('actual shell success text followed by exit 7 fails the outer CLI', () => {
    const fake = path.join(dir, 'exit-after-result');
    fs.writeFileSync(fake, '#!' + process.execPath + '\nconsole.log(\'WARP-RESULT {"ok":true}\');process.exit(7);\n', { mode: 0o700 });
    const receipt = path.join(dir, 'failed.json');
    const p = invoke('d8', [`--process-receipt=${receipt}`], { ...process.env, WARP_D8: fake });
    assert.notEqual(p.status, 0); assert.equal(p.stdout, '');
    const nested = JSON.parse(fs.readFileSync(receipt));
    assert.equal(nested.status, 7); assert.match(nested.stderr, /^CPURUN \d+ \d+ 7$/m);
  });
} finally {
  if (process.env.PERF_WARP_TEST_OUTPUT) {
    const output = process.env.PERF_WARP_TEST_OUTPUT;
    fs.mkdirSync(output, { recursive: true });
    for (const file of fs.readdirSync(dir)) fs.copyFileSync(path.join(dir, file), path.join(output, file));
  }
  fs.rmSync(dir, { recursive: true, force: true });
}
console.log(`${checks} tooling controls passed; zero game measurements`);
