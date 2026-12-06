#!/usr/bin/env node
'use strict';
// Generated synthetic captures only. No retained runs, game modules or fixtures.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const crypto = require('node:crypto');
const cp = require('node:child_process');
const zlib = require('node:zlib');
const { compile } = require('../tools/watx.js');
const { gexport } = require('../tools/wasm-replay/gexport.js');
const Recorder = require('../tools/wasm-replay/record.js');
const L = require('../tools/wasm-replay/log-format.js');
const Sigs = require('../tools/wasm-replay/wasm-sigs.js');
const { observeEndpoint } = require('../tools/wasm-replay-profile.cjs');
const { recover, CHUNK } = require('../tools/wasm-replay/gzip-transport.cjs');
const sha = b => crypto.createHash('sha256').update(b).digest('hex');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'warp-low-disk-'));
const PAGES = 64;
const src = `
(import "host" "memory" (memory ${PAGES} ${PAGES} shared))
(import "host" "load" (func $load (param i32)))
(global $a (mut i32) (i32.const 13))
(global $b (mut i64) (i64.const 9223372036854775807))
(global $c (mut f32) (f32.const -0))
(global $d (mut f64) (f64.const 1.25))
(func (export "run") (param $k i32) (effects) (result i32)
 (call $load (local.get $k))
 (global.set $a (i32.add (global.get $a) (local.get $k)))
 (global.set $b (i64.add (global.get $b) (i64.const 1)))
 (global.set $c (f32.add (global.get $c) (f32.const 0.5)))
 (global.set $d (f64.add (global.get $d) (f64.const -0.25)))
 (i32.store (i32.const 0) (global.get $a))
 (i32.xor (global.get $a) (i32.load (i32.const 65536))))`;
const wasm = gexport(Buffer.from(compile(src, new Map(), { mode: 'production' }).wasmBinary)).bytes;
const modulePath = path.join(dir, 'fixture.wasm'); fs.writeFileSync(modulePath, wasm);
const sigs = Sigs.parse(wasm), globals = sigs.globals.filter(g => g.mutable);
let checks = 0;
const pass = message => { checks++; console.log('PASS ' + message); };

