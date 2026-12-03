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
function record(name, opts, scanThreads = 0) {
  const memory = new WebAssembly.Memory({ initial: 16, maximum: 16, shared: true });
  const file = path.join(dir, name + '.warp');
  const rec = Recorder.create({ file, memory, wasmBytes: wasm, maxPages: 16, scanThreads,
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

  // An uncovered allocation contains old nonzero snapshot bytes. The guest
  // allocator zeros them, then the host restores the SAME bytes. Also write
  // before allocation and between endpoint maps: neither may be absorbed as
  // an allocator store. Compare ordinary FULL scans with the bounded contract.
  function allocationRestoration(full, scanThreads = 0) {
    const memory = new WebAssembly.Memory({ initial: 16, maximum: 16, shared: true });
    const words = new Uint32Array(memory.buffer);
    words[0x20010 / 4] = 0x53484452;
    words[0x20014 / 4] = 7;
    const file = path.join(dir, 'allocation-restoration-' + full + '-' + scanThreads + '.warp');
    const rec = Recorder.create({ file, memory, wasmBytes: wasm, maxPages: 16, scanThreads,
      syncExports: full ? 'all' : 'ranges', syncImports: 'impure', from: 1, to: 2,
      exportScanRanges: [[0, 65536]],
      exportAllocationMap: full ? null : { allocators: ['guest_alloc'], map: 'guest_to_wasm' } });
    let inst;
    inst = rec.instantiate(new WebAssembly.Module(wasm), { host: { memory,
      gpu_stream_kick() {
        words[0x40000 / 4] = 0x12345678; // pending host write before allocator
        const p = inst.exports.guest_alloc(16);
        assert.strictEqual(words[p / 4], 0, 'allocator really zeros uncovered snapshot bytes');
        const wa = inst.exports.guest_to_wasm(p);
        words[wa / 4] = 0x53484452; // restore before the second endpoint
        words[(wa + 4) / 4] = 7;
        assert.strictEqual(inst.exports.guest_to_wasm(p + 15), wa + 15);
        return inst.exports.d3d_shader_vm_compile(wa);
      },
    } });
    rec.mark(1, 1);
    inst.exports.run(7);
    rec.mark(1, 2);
    rec.finish();
    const report = rec.report();
    assert.ifError(report.error);
    const b = fs.readFileSync(file);
    const result = require('../tools/wasm-replay/replay-core').run({
      WasmSigs: require('../tools/wasm-replay/wasm-sigs'),
      WarpLog: require('../tools/wasm-replay/log-format'), wasm,
      log: new Uint32Array(b.buffer, b.byteOffset, b.byteLength / 4),
      hash: 'full', now: () => 0, set: [], loose: [], flush: false });
    assert.strictEqual(result.ok, true);
    assert.strictEqual(result.hash.ok, true);
    return report;
  }
  const restored = allocationRestoration(false), restoredFull = allocationRestoration(true);
  assert.strictEqual(restored.mappedAllocations, 1);
  assert.deepStrictEqual(restored.hash, restoredFull.hash);
  assert.deepStrictEqual(restored.exportCounts, restoredFull.exportCounts);
  assert.deepStrictEqual(restored.importCounts, restoredFull.importCounts);
  ok(true, 'uncovered allocator stores and host restoration pass strict FULL with all crossings intact');

  // Construction cleanup must leave the successful recorder's returned methods
  // usable too. Exercise real scanner workers across the same nested exports,
  // host writes and final END hash, rather than only testing failed creation.
  const threaded = record('threaded-bounded', {
    syncExports: 'ranges', exportScanRanges: [[0x20010, 0x28004]],
  }, 2);
  const threadedFull = record('threaded-full', { syncExports: 'all' }, 2);
  for (const captured of [threaded, threadedFull]) {
    assert.strictEqual(captured.replay.status, 0, captured.output);
    const replay = JSON.parse(captured.replay.stdout.split('\n').find(l => l.startsWith('{')));
    assert.strictEqual(replay.hash.ok, true);
    assert.deepStrictEqual(captured.report.hash, ranged.report.hash);
    assert.deepStrictEqual(captured.report.exportCounts, ranged.report.exportCounts);
    assert.deepStrictEqual(captured.report.importCounts, ranged.report.importCounts);
  }
  ok(true, 'two scanner workers preserve allocate/map/consume calls and strict FULL replay');
  const threadedMissing = record('threaded-missing-range', {
    syncExports: 'ranges', exportScanRanges: [[0x40000, 0x50000]],
  }, 2);
  ok(threadedMissing.replay.status === 1 && /d3d_shader_vm_compile/.test(threadedMissing.output),
    'two scanner workers still reject an uncovered nested host write');
  for (const full of [false, true]) {
    const captured = allocationRestoration(full, 2);
    assert.deepStrictEqual(captured.hash, restoredFull.hash);
    assert.deepStrictEqual(captured.exportCounts, restoredFull.exportCounts);
    assert.deepStrictEqual(captured.importCounts, restoredFull.importCounts);
    if (!full) assert.strictEqual(captured.mappedAllocations, 1);
  }
  ok(true, 'two scanner workers preserve uncovered allocation restoration and pending host writes');
} finally { fs.rmSync(dir, { recursive: true, force: true }); }
console.log(`test-wasm-replay-export-ranges: ${checks} checks passed`);
