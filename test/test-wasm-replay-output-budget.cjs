#!/usr/bin/env node
'use strict';
// Small authored Wasm only; no games, retained captures or timing claims.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const zlib = require('node:zlib');
const cp = require('node:child_process');
const { Writable } = require('node:stream');
const { compile } = require('../tools/watx.js');
const { gexport } = require('../tools/wasm-replay/gexport.js');
const Recorder = require('../tools/wasm-replay/record.js');
const L = require('../tools/wasm-replay/log-format.js');
const Sigs = require('../tools/wasm-replay/wasm-sigs.js');
const Replay = require('../tools/wasm-replay/replay-core.js');
const { GzipTransport, OutputBudget, recover, CHUNK } = require('../tools/wasm-replay/gzip-transport.cjs');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'warp-output-budget-'));
const wasm = gexport(Buffer.from(compile(`
  (import "host" "memory" (memory 4 4 shared))
  (import "host" "load" (func $load (param i32) (result i32)))
  (global $n (mut i32) (i32.const 5))
  (func (export "consume") (result i32) (effects)
    (global.set $n (i32.add (global.get $n) (i32.const 1)))
    (i32.add (i32.load (i32.const 65536)) (i32.load (i32.const 65548))))
  (func (export "run") (param $k i32) (effects)
    (i32.store (i32.const 0) (call $load (local.get $k))))
`, new Map(), { mode: 'production' }).wasmBinary)).bytes;
let checks = 0;
const pass = message => { checks++; console.log('PASS ' + message); };
const words = file => { const b = fs.readFileSync(file); return new Uint32Array(b.buffer, b.byteOffset, b.length / 4); };
const budgetError = e => e.code === 'WARP_OUTPUT_BUDGET';
function capture(file, random, compression, outputBudget) {
  const memory = new WebAssembly.Memory({ initial: 4, maximum: 4, shared: true });
  const bytes = new Uint8Array(memory.buffer), u32 = new Uint32Array(memory.buffer);
  if (random) {
    let n = 0x12345678;
    for (let k = 0; k < bytes.length; k++) { n ^= n << 13; n ^= n >>> 17; n ^= n << 5; bytes[k] = n & 255; }
  } else bytes.fill(0x55);
  // Default full export scans and independent impure import scans remain on.
  const rec = Recorder.create({ file, memory, wasmBytes: wasm, maxPages: 4,
    scanThreads: 0, segmentBytes: 60000, compression, outputBudget });
  let inst;
  inst = rec.instantiate(new WebAssembly.Module(wasm), { host: { memory, load(k) {
    // Both ends of the complete 16-byte input, consumed by a nested export.
    u32[65536 / 4] = k + 17; u32[65548 / 4] = k + 31;
    return inst.exports.consume();
  } } });
  for (let k = 0; k < 2; k++) {
    rec.mark(1, k); u32[200000 / 4] = k + 111; inst.exports.run(k);
  }
  u32[200008 / 4] = 0x76543210; // only the END diff can capture this host write
  rec.finish(); assert.ifError(rec.report().error);
  return rec.report();
}
function strict(file) {
  const r = Replay.run({ WasmSigs: Sigs, WarpLog: L, wasm, log: words(file),
    segment: k => words(L.segmentPath(file, k)), now: () => 0, hash: 'full',
    set: [], loose: [], flush: false });
  assert.equal(r.ok, true); assert.equal(r.hash.ok, true);
}
function total(manifest, file) {
  return manifest.segments.reduce((n, r) => n + r.gzipBytes, 0) + fs.statSync(file + '.transport.json').size;
}
async function main() {
  for (const invalid of [-1, Infinity, NaN, 1.5, Number.MAX_SAFE_INTEGER + 1, null, '10', {}])
    assert.throws(() => new OutputBudget(invalid), /safe integer/);
  const b = new OutputBudget(7); b.reserve(3); b.reserve(4);
  assert.equal(b.used, 7); assert.equal(b.remaining, 0);
  assert.throws(() => b.reserve(1), budgetError); assert.equal(b.used, 7);
  for (const invalid of [-1, NaN, 0.1]) assert.throws(() => b.reserve(invalid), /invalid reservation/);
  pass('finite integer budgets, cumulative exact limit, refusal leaves accounting unchanged');

  for (const random of [false, true]) {
    const tag = random ? 'incompressible' : 'compressible';
    const raw = path.join(dir, tag + '.raw'), file = path.join(dir, tag + '.gz');
    const a = capture(raw, random), c = capture(file, random, 'gzip');
    const m = JSON.parse(fs.readFileSync(file + '.transport.json'));
    assert.ok(m.segments.length > 1);
    assert.deepEqual(a.hash, c.hash); assert.equal(c.xcalls, 4); assert.equal(c.icalls, 2);
    const packed = total(m, file), decoded = m.segments.reduce((n, r) => n + r.bytes, 0);
    assert.ok(random ? packed > decoded * 0.95 : packed < decoded / 10);
    const exact = path.join(dir, tag + '-exact.gz'), budget = new OutputBudget(packed);
    capture(exact, random, 'gzip', budget); assert.equal(budget.used, packed);
    assert.deepEqual(fs.readFileSync(exact + '.transport.json'), fs.readFileSync(file + '.transport.json'));
    for (const row of m.segments) {
      const source = row.index ? L.segmentPath(raw, row.index) : raw;
      const zipped = row.index ? L.segmentPath(exact, row.index) : exact;
      assert.deepEqual(zlib.gunzipSync(fs.readFileSync(zipped)), fs.readFileSync(source));
    }
    const out = path.join(dir, tag + '-recovered', 'r.warp');
    const receiptBytes = Buffer.byteLength(JSON.stringify({ complete: true, segments: m.segments.length, decodedBytes: decoded, output: out }) + '\n');
    // One object pays for actual recording, recovery chunks and saved receipt.
    const shared = new OutputBudget(packed + decoded + receiptBytes);
    capture(path.join(dir, tag + '-shared.gz'), random, 'gzip', shared);
    await recover(file, out, { outputBudget: shared, receipt: true });
    assert.equal(shared.used, shared.limit);
    assert.equal(fs.statSync(out + '.recovery.json').size, receiptBytes);
    for (const row of m.segments) assert.deepEqual(fs.readFileSync(row.index ? L.segmentPath(out, row.index) : out),
      fs.readFileSync(row.index ? L.segmentPath(raw, row.index) : raw));
    strict(out);
    // The full decoded chain is identical, including nested crossings and END.
    pass(tag + ': small actual Wasm, multiple segments, exact capture+manifest and shared recovery+metadata, byte-exact strict FULL replay');

    const short = path.join(dir, tag + '-short.gz'), shortBudget = new OutputBudget(packed - 1);
    const write = fs.writeSync; let manifestWrites = 0;
    try {
      fs.writeSync = (fd, ...args) => { if (fs.readlinkSync('/proc/self/fd/' + fd).endsWith('.transport.json')) manifestWrites++; return write(fd, ...args); };
      assert.throws(() => capture(short, random, 'gzip', shortBudget), budgetError);
    } finally { fs.writeSync = write; }
    assert.equal(manifestWrites, 0); assert.equal(fs.statSync(short + '.transport.json').size, 0);
    assert.equal(shortBudget.used, packed - fs.statSync(file + '.transport.json').size);
    pass(tag + ': one-byte-short total refuses manifest before any manifest bytes');

    const shortOut = path.join(dir, tag + '-short-recovery', 'r.warp');
    const recoveryBudget = new OutputBudget(decoded - 1);
    await assert.rejects(recover(file, shortOut, { outputBudget: recoveryBudget }), budgetError);
    assert.equal(fs.existsSync(path.dirname(shortOut)), false);
    assert.ok(recoveryBudget.used > 0 && recoveryBudget.used < decoded);
    const metaOut = path.join(dir, tag + '-short-metadata', 'r.warp');
    const metaBytes = Buffer.byteLength(JSON.stringify({ complete: true, segments: m.segments.length, decodedBytes: decoded, output: metaOut }) + '\n');
    const metaBudget = new OutputBudget(decoded + metaBytes - 1);
    await assert.rejects(recover(file, metaOut, { outputBudget: metaBudget, receipt: true }), budgetError);
    assert.equal(metaBudget.used, decoded); assert.equal(fs.existsSync(path.dirname(metaOut)), false);
    pass(tag + ': recovery chunk and metadata shortages fail with no refund after cleanup');

    const cliOut = path.join(dir, tag + '-cli', 'r.warp');
    const cliBytes = Buffer.byteLength(JSON.stringify({ complete: true, segments: m.segments.length, decodedBytes: decoded, output: cliOut }) + '\n');
    const cli = cp.spawnSync(process.execPath, [path.join(__dirname, '../tools/wasm-replay/gzip-transport.cjs'),
      'recover', '--log=' + file, '--out=' + cliOut, '--receipt', '--output-budget-bytes=' + (decoded + 2 * cliBytes)],
    { encoding: 'utf8', timeout: 30000 });
    assert.equal(cli.status, 0, cli.stderr); assert.equal(Buffer.byteLength(cli.stdout), cliBytes);
    pass(tag + ': recovery CLI charges decoded bytes, saved receipt and stdout success metadata');
    const cliShortOut = path.join(dir, tag + '-cli-short', 'r.warp');
    const cliShortBytes = Buffer.byteLength(JSON.stringify({ complete: true, segments: m.segments.length, decodedBytes: decoded, output: cliShortOut }) + '\n');
    const cliShort = cp.spawnSync(process.execPath, [path.join(__dirname, '../tools/wasm-replay/gzip-transport.cjs'),
      'recover', '--log=' + file, '--out=' + cliShortOut, '--output-budget-bytes=' + (decoded + cliShortBytes - 1)],
    { encoding: 'utf8', timeout: 30000 });
    assert.equal(cliShort.status, 1); assert.equal(cliShort.stdout, ''); assert.match(cliShort.stderr, /output budget exceeded/);
    // stdout is written after successful recovery: it can fail independently.
    strict(cliShortOut);
    pass(tag + ': CLI one byte short for stdout emits no success bytes; completed decoded chain remains valid');
  }

  // Every compressed member is reserved before its first actual syscall.
  const data = Buffer.alloc(CHUNK + 4, 0x55), memberBytes = zlib.gzipSync(data.subarray(0, CHUNK), { level: 9 }).length;
  const zero = new GzipTransport(path.join(dir, 'member-short'), { outputBudget: memberBytes - 1 });
  const fd = zero.openSync(zero.file); let calls = 0; const write = fs.writeSync;
  try {
    fs.writeSync = (...args) => { calls++; return write(...args); };
    assert.throws(() => zero.writeSync(fd, data), budgetError);
  } finally { fs.writeSync = write; zero.abort(); }
  assert.equal(calls, 0); assert.equal(fs.statSync(zero.file).size, 0);
  pass('member one-byte-short refusal makes zero actual writes');

  for (const fail of [false, true]) {
    const budget = new OutputBudget(memberBytes), transport = new GzipTransport(path.join(dir, 'partial-' + fail), { outputBudget: budget });
    const fd = transport.openSync(transport.file); let calls = 0;
    try {
      fs.writeSync = (fd, b, offset, length) => {
        calls++;
        if (fail && calls > 1) throw Error('injected partial write error');
        return write(fd, b, offset, Math.min(7, length));
      };
      if (fail) assert.throws(() => transport.writeSync(fd, data.subarray(0, CHUNK)), /injected partial/);
      else transport.writeSync(fd, data.subarray(0, CHUNK));
    } finally { fs.writeSync = write; transport.abort(); }
    assert.ok(calls > 1); assert.equal(budget.used, memberBytes);
    assert.equal(fs.statSync(transport.file).size, fail ? 7 : memberBytes);
  }
  pass('partial syscall retries charge once; partial/error writes retain the full reservation');

  for (const result of ['zero', 'error']) {
    const budget = new OutputBudget(memberBytes), transport = new GzipTransport(path.join(dir, result), { outputBudget: budget });
    const fd = transport.openSync(transport.file);
    try {
      fs.writeSync = () => { if (result === 'zero') return 0; throw Error('injected initial write error'); };
      assert.throws(() => transport.writeSync(fd, data.subarray(0, CHUNK)), /short write|injected initial/);
    } finally { fs.writeSync = write; transport.abort(); }
    assert.equal(budget.used, memberBytes); assert.equal(fs.statSync(transport.file).size, 0);
  }
  pass('zero-byte and initial syscall errors retain the complete attempted reservation');

  const secondFile = path.join(dir, 'second-member'), secondBudget = new OutputBudget(memberBytes);
  const second = new GzipTransport(secondFile, { outputBudget: secondBudget });
  const secondFd = second.openSync(secondFile);
  try { assert.throws(() => second.writeSync(secondFd, data), budgetError); } finally { second.abort(); }
  assert.equal(secondBudget.used, memberBytes); assert.equal(fs.statSync(secondFile).size, memberBytes);
  pass('multiple members reserve cumulatively and stop before the member that cannot fit');

  const source = path.join(dir, 'incompressible.gz'), out = path.join(dir, 'write-error', 'r.warp');
  const createWriteStream = fs.createWriteStream, budget = new OutputBudget(1000000); let partial = 0;
  try {
    fs.createWriteStream = dest => {
      const fd = fs.openSync(dest, 'wx', 0o600);
      return new Writable({ write(b, enc, cb) {
        partial += fs.writeSync(fd, b, 0, 7); cb(Error('injected recovery write error'));
      }, destroy(e, cb) { fs.closeSync(fd); cb(e); } });
    };
    await assert.rejects(recover(source, out, { outputBudget: budget }), /injected recovery/);
  } finally { fs.createWriteStream = createWriteStream; }
  assert.equal(partial, 7); assert.ok(budget.used > partial); assert.equal(fs.existsSync(path.dirname(out)), false);
  pass('actual partial recovery write retains reserved chunk bytes after failed output is removed');

  const chunkOut = path.join(dir, 'chunk-short', 'r.warp');
  const sourceManifest = JSON.parse(fs.readFileSync(source + '.transport.json'));
  const chunkBudget = new OutputBudget(Math.min(64 * 1024, sourceManifest.segments[0].bytes) - 1);
  let chunkWrites = 0;
  try {
    fs.createWriteStream = () => new Writable({ write(b, enc, cb) { chunkWrites++; cb(); } });
    await assert.rejects(recover(source, chunkOut, { outputBudget: chunkBudget }), budgetError);
  } finally { fs.createWriteStream = createWriteStream; }
  assert.equal(chunkWrites, 0); assert.equal(chunkBudget.used, 0);
  assert.equal(fs.existsSync(path.dirname(chunkOut)), false);
  pass('first decoded chunk one byte short is refused before downstream output');

  const memory = new WebAssembly.Memory({ initial: 4, maximum: 4, shared: true });
  assert.throws(() => Recorder.create({ file: path.join(dir, 'raw-refusal'), memory, wasmBytes: wasm,
    outputBudget: 10, scanThreads: 0 }), /requires gzip/);
  assert.equal(fs.existsSync(path.join(dir, 'raw-refusal')), false);
  pass('recorder rejects an unsupported raw budget instead of silently ignoring it');
  console.log(JSON.stringify({ complete: true, checks, cpu: null, fps: null }));
}
main().catch(e => { console.error(e); process.exitCode = 1; }).finally(() => fs.rmSync(dir, { recursive: true, force: true }));