function record(file, compression, segmentBytes = 1 << 20) {
  const memory = new WebAssembly.Memory({ initial: PAGES, maximum: PAGES, shared: true });
  const bytes = new Uint8Array(memory.buffer), instances = [], endpoints = [];
  bytes.fill(0x55, 65536, 3 * CHUNK + 65536);
  const rec = Recorder.create({ file, wasmBytes: wasm, memory, maxPages: PAGES, from: 2, to: 4,
    compression, segmentBytes, scanThreads: 0, sync: 'all', guest: null });
  function instance() {
    const inst = rec.instantiate(new WebAssembly.Module(wasm), { host: { memory,
      load: k => bytes.fill(k + 31, 65536, 65536 + 8192) } });
    instances.push(inst); return inst;
  }
  function endpoint() {
    return { memory: { bytes: bytes.length, hash: L.hashWords(new Uint32Array(memory.buffer), 0, bytes.length / 4) },
      globals: instances.map(inst => globals.map(g => ({ index: g.index, type: g.type,
        words: L.valueWords(g.type, inst.exports['__wrg' + g.index].value) }))) };
  }
  instance(); instance();
  for (let b = 0; b <= 4; b++) {
    if (b === 2 || b === 4) endpoints.push(endpoint());
    rec.mark(1, b);
    if (b === 4) break;
    if (b === 3) instance();
    instances.forEach((inst, i) => inst.exports.run(b + i));
  }
  rec.finish(); assert.ok(!rec.report().error);
  return { report: rec.report(), endpoints };
}
function shell(engine, executable, log, endpoints, expectedSuccess = true) {
  const libs = ['wasm-sigs.js', 'log-format.js', 'replay-core.js'].map(n =>
    fs.readFileSync(path.join(__dirname, '../tools/wasm-replay', n), 'utf8').replace(/^if \(typeof module.*$/m, '')).join('\n');
  const read = engine === 'd8' ? 'new Uint8Array(readbuffer(p))' : "os.file.readFile(p,'binary')";
  const source = `(function(N){var instances=[],memory;
var WebAssembly={Module:N.Module,Global:N.Global,Memory:function(d){memory=new N.Memory(d);return memory;},Instance:function(m,i){var x=new N.Instance(m,i);instances.push(x);return x;}};
${libs}
var expected=${JSON.stringify(endpoints)},observe=${observeEndpoint.toString()},n=0;
function bytes(p){return ${read};} function words(p){var b=bytes(p);return new Uint32Array(b.buffer,b.byteOffset,b.byteLength/4);}
var sigs=WasmSigs.parse(bytes(${JSON.stringify(modulePath)}));
var result=WarpReplay.run({wasm:bytes(${JSON.stringify(modulePath)}),log:words(${JSON.stringify(log)}),
segment:function(k){return words(WarpLog.segmentPath(${JSON.stringify(log)},k));},now:function(){return 0;},hash:'full',
onMark:function(kind,value,counts){if(value===2||value===4){var e=expected[n++];e.counts=counts;observe(memory,instances,sigs,WarpLog,e,counts);}}});
if(n!==2||!result.ok)throw Error('missing validated endpoints');print('ENDPOINTS_FULL_PASS');})(WebAssembly);`;
  const file = path.join(dir, engine + '-check.js'); fs.writeFileSync(file, source);
  const p = cp.spawnSync(executable, [file], { encoding: 'utf8', timeout: 30000, maxBuffer: 1024 * 1024 });
  if (expectedSuccess) assert.ok(p.status === 0 && p.stdout.includes('ENDPOINTS_FULL_PASS'), p.stdout + p.stderr + String(p.error || ''));
  else assert.ok(p.status !== 0 && /endpoint:/.test(p.stdout + p.stderr), p.stdout + p.stderr);
}
async function main() {
  const raw = path.join(dir, 'raw.warp'), packed = path.join(dir, 'packed.warp.gz');
  const a = record(raw, undefined), b = record(packed, 'gzip');
  assert.deepEqual(a.endpoints, b.endpoints); assert.deepEqual(a.report.hash, b.report.hash);
  const manifest = JSON.parse(fs.readFileSync(packed + '.transport.json'));
  assert.equal(manifest.segments.length, b.report.segments); assert.ok(manifest.segments.length > 1);
  assert.ok(manifest.segments[0].bytes > CHUNK); // multiple gzip members
  for (const row of manifest.segments) {
    const r = fs.readFileSync(row.index ? L.segmentPath(raw, row.index) : raw);
    const p = fs.readFileSync(row.index ? L.segmentPath(packed, row.index) : packed);
    assert.deepEqual(zlib.gunzipSync(p), r); assert.equal(sha(r), row.sha256);
  }
  pass('direct gzip writer byte-exact against default raw writer across multiple chunks and segments');
  const output = path.join(dir, 'recovered', 'r.warp');
  const recovery = cp.spawnSync(process.execPath, [path.join(__dirname, '../tools/wasm-replay/gzip-transport.cjs'),
    'recover', '--log=' + packed, '--out=' + output], { encoding: 'utf8', timeout: 30000 });
  assert.equal(recovery.status, 0, recovery.stdout + recovery.stderr);
  const receipt = JSON.parse(recovery.stdout); assert.equal(receipt.complete, true); assert.equal(receipt.segments, b.report.segments);
  for (const row of manifest.segments) assert.deepEqual(fs.readFileSync(row.index ? L.segmentPath(output, row.index) : output),
    fs.readFileSync(row.index ? L.segmentPath(raw, row.index) : raw));
  pass('verified recovery preserves every decoded WARP byte and segment');
  await assert.rejects(recover(packed, output), /EEXIST/);
  pass('recovery refuses an existing output directory');
  const engines = [ ['d8', process.env.WARP_D8 || path.join(os.homedir(), '.jsvu/bin/v8')],
    ['sm', process.env.WARP_SM || path.join(os.homedir(), '.jsvu/bin/sm')] ];
  for (const [engine, executable] of engines) {
    if (!fs.existsSync(executable)) { console.log('UNSUPPORTED absent engine ' + engine); continue; }
    shell(engine, executable, output, b.endpoints);
    pass(engine + ': actual replay FULL hash and both endpoints full memory, every global, all 2 then 3 instances');
    for (const which of [0, 1]) {
      const wrong = structuredClone(b.endpoints); wrong[which].globals[0][0].words[0] ^= 1;
      shell(engine, executable, output, wrong, false);
    }
    pass(engine + ': initial and final globals corruption each refused');
    for (const which of [0, 1]) {
      const wrong = structuredClone(b.endpoints); wrong[which].memory.hash[0] ^= 1;
      shell(engine, executable, output, wrong, false);
    }
    pass(engine + ': initial and final full-memory corruption each refused');
    const cli = cp.spawnSync(process.execPath, [path.join(__dirname, '../tools/wasm-replay.js'), 'replay',
      '--log=' + output, '--wasm=' + modulePath, '--engine=' + engine], { encoding: 'utf8', timeout: 30000 });
    assert.equal(cli.status, 0, cli.stdout + cli.stderr); assert.match(cli.stdout, /"ok":true/);
    pass(engine + ': ordinary replay CLI accepts recovered chain without bypass options');
  }
  let attempt = 0;
  async function refused(message, mutate, restore) {
    const out = path.join(dir, 'bad' + attempt++, 'r.warp');
    mutate();
    try { await assert.rejects(recover(packed, out)); assert.equal(fs.existsSync(path.dirname(out)), false); }
    finally { restore(); }
    pass(message + '; failed recovery removes only its new directory');
  }
  const segment = L.segmentPath(packed, 1), original = fs.readFileSync(segment);
  await refused('compressed corruption refused', () => { const p = Buffer.from(original); p[12] ^= 1; fs.writeFileSync(segment, p); }, () => fs.writeFileSync(segment, original));
  await refused('truncation refused', () => fs.writeFileSync(segment, original.subarray(0, -8)), () => fs.writeFileSync(segment, original));
  await refused('missing segment refused', () => fs.renameSync(segment, segment + '.away'), () => fs.renameSync(segment + '.away', segment));
  const mf = packed + '.transport.json', originalManifest = fs.readFileSync(mf);
  await refused('gzip trailer truncation refused with updated compressed identity', () => {
    const p = original.subarray(0, -8); fs.writeFileSync(segment, p);
    const m = JSON.parse(originalManifest); Object.assign(m.segments[1], { gzipBytes: p.length, gzipSha256: sha(p) });
    fs.writeFileSync(mf, JSON.stringify(m));
  }, () => { fs.writeFileSync(segment, original); fs.writeFileSync(mf, originalManifest); });
  await refused('decoded hash corruption refused', () => { const m = JSON.parse(originalManifest); m.segments[0].sha256 = '0'.repeat(64); fs.writeFileSync(mf, JSON.stringify(m)); }, () => fs.writeFileSync(mf, originalManifest));
  await refused('foreign segment linkage refused even with updated digests', () => {
    const raw = zlib.gunzipSync(original); raw.writeUInt32LE(99, 4); const p = zlib.gzipSync(raw);
    fs.writeFileSync(segment, p); const m = JSON.parse(originalManifest);
    Object.assign(m.segments[1], { gzipBytes: p.length, gzipSha256: sha(p), sha256: sha(raw) }); fs.writeFileSync(mf, JSON.stringify(m));
  }, () => { fs.writeFileSync(segment, original); fs.writeFileSync(mf, originalManifest); });
  await assert.rejects(recover(path.join(dir, 'absent'), path.join(dir, 'absent-out', 'r.warp')));
  pass('missing completion manifest refused');
  const tiny = path.join(dir, 'tiny.warp.gz'); record(tiny, 'gzip', 1);
  const tinyOut = path.join(dir, 'tiny-recovered', 'r.warp'); await recover(tiny, tinyOut);
  for (const [engine, executable] of engines) if (fs.existsSync(executable)) shell(engine, executable, tinyOut, b.endpoints);
  pass('SEG before every event including SNAP/PAGES, imports and returns replays on available engines');
  assert.throws(() => record(path.join(dir, 'unsupported'), 'brotli'), /unknown compression/);
  pass('unknown codec rejected');
  assert.throws(() => record(packed, 'gzip'), /destination manifest exists/);
  assert.deepEqual(fs.readFileSync(mf), originalManifest);
  pass('opt-in recording cannot overwrite a completed capture');
  const memory = new WebAssembly.Memory({ initial: PAGES, maximum: PAGES, shared: true });
  const common = { wasmBytes: wasm, memory, maxPages: PAGES, from: 2, to: 4, scanThreads: 0, compression: 'gzip' };
  for (const opts of [{ version: 2 }, { pageHashes: true }])
    assert.throws(() => Recorder.create({ ...common, file: path.join(dir, 'refused'), ...opts }), /gzip requires v3/);
  pass('legacy format and raw diagnostic dumps refused before recording');
  const inactive = path.join(dir, 'inactive.warp.gz'), recInactive = Recorder.create({ ...common, file: inactive });
  recInactive.finish(); assert.match(recInactive.report().error, /never reached/);
  assert.equal(fs.existsSync(inactive + '.transport.json'), false);
  pass('unreached window remains incomplete without a completion manifest');
  const failing = path.join(dir, 'disk-refusal.warp.gz'), recFail = Recorder.create({ ...common, file: failing });
  recFail.mark(1, 2);
  const statfs = fs.statfsSync, close = fs.closeSync; let closed;
  try {
    fs.statfsSync = () => ({ bavail: 0, bsize: 4096 });
    fs.closeSync = fd => { closed = fd; return close(fd); };
    assert.throws(() => recFail.finish(), /disk floor/);
  } finally { fs.statfsSync = statfs; fs.closeSync = close; }
  assert.ok(Number.isInteger(closed)); assert.throws(() => fs.fstatSync(closed), /EBADF/);
  assert.equal(fs.existsSync(failing + '.transport.json'), false);
  pass('disk-floor refusal aborts the writer descriptor and leaves no completion manifest');
  console.log(JSON.stringify({ complete: true, checks, rawBytes: b.report.logBytes,
    compressedBytes: manifest.segments.reduce((n, r) => n + r.gzipBytes, 0), syntheticModuleSha256: sha(wasm),
    engines: engines.filter(e => fs.existsSync(e[1])).map(e => ({ engine: e[0], executable: e[1],
      version: cp.spawnSync(e[1], ['--version'], { encoding: 'utf8', timeout: 5000 }).stdout.trim() })) }));
}
main().catch(e => { console.error(e); process.exitCode = 1; }).finally(() => fs.rmSync(dir, { recursive: true, force: true }));
