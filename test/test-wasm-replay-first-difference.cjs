#!/usr/bin/env node
'use strict';
// Authored finite actual-recorder fixture. Optional output directory is owned
// by the caller; ordinary tests retain no dependency on historical captures.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const Module = require('node:module');
const { compile } = require('../tools/watx');
const { gexport } = require('../tools/wasm-replay/gexport');
const L = require('../tools/wasm-replay/log-format');
const filename = require.resolve('../tools/wasm-replay/record');
const source = fs.readFileSync(filename, 'utf8');
const dir = process.argv[2] || fs.mkdtempSync(path.join(os.tmpdir(), 'warp-scan-fixture-'));
fs.mkdirSync(dir, { recursive: true });
// Ordinary invocation must exercise the coverage regression too. Separate
// sequential processes release each 512 MiB memory before the next case.
if (!process.argv[3]) {
  const { execFileSync } = require('node:child_process');
  for (const name of ['current', 'coverage-missing', 'coverage-complete']) {
    execFileSync(process.execPath, [__filename, path.join(dir, name), name],
      { stdio: 'inherit', timeout: 120000 });
  }
  process.exit(0);
}
const variant = process.argv[3] || 'current';
const growth = process.argv[4] === 'growth';
const coverage = variant.startsWith('coverage-');
const coverageComplete = variant.startsWith('coverage-complete');
const baseline = variant === 'baseline' || variant.endsWith('-baseline');
assert(!coverage || ['coverage-missing', 'coverage-complete',
  'coverage-missing-baseline', 'coverage-complete-baseline'].includes(variant));
const firstDifference = require('../tools/wasm-replay/first-difference');
let seed = 0x12345678;
function random() { seed ^= seed << 13; seed ^= seed >>> 17; seed ^= seed << 5; return seed >>> 0; }
for (let n = 0; n < 4000; n++) {
  const len = n < 100 ? n : random() % 70000;
  const left = Buffer.alloc(len), right = Buffer.alloc(len);
  for (let k = 0, count = random() % 25; k < count && len; k++) left[random() % len] = random() % 255 + 1;
  const start = len ? random() % len : 0;
  let expected = start;
  while (expected < len && left[expected] === right[expected]) expected++;
  assert.equal(firstDifference(left, right, start, len), expected);
}
// Actual growing shared memory, old and refreshed overlapping aliases.
const growing = new WebAssembly.Memory({ initial: 1, maximum: 2, shared: true });
const oldAlias = Buffer.from(growing.buffer); growing.grow(1);
const fresh = Buffer.from(growing.buffer), mirror = Buffer.alloc(fresh.length);
oldAlias[65535] = 9; fresh[65536] = 10;
assert.equal(firstDifference(fresh, mirror, 0, fresh.length), 65535);
assert.equal(firstDifference(fresh, mirror, 65536, fresh.length), 65536);
// Keep the baseline on the identical current recorder, replacing ONLY the
// authored equal-span discovery call when it is present.
const original = '        if (mem[i] === shadow[i]) { i++; continue; }';
const replacement = '        i = firstDifference(mem, shadow, i, end);\n        if (i === end) break;';
let text = baseline ? source.replace(replacement, original) : source;
let byteVisits = 0;
text = text.replace('      while (i < end) {', '      while (i < end) { opts.visit();');
const mod = new Module(filename, module);
mod.filename = filename; mod.paths = Module._nodeModulePaths(path.dirname(filename));
mod._compile(text, filename);
const wasm = gexport(Buffer.from(compile(`
  (import "host" "memory" (memory 8192 8193 shared))
  (import "host" "work" (func $work (param i32) (result i32)))
  (global $state (mut i32) (i32.const 5))
  (global $wide (mut i64) (i64.const 19))
  (func (export "consume") (param $p i32) (result i32) (i32.load (local.get $p)))
  (func (export "touch") (param $p i32) (effects)
    (i32.store8 (local.get $p) (i32.const 73))
    (global.set $state (i32.add (global.get $state) (i32.const 1))))
  (func (export "trap") (effects)
    (i32.store8 (i32.const 0x30004) (i32.const 29)) (unreachable))
  (func (export "run") (param $v i32) (result i32) (effects)
    (i32.store8 (i32.const 0x10000) (local.get $v))
    (global.set $wide (i64.add (global.get $wide) (i64.const 1)))
    (call $work (local.get $v)))
  (func (export "grow") (result i32) (effects)
    (memory.grow (i32.const 1)))
`, new Map(), { mode: 'production' }).wasmBinary)).bytes;
fs.writeFileSync(path.join(dir, 'snapshot.wasm'), wasm);
const memory = new WebAssembly.Memory({ initial: 8192, maximum: 8193, shared: true });
let bytes = new Uint8Array(memory.buffer);
bytes[0x1fffffff] = 87;
const file = path.join(dir, 'gameplay.warp');
const rec = mod.exports.create({ file, memory, wasmBytes: wasm, maxPages: 8193,
  from: 1, to: 2, sync: 'all', scanThreads: 0,
  ...(coverage ? { syncExports: 'ranges',
    exportScanRanges: [[0, 0x60000], [0x70000, 0x80000], [0x1fff0000, 0x20000000],
      ...(coverageComplete ? [[0x60000, 0x70000]] : [])],
    scanRanges: [[0, 0x80000], [0x1fff0000, 0x20000000]] } : {}),
  boundaryGlobals: file + '.globals.jsonl', visit() { byteVisits++; } });
