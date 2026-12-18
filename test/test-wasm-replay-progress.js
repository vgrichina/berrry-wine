#!/usr/bin/env node
'use strict';
// CPU-light JS production-path tests. Synthetic signatures/instances replace
// the engine only; recorder wrappers, scans, hashes and file writes are real.
const assert = require('assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const Module = require('module');
const { Worker, isMainThread, parentPort, workerData } = require('worker_threads');
const Progress = require('../tools/wasm-replay/progress');
const L = require('../tools/wasm-replay/log-format');
const filename = require.resolve('../tools/wasm-replay/record');
const signatures = {
  imports: [{ kind: 'memory' }], globals: [],
  funcImports: [{ module: 'host', name: 'work', params: [0x7f], results: [0x7f] }],
  exports: [{ kind: 'func', name: 'work', params: [0x7f], results: [0x7f] },
    { kind: 'func', name: 'trap', params: [], results: [] }],
};
function load(disabled = false) {
  const counters = { sharedAllocations: 0, clockReads: 0 };
  const mod = new Module(filename, module);
  mod.filename = filename; mod.paths = Module._nodeModulePaths(path.dirname(filename));
  const originalRequire = mod.require.bind(mod);
  mod.require = name => {
    if (name === 'synthetic-clock') return { now() { counters.clockReads++; return 0; } };
    if (name === 'synthetic-shared') return class extends SharedArrayBuffer {
      constructor(size) { super(size); counters.sharedAllocations++; }
    };
    if (name === './wasm-sigs.js') return { parse: () => signatures };
    if (name === 'synthetic-engine') return { Instance: class {
      constructor(_module, imports) {
        this.exports = { work: x => imports.host.work(x), trap: () => { throw imports.host.error; } };
      }
    } };
    if (name === 'worker_threads') return { Worker: class extends require('node:events').EventEmitter { unref() {} } };
    if (name === './progress.js' && disabled) throw new Error('disabled path loaded diagnostics');
    return originalRequire(name);
  };
  mod._compile('const WebAssembly = require("synthetic-engine");\n' +
    'const performance = require("synthetic-clock");\n' +
    'const SharedArrayBuffer = require("synthetic-shared");\n' + fs.readFileSync(filename, 'utf8'), filename);
  mod.exports.counters = counters;
  return mod.exports;
}
function exercise(dir, enabled) {
  const memory = { buffer: new SharedArrayBuffer(65536) }, bytes = new Uint8Array(memory.buffer);
  bytes[10] = 4;
  const file = path.join(dir, enabled ? 'on.warp' : 'off.warp');
  const recorder = load(!enabled);
  const r = recorder.create({ file, memory, wasmBytes: Buffer.from([1, 2, 3]),
    progress: enabled, scanThreads: 0, from: 1, to: 2, sync: 'all',
    guest: {}, pageHashes: true, boundaryGlobals: file + '.boundaries' });
  assert.equal(Object.hasOwn(r, 'progress'), enabled);
  const events = [];
  let cursor = 0;
  const collect = () => {
    if (!enabled) return;
    const snapshot = Progress.read(r.progress, cursor);
    assert.equal(snapshot.lostSinceCursor, 0);
    assert.equal(snapshot.unavailable, 0);
    events.push(...snapshot.records); cursor = snapshot.sequence;
  };
  const error = new Error('synthetic trap');
  let nested;
  const host = { error, work(x) {
    if (enabled && x !== 2) {
      const state = Progress.read(r.progress);
      assert.equal(state.current.stage, 'native-call');
      assert.equal(state.current.kind, 'import');
      assert.equal(state.current.name, 'work');
      assert.equal(state.current.instance, 0);
    }
    if (x === 99) throw error;
    bytes[20] = x;
    return x === 5 ? nested.exports.work(7) : x + 1;
  } };
  const a = r.instantiate({}, { host });
  nested = r.instantiate({}, { host: { error, work: x => x + 2 } });
  assert.equal(a.exports.work(2), 3); // unrecorded prefix
  r.mark(L.MARK_BATCH, 1); collect();
  assert.equal(a.exports.work(5), 9); collect();
  assert.throws(() => a.exports.work(99), e => e === error); collect();
  assert.throws(() => a.exports.trap(), e => e === error); collect();
  r.mark(L.MARK_BATCH, 2); collect();
  const seq = enabled && Progress.read(r.progress).sequence;
  r.finish(); r.mark(L.MARK_BATCH, 3);
  if (enabled) {
    const state = Progress.read(r.progress);
    assert.equal(state.sequence, seq, 'finish/mark after close are idempotent');
    assert.equal(state.current, null);
    assert.equal(state.lastCrossingEntered.name, 'trap');
    assert.equal(state.lastCrossingCompleted.phase, 'throw');
    assert.equal(state.lastCrossingCompleted.crossing, state.lastCrossingEntered.crossing);
    for (const stage of ['snapshot', 'snapshot-copy', 'mark', 'boundary-hash-write',
      'crossing', 'native-call', 'scan', 'scan-search', 'diff-copy', 'mem-buffer',
      'finish', 'full-hash', 'guest-hash', 'page-hashes-write', 'final-copy-write',
      'buffered-write', 'end-close']) {
      assert(events.some(e => e.stage === stage && e.phase === 'enter'), stage + ' entered');
      assert(events.some(e => e.stage === stage && e.phase === 'complete'), stage + ' completed');
    }
    const enters = events.filter(e => e.stage === 'crossing' && e.phase === 'enter');
    assert(enters.some(e => e.kind === 'export' && e.instance === 1 && e.name === 'work'));
    for (const e of enters) assert(events.some(done => done.stage === 'crossing' &&
      done.crossing === e.crossing && done.phase !== 'enter'), 'crossing closure');
  }
  const report = r.report(); delete report.scanMs; delete report.snapMs;
  return { file, report, counters: recorder.counters };
}

if (!isMainThread) {
  const r = load().create({ file: workerData.file, wasmBytes: Buffer.from([1]),
    memory: { buffer: new SharedArrayBuffer(65536) }, scanThreads: 1, progress: true });
  // Fake scanner deliberately does nothing: main parks in the actual recorder
  // wait. Parent reads SABs and supplies completion for each synthetic scan.
  parentPort.postMessage(r.progress);
  r.instantiate({}, { host: { work: x => x } });
  r.finish();
  parentPort.postMessage('finished');
} else {
  (async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'recorder-progress-'));
    let worker;
    try {
      const off = exercise(dir, false), on = exercise(dir, true);
      assert.deepEqual(on.report, off.report, 'disabled/enabled recorder reports');
      assert.deepEqual(on.counters, off.counters, 'no extra recorder clocks/shared allocations');
      assert.equal(off.counters.sharedAllocations, 1, 'only existing shadow allocation while disabled');
      for (const suffix of ['', '.pages', '.final', '.boundaries'])
        assert.deepEqual(fs.readFileSync(on.file + suffix), fs.readFileSync(off.file + suffix), suffix + ' bytes');
      // A real boundary ledger failure must close the failed stage tree.
      const ledger = path.join(dir, 'failed-boundary');
      const failed = load().create({ file: path.join(dir, 'failed.warp'),
        wasmBytes: Buffer.from([1]), memory: { buffer: new SharedArrayBuffer(65536) },
        scanThreads: 0, progress: true, from: 1, boundaryGlobals: ledger });
      fs.unlinkSync(ledger); fs.mkdirSync(ledger);
      assert.throws(() => failed.mark(L.MARK_BATCH, 1), { code: 'EISDIR' });
      const failure = Progress.read(failed.progress);
      assert.equal(failure.current, null, 'failed mark restores its parent');
      for (const stage of ['mark', 'boundary-hash-write'])
        assert(failure.records.some(e => e.stage === stage && e.phase === 'throw'), stage + ' failed');
      failed.finish();
      const p = Progress.create(signatures), byteLength = p.descriptor.buffer.byteLength;
      const active = p.begin('crossing', 0, 'export', 0, 3);
      for (let k = 0; k < 500; k++) { const t = p.begin('mark', k); p.end(t); }
      const state = Progress.read(p.descriptor);
      assert.equal(state.sequence, 1001);
      assert.equal(state.records.length, 128);
      assert.equal(state.overwritten, 873);
      assert.equal(state.lostSinceCursor, 873);
      assert.equal(Progress.read(p.descriptor, 996).records.length, 5);
      assert.equal(p.descriptor.buffer.byteLength, byteLength);
      assert.equal(state.current.crossing, 1);
      assert.equal(state.current.instance, 3);
      assert.equal(state.lastCrossingEntered.sequence, 1, 'crossing survives overwritten ring');
      assert.equal(state.lastCrossingCompleted, null);
      assert.equal(state.exhausted, false);
      p.end(active);
      const closed = Progress.read(p.descriptor);
      assert.equal(closed.current, null);
      assert.equal(closed.lastCrossingCompleted.crossing, 1);
      const words = new Int32Array(p.descriptor.buffer);
      const at = 4 + ((closed.sequence - 1) % 128) * 12;
      Atomics.store(words, at, -1); // model a slot being replaced mid-read
      assert.equal(Progress.read(p.descriptor, closed.sequence - 1).unavailable, 1);

      worker = new Worker(__filename, { workerData: { file: path.join(dir, 'wait.warp') } });
      let descriptor, observed = false, finished = false, lastGeneration = 0, tick;
      const completion = new Promise((resolve, reject) => {
        worker.on('error', reject);
        worker.on('message', value => {
          if (value === 'finished') { finished = true; return; }
          descriptor = value;
          tick = setInterval(() => {
            try {
              const s = Progress.read(descriptor);
              if (!s.current || s.current.stage !== 'scan-wait') return;
              const { generation, done, workers } = s.scanner;
              if (generation <= lastGeneration || generation < 1) return;
              assert.equal(done, 0); assert.equal(workers, 1);
              assert.equal(s.current.detail, generation);
              assert.equal(s.current.kind, generation <= 2 ? 'instantiate' : '');
              if (generation === 1) {
                assert.equal(s.lastCrossingEntered.kind, 'instantiate');
                assert.equal(s.lastCrossingCompleted, null);
                // Two independent reads see the same unfinished stage while
                // producer cannot service an event-loop timer or message.
                assert.equal(Progress.read(descriptor).sequence, s.sequence);
                observed = true;
              }
              lastGeneration = generation;
              const ctl = new Int32Array(descriptor.scanner, 0, 4);
              Atomics.store(ctl, 1, 1); Atomics.notify(ctl, 1);
            } catch (e) { reject(e); }
          }, 5);
        });
        worker.on('exit', code => {
          clearInterval(tick);
          try {
            assert.equal(code, 0); assert(observed); assert(finished);
            assert.equal(lastGeneration, 3);
            const s = Progress.read(descriptor);
            assert.equal(s.current, null); assert.equal(s.scanner.generation, -1);
            resolve();
          } catch (e) { reject(e); }
        });
      });
      const timeout = setTimeout(() => { worker.terminate(); }, 5000);
      try { await completion; } finally { clearTimeout(timeout); clearInterval(tick); }
      console.log('recorder progress: disabled identity, stage/crossing transitions, bounded loss, independent unfinished scan PASS');
    } finally {
      if (worker) await worker.terminate();
      fs.rmSync(dir, { recursive: true, force: true });
    }
  })().catch(error => { console.error(error); process.exitCode = 1; });
}
