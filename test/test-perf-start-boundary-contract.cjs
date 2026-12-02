'use strict';
// Real recorder, two actual instances, and strict replay. No retained runs.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const dir = fs.mkdtempSync('/tmp/warp-start-boundary-');
try {
  const { compile } = require('../tools/watx');
  const { gexport } = require('../tools/wasm-replay/gexport');
  const S = require('../tools/wasm-replay/wasm-sigs');
  const L = require('../tools/wasm-replay/log-format');
  const wasm = gexport(Buffer.from(compile(`
    (import "host" "memory" (memory 1 1 shared))
    (global $present (mut i32) (i32.const 5))
    (global $other (mut i64) (i64.const -1))
    (func (export "get_present_frame_ends") (result i32) (global.get $present))
    (func (export "run") (effects)
      (global.set $present (i32.add (global.get $present) (i32.const 1)))
      (i32.store (i32.const 0) (global.get $present)))
  `, new Map(), { mode: 'production', standardWat: true, runtimeBuiltins: false }).wasmBinary)).bytes;
  const memory = new WebAssembly.Memory({ initial: 1, maximum: 1, shared: true });
  const file = path.join(dir, 'window.warp');
  const rec = require('../tools/wasm-replay/record').create({
    file, wasmBytes: wasm, memory, from: 10, to: 12, maxPages: 1, scanThreads: 0,
    boundaryGlobals: file + '.globals.jsonl',
  });
  const module = new WebAssembly.Module(wasm);
  const live = rec.instantiate(module, { host: { memory } }).exports;
  // Retained instance deliberately has no live presentation getter call.
  rec.instantiate(module, { host: { memory } });
  const observed = [];
  const source = fs.readFileSync(path.join(__dirname, 'run.js'), 'utf8');
  const begin = source.indexOf('    if (replayRecorder) {', source.indexOf('if (crossingCensus) crossingCensus.onBatch(batch);'));
  const end = source.indexOf('    processDesktop.poll();', begin);
  assert(begin > 0 && end > begin);
  // Execute the maintained CLI loop-top body with real recording wrappers.
  const loopTop = new Function('replayRecorder', 'batch', 'guestClock', 'presentFramesSnapshot', 'console', 'getArg', source.slice(begin, end));
  const top = batch => loopTop(rec, batch, {publish:()=>batch*100},
    () => ({frameEnds:live.get_present_frame_ends()}),
    {log(line) { const b=JSON.parse(line.slice('[replay-boundary] '.length)); observed.push([b.batch,b.presentation.frameEnds]); }},
    ()=>'10:12');
  rec.mark(1, 9, () => { throw Error('outside boundary'); });
  top(10); live.run();
  top(11); live.run();
  top(12);
  rec.mark(1, 12, () => { throw Error('finished'); });
  assert.deepEqual(observed, [[10, 5], [12, 7]], 'real start/end getters execute inside recording');
  const raw = fs.readFileSync(file + '.globals.jsonl', 'utf8').trim().split('\n').map(JSON.parse);
  const globals = S.parse(wasm).globals.filter(g => g.mutable);
  assert.deepEqual(raw.map(b => b.batch), [10, 12]);
  for (const boundary of raw) {
    assert.equal(boundary.schemaVersion, 1);
    assert.equal(boundary.memoryBytes, 65536);
    assert.equal(boundary.rows.length, 2);
    for (const row of boundary.rows) assert.equal(row.globals.length, globals.length);
  }
  const b = fs.readFileSync(file), replayInstances = [], Native = WebAssembly.Instance;
  WebAssembly.Instance = new Proxy(Native, { construct(t, args) {
    const inst = Reflect.construct(t, args, t); replayInstances.push(inst); return inst;
  } });
  let endpoints = 0;
  try {
    const result = require('../tools/wasm-replay/replay-core').run({
      wasm, log: new Uint32Array(b.buffer, b.byteOffset, b.length / 4), WasmSigs: S, WarpLog: L,
      now: () => 0, hash: 'full', set: [], loose: [], flush: false,
      onMark(kind, batch) {
        const want = raw.find(x => x.batch === batch); if (!want) return;
        endpoints++;
        assert.deepEqual(replayInstances.map((i, instance) => ({ instance,
          globals: globals.map(g => ({ name: '__wrg' + g.index,
            words: L.valueWords(g.type, i.exports['__wrg' + g.index].value) })) })), want.rows);
      },
    });
    assert.equal(result.ok, true); assert.equal(result.hashMode, 'full');
    assert.deepEqual(result.settings, []); assert.deepEqual(result.looseMismatches, {});
    assert.equal(result.flushed, false); assert.equal(endpoints, 2);
  } finally { WebAssembly.Instance = Native; }
  console.log('PASS real SNAP/start getter, end getter/END and every actual-instance global');
} finally { fs.rmSync(dir, { recursive: true, force: true }); }
