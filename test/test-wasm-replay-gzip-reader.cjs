#!/usr/bin/env node
'use strict';
// Small authored captures only; all mutations get fresh fixture directories.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const vm = require('node:vm');
const cp = require('node:child_process');
const crypto = require('node:crypto');
const zlib = require('node:zlib');
const { compile } = require('../tools/watx.js');
const { gexport } = require('../tools/wasm-replay/gexport.js');
const Recorder = require('../tools/wasm-replay/record.js');
const Sigs = require('../tools/wasm-replay/wasm-sigs.js');
const L = require('../tools/wasm-replay/log-format.js');
const { createGzipReader, MAX_SEGMENT_BYTES } = require('../tools/wasm-replay/gzip-reader.cjs');
const { OutputBudget } = require('../tools/wasm-replay/output-budget.cjs');
const { observeEndpoint } = require('../tools/wasm-replay-profile.cjs');
const sha = b => crypto.createHash('sha256').update(b).digest('hex');
const root = fs.mkdtempSync(path.join(os.tmpdir(), 'warp-gzip-reader-'));
let checks = 0, attempt = 0;
const checked = (name, f) => { f(); checks++; console.log('PASS ' + name); };
const wasm = gexport(Buffer.from(compile(`
(import "host" "memory" (memory 64 64 shared))
(import "host" "load" (func $load (param i32) (result i32)))
(global $a (mut i32) (i32.const 13))
(global $b (mut i64) (i64.const 9223372036854775807))
(global $c (mut f32) (f32.const -0))
(global $d (mut f64) (f64.const 1.25))
(func (export "consume") (param $k i32) (effects) (result i32)
 (global.set $a (i32.add (global.get $a) (local.get $k)))
 (i32.load8_u (i32.add (i32.const 65536) (local.get $k))))
(func (export "run") (param $k i32) (effects) (result i32)
 (global.set $b (i64.add (global.get $b) (i64.const 1)))
 (global.set $c (f32.add (global.get $c) (f32.const 0.5)))
 (global.set $d (f64.add (global.get $d) (f64.const -0.25)))
 (i32.store (i32.const 0) (call $load (local.get $k)))
 (i32.load (i32.const 0)))`, new Map(), { mode: 'production' }).wasmBinary)).bytes;
const sigs = Sigs.parse(wasm), globals = sigs.globals.filter(g => g.mutable);
const wasmPath = path.join(root, 'fixture.wasm'); fs.writeFileSync(wasmPath, wasm);
const fixture = path.join(root, 'capture'); fs.mkdirSync(fixture);
const log = path.join(fixture, 'r.warp.gz'), budget = new OutputBudget(1024 * 1024);
const memory = new WebAssembly.Memory({ initial: 64, maximum: 64, shared: true });
const bytes = new Uint8Array(memory.buffer), instances = [], endpoints = [];
bytes.fill(0x55, 65536, 3 * 1024 * 1024);
const rec = Recorder.create({ file: log, wasmBytes: wasm, memory, maxPages: 64,
  from: 2, to: 4, compression: 'gzip', outputBudget: budget,
  segmentBytes: 1024 * 1024, scanThreads: 0, sync: 'all', guest: null });
function instantiate() {
  const inst = rec.instantiate(new WebAssembly.Module(wasm), { host: { memory,
    load: k => {
      for (let i = 0; i < 288; i++) bytes[65536 + i] = (k + i) & 255;
      return instances[1].exports.consume(k);
    } } });
  instances.push(inst); return inst;
}
function endpoint() {
  return { memory: { bytes: bytes.length, hash: L.hashWords(new Uint32Array(memory.buffer), 0, bytes.length / 4) },
    globals: instances.map(inst => globals.map(g => ({ index: g.index, type: g.type,
      words: L.valueWords(g.type, inst.exports['__wrg' + g.index].value) }))) };
}
instantiate(); instantiate();
for (let b = 0; b <= 4; b++) {
  if (b === 2 || b === 4) endpoints.push(endpoint());
  // MARK endpoints precede the boundary callback. The write belongs to END's
  // final scan, so compare the pre-write endpoint and the post-write HASH.
  rec.mark(1, b, b === 4 ? () => { bytes[bytes.length - 1] = 91; } : undefined);
  if (b === 4) break;
  if (b === 3) instantiate();
  instances.forEach((inst, i) => inst.exports.run(b + i));
}
rec.finish(); assert.ok(!rec.report().error, rec.report().error);
const manifestPath = log + '.transport.json', manifest = JSON.parse(fs.readFileSync(manifestPath));
const core = fs.readFileSync(path.join(__dirname, '../tools/wasm-replay/replay-core.js'), 'utf8');

