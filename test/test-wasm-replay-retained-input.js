#!/usr/bin/env node
'use strict';
// Calibration covers two allocations; the third host write moves to another
// chunk, then a nested export copies/consumes it before the import returns.
const assert = require('assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');
const { compile } = require('../tools/watx');
const { gexport } = require('../tools/wasm-replay/gexport');
const Recorder = require('../tools/wasm-replay/record');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'warp-retained-input-'));
const wasm = gexport(Buffer.from(compile(`
  (import "host" "memory" (memory 8 8 shared))
  (import "host" "gpu_stream_kick" (func $kick (param i32) (result i32)))
  (global $next (mut i32) (i32.const 0x120010))
  (global $calls (mut i32) (i32.const 0))
  (func $alloc (export "guest_alloc") (param $size i32) (result i32) (effects) (local $p i32)
    (global.set $calls (i32.add (global.get $calls) (i32.const 1)))
    (if (i32.eq (global.get $calls) (i32.const 3)) (then (global.set $next (i32.const 0x150010))))
    (local.set $p (global.get $next))
    (global.set $next (i32.add (global.get $next) (local.get $size)))
    (i32.store (i32.sub (local.get $p) (i32.const 0x100000)) (i32.const 0))
    (local.get $p))
  (func (export "guest_map_alloc") (param $size i32) (result i32) (effects) (call $alloc (local.get $size)))
  (func (export "guest_to_wasm") (param $p i32) (result i32)
    (i32.sub (local.get $p) (i32.const 0x100000)))
  (func (export "prepare") (param $p i32) (result i32) (effects)
    (memory.copy (i32.const 0x70000) (local.get $p) (i32.const 16))
    (i32.add (i32.load (i32.const 0x70000)) (i32.load (i32.const 0x70004))))
  (func (export "run") (param $batch i32) (effects)
    (i32.store (i32.const 0x71000) (call $kick (local.get $batch))))
`, new Map(), { mode: 'production' }).wasmBinary)).bytes;
const modulePath = path.join(dir, 'fixture.wasm');
fs.writeFileSync(modulePath, wasm);
const contract = { allocators: ['guest_alloc', 'guest_map_alloc'], map: 'guest_to_wasm' };
let checks = 0;
function ok(condition, message) { assert(condition, message); checks++; console.log('PASS ' + message); }
function record(name, count, dynamic, endpoints = true, full = false, writeBeforeLastMap = false) {
  const memory = new WebAssembly.Memory({ initial: 8, maximum: 8, shared: true });
  const file = path.join(dir, name + '.warp');
  const rec = Recorder.create({ file, memory, wasmBytes: wasm, maxPages: 8, scanThreads: 0,
    syncExports: full ? 'all' : 'ranges', syncImports: 'writers', from: 1, to: count + 1,
    exportScanRanges: [[0x20000, 0x30000]], exportAllocationMap: dynamic ? contract : null });
  let inst;
  inst = rec.instantiate(new WebAssembly.Module(wasm), { host: { memory,
    gpu_stream_kick(batch) {
      const ptr = inst.exports[batch === 3 ? 'guest_map_alloc' : 'guest_alloc'](16);
      const wa = inst.exports.guest_to_wasm(ptr);
      const write = () => new Uint32Array(memory.buffer, wa, 4).set([0x12340000 + batch, batch, 0x9876, 0]);
      if (writeBeforeLastMap) write();
      if (endpoints) assert.equal(inst.exports.guest_to_wasm(ptr + 15), wa + 15);
      if (!writeBeforeLastMap) write();
      const result = inst.exports.prepare(wa);
      assert.equal(result, 0x12340000 + 2 * batch);
      return result;
    },
  } });
  for (let b = 1; b <= count + 1; b++) { rec.mark(1, b); if (b <= count) inst.exports.run(b); }
  rec.finish();
  const report = rec.report();
  assert.ifError(report.error);
  const child = spawnSync(process.execPath, [path.join(__dirname, '../tools/wasm-replay.js'), 'replay',
    '--engine=node', '--hash=full', '--log=' + file, '--wasm=' + modulePath],
    { encoding: 'utf8', timeout: 30000 });
  const output = child.stdout + child.stderr;
  return { report, child, output, result: child.status === 0 ? JSON.parse(child.stdout.split('\n').find(l => l.startsWith('{'))) : null };
}
try {
  const calibration = record('two-batch-static', 2, false);
  ok(calibration.child.status === 0 && calibration.result.hash.ok, 'two-batch static calibration passes strict FULL');
  const missing = record('third-batch-static', 3, false);
  ok(missing.child.status === 1 && /export prepare returned/.test(missing.output),
    'missing delayed input fails at the consuming export in batch three');
  const captured = record('dynamic', 3, true);
  ok(captured.child.status === 0 && captured.result.ok && captured.result.hashMode === 'full' && captured.result.hash.ok,
    'observed allocation mappings capture delayed writes before nested consumption');
  assert.deepEqual(captured.result.hash.recorded, captured.result.hash.replayed);
  assert.deepEqual(captured.result.hash.recorded, captured.report.hash);
  assert.deepEqual(captured.result.settings, []);
  assert.deepEqual(captured.result.looseMismatches, {});
  ok(captured.result.firstMark === 1 && captured.result.lastMark === 4 && captured.result.runCalls === 3,
    'complete requested END and full-memory hash remain mandatory');
  ok(captured.report.mappedAllocations === 3 && captured.report.xcalls === 15 && captured.report.icalls === 3,
    'both allocator exports and every map/consume/import crossing remain recorded');
  assert.deepEqual(captured.report.exportScanRanges, [[0x20000, 0x30000], [0x50000, 0x60000]]);
  const full = record('full', 3, false, true, true);
  assert.deepEqual(captured.report.exportCounts, full.report.exportCounts);
  assert.deepEqual(captured.report.importCounts, full.report.importCounts);
  assert.deepEqual(captured.report.hash, full.report.hash);
  ok(full.child.status === 0, 'dynamic and full scans preserve identical counts and memory');
  const pending = record('pending-before-last-map', 3, true, true, false, true);
  assert.deepEqual(pending.report.hash, captured.report.hash);
  ok(pending.child.status === 0 && pending.result.hash.ok,
    'extending coverage does not absorb host bytes written before the second mapping');
  const unproven = record('missing-endpoint', 3, true, false);
  ok(unproven.child.status === 1 && /export prepare returned/.test(unproven.output) && unproven.report.mappedAllocations === 0,
    'one endpoint does not authorize guessed contiguous coverage');
  for (const exportAllocationMap of [{}, { ...contract, map: 'absent' }, { ...contract, allocators: ['run'] },
    { ...contract, allocators: ['guest_to_wasm'] }]) {
    assert.throws(() => Recorder.create({ file: path.join(dir, 'invalid.warp'), wasmBytes: wasm,
      memory: new WebAssembly.Memory({ initial: 8, maximum: 8, shared: true }),
      syncExports: 'ranges', exportScanRanges: [[0, 65536]], exportAllocationMap }), /allocation|\(i32\)->i32/);
  }
  ok(true, 'invalid or missing allocator contracts fail before recording');
} finally { fs.rmSync(dir, { recursive: true, force: true }); }
console.log(`test-wasm-replay-retained-input: ${checks} checks passed`);
