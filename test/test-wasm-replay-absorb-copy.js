#!/usr/bin/env node
'use strict';
// Compare the previous byte-run absorb with the production dirty-chunk copy.
// Test-only source instrumentation observes every shadow and replay endpoint;
// no production hooks or retained run artifacts are needed.
const assert = require('assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const Module = require('module');
const { createHash } = require('crypto');
const { compile } = require('../tools/watx');
const { gexport } = require('../tools/wasm-replay/gexport');
const L = require('../tools/wasm-replay/log-format');
const WasmSigs = require('../tools/wasm-replay/wasm-sigs');
const filename = require.resolve('../tools/wasm-replay/record');
const source = fs.readFileSync(filename, 'utf8');
const copy = `      if (!emit) {
        mem.copy(shadow, off, off, end);
        continue;
      }
`;
assert.equal(source.split(copy).length, 2, 'one absorb-only fast path');
function load(text, file) {
  const mod = new Module(file, module);
  mod.filename = file;
  mod.paths = Module._nodeModulePaths(path.dirname(file));
  mod._compile(text, file);
  return mod.exports;
}
function recorder(text) {
  text = text.replace('      let i = off;', '      if (!emit) opts.byteRun();\n      let i = off;');
  text = text.replace('    stats.scanMs +=',
    '    opts.observe({ emit, only, shadow: Buffer.from(shadow), pending: [...unbaselinedChunks] });\n    stats.scanMs +=');
  return load(text, filename);
}
const old = recorder(source.replace(copy, ''));
const current = recorder(source);
const replayFile = require.resolve('../tools/wasm-replay/replay-core');
const replay = load(fs.readFileSync(replayFile, 'utf8').replace(
  'opts.onMark(kind, value, counts)',
  'opts.onMark(kind, value, counts, { memory: u8, instances: instances })'), replayFile);
const digest = bytes => createHash('sha256').update(bytes).digest('hex');
const wasm = gexport(Buffer.from(compile(`
  (import "host" "memory" (memory 4 4 shared))
  (import "host" "work" (func $work (param i32) (result i32)))
  (import "host" "set_event" (func $event))
  (global $state (mut i32) (i32.const 5))
  (func $touch (export "touch") (param $v i32) (effects)
    (memory.fill (i32.const 0x10000) (local.get $v) (i32.const 1024))
    (i32.store8 (i32.const 0x11000) (local.get $v))
    (i32.store8 (i32.const 0x1100f) (local.get $v))
    (i32.store8 (i32.const 0x11020) (local.get $v))
    (i32.store8 (i32.const 0x1ffff) (local.get $v))
    (global.set $state (i32.add (global.get $state) (local.get $v))))
  (func (export "guest_alloc") (param $n i32) (result i32) (effects)
    (i32.store (i32.const 0x20010) (i32.const 0))
    (i32.const 0x20010))
  (func (export "guest_to_wasm") (param $p i32) (result i32) (local.get $p))
  (func (export "consume") (param $p i32) (result i32) (i32.load (local.get $p)))
  (func (export "trap") (effects)
    (call $touch (i32.const 9)) (unreachable))
  (func (export "run") (param $v i32) (effects)
    (call $touch (local.get $v))
    (global.set $state (i32.add (global.get $state) (call $work (local.get $v))))
    (i32.store8 (i32.const 0x20100) (local.get $v))
    (call $event))
`, new Map(), { mode: 'production' }).wasmBinary)).bytes;
const sigs = WasmSigs.parse(wasm);
const globals = instances => instances.map(native => sigs.globals.filter(g => g.mutable)
  .map(g => L.valueWords(g.type, native['__wrg' + g.index].value)));
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'warp-absorb-copy-'));
let serial = 0;
function record(impl, policy, threads = 0) {
  const file = path.join(dir, String(serial++) + '.warp');
  const memory = new WebAssembly.Memory({ initial: 4, maximum: 4, shared: true });
  const mem = new Uint8Array(memory.buffer);
  mem.set([0x78, 0x56, 0x34, 0x12], 0x20010);
  const observations = [], endpoints = [];
  let byteRuns = 0;
  const options = policy === 'full' || policy === 'start' ? { sync: 'all' } : {
    syncExports: 'ranges', exportScanRanges: [[0, 0x20000]],
    syncImports: policy === 'probed' ? 'impure' : 'writers',
    pure: ['work'], scanRanges: [[0, 65536]], scanWriters: ['work'],
    exportAllocationMap: { allocators: ['guest_alloc'], map: 'guest_to_wasm' },
  };
  const rec = impl.create({ file, memory, wasmBytes: wasm, maxPages: 4,
    from: policy === 'start' ? 0 : 1, to: 3, scanThreads: threads,
    byteRun() { byteRuns++; },
    observe(row) { observations.push({ ...row, shadow: digest(row.shadow) }); }, ...options });
  let inst;
  inst = rec.instantiate(new WebAssembly.Module(wasm), { host: { memory,
    set_event() {},
    work(v) {
      // These nested calls exercise the full probe override of bounded scans.
      inst.exports.touch(v + 1);
      if (policy === 'probed' || v !== 3) return v;
      const p = inst.exports.guest_alloc(16);
      inst.exports.guest_to_wasm(p);
      inst.exports.guest_to_wasm(p + 15);
      mem.set([0x78, 0x56, 0x34, 0x12], p);
      return v;
    },
  } });
  const endpoint = () => endpoints.push({ memory: digest(mem), globals: globals([inst.exports]) });
  rec.mark(1, policy === 'start' ? 0 : 1, endpoint);
  inst.exports.run(3);
  // Restore bytes equal to the old shadow after the allocator zeroed them.
  // In bounded/no-import-scan mode run's absorb must retain its pending MEM.
  mem.set([0x78, 0x56, 0x34, 0x12], 0x20010);
  assert.equal(inst.exports.consume(0x20010), 0x12345678);
  // Restore guest stores, including the small equal gaps and a chunk edge.
  mem.fill(0, 0x10000, 0x20000);
  inst.exports.touch(7);
  assert.throws(() => inst.exports.trap(), WebAssembly.RuntimeError);
  inst.exports.run(4);
  mem.set([0x78, 0x56, 0x34, 0x12], 0x20010);
  assert.equal(inst.exports.consume(0x20010), 0x12345678);
  rec.mark(1, 3, endpoint);
  rec.finish();
  const bytes = fs.readFileSync(file);
  const report = rec.report();
  assert.ifError(report.error);
  const replayEndpoints = [];
  const result = replay.run({ WasmSigs, WarpLog: L, wasm,
    log: new Uint32Array(bytes.buffer, bytes.byteOffset, bytes.length / 4),
    hash: 'full', now: () => 0, set: [], loose: [], flush: false,
    onMark(kind, value, counts, state) {
      replayEndpoints.push({ memory: digest(state.memory), globals: globals(state.instances) });
    } });
  assert.equal(result.ok, true);
  assert.equal(result.hash.ok, true);
  assert.deepEqual(result.settings, []);
  assert.deepEqual(result.looseMismatches, {});
  assert.deepEqual(replayEndpoints, endpoints, 'all memory and mutable globals at BOTH endpoints');
  delete report.scanMs; delete report.snapMs;
  return { bytes, report, observations, byteRuns, endpoints, result };
}
try {
  for (const policy of ['full', 'bounded', 'probed', 'start']) {
    const before = record(old, policy), after = record(current, policy);
    assert.deepEqual(after.bytes, before.bytes, policy + ': byte-identical complete WARP');
    assert.deepEqual(after.report, before.report, policy + ': identical non-timing statistics');
    assert.deepEqual(after.observations, before.observations, policy + ': every exact shadow and baseline obligation');
    assert.deepEqual(after.endpoints, before.endpoints);
    assert.ok(before.byteRuns > 0);
    assert.equal(after.byteRuns, 0, 'absorbs never enter byte-run discovery');
    if (policy === 'bounded') assert.ok(after.observations.some(r => !r.emit && r.pending.includes(2)),
      'an absorb sees and preserves the future allocator baseline obligation');
    if (policy === 'probed') {
      assert.equal(after.report.probes, 2);
      assert.deepEqual(after.report.promotedWriters, {}, 'nested guest stores do not promote the pure import');
    }
    console.log('PASS ' + policy + ': exact trace, shadows, endpoints and strict FULL replay');
    console.log(JSON.stringify({ policy, traceSHA256: digest(after.bytes), logBytes: after.bytes.length,
      scans: after.observations.length, oldAbsorbByteRunChunks: before.byteRuns,
      newAbsorbByteRunChunks: after.byteRuns, endpoints: after.endpoints,
      crossings: { exports: after.report.xcalls, imports: after.report.icalls } }));
  }
  // Full dirty-chunk detection also runs through the actual worker-thread path.
  const threaded = record(current, 'full', 1), single = record(current, 'full');
  assert.deepEqual(threaded.bytes, single.bytes);
  console.log('PASS worker and single-thread dirty discovery produce identical output');
  // Omitting an absorb can still replay (redundant guest stores get logged),
  // but must fail exact trace/shadow equivalence.
  const missingCopy = recorder(source.replace(copy, '      if (!emit) continue;\n'));
  const missed = record(missingCopy, 'bounded'), reference = record(old, 'bounded');
  assert.notDeepEqual(missed.bytes, reference.bytes);
  assert.notDeepEqual(missed.observations, reference.observations);
  console.log('PASS negative control: missing shadow copy changes trace and shadows');
  const lostBaseline = recorder(source.replace(copy, copy.replace('        continue;',
    '        unbaselinedChunks.delete(c);\n        continue;')));
  assert.throws(() => record(lostBaseline, 'bounded'), /returned|memory hash|all memory/,
    'lost allocator obligation must fail strict replay');
  console.log('PASS negative control: lost allocator obligation fails strict replay');

  // Full-scan discovery must inspect the same chunks, including a partial
  // final group and worker slices that begin away from a group boundary.
  const visitDirtyChunks = require('../tools/wasm-replay/dirty-chunks');
  const chunk = 65536, left = Buffer.alloc(65 * chunk), right = Buffer.alloc(left.length);
  let comparisons = 0;
  const counted = { compare(...args) { comparisons++; return left.compare(...args); } };
  const discover = (lo, hi) => {
    const found = []; comparisons = 0;
    visitDirtyChunks(counted, right, chunk, lo, hi, c => found.push(c));
    return found;
  };
  assert.deepEqual(discover(0, 65), []);
  assert.equal(comparisons, 5, '65 clean chunks require five native comparisons');
  for (const c of [0, 15, 16, 31, 32, 63, 64]) {
    left.writeInt32LE(-109, c * chunk + chunk - 4);
    assert.deepEqual(discover(0, 65), [c], 'changed final word of each boundary chunk');
    left.fill(0);
  }
  let seed = 0x12345678;
  const random = () => { seed ^= seed << 13; seed ^= seed >>> 17; seed ^= seed << 5; return seed >>> 0; };
  for (let n = 0; n < 128; n++) {
    left.fill(0);
    for (let j = 0; j < 20; j++) left[random() % left.length] = 1 + random() % 255;
    const lo = random() % 65, hi = lo + random() % (66 - lo);
    const expected = [];
    for (let c = lo; c < hi; c++) if (left.compare(right, c * chunk, (c + 1) * chunk, c * chunk, (c + 1) * chunk)) expected.push(c);
    assert.deepEqual(discover(lo, hi), expected, 'no dropped or expanded coverage');
  }
  console.log('PASS grouped discovery: clean-call count, changed words, random slices and exact coverage');

  // Small actual-recorder proof with two instances and independent four-word
  // input writes. Baseline replaces ONLY the full serial chunk-discovery call.
  // Missing export coverage must still fail: grouping cannot repair absorption.
  const serialCall = '      visitDirtyChunks(mem, shadow, CHUNK, 0, nChunks, c => out.push(c));';
  assert.equal(source.split(serialCall).length, 2);
  const serialBefore = source.replace(serialCall, `      for (let c = 0; c < nChunks; c++) {
        const off = c * CHUNK;
        if (mem.compare(shadow, off, off + CHUNK, off, off + CHUNK) !== 0) out.push(c);
      }`);
  const smallWasm = gexport(Buffer.from(compile(`
    (import "host" "memory" (memory 33 33 shared))
    (import "host" "work" (func $work (param i32) (result i32)))
    (global $state (mut i32) (i32.const 5))
    (global $wide (mut i64) (i64.const 19))
    (func (export "consume") (param $p i32) (result i32) (i32.load (local.get $p)))
    (func (export "run") (param $v i32) (result i32) (effects)
      (i32.store (i32.const 0x10004) (local.get $v))
      (global.set $state (i32.add (global.get $state) (local.get $v)))
      (global.set $wide (i64.add (global.get $wide) (i64.const 1)))
      (call $work (local.get $v)))
  `, new Map(), { mode: 'production' }).wasmBinary)).bytes;
  const smallSigs = WasmSigs.parse(smallWasm);
  const allGlobals = instances => instances.map(native => smallSigs.globals.filter(g => g.mutable)
    .map(g => L.valueWords(g.type, native['__wrg' + g.index].value)));
  const snapshots = [];
  function smallRecord(impl, policy, threads = 0) {
    const file = path.join(dir, String(serial++) + '.warp');
    const memory = new WebAssembly.Memory({ initial: 33, maximum: 33, shared: true });
    const bytes = Buffer.from(memory.buffer);
    bytes[bytes.length - 1] = 87;
    const input = new Int32Array(memory.buffer, 16 * chunk, 4);
    const options = policy === 'full' ? { sync: 'all' } : {
      syncImports: 'all', syncExports: 'ranges',
      exportScanRanges: [[0, 2 * chunk], [3 * chunk, 4 * chunk], [32 * chunk, 33 * chunk],
        ...(policy === 'complete' ? [[16 * chunk, 16 * chunk + 16]] : [])],
      scanRanges: [[0, 33 * chunk]],
    };
    const rec = impl.create({ file, memory, wasmBytes: smallWasm, maxPages: 33,
      from: 1, to: 2, scanThreads: threads, boundaryGlobals: file + '.globals.jsonl', ...options });
    let b;
    const host = () => ({ memory, work(v) {
      // Import's wider absorb must not hide a missing export input seed.
      bytes[3 * chunk + 3] = v;
      assert.equal(b.exports.consume(3 * chunk), v << 24);
      if (v === 3) throw Error('authored host throw');
      return v + 100;
    } });
    const module = new WebAssembly.Module(smallWasm);
    const a = rec.instantiate(module, { host: host() });
    b = rec.instantiate(module, { host: host() });
    const endpoints = [];
    const state = () => ({ memory: digest(bytes), globals: allGlobals([a.exports, b.exports]) });
    rec.mark(1, 1, () => endpoints.push(state()));
    input.set([82, -3, -109, -44]);
    assert.equal(a.exports.run(1), 101);
    input.set([5, -13, -186, -54]);
    assert.throws(() => a.exports.run(3), /authored host throw/);
    rec.mark(1, 2, () => {
      endpoints.push(state());
      bytes[bytes.length - 2] = 99; // END-only output, outside any later export
    });
    rec.finish();
    const logBytes = fs.readFileSync(file), report = rec.report();
    const optionsReplay = { WasmSigs, WarpLog: L, wasm: smallWasm,
      log: new Uint32Array(logBytes.buffer, logBytes.byteOffset, logBytes.length / 4),
      hash: 'full', now: () => 0, set: [], loose: [], flush: false };
    if (policy === 'missing') {
      assert.throws(() => replay.run(optionsReplay), /memory hash .* != recorded/,
        'omitted four host words remain an unchanged FULL validation failure');
    } else {
      const actual = [];
      const result = replay.run({ ...optionsReplay, onMark(kind, batch, counts, state) {
        actual.push({ memory: digest(state.memory), globals: allGlobals(state.instances) });
      } });
      assert.deepEqual(actual, endpoints, 'all bytes/all globals/two instances/BOTH original endpoints');
      assert.equal(result.ok && result.hash.ok, true);
      assert.deepEqual(result.settings, []);
      assert.deepEqual(result.looseMismatches, {});
      assert.equal(result.flushed, false);
      if (policy === 'full' && threads === 0) snapshots.push({ file, logBytes, optionsReplay, endpoints, report });
    }
    // Serial/worker trace parity compares content statistics. Actual scanner
    // retirement is exercised by test-spelunky-recorder-completion-6860.js.
    assert.equal(report.scannerRows.length, threads, 'actual scanner inventory');
    delete report.scannerRows;
    delete report.scanMs; delete report.snapMs;
    return { logBytes, report, endpoints };
  }
  for (const policy of ['full', 'complete', 'missing']) {
    const before = smallRecord(load(serialBefore, filename), policy);
    const after = smallRecord(load(source, filename), policy);
    assert.deepEqual(after, before, policy + ': byte-identical trace, statistics, both original endpoints');
    if (policy === 'full') assert.deepEqual(smallRecord(load(source, filename), policy, 2), before,
      'actual worker discovery matches original serial scan');
  }
  // Change ONLY one recorded host word; do not alter any endpoint or hash.
  const snap = snapshots.at(-1), corrupt = Buffer.from(snap.logBytes);
  const needle = Buffer.alloc(16);
  [5, -13, -186, -54].forEach((v, i) => needle.writeInt32LE(v, 4 * i));
  // Equal high bytes at the end of the last negative i32 need no MEM payload.
  const payload = needle.subarray(0, 13);
  const at = corrupt.indexOf(payload);
  assert.ok(at >= 0 && corrupt.indexOf(payload, at + 1) === -1, 'unique four-word host output');
  corrupt[at] ^= 1;
  assert.throws(() => replay.run({ ...snap.optionsReplay,
    log: new Uint32Array(corrupt.buffer, corrupt.byteOffset, corrupt.length / 4),
    onMark(kind, batch, counts, state) {
      const want = snap.endpoints[batch === 1 ? 0 : 1];
      assert.equal(digest(state.memory), want.memory, 'changed host word rejected at exact endpoint');
    } }), /changed host word|memory hash|returned/);
  if (process.argv[2]) {
    const output = path.resolve(process.argv[2]);
    fs.mkdirSync(output, { recursive: true });
    fs.writeFileSync(path.join(output, 'snapshot.wasm'), smallWasm);
    fs.writeFileSync(path.join(output, 'gameplay.warp'), snap.logBytes);
    fs.writeFileSync(path.join(output, 'changed-word.warp'), corrupt);
    fs.copyFileSync(snap.file + '.globals.jsonl', path.join(output, 'gameplay.warp.globals.jsonl'));
    fs.writeFileSync(path.join(output, 'proof.json'), JSON.stringify({
      baselineTraceSHA256: digest(snapshots[0].logBytes), currentTraceSHA256: digest(snap.logBytes),
      fullMemoryBytes: 33 * chunk, bothEndpoints: snap.endpoints, report: snap.report,
      cleanDiscovery: { chunks: 65, beforeNativeCalls: 65, afterNativeCalls: 5 },
      missingInputNegative: 'PASS_EXPECTED_FULL_HASH_FAILURE',
      changedWordNegative: 'PASS_EXPECTED_EXACT_ENDPOINT_FAILURE', cpu: null, fps: null,
    }, null, 2) + '\n');
  }
  console.log('PASS actual grouped recorder: exact WARP/BOTH memory+global endpoints, worker parity, omitted-input and changed-word negatives');
} finally {
  fs.rmSync(dir, { recursive: true, force: true });
}
console.log('test-wasm-replay-absorb-copy: all checks passed');