function replay(file = log, expected = endpoints) {
  const reader = createGzipReader(file), actualInstances = [];
  let actualMemory, seen = 0;
  const WA = { Module: WebAssembly.Module,
    Memory: function(d) { return actualMemory = new WebAssembly.Memory(d); },
    Instance: function(m, i) { const x = new WebAssembly.Instance(m, i); actualInstances.push(x); return x; } };
  const ctx = { WebAssembly: WA, WasmSigs: Sigs, WarpLog: L };
  vm.createContext(ctx); vm.runInContext(core, ctx);
  const result = ctx.WarpReplay.run({ wasm, log: reader.segment(0), segment: reader.segment,
    now: () => 0, hash: 'full',
    onMark(kind, value, counts) {
      if (value === 2 || value === 4) {
        const e = structuredClone(expected[seen++]); e.counts = counts;
        observeEndpoint(actualMemory, actualInstances, sigs, L, e, counts);
      }
    } });
  assert.equal(seen, 2); assert.equal(result.ok, true);
  assert.equal(result.hashMode, 'full'); assert.equal(result.flushed, false);
  assert.deepEqual(Array.from(result.hash.replayed), rec.report().hash);
  return result;
}
function fresh(mutate = () => {}) {
  const dir = path.join(root, 'mutation-' + attempt++); fs.mkdirSync(dir);
  const dest = path.join(dir, 'r.warp.gz');
  const m = structuredClone(manifest);
  for (const r of m.segments) fs.copyFileSync(r.index ? L.segmentPath(log, r.index) : log,
    r.index ? L.segmentPath(dest, r.index) : dest);
  mutate(m, dest);
  fs.writeFileSync(dest + '.transport.json', JSON.stringify(m));
  return dest;
}
function changeRaw(m, file, index, change) {
  const p = index ? L.segmentPath(file, index) : file, raw = zlib.gunzipSync(fs.readFileSync(p));
  const updated = change(raw) || raw, packed = zlib.gzipSync(updated);
  fs.writeFileSync(p, packed);
  Object.assign(m.segments[index], { bytes: updated.length, gzipBytes: packed.length,
    sha256: sha(updated), gzipSha256: sha(packed) });
}
function cli(file, extra = []) {
  return cp.spawnSync(process.execPath, [path.join(__dirname, '../tools/wasm-replay.js'), 'replay',
    '--log=' + file, '--wasm=' + wasmPath, '--engine=node', '--log-compression=gzip', ...extra],
  { encoding: 'utf8', timeout: 30000, maxBuffer: 1024 * 1024 });
}
try {
  checked('multi-member multi-segment capture with finite compressed budget', () => {
    assert.ok(manifest.segments.length > 1); assert.ok(manifest.segments.some(r => r.bytes > 1024 * 1024));
    assert.ok(budget.used < budget.limit);
  });
  checked('direct reader byte-exact to gunzip, sequential only, no raw files or budget charges', () => {
    const before = fs.readdirSync(fixture), used = budget.used, reader = createGzipReader(log);
    assert.throws(() => reader.segment(1), /segment order/);
    for (const r of manifest.segments) {
      const got = reader.segment(r.index), raw = zlib.gunzipSync(fs.readFileSync(r.index ? L.segmentPath(log, r.index) : log));
      assert.deepEqual(Buffer.from(got.buffer, got.byteOffset, got.byteLength), raw);
    }
    assert.throws(() => reader.segment(0), /segment order/);
    assert.deepEqual(fs.readdirSync(fixture), before); assert.equal(budget.used, used);
  });
  checked('maintained core strict FULL with nested crossings, 288 input bytes, END write, all globals and both endpoints', () => {
    const r = replay(); assert.ok(r.counts.icalls > 0 && r.counts.xcalls > r.counts.icalls);
    assert.equal(r.firstMark, 2); assert.equal(r.lastMark, 4);
  });
  for (const which of [0, 1]) {
    checked('endpoint ' + which + ' full-memory mismatch refused', () => {
      const wrong = structuredClone(endpoints); wrong[which].memory.hash[0] ^= 1;
      assert.throws(() => replay(log, wrong), /endpoint:/);
    });
    for (let g = 0; g < globals.length; g++) checked('endpoint ' + which + ' global type ' + globals[g].type + ' mismatch refused', () => {
      const wrong = structuredClone(endpoints); wrong[which].globals[1][g].words[0] ^= 1;
      assert.throws(() => replay(log, wrong), /endpoint:/);
    });
  }
  checked('ordinary CLI direct gzip FULL replay, repeat loads independently', () => {
    const p = cli(log, ['--reps=2']); assert.equal(p.status, 0, p.stdout + p.stderr);
    const rows = p.stdout.trim().split('\n').map(l => JSON.parse(l));
    assert.equal(rows.length, 2); assert.ok(rows.every(r => r.ok && r.hashMode === 'full'));
  });
  checked('decoded cap fails before reading segment; all manifest rows bounded', () => {
    assert.throws(() => createGzipReader(log, { maxSegmentBytes: 32 }), /segment size limit/);
    const bad = fresh(m => { m.segments.at(-1).bytes = MAX_SEGMENT_BYTES + 4; });
    assert.throws(() => createGzipReader(bad), /segment size limit/);
    for (const maxSegmentBytes of [NaN, Infinity, -1, 0, 31, 33.5, MAX_SEGMENT_BYTES + 1])
      assert.throws(() => createGzipReader(log, { maxSegmentBytes }), /maxSegmentBytes/);
  });
  checked('compressed cap also checked before reading', () => {
    const bad = fresh(m => { m.segments.at(-1).gzipBytes = MAX_SEGMENT_BYTES + 1; });
    assert.throws(() => createGzipReader(bad), /segment size limit/);
  });
  for (const which of ['packed', 'raw']) checked(which + ' SHA mismatch refused', () => {
    const bad = fresh(m => { m.segments[0][which === 'packed' ? 'gzipSha256' : 'sha256'] = '0'.repeat(64); });
    assert.throws(() => createGzipReader(bad).segment(0), /digest/);
  });
  checked('truncated compressed size refused', () => {
    const bad = fresh((m, f) => fs.truncateSync(f, m.segments[0].gzipBytes - 8));
    assert.throws(() => createGzipReader(bad).segment(0), /file size/);
  });
  checked('truncated gzip trailer refused even with updated packed SHA', () => {
    const bad = fresh((m, f) => {
      const b = fs.readFileSync(f).subarray(0, -8); fs.writeFileSync(f, b);
      Object.assign(m.segments[0], { gzipBytes: b.length, gzipSha256: sha(b) });
    });
    assert.throws(() => createGzipReader(bad).segment(0), /unexpected end/);
  });
  checked('over-expansion bounded by exact declared decoded size', () => {
    const bad = fresh(m => { m.segments[0].bytes -= 4; });
    assert.throws(() => createGzipReader(bad).segment(0), /larger than|size|length/i);
  });
  checked('decoded short size refused', () => {
    const bad = fresh(m => { m.segments[0].bytes += 4; });
    assert.throws(() => createGzipReader(bad).segment(0), /decoded digest\/size/);
  });
  checked('missing continuation refused through maintained core', () => {
    const bad = fresh((m, f) => fs.unlinkSync(L.segmentPath(f, 1)));
    assert.throws(() => replay(bad), /cannot read segment.*ENOENT/);
  });
  checked('foreign WSEG linkage refused with recomputed SHA', () => {
    const bad = fresh((m, f) => changeRaw(m, f, 1, b => { b.writeUInt32LE(99, 4); }));
    assert.throws(() => replay(bad), /segment linkage/);
  });
  checked('missing terminal END refused with recomputed SHA', () => {
    const bad = fresh((m, f) => changeRaw(m, f, m.segments.length - 1, b => b.subarray(0, -4)));
    assert.throws(() => replay(bad), /missing END/);
  });
  checked('early END cannot hide manifest continuation', () => {
    const bad = fresh((m, f) => changeRaw(m, f, 0, b => { b.writeUInt32LE(L.T_END, b.length - 4); }));
    assert.throws(() => createGzipReader(bad).segment(0), /SEG boundary/);
  });
  checked('END suffix rejected by unchanged semantic parser even with valid hashes and final END', () => {
    const bad = fresh((m, f) => changeRaw(m, f, m.segments.length - 1, b => Buffer.concat([b, Buffer.from(new Uint32Array([L.T_END]).buffer)])));
    assert.throws(() => replay(bad), /END.*trailing/);
  });
  for (const crossing of ['import argument', 'export result']) checked(crossing + ' mismatch refused after transport rehash', () => {
    let changed = false;
    const bad = fresh((m, f) => {
      for (let index = 0; index < m.segments.length && !changed; index++) changeRaw(m, f, index, b => {
        const w = new Uint32Array(b.buffer, b.byteOffset, b.length / 4);
        const pattern = crossing === 'import argument' ? [L.T_ICALL, 0, 0, 2] : [L.T_IRET, 4, L.T_XRET, 4];
        for (let k = 0; k <= w.length - pattern.length; k++) if (pattern.every((v, j) => w[k + j] === v)) {
          w[k + 3] ^= 1; changed = true; break;
        }
      });
    });
    assert.ok(changed, 'authored crossing found');
    assert.throws(() => replay(bad), /arg|returned/);
  });
  checked('unaligned decoded data refused without rounding away bytes', () => {
    const bad = fresh(m => { m.segments[0].bytes--; });
    assert.throws(() => createGzipReader(bad), /segment metadata/);
  });
  checked('missing completion manifest refused', () => {
    const bad = fresh(); fs.unlinkSync(bad + '.transport.json');
    assert.throws(() => createGzipReader(bad), /ENOENT/);
  });
  checked('CLI rejects unsupported compression, caps and unsupported engine gzip before launch', () => {
    for (const extra of [['--log-compression=brotli'], ['--gzip-max-segment-bytes=NaN'], ['--engine=jsc'],
      ['--log-compression=none', '--gzip-max-segment-bytes=32']]) {
      // CLI chooses the first occurrence; replace rather than duplicate flags.
      const args = ['--log=' + log, '--wasm=' + wasmPath, '--engine=node', '--log-compression=gzip'];
      for (const a of extra) { const key = a.split('=')[0] + '='; const i = args.findIndex(x => x.startsWith(key)); if (i < 0) args.push(a); else args[i] = a; }
      const p = cp.spawnSync(process.execPath, [path.join(__dirname, '../tools/wasm-replay.js'), 'replay', ...args],
        { encoding: 'utf8', timeout: 30000, maxBuffer: 1024 * 1024 });
      assert.notEqual(p.status, 0); assert.match(p.stderr, /log-compression|maxSegmentBytes|requires --engine=node|requires --log-compression/);
    }
  });
  console.log(JSON.stringify({ complete: true, checks, syntheticOnly: true, rawPersistedBytes: 0,
    segments: manifest.segments.length, decodedBytes: manifest.segments.reduce((n, r) => n + r.bytes, 0),
    compressedBudgetUsed: budget.used, moduleSha256: sha(wasm) }));
} finally { fs.rmSync(root, { recursive: true, force: true }); }
