'use strict';

// Small default fixture is a discovered unit test. The identical matrix also
// accepts --full512 under an exclusive, resource-guarded acceptance supervisor.
const a = require('assert/strict'), fs = require('fs'), os = require('os'), path = require('path'), vm = require('vm');
const { compile } = require('../tools/watx.js');
const { gexport } = require('../tools/wasm-replay/gexport.js');
const R = require('../tools/wasm-replay/record.js'), E = require('../tools/wasm-replay/complete-effects.cjs');
const L = require('../tools/wasm-replay/log-format.js'), S = require('../tools/wasm-replay/wasm-sigs.js');
const C = require('../tools/perf-compressed-endpoint-consumer.cjs');
const sha = b => require('crypto').createHash('sha256').update(b).digest('hex');
const pages = process.argv.includes('--full512') ? 8192 : 16;
const keep = process.argv.find(s => s.startsWith('--keep='))?.slice(7);
const dir = keep || fs.mkdtempSync(path.join(os.tmpdir(), 'warp-complete-effects-'));
if (keep) fs.mkdirSync(dir);
const build = (base = '(i32.const 65528)', extra = '', mutable = false, importName = 'unknown') => gexport(Buffer.from(compile(`
 (import "host" "memory" (memory ${pages} ${pages} shared))
 (import "host" "${importName}" (func $unknown (result i32)))
 (global $clock ${mutable ? '(mut i32)' : 'i32'} ${base})
 (global $last (mut i32) (i32.const 0))
 (global $blocks (mut i32) (i32.const 7))
 (func $now (result i32) (i32.add (global.get $blocks) (i32.const 1)))
 (func $flush (result i32) (effects) (local $n i32)
   (local.set $n (call $now))
   (drop (i64.atomic.rmw.add (global.get $clock) (i64.extend_i32_u (i32.sub (local.get $n) (global.get $last)))))
   (global.set $last (local.get $n)) ${extra} (local.get $n))
 (func (export "svc_flush") (result i32) (effects) (call $flush))
 (func (export "unknown") (result i32) (effects) (call $unknown))
 (func (export "consume") (param $p i32) (result i32) (i32.load (local.get $p)))
 (func (export "store_then_throw") (param $p i32) (effects) (i32.store (local.get $p) (i32.const 93)) (unreachable))
 (func (export "arena") (param $p i32) (result i32) (effects)
   (i32.store (local.get $p) (i32.add (i32.load (local.get $p)) (i32.const 1))) (local.get $p))
 `, new Map(), { mode: 'production' }).wasmBinary)).bytes;

