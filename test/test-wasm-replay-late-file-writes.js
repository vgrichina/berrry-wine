#!/usr/bin/env node
'use strict';
// Calibration sees only the first buffer. Later reads use sparse guest pages,
// a separate output count, partial/error/pending results and nested consumers.
// Guest addresses deliberately exceed linear memory: guessing offsets fails.
const assert = require('assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { compile } = require('../tools/watx');
const { gexport } = require('../tools/wasm-replay/gexport');
const Recorder = require('../tools/wasm-replay/record');
const WasmSigs = require('../tools/wasm-replay/wasm-sigs');
const WarpLog = require('../tools/wasm-replay/log-format');
const Replay = require('../tools/wasm-replay/replay-core');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'warp-late-read-'));
let checks = 0;
function replay(wasm, file, expected) {
  const b = fs.readFileSync(file), instances = [], Native = WebAssembly.Instance;
  WebAssembly.Instance = new Proxy(Native, { construct(t, args) {
    const instance = Reflect.construct(t, args, t); instances.push(instance); return instance;
  } });
  try {
    const r = Replay.run({ wasm, log: new Uint32Array(b.buffer, b.byteOffset, b.length / 4),
      WasmSigs, WarpLog, now: () => 0, hash: 'full', set: [], loose: [], flush: false });
    assert.equal(r.ok, true);
    assert.equal(r.hash.ok, true);
    assert.deepEqual(Object.fromEntries(Object.entries(instances[0].exports)
      .filter(([k]) => /^__wrg\d+$/.test(k)).map(([k, v]) => [k, v.value])), expected);
    checks++;
    return r;
  } finally { WebAssembly.Instance = Native; }
}
try {
  for (const name of ['fs_read_file_result', 'fs_read_file', 'fs_read_file_at']) {
    const wasm = gexport(Buffer.from(compile(`
      (import "host" "memory" (memory 16 16 shared))
      (import "host" "${name}" (func $read (param i32 i32 i32 i32 i32) (result i32)))
      (global $sum (mut i32) (i32.const 0))
      (func (export "svc_consume") (param $a i32) (param $b i32) (result i32) (effects)
        (global.set $sum (i32.add (global.get $sum) (i32.add (i32.load8_u (local.get $a))
          (i32.load8_u (local.get $b)))))
        (i32.store (i32.const 0x90000) (global.get $sum))
        (global.get $sum))
      (func (export "run") (param $n i32) (effects) (local $a i32) (local $b i32) (local $out i32)
        (local.set $a (if (result i32) (i32.lt_u (local.get $n) (i32.const 2))
          (then (i32.const 0x11000)) (else (i32.const 0x3fffc))))
        (local.set $b (if (result i32) (i32.lt_u (local.get $n) (i32.const 2))
          (then (i32.const 0x11004)) (else (i32.const 0x70000))))
        (local.set $out (if (result i32) (i32.lt_u (local.get $n) (i32.const 2))
          (then (i32.const 0x13008)) (else (i32.const 0xb0000))))
        (i32.store (local.get $out) (i32.const -1))
        (drop (call $read (local.get $n) (i32.const 0x60000ffc) (i32.const 8)
          (i32.const 0x71000000) (i32.const 1)))
        (global.set $sum (i32.add (global.get $sum) (i32.add (i32.load (local.get $out))
          (i32.add (i32.load (local.get $a)) (i32.load (local.get $b)))))))
    `, new Map(), { mode: 'production' }).wasmBinary)).bytes;
    function record(label, to, options) {
      const file = path.join(dir, name + '-' + label + '.warp');
      const memory = new WebAssembly.Memory({ initial: 16, maximum: 16, shared: true });
      const bytes = new Uint8Array(memory.buffer), words = new Uint32Array(memory.buffer);
      const rec = Recorder.create({ file, memory, wasmBytes: wasm, maxPages: 16, scanThreads: 0,
        from: 1, to, syncExports: 'ranges', exportScanRanges: [[0x10000, 0x20000]],
        syncImports: 'impure', ...options });
      let inst;
      inst = rec.instantiate(new WebAssembly.Module(wasm), { host: { memory,
        [name](n, buffer, size, output) {
          assert.equal(buffer, 0x60000ffc); assert.equal(output, 0x71000000); assert.equal(size, 8);
          const a = n < 2 ? 0x11000 : 0x3fffc, b = n < 2 ? 0x11004 : 0x70000;
          const out = n < 2 ? 0x13008 : 0xb0000;
          words[out / 4] = 0; // also required on errors and lazy-read retries
          if (n === 4) return name === 'fs_read_file' ? 0 : 5;
          // Split one guest span over two nonadjacent linear-memory pages.
          bytes[a] = n + 21;
          if (n !== 3) bytes[b] = n + 41;
          const value = inst.exports.svc_consume(a, b);
          assert(value > 0);
          // Write again after the nested export; both boundaries matter.
          bytes[a + 1] = n + 61;
          words[out / 4] = n === 5 ? 0 : n === 3 ? 3 : 8;
          return name === 'fs_read_file' ? (n === 5 ? 0 : 1) : (n === 5 ? 997 : 0);
        },
      } });
      for (let n = 0; n <= to; n++) { rec.mark(1, n); if (n < to) inst.exports.run(n); }
      rec.finish();
      const report = rec.report(); assert.ifError(report.error);
      const globals = Object.fromEntries(Object.entries(inst.exports)
        .filter(([k]) => /^__wrg\d+$/.test(k)).map(([k, v]) => [k, v.value]));
      return { file, report, globals };
    }
    const seed = record('seed', 2, {});
    replay(wasm, seed.file, seed.globals);
    const scanRanges = Object.keys(seed.report.writtenChunks).map(Number).map(lo => [lo, lo + 65536]);
    assert(scanRanges.length);
    assert(!scanRanges.some(([a, b]) => a <= 0x3fffc && b > 0x3fffc));
    const bounded = record('later', 7, { scanRanges, scanWriters: [name] });
    const result = replay(wasm, bounded.file, bounded.globals);
    const full = record('full', 7, { syncExports: 'all' });
    replay(wasm, full.file, full.globals);
    assert.deepEqual(bounded.report.hash, full.report.hash);
    assert.deepEqual(result.hash.recorded, full.report.hash);
    assert.deepEqual(bounded.report.exportCounts, full.report.exportCounts);
    assert.deepEqual(bounded.report.importCounts, full.report.importCounts);
    assert.deepEqual(bounded.report.promotedWriters, {});
    assert(!Object.keys(bounded.report.writtenChunks).map(Number).includes(0x90000),
      'nested export stores are absorbed as Wasm stores, not recorded as file output');
    assert.equal(bounded.report.importCounts[name], 6);
    console.log('PASS ' + name + ': changing sparse destinations/counts, partial/error/pending reads, nested stores, FULL memory and all globals');
  }
} finally { fs.rmSync(dir, { recursive: true, force: true }); }
console.log(`test-wasm-replay-late-file-writes: ${checks} strict FULL replays passed`);
