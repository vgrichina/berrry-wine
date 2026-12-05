#!/usr/bin/env node
'use strict';
// Authored Sleep(0) guest: stopping VERIFY at WARP's requested END must
// retain that original boundary and exclude post-loop diagnostic exports.
// This integration test needs one normal emulator slot and a current build.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const cp = require('node:child_process');
const { makePe, iatOf } = require('../tools/snapshot-harness-fixtures');
const root = path.resolve(__dirname, '..');
const arg = process.argv.find(a => a.startsWith('--out-dir='));
const out = arg ? path.resolve(arg.slice(10)) : fs.mkdtempSync(path.join(os.tmpdir(), 'snapshot-replay-end-'));
fs.mkdirSync(out, { recursive: true });
const wasm = process.env.WINE_ASSEMBLY_WASM || path.join(root, 'build/wine-assembly.wasm');
const code = Buffer.from([0x6a,0,0xff,0x15,0,0,0,0,0xeb,0xf6]);
code.writeUInt32LE(iatOf({ 'kernel32.dll': ['Sleep'] }, 'kernel32.dll', 'Sleep'), 4);
const exe = path.join(out, 'sleep.exe');
fs.writeFileSync(exe, makePe(['Sleep'], code, []));
try {
  const log = path.join(out, 'window.warp');
  const child = cp.spawnSync(process.execPath, ['test/run.js', '--no-build', '--wasm=' + wasm,
    '--exe=' + exe, '--quiet-api', '--quiet-blocks', '--entropy-seed=42', '--clock=batch',
    '--tick-ms-per-batch=20', '--batch-size=1000', '--max-batches=5', '--max-seconds=20',
    '--snapshot-save=1:' + path.join(out, 'S.wasnap'), '--snapshot-verify-at=3:' + path.join(out, 'verify.json'),
    '--replay-record=' + log, '--replay-window=1:3', '--replay-sync=heavy', '--replay-no-guest-hash'],
  { cwd: root, encoding: 'utf8', timeout: 30000, maxBuffer: 2 * 1024 * 1024 });
  fs.writeFileSync(path.join(out, 'guest.log'), child.stdout + child.stderr);
  assert.equal(child.error, undefined); assert.equal(child.signal, null); assert.equal(child.status, 0, child.stderr);
  const boundaries = child.stdout.split('\n').filter(l => l.startsWith('[replay-boundary] ')).map(l => JSON.parse(l.slice(18)));
  assert.deepEqual(boundaries.map(b => b.batch), [1, 3], 'both requested original boundaries survive snapshot stop');
  const L = require('../tools/wasm-replay/log-format');
  const words = file => { const b = fs.readFileSync(file); return new Uint32Array(b.buffer, b.byteOffset, b.byteLength / 4); };
  const replay = require('../tools/wasm-replay/replay-core').run({
    wasm: require('../lib/snapshot/wasm-state').prepareModuleBytes(fs.readFileSync(wasm)),
    log: words(log), segment: n => words(L.segmentPath(log, n)), now: () => 0,
    WasmSigs: require('../tools/wasm-replay/wasm-sigs'), WarpLog: L,
  });
  assert.equal(replay.ok, true); assert.equal(replay.hashMode, 'full'); assert.equal(replay.hash.ok, true);
  assert.deepEqual(replay.hash.recorded, replay.hash.replayed);
  assert.equal(replay.firstMark, 1); assert.equal(replay.lastMark, 3); assert.equal(replay.marks, 3);
  const verify = JSON.parse(fs.readFileSync(path.join(out, 'verify.json')));
  assert.deepEqual(replay.hash.recorded, verify.memHash.map(h => parseInt(h, 16)), 'END memory is the verified endpoint');
  assert.deepEqual(replay.settings, []); assert.deepEqual(replay.looseMismatches, {}); assert.equal(replay.flushed, false);
  console.log('PASS snapshot VERIFY stop retains exact WARP END, original boundary counters and strict full-memory endpoint');
} finally {
  if (!arg) fs.rmSync(out, { recursive: true, force: true });
}
