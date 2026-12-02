#!/usr/bin/env node
// test/test-wasm-replay-segments.js -- WARP v3 segment chains: a log of any
// length replays on every engine (d8 16's readbuffer() traps at 1 GiB, node's
// readFileSync stops at 2 GiB), and old one-file logs convert with `split`.
//
//   tl;dr
//   A tiny module stands in for the emulator: each batch a writer import
//   (`load`) fills a 20 MB region with host bytes (one MEM run larger than a
//   MEM event may be), and `run` sums the region into `tick` -- so a byte the
//   replay misses fails a crossing at once. The 20 MB of nonzero pages also
//   make SNAP's pages span two PAGES chunks.
//     record v3, 8 MB segments   -> a chain; every file < 8 MB + one event;
//                                   replays on node/d8/sm/jsc (those present),
//                                   and wasm2c when $WASM2C/$WASM2C_RT are set
//     record v3, 1-byte segments -> SEG before EVERY event (inside imports,
//                                   between XCALL and XRET, among PAGES): replays
//     record v2 (the old layout) -> one file; node still replays it; `split`
//                                   turns it into a chain that replays, same hash
//     a missing / foreign segment file -> refused, naming the segment
//   --big: the same with ~1.2 GB logs (60 batches): the v2 one-file log is
//   refused up front on d8 with the `split` hint, the split chain and a
//   recorded chain both replay on d8 (and the rest). Writes ~3.6 GB to tmp.
'use strict';
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');
const ROOT = path.join(__dirname, '..');
const { compile } = require(path.join(ROOT, 'tools', 'watx.js'));
const { gexport } = require(path.join(ROOT, 'tools', 'wasm-replay', 'gexport.js'));
const Recorder = require(path.join(ROOT, 'tools', 'wasm-replay', 'record.js'));
const L = require(path.join(ROOT, 'tools', 'wasm-replay', 'log-format.js'));

const BIG = process.argv.includes('--big');
let checks = 0;
function ok(cond, msg) { checks++; assert.ok(cond, msg); console.log('  PASS  ' + msg); }

const LO = 0x100000, SIZE = 20 << 20; // the host-written region
const SRC = `
(import "host" "memory" (memory 512 512 shared))
(import "host" "load" (func $load (param i32)))
(import "host" "tick" (func $tick (param i32) (result i32)))
(global $acc (mut i32) (i32.const 0))
(func (export "run") (param $k i32) (effects) (local $i i32) (local $s i32)
  (call $load (local.get $k))
  (local.set $i (i32.const ${LO}))
  (block $d (loop $l
    (br_if $d (i32.ge_u (local.get $i) (i32.const ${LO + SIZE})))
    (local.set $s (i32.add (i32.rotl (local.get $s) (i32.const 5)) (i32.load (local.get $i))))
    (local.set $i (i32.add (local.get $i) (i32.const 4)))
    (br $l)))
  (i32.store (i32.const 0) (local.get $s))
  (global.set $acc (i32.add (global.get $acc) (call $tick (local.get $s)))))
`;
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'warp-seg-'));
const r = compile(SRC, new Map(), { mode: 'production' });
const wasm = gexport(Buffer.from(r.wasmBinary)).bytes;
const wasmPath = path.join(dir, 'm.gexp.wasm');
fs.writeFileSync(wasmPath, wasm);

// batches 0..to; the window is [2, to)
function record(file, to, opts) {
  const memory = new WebAssembly.Memory({ initial: 512, maximum: 512, shared: true });
  const u32 = new Uint32Array(memory.buffer);
  const rec = Recorder.create({ file, wasmBytes: wasm, memory, sync: 'exports', writers: ['load'], scanThreads: 0,
    maxPages: 512, from: 2, to, ...opts });
  const load = k => { // xorshift fill, a different stream per batch
    let x = (k * 0x9e3779b9) | 1;
    for (let i = LO >>> 2, e = (LO + SIZE) >>> 2; i < e; i++) { x ^= x << 13; x ^= x >>> 17; x ^= x << 5; u32[i] = x; }
  };
  let ticks = 0;
  const inst = rec.instantiate(new WebAssembly.Module(wasm), { host: { memory, load, tick: v => (ticks += (v & 7) + 1) } });
  for (let b = 0; b <= to; b++) { rec.mark(1, b); if (b < to) inst.exports.run(b); }
  rec.finish();
  const rep = rec.report();
  assert.ok(!rep.error, rep.error);
  return rep;
}
const chain = log => { const f = [log]; for (let k = 1; fs.existsSync(L.segmentPath(log, k)); k++) f.push(L.segmentPath(log, k)); return f; };