async function capture(wasm, kind, policy, threads = 0) {
  async function recordCapture() {
  const memory = new WebAssembly.Memory({ initial: pages, maximum: pages, shared: true });
  const words = new Uint32Array(memory.buffer), bytes = new Uint8Array(memory.buffer);
  for (let i = 0; i < words.length; i += 16384) words[i] = i + 1;
  const inside = new BigUint64Array(memory.buffer, 65528, 1);
  const alias = new Uint32Array(memory.buffer, bytes.length - 65536, 1);
  const file = path.join(dir, kind + '-' + policy + '.warp');
  const rec = R.create({ file, memory, wasmBytes: wasm, maxPages: pages, from: 1, to: 3,
    ...(pages === 8192 ? { compression: 'gzip', segmentBytes: 8 << 20 } : {}),
    sync: 'all', scanThreads: threads, completeEffects: policy === 'proved' || policy === 'bounded-marks',
    ...(policy === 'bounded-marks' ? { completeEffectsObservers: 'marks' } : {}),
    ...(['proved','bounded-marks'].includes(policy) ? { syncExports: 'ranges', exportScanRanges: [[131072, 196608]],
      syncImports: 'none', scanRanges: [[131072, 196608]], pure: ['unknown'], probe: false } : {}),
    ...(policy === 'old-missing' ? { syncExports: 'none' } : {}),
    ...(policy === 'old-ranges' ? { syncExports: 'ranges', exportScanRanges: [[0, 65536]] } : {}) });
  const module = rec.compileModule && kind !== 'wrong-module' ? rec.compileModule() : new WebAssembly.Module(wasm);
  let x, y;
  const host = () => { const h = { memory, unknown() {
    inside[0] += 11n; alias[0] = 73;
    // Both Wasm instances consume aliases before this import returns.
    a.equal(y.exports.svc_flush(), 8);
    a.equal(y.exports.consume(bytes.length - 65536), 73);
    if (kind === 'import-throw') throw Error('authored host throw');
    if (kind === 'import-coercion' || kind === 'import-coercion-throw') return { valueOf() {
      inside[0] += 2n; alias[0] = 97;
      if (kind === 'import-coercion-throw') throw Error('authored coercion throw');
      return 17;
    } };
    return 17;
  } };
    h.midi_stream_service = h.unknown;
    // Deliberately misleading caller label: complete mode must still scan
    // the actual import and all its nested consumers, including MIDI.
    if (kind === 'midi' && ['proved','bounded-marks'].includes(policy)) require('../lib/midi-service-write-set.js')
      .declareService(h.midi_stream_service, { devices: new Map() }, () => memory.buffer);
    return h;
  };
  x = rec.instantiate(module, { host: host() }); y = rec.instantiate(module, { host: host() });
  const producer = kind === 'ring' ? require('./gpu-stream-fixture.js').makeProducer({ buffer: memory.buffer,
    headerAddr: 196608, ringData: 262144, arenaData: 327680 }) : null;
  const expected = [];
  rec.mark(1, 1); expected.push(sha(bytes));
  inside[0] = 101n; alias[0] = 71;
  a.equal(x.exports.svc_flush(), 8);
  a.equal(inside[0], 109n, 'inside host write is consumed before atomic RMW');
  a.equal(x.exports.consume(65528), 109, 'atomic result is observed by an actual consumer');
  if (producer) {
    const GS = require('../lib/gpu-stream.js'), ring = producer.ring();
    producer.emit('MARK', { frame: 7 });
    GS.drain([ring], { execute() {} });
    ring.writeCaps({ flags: 0, maxTexture: 1024, maxSamplers: 8, maxAniso: 1, formats: 0 });
    a.equal(y.exports.svc_flush(), 8);
    const field = name => 196608 + GS.LAYOUTS.GpsRing.fields.find(f => f.name === name).offset;
    a.equal(x.exports.consume(field('read_pos')), ring.writePos, 'real ring consumer atomic alias survives bounded absorb');
    a.equal(y.exports.consume(field('caps_max_texture')), 1024);
  }
  if (kind === 'coercion') {
    let converted = 0;
    a.equal(x.exports.consume({ valueOf() { converted++; alias[0] = 97;
      a.equal(y.exports.svc_flush(), 8); return bytes.length - 65536; } }), 97);
    a.equal(converted, 1, 'one conversion before Wasm entry');
    a.throws(() => x.exports.consume({ valueOf() { alias[0] = 95; throw Error('argument coercion throw'); } }), /argument coercion throw/);
  }
  if (['nested','import-throw','midi','import-coercion','import-coercion-throw'].includes(kind)) {
    if (kind === 'import-throw') a.throws(() => x.exports.unknown(), /authored host throw/);
    else if (kind === 'import-coercion-throw') a.throws(() => x.exports.unknown(), /authored coercion throw/);
    else a.equal(x.exports.unknown(), 17);
  }
  if (kind === 'throw') a.throws(() => y.exports.store_then_throw(bytes.length - 65536), WebAssembly.RuntimeError);
  if (kind === 'arena') {
    // Prewindow aliases, transient and persistent reuse, and overflow all go
    // through unproved consumers. No allocator label or seed range is trusted.
    for (const p of [131072, 196608, bytes.length - 65536, 131072, 196608]) {
      words[p / 4] = 81;
      a.equal(y.exports.arena(p), p); a.equal(y.exports.consume(p), 82);
    }
  }
  if (kind !== 'middle-mark') a.equal(y.exports.consume(bytes.length - 65536), alias[0]);
  // A clock facade writes after the export returns; inside and outside writes
  // must be drained before this intermediate observed MARK, not merely END.
  inside[0] += 3n; alias[0] = 89;
  rec.mark(1, 2); expected.push(sha(bytes));
  a.equal(y.exports.svc_flush(), 8);
  a.equal(x.exports.consume(bytes.length - 65536), 89);
  rec.mark(1, 3); expected.push(sha(bytes));
  await rec.close(); const report = rec.report(); a.ifError(report.error);
  a(report.scannerRows.every(r => r.joined && r.code === 0));
  return { report, expected, file };
  }
  const { report, expected, file } = await recordCapture();
  // Native Memory, shadow and scanner Workers are unreachable before replay
  // allocates its independent memory. This matters at the full512 acceptance size.
  if (global.gc) global.gc();
  const o = C.observer(WebAssembly, S.parse(wasm), sha, L.valueWords, [1, 2, 3]);
  const ctx = { WebAssembly: o.webAssembly, Uint8Array, Uint32Array, ArrayBuffer, SharedArrayBuffer, DataView };
  vm.createContext(ctx); vm.runInContext(fs.readFileSync(require.resolve('../tools/wasm-replay/replay-core.js'), 'utf8'), ctx);
  const b = pages === 8192 ? null : fs.readFileSync(file);
  const compressed = pages === 8192 ? require('../tools/wasm-replay/gzip-reader.cjs').createGzipReader(file) : null;
  let result, error;
  try { result = ctx.WarpReplay.run({ WasmSigs: S, WarpLog: L, wasm,
    log: compressed ? compressed.segment(0) : new Uint32Array(b.buffer, b.byteOffset, b.length / 4),
    ...(compressed ? { segment: compressed.segment } : {}), hash: 'full', now: () => 0, onMark: o.mark }); }
  catch (e) { error = e; }
  if (policy === 'old-ranges' || policy === 'old-missing') {
    a(error, 'missing/incorrect synchronization must reject at consumer'); return { rejected: error.message };
  }
  a.ifError(error); a(result.ok && result.hash.ok);
  const observations = o.finish();
  a.deepEqual(observations.endpoints.map(e => e.memorySha256), expected, 'every observed MARK includes all pending writes');
  if (policy === 'proved') {
    a.equal(report.provedExports, 0, 'full-state observers read the complete heap');
    a(report.fullEffectExports > 0);
  }
  if (policy === 'bounded-marks') {
    if (!['wrong-module','mutable-base','extra-opcode'].includes(kind)) a(report.provedExports > 0);
    else a.equal(report.provedExports, 0, 'unproved module closure always full-syncs');
    if (kind === 'midi') a.equal(report.emptyMidiCalls, 0, 'caller MIDI label supplies no authority');
  }
  if (kind === 'wrong-module') a.equal(report.provedExports, 0, 'unbound external module always full-syncs');
  return { hash: report.hash, imports: report.importCounts, exports: report.exportCounts, endpoints: expected,
    crossings: observations.crossings, observerScope: report.completeEffectsObservers,
    provedExports: report.provedExports, fullEffectExports: report.fullEffectExports, scannerRows: report.scannerRows };
}

