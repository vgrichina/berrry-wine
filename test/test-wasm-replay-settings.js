#!/usr/bin/env node
// test/test-wasm-replay-settings.js -- "record once, replay under every
// setting": tools/wasm-replay.js replay --set=export:value --hash=guest.
//
//   tl;dr
//   A tiny module stands in for the emulator: a guest word in memory, a
//   setting ($mode) that changes HOW it is computed (through a private memo
//   region, like the thread cache), a flush export, and a fault toggle ($bad)
//   that changes WHAT is computed. One recording at the default setting, then:
//     default --hash=full                  passes (unchanged behaviour)
//     --set=set_mode:1 --hash=full         refused (must use the guest hash)
//     --set=set_mode:1 --hash=guest        passes: only private memory moved
//     --set=set_bad:1  --hash=guest        FAILS on a crossing, naming the
//                                          last crossings (args differ)
//     --set=set_quiet_bad:1 --hash=guest   FAILS on the guest hash (a guest
//                                          word differs, no crossing does)
//     a log without GHASH + --hash=guest   refused
//     dbg_where (a host-visible diagnostic that reads the setting, like
//     get_eip mid-block): a mismatch fails, unless --loose names it
//   plus guest-state.js resolving region names to exclusions.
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
const GuestState = require(path.join(ROOT, 'tools', 'wasm-replay', 'guest-state.js'));

let checks = 0;
function ok(cond, msg) { checks++; assert.ok(cond, msg); console.log('  PASS  ' + msg); }

// memory: [0, 0x100) guest words; [0x8000, 0x9000) the private memo
const PRIV_LO = 0x8000, PRIV_HI = 0x9000;
const SRC = `
(import "host" "memory" (memory 1 1 shared))
(import "host" "tick" (func $tick (param i32) (result i32)))
(global $mode (mut i32) (i32.const 0))
(global $bad (mut i32) (i32.const 0))
(global $qbad (mut i32) (i32.const 0))
(global $acc (mut i32) (i32.const 0))
(func (export "set_mode") (param $v i32) (effects) (global.set $mode (local.get $v)))
(func (export "set_bad") (param $v i32) (effects) (global.set $bad (local.get $v)))
(func (export "set_quiet_bad") (param $v i32) (effects) (global.set $qbad (local.get $v)))
(func (export "get_eip") (result i32) (effects) (global.get $acc))
(func (export "dbg_where") (result i32) (effects) (global.get $mode))
;; drop every memo: the private region back to zero
(func (export "test_arena_flush") (result i32) (effects) (local $i i32)
  (local.set $i (i32.const ${PRIV_LO}))
  (block $d (loop $l
    (br_if $d (i32.ge_u (local.get $i) (i32.const ${PRIV_HI})))
    (i32.store (local.get $i) (i32.const 0))
    (local.set $i (i32.add (local.get $i) (i32.const 4)))
    (br $l)))
  (i32.const 1))
;; f(x) = x*x + 7. Mode 1 memoizes through the private region (slot x & 0x3ff
;; holds x+1 and then f(x)): same result, different private bytes.
(func $f (param $x i32) (result i32) (effects) (local $slot i32)
  (if (i32.eqz (global.get $mode)) (then (return (i32.add (i32.mul (local.get $x) (local.get $x)) (i32.const 7)))))
  (local.set $slot (i32.add (i32.const ${PRIV_LO}) (i32.shl (i32.and (local.get $x) (i32.const 0x1ff)) (i32.const 3))))
  (if (i32.ne (i32.load (local.get $slot)) (i32.add (local.get $x) (i32.const 1))) (then
    (i32.store (local.get $slot) (i32.add (local.get $x) (i32.const 1)))
    (i32.store offset=4 (local.get $slot) (i32.add (i32.mul (local.get $x) (local.get $x)) (i32.const 7)))))
  (i32.load offset=4 (local.get $slot)))
;; one "batch": guest word 0 evolves; the host sees it through tick()
(func (export "run") (param $n i32) (effects) (local $v i32)
  (block $d (loop $l
    (br_if $d (i32.eqz (local.get $n)))
    (local.set $v (call $f (i32.and (i32.load (i32.const 0)) (i32.const 0xffff))))
    (if (global.get $bad) (then (local.set $v (i32.xor (local.get $v) (i32.const 1)))))
    (i32.store (i32.const 0) (local.get $v))
    ;; guest word 4 is never passed to the host: $qbad only shows in the hash
    (i32.store (i32.const 4) (i32.add (i32.load (i32.const 4)) (i32.add (i32.const 1) (global.get $qbad))))
    (global.set $acc (i32.add (global.get $acc) (call $tick (local.get $v))))
    (local.set $n (i32.sub (local.get $n) (i32.const 1)))
    (br $l))))
`;

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'warp-settings-'));
const r = compile(SRC, new Map(), { mode: 'production' });
const wasm = gexport(Buffer.from(r.wasmBinary)).bytes;
const wasmPath = path.join(dir, 'm.gexp.wasm');
fs.writeFileSync(wasmPath, wasm);