function replay(log, engine, ...extra) {
  const p = spawnSync(process.execPath, [path.join(ROOT, 'tools', 'wasm-replay.js'), 'replay', `--log=${log}`,
    `--wasm=${wasmPath}`, `--engine=${engine}`, ...extra], { encoding: 'utf8', maxBuffer: 1 << 26 });
  const out = (p.stdout || '') + (p.stderr || '');
  const line = (p.stdout || '').split('\n').find(l => l.startsWith('{'));
  let res = null;
  try { res = JSON.parse(line); } catch (_) {}
  return { status: p.status, out, res };
}
const passed = x => x.status === 0 && x.res && x.res.ok === true;
// the end hash the replay reached (the C replayer prints the array itself)
const endHash = x => String(x.res.hash.recorded || x.res.hash);
// engines present on this machine (node always)
const engines = ['node'];
for (const e of ['d8', 'sm', 'jsc']) {
  const env = process.env[`WARP_${e.toUpperCase()}`];
  const jsvu = path.join(os.homedir(), '.jsvu', 'bin');
  const cands = env ? [env] : { d8: ['v8', 'd8'], sm: ['sm', 'spidermonkey'], jsc: ['jsc', 'javascriptcore'] }[e].map(n => path.join(jsvu, n));
  if (e === 'jsc') cands.push('/System/Library/Frameworks/JavaScriptCore.framework/Versions/A/Helpers/jsc');
  if (cands.some(c => fs.existsSync(c))) engines.push(e);
}
// the wasm2c replayer (replay-host.c), when $WASM2C and $WASM2C_RT name a
// wasm2c and its runtime: gen-c builds it from the unshared twin
if (process.env.WASM2C && process.env.WASM2C_RT) {
  const tool = path.join(ROOT, 'tools', 'wasm-replay.js');
  fs.writeFileSync(path.join(dir, 'm.wasm'), Buffer.from(r.wasmBinary));
  const p1 = spawnSync(process.execPath, [tool, 'prep', `--wasm=${path.join(dir, 'm.wasm')}`], { encoding: 'utf8' });
  const p2 = p1.status === 0 && spawnSync(process.execPath, [tool, 'gen-c', `--wasm=${path.join(dir, 'm.gexp.unshared.wasm')}`,
    `--log-wasm=${wasmPath}`, `--out=${path.join(dir, 'c')}`, `--cc=${process.env.CC || 'cc'}`], { encoding: 'utf8' });
  ok(p2 && p2.status === 0, `wasm2c replayer built (${p2 ? (p2.stderr || '').slice(-300) : p1.stderr.slice(-300)})`);
  engines.push(`wasm2c:${path.join(dir, 'c')}`);
}
console.log(`engines: ${engines.join(' ')}${BIG ? ' (--big)' : ''}`);

const TO = BIG ? 62 : 6;
const SEG = BIG ? undefined : 8 << 20; // --big: the recorder's default 256 MB

// 1. a recorded chain
const logA = path.join(dir, 'a.warp');
const repA = record(logA, TO, { segmentBytes: SEG });
const filesA = chain(logA);
const segLimit = (SEG || L.DEFAULT_SEGMENT_BYTES) + (16 << 20) + 64;
ok(repA.segments === filesA.length && filesA.length > 1 && filesA.every(f => fs.statSync(f).size <= segLimit),
  `recorded chain: ${filesA.length} files, ${(repA.logBytes / 2 ** 20).toFixed(0)} MB, each <= segment + one 16 MB event`);
for (const e of engines) {
  const x = replay(logA, e);
  ok(passed(x) && endHash(x) === repA.hash.join(), `${e}: the recorded chain replays to the end hash`);
}

// 2. SEG before every event
if (!BIG) {
  const logE = path.join(dir, 'e.warp');
  const repE = record(logE, 4, { segmentBytes: 1 });
  ok(repE.segments > 20, `1-byte segments: a SEG before every event (${repE.segments} files)`);
  for (const e of engines) ok(passed(replay(logE, e)), `${e}: a chain cut before every event replays`);
}

// 3. an old one-file v2 log: still replays (node), converts with split
const logV2 = path.join(dir, 'v2.warp');
const repV2 = record(logV2, TO, { version: 2 });
const v2 = fs.readFileSync(logV2, { encoding: null, flag: 'r' }).subarray(0, 8);
ok(v2.readUInt32LE(4) === 2 && chain(logV2).length === 1 && repV2.hash.join() === repA.hash.join(),
  `v2 recording: one file of ${(fs.statSync(logV2).size / 2 ** 20).toFixed(0)} MB, same run hash`);
if (BIG) {
  ok(fs.statSync(logV2).size >= 2 ** 30, 'the v2 log is over 1 GiB');
  const x = replay(logV2, 'd8');
  ok(x.status !== 0 && /split --log=/.test(x.out), 'd8 refuses the 1 GiB+ one-file log up front, with the split command');
} else {
  ok(passed(replay(logV2, 'node')), 'node: the v2 one-file log replays unchanged');
}
const sp = spawnSync(process.execPath, [path.join(ROOT, 'tools', 'wasm-replay.js'), 'split', `--log=${logV2}`, `--wasm=${wasmPath}`,
  ...(SEG ? [`--segment-mb=${SEG / 1048576}`] : [])], { encoding: 'utf8' });
let spr = null;
try { spr = JSON.parse(sp.stdout.trim().split('\n').pop()); } catch (_) {}
ok(sp.status === 0 && spr && spr.fromVersion === 2 && spr.segments > 1 && spr.largestSegment <= segLimit,
  `split: v2 -> ${spr && spr.segments} segments in place, largest ${spr && (spr.largestSegment / 2 ** 20).toFixed(0)} MB`);
ok(fs.readFileSync(logV2).readUInt32LE(4) === 3, 'split rewrote the header to v3');
for (const e of engines) {
  const x = replay(logV2, e);
  ok(passed(x) && endHash(x) === repA.hash.join(), `${e}: the split log replays to the end hash`);
}

// 4. a broken chain is refused, naming the segment
if (!BIG) {
  const files = chain(logA);
  const s2 = files[2];
  fs.renameSync(s2, s2 + '.away');
  let x = replay(logA, 'node');
  ok(x.status !== 0 && /ENOENT|segment/.test(x.out), 'a missing segment file fails the replay');
  fs.renameSync(s2 + '.away', s2);
  fs.copyFileSync(files[1], files[2]); // segment 1's bytes where segment 2 belongs
  x = replay(logA, 'node');
  ok(x.status !== 0 && /is not segment 2 of this log/.test(x.out), 'a foreign file in the chain is refused, naming the segment');
}

fs.rmSync(dir, { recursive: true, force: true });
console.log(`test-wasm-replay-segments: ${checks} checks passed`);