let a, b;
const nativeModule = new WebAssembly.Module(wasm);
const host = () => ({ memory, work(v) {
  // Aliases and overlapping writes before a nested consumer, a nested
  // reentrant import, and host restoration over guest stores afterwards.
  const alias = new Uint8Array(memory.buffer, 0x10000, 0x30000);
  alias.set([1, 2, 3, 4], 0xffff);
  alias.copyWithin(0x10000, 0xffff, 0x10003);
  const expected = new DataView(memory.buffer).getInt32(0x1ffff, true);
  assert.equal(b.exports.consume(0x1ffff), expected);
  b.exports.touch(0x2ffff);
  if (v === 1) assert.equal(b.exports.run(2), 102);
  assert.throws(() => b.exports.trap(), WebAssembly.RuntimeError);
  alias[0x1ffff] = 0; // restore guest write, including a chunk boundary
  bytes[0x10000] = 0;
  bytes[0x1000f] = 17;
  bytes[0x10020] = 33;
  bytes[0x1ffffffe] = v;
  if (v === 3) { bytes[0x40000] = 21; throw Error('authored host trap'); }
  return 100 + v;
} });
a = rec.instantiate(nativeModule, { host: host() });
b = rec.instantiate(nativeModule, { host: host() });
rec.mark(1, 1);
// Host input can write a region the guest never reads. If export coverage
// omits it, the next import's wider pre-call absorb silently loses that
// write. A complete END cannot recover a write already equal to the shadow.
// Keep the expected values independent of diff discovery and of guest code.
if (coverage) {
  new Int32Array(memory.buffer, 0x60000, 4).set([82, -3, -109, -44]);
}
assert.equal(a.exports.run(1), 101);
assert.throws(() => a.exports.run(3), /authored host trap/);
if (growth) assert.equal(a.exports.grow(), 8192);
bytes = new Uint8Array(memory.buffer);
// Growth retains old aliases. New pages are initialized by the guest and
// replay memory.grow, with host writes still exercised across the old extent.
bytes[0x7ffff] = 91;
assert.equal(a.exports.consume(0x7fffc), 91 << 24);
bytes[0x50000] = 61;
assert.equal(a.exports.consume(0x50000), 61);
// Observer runs after the endpoint, and no crossing follows: only END's
// full drain can capture this host write.
rec.mark(1, 2, () => { bytes[0x50001] = 62; });
rec.finish();
const report = rec.report(); assert.ifError(report.error);
assert.equal(report.icalls, 3, 'all required imports retained');
assert.equal(report.instances, 2);
fs.writeFileSync(path.join(dir, 'report.json'), JSON.stringify({ variant, byteVisits, report }, null, 2));
if (coverage) {
  const replay = require('../tools/wasm-replay/replay-core');
  const WasmSigs = require('../tools/wasm-replay/wasm-sigs');
  const log = fs.readFileSync(file);
  const options = { wasm, WasmSigs, WarpLog: L,
    log: new Uint32Array(log.buffer, log.byteOffset, log.length / 4),
    now: () => 0, hash: 'full', set: [], loose: [], flush: false };
  if (!coverageComplete) {
    assert.throws(() => replay.run(options), /memory hash .* != recorded/,
      'END cannot repair an omitted host region absorbed before an import');
  } else {
    assert.equal(replay.run(options).ok, true, 'complete host coverage passes FULL');
  }
}
console.log(JSON.stringify({ variant, byteVisits, imports: report.icalls, exports: report.xcalls, bytes: report.logBytes }));
