#!/usr/bin/env node
'use strict';

// Authored one-page module and WARP streams: END includes real recorded work
// after the final timing MARK, including writes to a second instance's global.
const assert = require('node:assert/strict');
const { compile } = require('../tools/watx.js');
const Sigs = require('../tools/wasm-replay/wasm-sigs.js');
const L = require('../tools/wasm-replay/log-format.js');
const Replay = require('../tools/wasm-replay/replay-core.js');
const wasm = compile(`
  (import "host" "memory" (memory 1 1 shared))
  (global $g (mut i32) (i32.const 0))
  (export "__wrg0" (global $g))
  (func (export "run") (param $v i32) (effects)
    (global.set $g (local.get $v))
    (i32.store (i32.const 4) (local.get $v)))
`, new Map(), { mode: 'production' }).wasmBinary;
const sigs = Sigs.parse(wasm), xid = sigs.exports.findIndex(e => e.name === 'run');
const expected = new Uint32Array(65536 / 4);
expected[0] = 0xdeadbeef; expected[1] = 17;
const full = L.hashWords(expected, 0, expected.length);
const guest = L.hashSpans(expected, [0, 65536], [3, 17]);
let checks = 0;
function checked(name, f) { f(); checks++; console.log('PASS ' + name); }
function fixture(version, segmented = false) {
  const header = [L.MAGIC, version, 1, 1, sigs.funcImports.length,
    sigs.exports.length, wasm.length, L.fnvBytes(wasm)];
  const prefix = [L.T_SNAP, 2, 1, 0, 0x7f, 3, 0, 0x7f, 7, 0,
    L.T_MARK, 1, 10, L.T_MARK, 1, 11];
  const tail = [L.T_MEM, 1, 0, 4, 0xdeadbeef,
    L.T_XCALL, xid, 1, 17, L.T_XRET,
    L.T_HASH, ...full,
    ...(version >= 2 ? [L.T_GHASH, 1, 0, 65536, 1, 0, 0x7f, 0, ...guest] : []), L.T_END];
  return {
    log: new Uint32Array([...header, ...prefix, ...(segmented ? [L.T_SEG, 1] : tail)]),
    continuation: new Uint32Array([L.SEG_MAGIC, 1, header[7], ...tail]),
    field: segmented ? 'continuation' : 'log'
  };
}
function replay(f, overrides = {}) {
  let time = 0;
  return Replay.run({ wasm, log: f.log, WasmSigs: Sigs, WarpLog: L,
    now: () => time++, segment: n => {
      assert.equal(n, 1); return f.continuation;
    }, ...overrides });
}
for (const version of [1, 2, 3]) for (const hash of version === 1 ? ['full'] : ['full', 'guest']) {
  for (const segmented of version === 3 ? [false, true] : [false]) {
    const f = fixture(version, segmented), label = `v${version}/${hash}/${segmented ? 'chain' : 'single'}`;
    checked(label + ' sees END rather than last MARK without changing results', () => {
      const observed = [];
      const r = replay(f, { hash,
        onEndpoint(kind, value, words) { observed.push([kind, value, words[0], words[1]]); },
        onComplete(words, instances, counts) {
          observed.push(['END', words[0], words[1], instances.map(e => e.__wrg0.value)]);
          assert.equal(counts.insts, 2);
          assert.equal(counts.xcalls, 1);
          assert.equal(counts.mem, 1);
        }
      });
      assert.deepEqual(observed, [[1, 10, 0, 0], [1, 11, 0, 0], ['END', 0xdeadbeef, 17, [3, 17]]]);
      assert.equal(r.ok, true);
      assert.deepEqual(r, replay(f, { hash }));
    });
    checked(label + ' excludes observer cost from timings', () => {
      let clock = 0, calls = 0;
      const r = replay(f, { hash, now: () => clock++, onComplete() { calls++; clock += 1000000; } });
      assert.equal(calls, 1);
      assert.deepEqual(r, replay(f, { hash }));
    });
    checked(label + ' propagates observer exception unchanged', () => {
      const sentinel = new Error('observer failed');
      assert.throws(() => replay(f, { hash, onComplete() { throw sentinel; } }), e => e === sentinel);
    });
    for (const failure of ['hash mismatch', 'missing END', 'END suffix', 'crossing mismatch']) {
      checked(label + ' does not observe ' + failure, () => {
        let calls = 0, words = f[f.field].slice();
        if (failure === 'hash mismatch') words[words.length - 2] ^= 1;
        if (failure === 'missing END') words = words.slice(0, -1);
        if (failure === 'END suffix') words = new Uint32Array([...words, 0]);
        if (failure === 'crossing mismatch') {
          // The suffix starts with MEM (5 words), then XCALL/index/instance/value.
          const x = segmented ? L.SEG_HEADER_WORDS + 5 : L.HEADER_WORDS + 16 + 5;
          assert.equal(words[x], L.T_XCALL);
          words[x + 4] = L.T_XTHROW;
        }
        // FULL ignores GHASH by existing design; corrupt FULL explicitly there.
        if (failure === 'hash mismatch' && hash === 'full' && version >= 2) {
          const h = words.length - 1 - 10 - 3;
          assert.equal(words[h], L.T_HASH);
          words[h + 1] ^= 1;
        }
        assert.throws(() => replay({ ...f, [f.field]: words }, { hash, onComplete() { calls++; } }), Replay.ReplayDivergence);
        assert.equal(calls, 0);
      });
    }
  }
}
checked('missing selected hash retains false result and skips observer', () => {
  const f = fixture(1), at = f.log.length - 4;
  assert.equal(f.log[at], L.T_HASH);
  let calls = 0;
  const r = replay({ ...f, log: new Uint32Array([...f.log.slice(0, at), L.T_END]) }, {
    onComplete() { calls++; }
  });
  assert.equal(r.ok, false); assert.equal(calls, 0);
  assert.throws(() => replay(f, { hash: 'guest', onComplete() { calls++; } }), /no GHASH/);
  assert.equal(calls, 0);
});
checked('strict candidate retains its original guards and permits observer', () => {
  const f = fixture(3, true);
  let calls = 0;
  assert.equal(replay(f, { strictCandidate: true, logWasm: wasm, onComplete() { calls++; } }).ok, true);
  assert.equal(calls, 1);
  for (const bad of [{ flush: true }, { crossBuild: true }, { loose: ['run'] }, { hash: 'guest' },
    { wasm: new Uint8Array([...wasm, 0, 2, 1, 120]) }]) {
    assert.throws(() => replay(f, { strictCandidate: true, logWasm: wasm,
      onComplete() { calls++; }, ...bad }), /strict candidate|use --hash=guest/);
  }
  assert.equal(calls, 1);
});
console.log(`test-wasm-replay-complete-endpoint: ${checks} checks passed`);
