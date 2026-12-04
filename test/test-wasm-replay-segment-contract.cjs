#!/usr/bin/env node
'use strict';

// Authored WARP only. Synthetic clock steps test accounting, not performance.
const assert = require('node:assert/strict');
const { compile } = require('../tools/watx.js');
const Sigs = require('../tools/wasm-replay/wasm-sigs.js');
const L = require('../tools/wasm-replay/log-format.js');
const Replay = require('../tools/wasm-replay/replay-core.js');
const wasm = compile(`
  (import "host" "memory" (memory 1 1 shared))
  (import "host" "step" (func $step (param i32) (result i32)))
  (global $g (mut i32) (i32.const 0))
  (export "__wrg0" (global $g))
  (func (export "bump") (param $v i32) (effects)
    (global.set $g (i32.add (global.get $g) (local.get $v))))
  (func (export "run") (result i32) (effects) (local $v i32)
    (local.set $v (call $step (global.get $g)))
    (global.set $g (i32.add (global.get $g) (local.get $v)))
    (i32.store (i32.const 0) (global.get $g))
    (global.get $g))
`, new Map(), { mode: 'production' }).wasmBinary;
const sigs = Sigs.parse(wasm);
const xid = name => sigs.exports.findIndex(e => e.name === name);
const header = [L.MAGIC, 3, 1, 1, sigs.funcImports.length, sigs.exports.length,
  wasm.length, L.fnvBytes(wasm)];
const page = new Array(L.PAGE / 4).fill(0); page[2] = 123;
const final = new Uint32Array(65536 / 4); final.set([10, 11, 123]);
const events = [
  [L.T_SNAP, 1, 1, 0, 0x7f, 5, L.SNAP_PAGES_FOLLOW],
  [L.T_PAGES, 1, 0, ...page], [L.T_PAGES, 0],
  [L.T_MARK, 1, 10],
  [L.T_XCALL, xid('run'), 0], [L.T_ICALL, 0, 0, 5],
  [L.T_MEM, 1, 4, 4, 9],
  [L.T_XCALL, xid('bump'), 0, 2], [L.T_XRET],
  [L.T_MARK, 2, 99], [L.T_IRET, 7], [L.T_XRET, 14],
  [L.T_INST, 1],
  [L.T_XCALL, xid('bump'), 1, 4], [L.T_XRET],
  [L.T_XCALL, xid('run'), 1], [L.T_ICALL, 0, 1, 4],
  [L.T_MEM, 1, 4, 4, 11], [L.T_IRET, 6], [L.T_XRET, 10],
  [L.T_MARK, 1, 11],
  [L.T_HASH, ...L.hashWords(final, 0, final.length)],
  [L.T_GHASH, 1, 0, 65536, 1, 0, 0x7f, 0,
    ...L.hashSpans(final, [0, 65536], [14, 10])],
  [L.T_END]
];

function fixture(cuts) {
  const files = [];
  let words = header.slice(), n = 0;
  events.forEach((event, i) => {
    if (cuts.includes(i)) {
      files.push(new Uint32Array([...words, L.T_SEG, ++n]));
      words = [L.SEG_MAGIC, n, header[7]];
    }
    words.push(...event);
  });
  files.push(new Uint32Array(words));
  return files;
}
function replay(files, hash, loadCost = 100) {
  let clock = 0, reads = 0;
  const observed = [];
  const result = Replay.run({ wasm, log: files[0], WasmSigs: Sigs, WarpLog: L,
    hash, now: () => clock++,
    segment: n => { assert.equal(n, ++reads); clock += loadCost; return files[n]; },
    onMark: (kind, value, counts) => {
      observed.push({ kind, value, counts: { ...counts } });
      if (kind === 2) clock += 3;
    }
  });
  assert.equal(reads, files.length - 1);
  assert.equal(result.ok, true);
  assert.deepEqual(result.counts, { xcalls: 4, icalls: 2, mem: 2, memBytes: 8, insts: 2 });
  assert.equal(result.runCalls, 2);
  assert.equal(result.marks, 3);
  assert.equal(result.firstMark, 10);
  assert.equal(result.lastMark, 11);
  return { result, observed };
}

let checks = 0;
for (const hash of ['full', 'guest']) {
  const base = replay(fixture([]), hash);
  const cuts = events.map((_, i) => i);
  for (const cut of [...cuts.map(i => [i]), cuts]) {
    const files = fixture(cut);
    const fast = replay(files, hash, 0);
    const slow = replay(files, hash);
    assert.deepEqual(slow.observed, base.observed, 'SEG preserves MARK counters');
    assert.deepEqual(slow.result.hash, base.result.hash, 'SEG preserves final state');
    assert.equal(slow.result.pureMs, fast.result.pureMs,
      `${hash}: segment reader cost must not become guest time; cuts=${cut}`);
    assert.equal(slow.result.pureMs, base.result.pureMs, 'SEG preserves pure time');
    assert.equal(slow.result.totalMs - fast.result.totalMs, cut.length * 100,
      'total time retains segment reader cost');
    checks++;
  }
}
console.log(`test-wasm-replay-segment-contract: ${checks} boundary/clock/state checks passed`);

// END cannot close an active crossing, including after following a SEG.
for (const [at, message] of [[10, /log ended inside an import/],
  [19, /export run returned but the recording has tag/]]) {
  const files = fixture([at]);
  files[1] = new Uint32Array([L.SEG_MAGIC, 1, header[7], L.T_END]);
  assert.throws(() => replay(files, 'full'), e =>
    e instanceof Replay.ReplayDivergence && message.test(e.message));
  checks++;
}
console.log(`test-wasm-replay-segment-contract: ${checks} total checks passed`);
