#!/usr/bin/env node
'use strict';
// Authored data only. --native runs both real shells (caller owns an emulator
// slot); --out=NEW retains small fixtures/receipts for recovery. No raw WARP.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const cp = require('node:child_process');
const zlib = require('node:zlib');
const crypto = require('node:crypto');
const { compile } = require('../tools/watx.js');
const { gexport } = require('../tools/wasm-replay/gexport.js');
const Recorder = require('../tools/wasm-replay/record.js');
const Sigs = require('../tools/wasm-replay/wasm-sigs.js');
const L = require('../tools/wasm-replay/log-format.js');
const { createGzipReader } = require('../tools/wasm-replay/gzip-reader.cjs');
const { runNative } = require('../tools/wasm-replay/gzip-native.cjs');
const { shellScript } = require('../tools/wasm-replay.js');
const out = process.argv.find(a => a.startsWith('--out='))?.slice(6);
const root = out ? path.resolve(out) : fs.mkdtempSync(path.join(os.tmpdir(), 'warp-native-gzip-'));
if (out) fs.mkdirSync(root);
const sha = b => crypto.createHash('sha256').update(b).digest('hex');
const wasm = gexport(Buffer.from(compile(`
 (import "host" "memory" (memory 64 64 shared))
 (import "host" "input" (func $input (param i32) (result i32)))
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
  (i32.store (i32.const 0) (call $input (local.get $k)))
  (i32.load (i32.const 0)))`, new Map(), { mode: 'production' }).wasmBinary)).bytes;
const wasmPath = path.join(root, 'fixture.wasm'); fs.writeFileSync(wasmPath, wasm);
const sigs = Sigs.parse(wasm), globals = sigs.globals.filter(g => g.mutable);
const log = path.join(root, 'fixture.warp.gz');
const memory = new WebAssembly.Memory({ initial: 64, maximum: 64, shared: true });
const bytes = new Uint8Array(memory.buffer), instances = [], endpoints = [];
bytes.fill(0x55, 65536, 3 * 1024 * 1024);
const rec = Recorder.create({ file: log, wasmBytes: wasm, memory, maxPages: 64,
  from: 2, to: 4, compression: 'gzip', outputBudget: 1024 * 1024,
  segmentBytes: 1024 * 1024, scanThreads: 0, sync: 'all', guest: null });
function instantiate() {
  const inst = rec.instantiate(new WebAssembly.Module(wasm), { host: { memory,
    input: k => {
      for (let i = 0; i < 288; i++) bytes[65536 + i] = (k + i) & 255;
      return instances[1].exports.consume(k);
    } } });
  instances.push(inst); return inst;
}
function endpoint() {
  return { hash: L.hashWords(new Uint32Array(memory.buffer), 0, bytes.length / 4),
    globals: instances.map(inst => globals.map(g => L.valueWords(g.type, inst.exports['__wrg' + g.index].value))) };
}
instantiate(); instantiate();
for (let b = 0; b <= 4; b++) {
  if (b === 2 || b === 4) endpoints.push(endpoint());
  rec.mark(1, b, b === 4 ? () => { bytes[bytes.length - 1] = 91; } : undefined);
  if (b === 4) break;
  if (b === 3) instantiate();
  instances.forEach((inst, i) => inst.exports.run(b + i));
}
rec.finish(); assert.ok(!rec.report().error, rec.report().error);
const manifest = JSON.parse(fs.readFileSync(log + '.transport.json'));
assert.ok(manifest.segments.length > 1);
fs.writeFileSync(path.join(root, 'endpoints.json'), JSON.stringify(endpoints));
let checks = 0, mutation = 0;
const receipts = [];
function checked(name) { checks++; console.log('PASS ' + name); }
function fresh(change) {
  const dir = path.join(root, 'mutation-' + mutation++); fs.mkdirSync(dir);
  const file = path.join(dir, 'fixture.warp.gz'), m = structuredClone(manifest);
  for (const r of m.segments) fs.copyFileSync(r.index ? L.segmentPath(log, r.index) : log,
    r.index ? L.segmentPath(file, r.index) : file);
  change(m, file);
  fs.writeFileSync(file + '.transport.json', JSON.stringify(m));
  return file;
}
function rawChange(m, file, index, change) {
  const p = index ? L.segmentPath(file, index) : file;
  const b = zlib.gunzipSync(fs.readFileSync(p));
  const raw = change(b) || b, packed = zlib.gzipSync(raw);
  fs.writeFileSync(p, packed);
  Object.assign(m.segments[index], { bytes: raw.length, gzipBytes: packed.length,
    sha256: sha(raw), gzipSha256: sha(packed) });
}

