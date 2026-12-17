'use strict';
// First-SNAP shadow initialization must preserve every WARP byte, including
// previously zero pages changed by an unknown host and nested guest reentry.
const assert = require('node:assert/strict');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const { compile } = require('../tools/watx');
const { gexport } = require('../tools/wasm-replay/gexport');
const R = require('../tools/wasm-replay/record');
const L = require('../tools/wasm-replay/log-format');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'warp-sparse-shadow-'));
const pages = 16, last = pages * 65536 - 4;
const wasm = gexport(Buffer.from(compile(`
 (import "host" "memory" (memory ${pages} ${pages} shared))
 (import "host" "unknown" (func $unknown))
 (global $n (mut i32) (i32.const 0))
 (global $f (mut f64) (f64.const -0))
 (global $g (mut f32) (f32.const 0.15625))
 (func (export "consume") (result i32) (i32.load (i32.const ${last})))
 (func (export "step") (call $unknown)
   (global.set $n (i32.add (global.get $n) (i32.const 1)))
   (global.set $f (f64.add (global.get $f) (f64.const 0.125))))
`, new Map(), { mode: 'production' }).wasmBinary)).bytes;

async function capture(name, sparse, threads) {
  const file = path.join(dir, name + '.warp');
  const memory = new WebAssembly.Memory({ initial: pages, maximum: pages, shared: true });
  const bytes = new Uint8Array(memory.buffer), words = new Uint32Array(memory.buffer);
  bytes[0] = 37; bytes[65535] = 89; bytes[3 * 65536 + 19] = 203;
  const rec = R.create({ file, memory, wasmBytes: wasm, maxPages: pages, from: 1, to: 3,
    compression: 'none', segmentBytes: 0, scanThreads: threads,
    boundaryGlobals: file + '.globals.jsonl',
    sync: 'all', completeEffects: true, completeEffectsSerializedWriters: true,
    ...(sparse ? { snapshotShadow: 'sparse-zero-pages' } : {}) });
  let second;
  const first = rec.instantiate(rec.compileModule(), { host: { memory, unknown() {
    words[last / 4] = 77;
    assert.equal(second.exports.consume(), 77, 'nested consumer sees unknown write in initially zero page');
    bytes[7 * 65536 + 17] = 93;
  } } });
  second = rec.instantiate(rec.compileModule(), { host: { memory, unknown() {
    bytes[12 * 65536 + 29] = 107;
  } } });
  try {
    rec.mark(L.MARK_BATCH, 1);
    first.exports.step(); second.exports.step();
    rec.mark(L.MARK_BATCH, 2);
    words[last / 4] = 91; // Unknown writer between crossings, still full scanned.
    assert.equal(first.exports.consume(), 91);
    rec.mark(L.MARK_BATCH, 3);
  } finally { await rec.close(); }
  const report = rec.report(), log = fs.readFileSync(file);
  const globals = fs.readFileSync(file + '.globals.jsonl', 'utf8');
  const cuts = globals.trim().split('\n').map(line => JSON.parse(line));
  assert.deepEqual(cuts.map(cut => cut.batch), [1, 3]);
  const fp = require('../tools/wasm-replay/wasm-sigs').parse(wasm).globals
    .filter(g => g.mutable && (g.type === 0x7c || g.type === 0x7d));
  assert.equal(fp.length, 2);
  for (const cut of cuts) {
    assert.equal(cut.rows.length, 2);
    for (const row of cut.rows) for (const g of fp) {
      const cell = row.globals.find(cell => cell.name === '__wrg' + g.index);
      const expected = g.type === 0x7d ? 0.15625 : cut.batch === 1 ? -0 : 0.125;
      assert.deepEqual(cell.words, L.valueWords(g.type, expected), 'all actual raw FP boundary words');
    }
  }
  assert.equal(report.error, undefined);
  assert(report.snapPages >= 2 && report.snapPages < pages, 'baseline contains both zero and nonzero pages');
  assert.equal(report.instances, 2);
  assert.equal(report.scanRanges, null);
  assert.equal(report.exportScanRanges, null);
  assert(report.finalMark && report.finished);
  assert(report.scannerRows.every(r => r.joined && r.code === 0));
  if (sparse) assert.equal(report.snapshotShadow, 'sparse-zero-pages');
  else assert(!Object.hasOwn(report, 'snapshotShadow'), 'ordinary report unchanged');
  const rawWords = new Uint32Array(log.buffer, log.byteOffset, log.length / 4);
  const replay = require('../tools/wasm-replay/replay-core').run({ wasm, log: rawWords,
    now: () => 0, hash: 'full', WasmSigs: require('../tools/wasm-replay/wasm-sigs'), WarpLog: L });
  assert(replay.ok, JSON.stringify(replay));
  assert.deepEqual(replay.counts, report.counts);
  assert.deepEqual(replay.hash.replayed, report.hash);
  return { log, globals, report };
}

async function main() {
  const plain = await capture('ordinary', false, 0);
  for (const threads of [0, 2]) {
    const sparse = await capture('sparse-' + threads, true, threads);
    assert(sparse.log.equals(plain.log), 'EVERY original WARP byte and END unchanged');
    assert.equal(sparse.globals, plain.globals, 'EVERY actual global/memory-hash boundary row unchanged');
    for (const key of ['counts', 'hash', 'ghash', 'memRuns', 'memBytes', 'importsThatWrote',
      'importCounts', 'exportCounts', 'writtenChunks', 'diffs', 'absorbs'])
      assert.deepEqual(sparse.report[key], plain.report[key], key);
  }
  for (const change of [{ snapshotShadow: 'typo' }, { from: 0 },
    { completeEffects: false }, { completeEffectsSerializedWriters: false }]) {
    const file = path.join(dir, 'refused-' + Object.keys(change)[0]);
    assert.throws(() => R.create({ file, memory: new WebAssembly.Memory({ initial: pages,
      maximum: pages, shared: true }), wasmBytes: wasm, from: 1, to: 3,
      scanThreads: 0, completeEffects: true, completeEffectsSerializedWriters: true,
      snapshotShadow: 'sparse-zero-pages', ...change }), /snapshot shadow/);
    assert(!fs.existsSync(file), 'constructor refusal happens before opening an output');
  }
  console.log('PASS sparse shadow: EVERY WARP byte/END/full replay, all instances/raw FP, initially zero unknown writes/nested reentry, serial+joined scanners; invalid/nonexclusive/nonfuture baselines refuse before output. Authored capture fixture only.');
}
main().catch(error => { console.error(error); process.exitCode = 1; })
  .finally(() => fs.rmSync(dir, { recursive: true, force: true }));