async function numericControls() {
  const types = ['i32', 'i64', 'f32', 'f64'];
  const wasm = gexport(Buffer.from(compile(`
    (import "host" "memory" (memory ${pages} ${pages} shared))
    ${types.map(t => `(import "host" "ret_${t}" (func $ret_${t} (result ${t})))`).join('\n')}
    ${types.map(t => `(func (export "arg_${t}") (param ${t}) (result ${t}) (local.get 0))
      (func (export "ret_${t}") (result ${t}) (effects) (call $ret_${t}))`).join('\n')}
  `, new Map(), { mode: 'production' }).wasmBinary)).bytes;
  const memory = new WebAssembly.Memory({ initial: pages, maximum: pages, shared: true });
  let factory;
  const host = () => Object.assign({ memory }, Object.fromEntries(types.map(t => ['ret_' + t, () => factory()])));
  const native = new WebAssembly.Instance(new WebAssembly.Module(wasm), { host: host() }).exports;
  const rec = R.create({ file: path.join(dir, 'numeric.warp'), memory, wasmBytes: wasm, maxPages: pages,
    completeEffects: true, from: 1, to: 2, scanThreads: pages === 8192 ? 4 : 0,
    ...(pages === 8192 ? { compression: 'gzip', segmentBytes: 8 << 20 } : {}) });
  const recorded = rec.instantiate(rec.compileModule(), { host: host() }).exports;
  const cases = [() => 1, () => Object(1), () => 1n, () => Object(1n), () => '1', () => true,
    () => null, () => undefined, () => -0, () => 0x100000001, () => 0x10000000000000001n,
    () => Symbol('bad'), () => ({ valueOf: () => 1 }), () => ({ valueOf: () => 1n })];
  const outcome = fn => { try { return { ok: true, value: fn() }; } catch (e) { return { ok: false, error: e.name }; } };
  rec.mark(1, 1);
  for (const type of types) {
    for (const make of cases) {
      a.deepEqual(outcome(() => recorded['arg_' + type](make())), outcome(() => native['arg_' + type](make())), 'native argument conversion ' + type);
      factory = make;
      a.deepEqual(outcome(() => recorded['ret_' + type]()), outcome(() => native['ret_' + type]()), 'native import result conversion ' + type);
    }
    for (const direction of ['argument', 'return']) {
      let conversions = 0;
      factory = () => ({ [Symbol.toPrimitive]() { conversions++; return type === 'i64' ? 3n : 3; } });
      if (direction === 'argument') a.equal(recorded['arg_' + type](factory()), type === 'i64' ? 3n : 3);
      else a.equal(recorded['ret_' + type](), type === 'i64' ? 3n : 3);
      a.equal(conversions, 1, 'exactly one ToPrimitive: ' + direction + ' ' + type);
    }
  }
  rec.mark(1, 2); await rec.close(); a.ifError(rec.report().error);
  a(rec.report().scannerRows.every(r => r.joined && r.code === 0));
  const file = path.join(dir, 'numeric.warp'), b = pages === 8192 ? null : fs.readFileSync(file);
  const compressed = pages === 8192 ? require('../tools/wasm-replay/gzip-reader.cjs').createGzipReader(file) : null;
  const result = require('../tools/wasm-replay/replay-core.js').run({ wasm, WasmSigs: S, WarpLog: L,
    log: compressed ? compressed.segment(0) : new Uint32Array(b.buffer, b.byteOffset, b.length / 4),
    ...(compressed ? { segment: compressed.segment } : {}), hash: 'full', now: () => 0 });
  a(result.ok && result.hash.ok, 'numeric success and thrown crossings retain strict FULL replay');
  console.log(JSON.stringify({ nativeNumericParity: true, comparisons: types.length * cases.length * 2, exactlyOnce: 8 }));
}

