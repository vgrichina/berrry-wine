#!/usr/bin/env node
// test/test-wasm-replay-writers.js -- the recorder must catch a host import
// that writes guest memory even when nobody listed it as a writer.
//
//   tl;dr
//   Red Alert's replay diverged after batch 3144: fs_file_size_result stores
//   the file size through a pointer, it was not in KNOWN_WRITERS, and the old
//   policy scanned only listed writers, so the replay read a stale size. The
//   recorder now scans every import except a short PURE_IMPORTS list, and
//   probes the pure ones (first calls + every power of two).
//   A tiny module calls three imports per batch:
//     fs_file_size_result(ptr) -- the RA case: writes through ptr
//     new_writer(ptr)          -- an import no list names: writes through ptr
//     get_ticks(ptr)           -- on the PURE list, but this host writes too
//     get_mouse_position()     -- pure; its host calls the light export
//                                 svc_flush, which stores (StarCraft): those
//                                 are wasm stores, not a reason to promote it
//   then passes what it reads back to `tick`, so a missed write fails a
//   crossing at once.
//     default policy           -> replays to the end hash on node (+ d8/sm/jsc
//                                 if present); get_ticks reported as promoted
//                                 at call 1; new_writer scanned on every call
//     old policy (writers)     -> new_writer missed: the replay fails (the
//                                 class of the RA divergence), proving the test
//                                 can see it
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

let checks = 0;
function ok(cond, msg) { checks++; assert.ok(cond, msg); console.log('  PASS  ' + msg); }

const SRC = `
(import "host" "memory" (memory 16 16 shared))
(import "host" "fs_file_size_result" (func $size (param i32) (result i32)))
(import "host" "new_writer" (func $nw (param i32)))
(import "host" "get_ticks" (func $ticks (param i32) (result i32)))
(import "host" "tick" (func $tick (param i32) (result i32)))
(import "host" "get_mouse_position" (func $mouse (result i32)))
(global $acc (mut i32) (i32.const 0))
(func (export "svc_flush") (effects) (i32.store (i32.const 0x400) (i32.add (i32.load (i32.const 0x400)) (i32.const 1))))
(func (export "run") (param $k i32) (effects) (local $s i32)
  (drop (call $size (i32.const 0x100)))
  (call $nw (i32.const 0x200))
  (drop (call $ticks (i32.const 0x300)))
  (drop (call $mouse))
  (local.set $s (i32.add (i32.load (i32.const 0x100))
    (i32.add (i32.load (i32.const 0x200)) (i32.load (i32.const 0x300)))))
  (global.set $acc (i32.add (global.get $acc) (call $tick (local.get $s)))))
`;
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'warp-wr-'));
const r = compile(SRC, new Map(), { mode: 'production' });
const wasm = gexport(Buffer.from(r.wasmBinary)).bytes;
const wasmPath = path.join(dir, 'm.gexp.wasm');
fs.writeFileSync(wasmPath, wasm);

const TO = 40;
function record(file, opts) {
  const memory = new WebAssembly.Memory({ initial: 16, maximum: 16, shared: true });
  const u32 = new Uint32Array(memory.buffer);
  const rec = Recorder.create({ file, wasmBytes: wasm, memory, sync: 'heavy', scanThreads: 0, maxPages: 16,
    from: 2, to: TO, ...opts });
  let n = 0;
  const host = {
    memory,
    fs_file_size_result: p => { u32[p >>> 2] = 1000 + n * 3; return 0; },
    new_writer: p => { u32[p >>> 2] = n * 17; },
    get_ticks: p => { u32[p >>> 2] = n * 5; return n; },
    tick: v => (v & 0xff) + (n++),
    get_mouse_position: () => { inst.exports.svc_flush(); return n; },
  };
  let inst;
  inst = rec.instantiate(new WebAssembly.Module(wasm), { host });
  for (let b = 0; b <= TO; b++) { rec.mark(1, b); if (b < TO) inst.exports.run(b); }
  rec.finish();
  const rep = rec.report();
  assert.ok(!rep.error, rep.error);
  return rep;
}
function replay(log, engine) {
  const p = spawnSync(process.execPath, [path.join(ROOT, 'tools', 'wasm-replay.js'), 'replay', `--log=${log}`,
    `--wasm=${wasmPath}`, `--engine=${engine}`], { encoding: 'utf8', maxBuffer: 1 << 26 });
  const line = (p.stdout || '').split('\n').find(l => l.startsWith('{'));
  let res = null;
  try { res = JSON.parse(line); } catch (_) {}
  return { status: p.status, out: (p.stdout || '') + (p.stderr || ''), res };
}
const engines = ['node'];
for (const e of ['d8', 'sm', 'jsc']) {
  const env = process.env[`WARP_${e.toUpperCase()}`];
  const jsvu = path.join(os.homedir(), '.jsvu', 'bin');
  const cands = env ? [env] : { d8: ['v8', 'd8'], sm: ['sm', 'spidermonkey'], jsc: ['jsc', 'javascriptcore'] }[e].map(n => path.join(jsvu, n));
  if (e === 'jsc') cands.push('/System/Library/Frameworks/JavaScriptCore.framework/Versions/A/Helpers/jsc');
  if (cands.some(c => fs.existsSync(c))) engines.push(e);
}
console.log(`engines: ${engines.join(' ')}`);

// 1. default policy: every unlisted import scanned, pure ones probed
const logA = path.join(dir, 'a.warp');
const repA = record(logA, {});
ok(repA.importsThatWrote.fs_file_size_result === TO - 2 && repA.importsThatWrote.new_writer === TO - 2,
  'fs_file_size_result and the unlisted new_writer are scanned on every call');
ok(repA.promotedWriters.get_ticks === 1 && repA.importsThatWrote.get_ticks === TO - 2,
  'a writing import on the pure list is caught by its first probe and scanned from then on');
ok(!('get_mouse_position' in repA.promotedWriters),
  'a pure import whose host calls a storing light export (svc_flush) is not promoted: the export\'s stores are its own');
for (const e of engines) {
  const x = replay(logA, e);
  ok(x.status === 0 && x.res && x.res.ok === true && x.res.hash.recorded.join() === repA.hash.join(),
    `${e}: the default-policy log replays to the end hash`);
}

// 2. the old opt-in policy misses the unlisted writer: the replay must fail
const logB = path.join(dir, 'b.warp');
const repB = record(logB, { syncImports: 'writers' });
ok(!('new_writer' in repB.importsThatWrote) && repB.importsThatWrote.fs_file_size_result === TO - 2,
  'old policy: fs_file_size_result is a known writer now, new_writer is not scanned');
const xb = replay(logB, 'node');
ok(xb.status !== 0 && /tick|hash|diverge|recording has/i.test(xb.out),
  'old policy: the missed write fails the replay (the Red Alert failure class)');

fs.rmSync(dir, { recursive: true, force: true });
console.log(`test-wasm-replay-writers: ${checks} checks passed`);
