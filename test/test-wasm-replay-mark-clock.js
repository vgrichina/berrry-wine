#!/usr/bin/env node
'use strict';

// The real service-clock facade is OUTSIDE the recorder export wrapper.
// Its active count is decremented after the recorder absorbs wasm stores.
// A later light getter records no scan, so MARK must publish pending host
// bytes itself. FULL at END must remain a separate, unchanged check.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { compile } = require('../tools/watx.js');
const { gexport } = require('../tools/wasm-replay/gexport.js');
const Recorder = require('../tools/wasm-replay/record.js');
const Replay = require('../tools/wasm-replay/replay-core.js');
const Sigs = require('../tools/wasm-replay/wasm-sigs.js');
const L = require('../tools/wasm-replay/log-format.js');
const { createServiceClock } = require('../lib/batch-clock.js');

const CLOCK = 64, ACTIVE = CLOCK + 16;
const wasm = gexport(compile(`
  (import "host" "memory" (memory 1 1 shared))
  (global $blocks (mut i32) (i32.const 0))
  (func (export "get_blocks_now") (result i32) (global.get $blocks))
  (func (export "svc_attach") (param i32) (result i32) (global.get $blocks))
  (func (export "svc_flush") (result i32) (global.get $blocks))
  (func (export "get_active") (result i32) (i32.load (i32.const ${ACTIVE})))
  (func (export "run") (effects)
    (global.set $blocks (i32.add (global.get $blocks) (i32.const 1)))
    (i32.store (i32.const 128) (global.get $blocks)))
`, new Map(), { mode: 'production' }).wasmBinary).bytes;
const sigs = Sigs.parse(wasm), globals = sigs.globals.filter(g => g.mutable);
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'warp-mark-contract-'));
let checks = 0;
try {
  for (const sync of ['heavy', 'exports', 'all']) {
    const file = path.join(tmp, sync + '.warp');
    const memory = new WebAssembly.Memory({ initial: 1, maximum: 1, shared: true });
    const bytes = new Uint8Array(memory.buffer), clock = createServiceClock(1000);
    clock.bindMemory(memory.buffer, CLOCK);
    const recorder = Recorder.create({ file, memory, wasmBytes: wasm, maxPages: 1,
      from: 600, to: 1200, sync, scanThreads: 0,
      boundaryGlobals: file + '.globals.jsonl' });
    const recorded = recorder.instantiate(new WebAssembly.Module(wasm), { host: { memory } });
    const wrapped = clock.wrapInstance(recorded).exports;
    const state = () => ({ bytes: Buffer.from(bytes), globals: globals.map(g =>
      L.valueWords(g.type, recorded.exports['__wrg' + g.index].value)) });
    const endpoints = [];
    recorder.mark(L.MARK_BATCH, 600, () => endpoints.push(state()));
    wrapped.run();
    assert.equal(wrapped.get_active(), 1, 'light consumer sees one active facade');
    assert.equal(new Int32Array(memory.buffer, ACTIVE, 1)[0], 0,
      'actual service-clock finally decrements before the original MARK');
    recorder.mark(L.MARK_BATCH, 1200, () => {
      endpoints.push(state());
      bytes[201] = 29; // genuine observer-only END write, after MARK
    });
    recorder.finish();
    const report = recorder.report(), data = fs.readFileSync(file), actual = [];
    let completed = 0;
    const result = Replay.run({ wasm, WasmSigs: Sigs, WarpLog: L,
      log: new Uint32Array(data.buffer, data.byteOffset, data.byteLength / 4),
      hash: 'full', now: () => 0,
      onEndpoint(kind, batch, words) {
        assert.equal(kind, L.MARK_BATCH);
        actual.push({ batch, bytes: Buffer.from(new Uint8Array(words.buffer, words.byteOffset, words.byteLength)) });
      },
      onComplete(words) {
        completed++;
        assert.deepEqual(Buffer.from(new Uint8Array(words.buffer, words.byteOffset, words.byteLength)), Buffer.from(bytes), 'original END bytes');
      }
    });
    assert(result.ok && result.hash.ok, 'unchanged FULL passes');
    assert.equal(completed, 1);
    assert.equal(result.counts.xcalls, report.xcalls);
    assert.equal(result.counts.icalls, report.icalls);
    assert.deepEqual(result.settings, []);
    assert.deepEqual(result.looseMismatches, {});
    assert.equal(result.flushed, false);
    const boundaries = fs.readFileSync(file + '.globals.jsonl', 'utf8').trim().split('\n').map(JSON.parse);
    assert.deepEqual(boundaries.map(x => x.rows[0].globals.map(g => g.words)),
      endpoints.map(x => x.globals), 'all raw original globals at both MARKs');
    assert.deepEqual(actual.map(x => x.batch), [600, 1200]);
    for (let k = 0; k < actual.length; k++) {
      const differences=[];
      for(let i=0;i<bytes.length;i++) if(actual[k].bytes[i]!==endpoints[k].bytes[i])
        differences.push({offset:i,replay:actual[k].bytes[i],native:endpoints[k].bytes[i]});
      assert.equal(differences.length,0,sync+': original MARK'+actual[k].batch+' raw differences '+JSON.stringify(differences));
    }
    assert.equal(actual[1].bytes[201],0,'MARK never substitutes END');
    checks++;
  }
  console.log('PASS wasm-replay MARK contract: ' + checks + ' sync policies');
} finally {
  fs.rmSync(tmp, { recursive: true, force: true });
}