function record(file, guest, probe) {
  const memory = new WebAssembly.Memory({ initial: 1, maximum: 1, shared: true });
  const rec = Recorder.create({ file, wasmBytes: wasm, memory, sync: 'all', scanThreads: 0, maxPages: 1, from: 2, to: 6, guest });
  let ticks = 0;
  const inst = rec.instantiate(new WebAssembly.Module(wasm), { host: { memory, tick: v => (ticks += (v & 7) + 1) } });
  new Uint32Array(memory.buffer)[0] = 3;
  for (let b = 0; b < 8; b++) { rec.mark(1, b); inst.exports.run(5); if (probe) inst.exports.dbg_where(); }
  rec.finish();
  return rec.report();
}

// guest-state.js: names -> exclusions from a region map, unknown names skipped
const go = GuestState.guestOpts({ facts: null, privateNames: ['MEMO', 'NOT_IN_THIS_BUILD'], globals: [],
  regionMap: { REGIONS: { MEMO: { name: 'MEMO', base: PRIV_LO, end: PRIV_HI } } } });
ok(go.exclude.length === 1 && go.exclude[0][0] === PRIV_LO && go.exclude[0][1] === PRIV_HI && go.names.join() === 'MEMO',
  'guest-state resolves region names to [base, end) and skips undeclared ones');

const logA = path.join(dir, 'a.warp');
const rep = record(logA, { exclude: go.exclude, globals: [], getters: ['get_eip', 'get_eflags'] });
ok(!rep.error && rep.ghash && rep.ghash.getters.join() === 'get_eip', 'recorder wrote a GHASH (absent getters dropped)');
const logV1 = path.join(dir, 'nog.warp');
record(logV1, null);
const logP = path.join(dir, 'p.warp');
record(logP, { exclude: go.exclude, globals: [], getters: ['get_eip'] }, true);

function replay(log, ...extra) {
  const p = spawnSync(process.execPath, [path.join(ROOT, 'tools', 'wasm-replay.js'), 'replay', `--log=${log}`,
    `--wasm=${wasmPath}`, '--engine=node', ...extra], { encoding: 'utf8' });
  return { status: p.status, out: (p.stdout || '') + (p.stderr || '') };
}
const passed = x => x.status === 0 && /"ok":\s*true|hash ok|matches/i.test(x.out) && !/DIVERGE|diverge/.test(x.out);

let x = replay(logA);
ok(passed(x), 'default replay, full hash: passes');
x = replay(logA, '--hash=guest');
ok(passed(x), 'default replay, guest hash: passes');
x = replay(logA, '--set=set_mode:1');
ok(x.status !== 0 && /--hash=guest/.test(x.out), '--set without --hash=guest is refused');
x = replay(logA, '--set=set_mode:1', '--hash=guest');
ok(passed(x), 'set_mode:1 (private memory only) passes the guest hash');
x = replay(logA, '--set=set_mode:1', '--hash=guest', '--flush');
ok(passed(x), 'set_mode:1 with an explicit flush passes');
x = replay(logA, '--set=set_bad:1', '--hash=guest');
ok(x.status !== 0 && /tick/.test(x.out) && /X0 set_bad\(1\)|S0 set_bad\(1\)/.test(x.out),
  'set_bad:1 changes a crossing: fails, printing the recent crossings');
x = replay(logA, '--set=set_quiet_bad:1', '--hash=guest');
ok(x.status !== 0 && /guest-state hash/.test(x.out), 'set_quiet_bad:1 changes only guest memory: fails on the guest hash');
x = replay(logV1, '--hash=guest');
ok(x.status !== 0 && /no GHASH/.test(x.out), 'a log without GHASH is refused under --hash=guest');

if (process.env.WARP_KEEP) console.log('kept ' + dir); else x = replay(logP, '--set=set_mode:1', '--hash=guest');
ok(x.status !== 0 && /dbg_where returned/.test(x.out), 'a diagnostic export that reads the setting diverges');
x = replay(logP, '--set=set_mode:1', '--hash=guest', '--loose=dbg_where');
ok(passed(x) && /"looseMismatches":\{"dbg_where":4\}/.test(x.out), '--loose=dbg_where: passes and counts its 4 mismatches');

fs.rmSync(dir, { recursive: true, force: true });
console.log(`test-wasm-replay-settings: ${checks} checks passed`);
