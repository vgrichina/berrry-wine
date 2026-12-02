#!/usr/bin/env node
'use strict';
// A host writer re-enters Wasm before returning: its after-import diff is too
// late. Model the software backend's allocate/map/copy/compile sequence.
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');
const { compile } = require('../tools/watx.js');
const { gexport } = require('../tools/wasm-replay/gexport.js');
const Recorder = require('../tools/wasm-replay/record.js');
const root = path.join(__dirname, '..');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'warp-export-ranges-'));
const wasm = gexport(Buffer.from(compile(`
  (import "host" "memory" (memory 16 16 shared))
  (import "host" "gpu_stream_kick" (func $kick (param i32) (result i32)))
  (global $heap (mut i32) (i32.const 0x20010))
  (func (export "guest_alloc") (param $n i32) (result i32) (effects) (local $p i32)
    (local.set $p (global.get $heap))
    (global.set $heap (i32.add (global.get $heap) (local.get $n)))
    (i32.store (local.get $p) (i32.const 0))
    (local.get $p))
  (func (export "guest_to_wasm") (param $p i32) (result i32) (local.get $p))
  (func (export "d3d_shader_vm_compile") (param $p i32) (result i32) (effects)
    (i32.store (i32.const 0x28000) (i32.add (i32.load (i32.const 0x28000)) (i32.const 1)))
    (if (result i32) (i32.eq (i32.load (local.get $p)) (i32.const 0x53484452))
      (then (i32.xor (i32.load offset=4 (local.get $p)) (i32.const 0x107d304)))
      (else (i32.const 0))))
  (func (export "run") (param $n i32) (effects)
    (i32.store (i32.const 0x60000) (call $kick (local.get $n))))
`, new Map(), { mode: 'production' }).wasmBinary)).bytes;
const modulePath = path.join(dir, 'fixture.wasm');
fs.writeFileSync(modulePath, wasm);
let checks = 0;
function ok(condition, message) { assert.ok(condition, message); checks++; console.log('PASS ' + message); }
function record(name, opts) {
  const memory = new WebAssembly.Memory({ initial: 16, maximum: 16, shared: true });
  const file = path.join(dir, name + '.warp');
  const rec = Recorder.create({ file, memory, wasmBytes: wasm, maxPages: 16, scanThreads: 0,
    syncExports: 'none', syncImports: 'writers', from: 1, to: 4, ...opts });
  let inst;
  inst = rec.instantiate(new WebAssembly.Module(wasm), { host: { memory,
    gpu_stream_kick(n) {
      const p = inst.exports.guest_alloc(16);
      const wa = inst.exports.guest_to_wasm(p);
      const shader = new Uint32Array([0x53484452, n, 0x0000ffff, 0]);
      new Uint8Array(memory.buffer, wa, shader.byteLength).set(new Uint8Array(shader.buffer));
      const result = inst.exports.d3d_shader_vm_compile(wa);
      assert.strictEqual(result, n ^ 0x107d304, 'actual consuming export saw the direct copy');
      return result;
    },
  } });
  for (let b = 0; b <= 4; b++) { rec.mark(1, b); if (b < 4) inst.exports.run(b); }
  rec.finish();
  const report = rec.report();
  assert.ifError(report.error);
  const replay = spawnSync(process.execPath, [path.join(root, 'tools/wasm-replay.js'), 'replay',
    '--engine=node', '--hash=full', '--log=' + file, '--wasm=' + modulePath],
    { encoding: 'utf8', timeout: 30000 });
  return { report, replay, output: replay.stdout + replay.stderr };
}
try {
  const writer = record('writer-only', {});
  ok(writer.replay.status === 1 && /d3d_shader_vm_compile/.test(writer.output),
    'writer-only capture fails at the nested consuming export');
  const ranged = record('bounded', { syncExports: 'ranges', exportScanRanges: [[0x20010, 0x28004]] });
  ok(ranged.replay.status === 0 && /"ok":true/.test(ranged.output),
    'bounded before-export capture passes strict FULL replay');
  const result = JSON.parse(ranged.replay.stdout.split('\n').find(l => l.startsWith('{')));
  ok(result.hash.recorded.join() === ranged.report.hash.join() && result.hash.ok,
    'the complete END full-memory hash matches');
  assert.deepStrictEqual(ranged.report.exportScanRanges, [[0x20000, 0x30000]]);
  ok(ranged.report.xcalls === 12 && ranged.report.icalls === 3,
    'all run/allocate/map/consume exports and writer imports remain recorded');
  const full = record('full', { syncExports: 'all' });
  assert.deepStrictEqual(ranged.report.exportCounts, full.report.exportCounts);
  assert.deepStrictEqual(ranged.report.importCounts, full.report.importCounts);
  assert.deepStrictEqual(ranged.report.hash, full.report.hash);
  ok(full.replay.status === 0, 'bounded and full capture preserve counts and identical memory');
  const missing = record('missing-range', { syncExports: 'ranges', exportScanRanges: [[0x40000, 0x50000]] });
  ok(missing.replay.status === 1 && /d3d_shader_vm_compile/.test(missing.output),
    'a missing shader range still fails strict verification');
  for (const ranges of [[], [[0, 0]], [[-1, 16]], [[0, 1048577]], [[0, NaN]], [[0, 1, 2]]]) {
    assert.throws(() => Recorder.create({ file: path.join(dir, 'invalid.warp'), wasmBytes: wasm,
      memory: new WebAssembly.Memory({ initial: 16, maximum: 16, shared: true }),
      syncExports: 'ranges', exportScanRanges: ranges }), /replay-export-scan-ranges/);
  }
  ok(true, 'empty, reversed, negative, out-of-memory and malformed ranges refuse');
} finally { fs.rmSync(dir, { recursive: true, force: true }); }
console.log(`test-wasm-replay-export-ranges: ${checks} checks passed`);