// Real endpoint observations inside the native shell, before END's final
// mutation. Only this test script adds the observer; the consumer stays plain.
function observedScript(expected) {
  const prelude = `var __actualMemory, __actualInstances = [], __seen = 0;
var __WA = WebAssembly;
WebAssembly = { Module: __WA.Module,
  Memory: function(d) { return __actualMemory = new __WA.Memory(d); },
  Instance: function(m, i) { var x = new __WA.Instance(m, i); __actualInstances.push(x); return x; } };
var __expected = ${JSON.stringify(expected)};
function __observe(kind, value) {
 if (kind !== 1 || (value !== 2 && value !== 4)) return;
 var e = __expected[__seen++], w = new Uint32Array(__actualMemory.buffer);
 if (JSON.stringify(WarpLog.hashWords(w, 0, w.length)) !== JSON.stringify(e.hash)) throw Error('endpoint memory');
 var gs = WasmSigs.parse(__wasm).globals.filter(function(g) { return g.mutable; });
 var got = __actualInstances.map(function(x) { return gs.map(function(g) {
   return WarpLog.valueWords(g.type, x.exports['__wrg' + g.index].value); }); });
 if (JSON.stringify(got) !== JSON.stringify(e.globals)) throw Error('endpoint globals');
}
`;
  return prelude + shellScript(wasmPath, log, 'd8', null, { hash: 'full' }, true)
    .replace('set: __ro.set', 'onMark: __observe, set: __ro.set') +
    "if (__seen !== 2) throw Error('endpoint count');\n";
}
async function main() {
  const r = createGzipReader(log); r.verifyAll();
  assert.deepEqual(r.segment(0), createGzipReader(log).segment(0)); checked('preflight rewinds pinned manifest');
  const corruptions = [
    ['compressed hash', (m) => { m.segments.at(-1).gzipSha256 = '0'.repeat(64); }, /compressed digest/],
    ['decoded hash', (m) => { m.segments.at(-1).sha256 = '0'.repeat(64); }, /decoded digest/],
    ['length cap', (m) => { m.segments.at(-1).bytes = 512 * 1024 * 1024 + 4; }, /size limit/],
    ['missing segment', (m, f) => fs.unlinkSync(L.segmentPath(f, 1)), /ENOENT/],
    ['segment linkage', (m, f) => rawChange(m, f, 1, b => { b.writeUInt32LE(99, 4); }), /segment linkage/],
    ['gzip trailer', (m, f) => {
      const n = m.segments.length - 1, p = L.segmentPath(f, n), b = fs.readFileSync(p).subarray(0, -8);
      fs.writeFileSync(p, b); Object.assign(m.segments[n], { gzipBytes: b.length, gzipSha256: sha(b) });
    }, /unexpected end/],
    ['END', (m, f) => rawChange(m, f, m.segments.length - 1, b => b.subarray(0, -4)), /missing END/],
  ];
  for (const [name, change, error] of corruptions) {
    const file = fresh(change);
    // Nonexistent executable proves bad late segments fail BEFORE spawn.
    await assert.rejects(runNative({ log: file, executable: '/nonexistent/never-launched', args: [] }), error);
    checked(name + ' fails before native launch');
  }
  for (const [name, script] of [
    ['nonzero exit', "process.stderr.write('delayed stderr\\n'); process.exitCode = 7;"],
    ['early zero exit', "process.stdout.write('WARP-RESULT {}\\n');"],
    ['request order', "console.log('WARP-GZIP-SEG 1'); setInterval(()=>{},1000);"],
    ['deadline', 'setInterval(()=>{},1000);'],
    ['stdout cap', "process.stdout.write('x'.repeat(2*1024*1024)); setInterval(()=>{},1000);"],
    ['stderr cap', "process.stderr.write('x'.repeat(2*1024*1024)); setInterval(()=>{},1000);"],
    ['wrapper child deadline', `require('node:child_process').spawn(process.execPath,
      ['-e', 'setInterval(()=>{},1000);'], {stdio:'inherit'}); setInterval(()=>{},1000);`],
  ]) {
    const r = await runNative({ log, executable: process.execPath, args: ['-e', script],
      timeoutMs: name.includes('deadline') ? 300 : 10000 });
    assert.ok(r.error); assert.ok(r.closure.stdoutEOF && r.closure.stderrEOF);
    receipts.push({ name, ...r }); checked(name + ' awaits failing child and both EOFs');
  }
  if (process.argv.includes('--native')) {
    const cli = path.resolve(__dirname, '../tools/wasm-replay.js');
    const shells = {
      d8: process.env.WARP_D8 || path.join(os.homedir(), '.jsvu/bin/v8'),
      sm: process.env.WARP_SM || path.join(os.homedir(), '.jsvu/bin/sm'),
    };
    for (const [engine, executable] of Object.entries(shells)) {
      const p = cp.spawnSync(process.execPath, [cli, 'replay', '--wasm=' + wasmPath,
        '--log=' + log, '--engine=' + engine, '--log-compression=gzip', '--reps=2'],
      { encoding: 'utf8', timeout: 60000, maxBuffer: 1024 * 1024 });
      assert.equal(p.status, 0, p.stdout + p.stderr);
      const rows = p.stdout.trim().split('\n').map(s => JSON.parse(s));
      assert.equal(rows.length, 2);
      for (const row of rows) {
        assert.ok(row.ok); assert.equal(row.hashMode, 'full');
        assert.deepEqual(row.hash.replayed, rec.report().hash);
        assert.equal(row.cpuScope, 'transport-host-and-native-shell');
        assert.equal(row.rawPersistedBytes, 0);
      }
      receipts.push({ engine, rows }); checked(engine + ' CLI strict FULL repeated gzip replay');
      // Positive and negative observations for BOTH memory endpoints and each
      // mutable global type. Every correction gets a new script path.
      const cases = [['both endpoints', endpoints, null]];
      for (let at = 0; at < 2; at++) {
        const e = structuredClone(endpoints); e[at].hash[0] ^= 1;
        cases.push(['memory-' + at, e, /endpoint memory/]);
        globals.forEach((g, i) => {
          const e = structuredClone(endpoints); e[at].globals[1][i][0] ^= 1;
          cases.push(['global-' + at + '-' + g.index + '-' + g.type, e, /endpoint globals/]);
        });
      }
      for (const [name, expected, error] of cases) {
        const script = path.join(root, engine + '-' + name.replaceAll(' ', '-') + '.js');
        let source = observedScript(expected);
        if (engine === 'sm') source = source.replace('new Uint8Array(readbuffer(p))', "os.file.readFile(p, 'binary')");
        fs.writeFileSync(script, source);
        const r = await runNative({ log, executable,
          args: [...(engine === 'd8' ? ['--experimental-wasm-return-call'] : []), script], timeoutMs: 30000 });
        assert.ok(r.closure.stdoutEOF && r.closure.stderrEOF);
        if (error) { assert.ok(r.error); assert.match(r.stdout + r.stderr, error); }
        else { assert.equal(r.error, null, JSON.stringify(r)); assert.equal(r.closure.done, true); }
        receipts.push({ engine, name, ...r }); checked(engine + ' ' + name);
      }
      const late = path.join(root, engine + '-late-failure.js');
      let source = observedScript(endpoints) + "throw Error('late child failure');\n";
      if (engine === 'sm') source = source.replace('new Uint8Array(readbuffer(p))', "os.file.readFile(p, 'binary')");
      fs.writeFileSync(late, source);
      const failed = await runNative({ log, executable,
        args: [...(engine === 'd8' ? ['--experimental-wasm-return-call'] : []), late], timeoutMs: 30000 });
      assert.ok(failed.error && failed.closure.done);
      assert.ok(failed.closure.stdoutEOF && failed.closure.stderrEOF);
      assert.match(failed.stdout, /WARP-RESULT /);
      receipts.push({ engine, name: 'failure after result', ...failed }); checked(engine + ' rejects late failure after valid result/DONE');
    }
  }
  fs.writeFileSync(path.join(root, 'checks.json'), JSON.stringify({ checks, receipts, syntheticOnly: true,
    rawPersistedBytes: 0, manifest, moduleSha256: sha(wasm), cpu: null, fps: null }, null, 2));
  console.log(JSON.stringify({ complete: true, checks, native: process.argv.includes('--native'), rawPersistedBytes: 0 }));
}
main().catch(e => { console.error(e); process.exitCode = 1; }).finally(() => {
  if (!out) fs.rmSync(root, { recursive: true, force: true });
});
