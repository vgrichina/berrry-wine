'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const vm = require('node:vm');
const { compile } = require('../tools/watx.js');
const { gexport } = require('../tools/wasm-replay/gexport.js');
const Recorder = require('../tools/wasm-replay/record.js');
const Sigs = require('../tools/wasm-replay/wasm-sigs.js');
const L = require('../tools/wasm-replay/log-format.js');
const P = require('../tools/wasm-replay-profile.cjs');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'profile-end-flush-'));
try {
  const invocation = P.sampledCommand({ ctl: '/control', ack: '/ack', output: '/output', counter: '/cpurun', executable: '/official/js', engineFlags: ['--wasm-compiler=ion'], frequency: 997, engineEnvironment: { IONPERF: 'func', PERF_SPEW_DIR: '/output', LD_LIBRARY_PATH: '/official' } });
  const envAt = invocation.indexOf('env');
  assert(envAt > invocation.indexOf('--init-groups'));
  assert.deepEqual(invocation.slice(envAt), ['env', 'IONPERF=func', 'PERF_SPEW_DIR=/output', 'LD_LIBRARY_PATH=/official', '/cpurun', '/official/js', '--wasm-compiler=ion', '/output/replay.js']);
  assert(!invocation.slice(0,envAt).includes('IONPERF=func'));
  const wasm = gexport(Buffer.from(compile(`
    (import "host" "memory" (memory 1 1 shared))
    (global $counter (mut i32) (i32.const 5))
    (global $wide (mut i64) (i64.const -1))
    (global $negativeZero (mut f64) (f64.const -0))
    (func (export "run") (effects)
      (global.set $counter (i32.add (global.get $counter) (i32.const 1)))
      (i32.store (i32.const 65532) (global.get $counter)))
  `, new Map(), { mode: 'production' }).wasmBinary)).bytes;
  const sigs = Sigs.parse(wasm), file = path.join(dir, 'fixture.warp');
  const memory = new WebAssembly.Memory({ initial: 1, maximum: 1, shared: true });
  const rec = Recorder.create({ file, wasmBytes: wasm, memory, sync: 'all', scanThreads: 0, maxPages: 1, from: 2, to: 4 });
  const mod = new WebAssembly.Module(wasm);
  const instances = [rec.instantiate(mod, { host: { memory } }), rec.instantiate(mod, { host: { memory } })];
  const expected = [];
  for (let b = 0; b <= 4; b++) {
    // Host writes after the last export are only recorded by finish() after MARK.
    rec.mark(1, b, b === 4 ? () => { new Uint32Array(memory.buffer)[7] = 0x12345678; } : undefined);
    if (b === 2 || b === 4) expected.push({ memory: { bytes: 65536, hash: L.hashWords(new Uint32Array(memory.buffer), 0, 16384) }, globals: instances.map(i => sigs.globals.filter(g => g.mutable).map(g => ({ index: g.index, type: g.type, words: L.valueWords(g.type, i.exports['__wrg' + g.index].value) }))) });
    if (b < 4) instances.forEach(i => i.exports.run());
  }
  rec.finish();
  const log = fs.readFileSync(file);
  const libraries = ['wasm-sigs.js', 'log-format.js', 'replay-core.js'].map(n => fs.readFileSync(path.join(__dirname, '../tools/wasm-replay', n), 'utf8').replace(/^if \(typeof module.*$/m, '')).join('\n');
  const config = { engine: 'v8', wasm: 'fixture.wasm', log: 'fixture.warp', start: 2, end: 4, engineVersion: 'fixture-engine' };
  function run(endpoints, engineVersion = 'fixture-engine') {
    const output = []; let command = 'continue';
    vm.runInNewContext(P.shellSource({ ...config, endpoints }, libraries), {
      WebAssembly, Uint8Array, Uint32Array, Float32Array, Float64Array, BigInt,
      version: () => engineVersion, readbuffer: p => p.endsWith('.wasm') ? wasm : log,
      print: line => { output.push(line); command = line.startsWith('WARP-PROFILE-READY ') ? 'observe' : 'continue'; }, readline: () => command
    });
    return output;
  }
  const marks = run().filter(l => l.startsWith('WARP-PROFILE-MARK ')).map(l => JSON.parse(l.slice(18)));
  const diagnostic = run();
  const final = JSON.parse(diagnostic.at(-1).slice(12));
  assert(final.counts.mem > marks[1].counts.mem, 'fixture must contain a trailing host-memory flush');
  expected.forEach((e, i) => { e.counts = i === 1 ? final.counts : marks[i].counts; });
  const output = run(expected);
  assert.equal(output.filter(l => l.startsWith('WARP-PROFILE-READY ')).length, 2);
  const observed = output.filter(l => l.startsWith('WARP-PROFILE-MARK ')).map(l => JSON.parse(l.slice(18)).observer);
  assert.deepEqual(observed, expected);
  assert.equal(JSON.parse(output.at(-1).slice(12)).hashMode, 'full');
  // Each endpoint independently rejects changes, including the final memory
  // word and the last global in the second actual instance.
  for (const endpoint of [0, 1]) {
    for (const mutate of [e => e.memory.hash[0] ^= 1, e => e.memory.bytes -= 4,
      e => e.globals[1].at(-1).words[1] ^= 1, e => e.globals.pop(),
      e => e.globals[1].pop(), e => e.counts.xcalls++]) {
      const bad = structuredClone(expected); mutate(bad[endpoint]);
      assert.throws(() => run(bad), /endpoint:/);
    }
  }
  assert.throws(() => run(expected, 'wrong-engine'), /engine version mismatch/);
  console.log('PASS final host-memory flush before strict END observation; both-endpoint negative controls');
} finally { fs.rmSync(dir, { recursive: true, force: true }); }
