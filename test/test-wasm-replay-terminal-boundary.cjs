#!/usr/bin/env node
'use strict';

// Tiny authored WARP streams, no retained recordings or game execution.
// A valid final hash must not hide an unconsumed suffix or segment tail.
const assert = require('node:assert/strict');
const { compile } = require('../tools/watx.js');
const Sigs = require('../tools/wasm-replay/wasm-sigs.js');
const L = require('../tools/wasm-replay/log-format.js');
const Replay = require('../tools/wasm-replay/replay-core.js');
const wasm = compile(`
  (import "host" "memory" (memory 1 1 shared))
  (func (export "set_mode") (param i32) (effects))
  (func (export "run") (effects))
`, new Map(), { mode: 'production' }).wasmBinary;
const sigs = Sigs.parse(wasm);
const runIndex = sigs.exports.findIndex(e => e.name === 'run');
const memory = new Uint32Array(65536 / 4);
const full = L.hashWords(memory, 0, memory.length);
const guest = L.hashSpans(memory, [0, 65536], []);
let checks = 0;
const checked = (name, f) => { f(); checks++; console.log('PASS ' + name); };

function fixture(version, settings, segmented) {
  const header = [L.MAGIC, version, 1, 1, sigs.funcImports.length,
    sigs.exports.length, wasm.length, L.fnvBytes(wasm)];
  const setup = [L.T_SNAP, 1, 0, 0, L.T_MARK, 1, 10];
  const end = [L.T_XCALL, runIndex, 0, L.T_XRET, L.T_MARK, 1, 11,
    L.T_HASH, ...full,
    ...(version >= 2 ? [L.T_GHASH, 1, 0, 65536, 0, 0, ...guest] : []), L.T_END];
  return {
    log: new Uint32Array([...header, ...setup, ...(segmented ? [L.T_SEG, 1] : end)]),
    continuation: new Uint32Array([L.SEG_MAGIC, 1, header[7], ...end]),
    settings, segmented
  };
}
function replay(f, overrides = {}) {
  return Replay.run({ wasm, log: f.log, WasmSigs: Sigs, WarpLog: L,
    now: () => 0, hash: f.settings ? 'guest' : 'full',
    set: f.settings ? [{ name: 'set_mode', value: 0 }, { name: 'set_mode', value: 1 }] : [],
    segment: n => { assert.equal(n, 1); return f.continuation; }, ...overrides });
}
const append = (words, tail) => new Uint32Array([...words, ...tail]);
for (const version of [1, 2, 3]) for (const settings of [false, true]) {
  if (settings && version === 1) continue;
  for (const segmented of version === 3 ? [false, true] : [false]) {
    const f = fixture(version, settings, segmented);
    const label = `v${version}/${settings ? 'settings guest' : 'ordinary full'}/${segmented ? 'chain' : 'single'}`;
    checked(label + ' valid exact boundary', () => {
      const r = replay(f);
      assert.equal(r.ok, true);
      assert.equal(r.runCalls, 1);
      assert.equal(r.firstMark, 10);
      assert.equal(r.lastMark, 11);
    });
    for (const suffix of [[0], [L.T_END], [L.T_MARK, 1, 12], [L.T_SEG, 2]]) {
      checked(label + ' rejects END suffix ' + suffix.join(','), () => {
        const bad = { ...f };
        const field = segmented ? 'continuation' : 'log';
        bad[field] = append(f[field], suffix);
        assert.throws(() => replay(bad), e => e instanceof Replay.ReplayDivergence && /END.*trailing/.test(e.message));
      });
    }
    checked(label + ' rejects missing END', () => {
      const field = segmented ? 'continuation' : 'log';
      assert.throws(() => replay({ ...f, [field]: f[field].slice(0, -1) }), Replay.ReplayDivergence);
    });
    if (segmented) {
      for (const suffix of [[0], [L.T_END], [L.T_MARK, 1, 12]]) {
        checked(label + ' rejects SEG suffix before loading successor', () => {
          let reads = 0;
          assert.throws(() => replay({ ...f, log: append(f.log, suffix) }, {
            segment: () => { reads++; return f.continuation; }
          }), e => e instanceof Replay.ReplayDivergence && /SEG.*trailing/.test(e.message));
          assert.equal(reads, 0);
        });
      }
      checked(label + ' rejects truncated SEG', () => {
        assert.throws(() => replay({ ...f, log: f.log.slice(0, -1) }), Replay.ReplayDivergence);
      });
      checked(label + ' rejects foreign continuation', () => {
        const bad = f.continuation.slice(); bad[2] ^= 1;
        assert.throws(() => replay({ ...f, continuation: bad }), /is not segment 1 of this log/);
      });
    }
  }
}
console.log(`test-wasm-replay-terminal-boundary: ${checks} checks passed`);