async function bindingControls(wasm) {
  {
    const first = new WebAssembly.Memory({ initial: 1, maximum: pages, shared: true });
    const later = new WebAssembly.Memory({ initial: pages, maximum: pages, shared: true });
    let reads = 0;
    const imports = { host: { get memory() { return ++reads === 1 ? first : later; }, unknown: () => 0 } };
    // Deliberate oldRED: a separate authority check reads A, then the actual
    // engine resolves B. This is a real native instance, not a descriptor mock.
    a.equal(imports.host.memory, first);
    const x = new WebAssembly.Instance(new WebAssembly.Module(wasm), imports);
    x.exports.svc_flush();
    a.equal(new BigUint64Array(first.buffer, 65528, 1)[0], 0n);
    a.equal(new BigUint64Array(later.buffer, 65528, 1)[0], 8n);
  }
  if (global.gc) global.gc();
  async function oneBinding(kind) {
    const memory = new WebAssembly.Memory({ initial: pages, maximum: pages, shared: true });
    const other = new WebAssembly.Memory({ initial: 1, maximum: pages, shared: true });
    const aClock = new BigUint64Array(memory.buffer, 65528, 1), bClock = new BigUint64Array(other.buffer, 65528, 1);
    aClock[0] = 101n; bClock[0] = 201n;
    let reads = 0, namespaces = 0, bufferReads = 0;
    if (kind === 'buffer') Object.defineProperty(memory, 'buffer', { get() { bufferReads++; return other.buffer; } });
    const values = { unknown: () => 0 };
    const getMemory = () => ++reads === 1 ? memory : other;
    let host;
    if (kind === 'proxy') host = new Proxy(values, { get(t, k) { return k === 'memory' ? getMemory() : t[k]; } });
    else {
      const owner = Object.defineProperty({}, 'memory', { get: getMemory });
      host = kind === 'inherited' ? Object.assign(Object.create(owner), values) : Object.assign(owner, values);
    }
    const imports = kind === 'namespace'
      ? Object.defineProperty({}, 'host', { get() { namespaces++; return namespaces === 1 ? host : values; } })
      : { host };
    const rec = R.create({ file: path.join(dir, 'binding-' + kind + '.warp'), memory, wasmBytes: wasm,
      maxPages: pages, from: 1, to: 2, scanThreads: 0, completeEffects: true, completeEffectsObservers: 'marks',
      ...(pages === 8192 ? { compression: 'gzip', segmentBytes: 8 << 20 } : {}) });
    const x = rec.instantiate(rec.compileModule(), imports);
    rec.mark(1, 1); a.equal(x.exports.svc_flush(), 8); rec.mark(1, 2); await rec.close();
    a.equal(reads, 1, 'one resolved memory value reaches the actual engine: ' + kind);
    a.equal(aClock[0], 109n); a.equal(bClock[0], 201n, 'no binding to a later getter result');
    a.equal(rec.report().provedExports, 1);
    if (kind === 'buffer') {
      const file = path.join(dir, 'binding-' + kind + '.warp'), b = pages === 8192 ? null : fs.readFileSync(file);
      const compressed = pages === 8192 ? require('../tools/wasm-replay/gzip-reader.cjs').createGzipReader(file) : null;
      const result = require('../tools/wasm-replay/replay-core.js').run({ wasm, WasmSigs: S, WarpLog: L,
        log: compressed ? compressed.segment(0) : new Uint32Array(b.buffer, b.byteOffset, b.length / 4),
        ...(compressed ? { segment: compressed.segment } : {}), hash: 'full', now: () => 0 });
      a(result.ok && result.hash.ok, 'native Memory internal buffer is recorded and replayed');
      a.equal(bufferReads, 0, 'overridable .buffer supplies no authority');
    }
  }
  for (const kind of ['getter', 'inherited', 'proxy', 'namespace', 'buffer']) {
    await oneBinding(kind); if (global.gc) global.gc();
  }
  const memory = new WebAssembly.Memory({ initial: pages, maximum: pages, shared: true });
  const foreign = new WebAssembly.Memory({ initial: pages, maximum: pages, shared: true });
  const rec = R.create({ file: path.join(dir, 'foreign-memory.warp'), memory, wasmBytes: wasm,
    maxPages: pages, scanThreads: 0, completeEffects: true });
  a.throws(() => rec.instantiate(rec.compileModule(), { host: { memory: foreign, unknown: () => 0 } }), /foreign instance memory/);
  a.equal(rec.report().instances, 0); await rec.close();
}

(async () => {
  try {
    const wasm = build(), proof = E.analyze(wasm, pages * 65536);
    const row = p => p.report.exports.find(e => e.name === 'svc_flush');
    a.equal(row(proof).ok, true); a.deepEqual(proof.effects.get('svc_flush'), [0]);
    a.deepEqual(row(proof).ranges, [[65528, 65536]], 'binary immutable initializer, exact atomic width');
    a.equal(row(E.analyze(build(undefined, '(if (global.get $last) (then (unreachable)))'), pages * 65536)).ok,
      true, 'actual compiler export trap guard has no additional memory effects');
    for (const [label, module] of [
      ['mutable', build(undefined, '', true)],
      ['extra-store', build(undefined, '(i32.store (i32.const 131072) (i32.const 3))')],
      ['import', build(undefined, '(drop (call $unknown))')],
      ['extra-load', build(undefined, '(drop (i32.load (i32.const 131072)))')],
      ['extra-atomic', build(undefined, '(drop (i64.atomic.load (global.get $clock)))')],
      ['extra-bulk', build(undefined, '(memory.copy (i32.const 131072) (i32.const 0) (i32.const 8))')],
      ['extra-control', build(undefined, '(block (nop))')],
      ['misaligned', build('(i32.const 65529)')],
      ['out-of-bounds', build(`(i32.const ${pages * 65536})`)],
    ]) a.equal(row(E.analyze(module, pages * 65536)).ok, false, label);
    const indirect = Buffer.from(compile(`(import "host" "memory" (memory ${pages} ${pages} shared))
      (type $t (func (result i32))) (table 1 funcref) (func $target (result i32) (i32.const 1))
      (elem (i32.const 0) $target)
      (func (export "svc_flush") (result i32) (call_indirect (type $t) (i32.const 0)))`,
      new Map(), { mode: 'production' }).wasmBinary);
    a.equal(row(E.analyze(indirect, pages * 65536)).ok, false, 'indirect callee graph is unproved');
    const authority = E.create(wasm, new WebAssembly.Memory({ initial: 1 }));
    a.equal(authority.bind(new WebAssembly.Module(wasm), { host: {} })('svc_flush'), undefined);
    const selected = process.argv.find(s => s.startsWith('--case='))?.slice(7);
    if (!selected || selected === 'binding') {
      await bindingControls(wasm);
      if (selected) { console.log(JSON.stringify({ pass: true, binding: true, memoryBytes: pages * 65536 })); return; }
    }
    if (!selected || selected === 'numeric') {
      await numericControls(); if (global.gc) global.gc();
      if (selected === 'numeric') return;
    }
    const cases = selected ? [selected] : ['aliases', 'middle-mark', 'nested', 'throw', 'import-throw', 'arena', 'wrong-module', 'ring', 'midi', 'coercion', 'import-coercion', 'import-coercion-throw', 'mutable-base', 'extra-opcode'];
    const rows = [];
    for (const kind of cases) {
      const fixture = kind === 'midi' ? build(undefined, '', false, 'midi_stream_service')
        : kind === 'mutable-base' ? build(undefined, '', true)
        : kind === 'extra-opcode' ? build(undefined, '(i32.store (i32.const 131072) (i32.const 3))') : wasm;
      const full = await capture(fixture, kind, 'all');
      if (global.gc) global.gc();
      const proved = await capture(fixture, kind, 'proved', selected ? 4 : 0);
      if (global.gc) global.gc();
      for (const field of ['hash', 'imports', 'exports', 'endpoints']) a.deepEqual(proved[field], full[field], kind + ' ' + field);
      a.deepEqual(proved.crossings, full.crossings, kind + ' EVERY full-state crossing');
      const bounded = await capture(fixture, kind, 'bounded-marks', selected ? 4 : 0);
      if (global.gc) global.gc();
      for (const field of ['hash', 'imports', 'exports', 'endpoints']) a.deepEqual(bounded[field], full[field], kind + ' MARK-only ' + field);
      if (kind === 'aliases') a.notDeepEqual(bounded.crossings, full.crossings, 'deliberate outside-alias counterexample: MARK-only scope cannot qualify EVERY crossing');
      rows.push({ kind, full, proved, bounded });
    }
    for (const kind of (selected ? (['ring','arena'].includes(selected) ? [selected] : []) : ['ring','arena']))
      { await capture(wasm, kind, 'old-ranges'); if (global.gc) global.gc(); }
    if (!selected || selected === 'aliases') {
      await capture(wasm, 'aliases', 'old-ranges'); if (global.gc) global.gc();
      await capture(wasm, 'aliases', 'old-missing'); if (global.gc) global.gc();
    }
    console.log(JSON.stringify({ pass: true, memoryBytes: pages * 65536, rows }));
  } finally { if (!keep) fs.rmSync(dir, { recursive: true, force: true }); }
})().catch(e => { console.error(e); process.exitCode = 1; });
