'use strict';

const a = require('assert/strict'), fs = require('fs'), os = require('os'), path = require('path'), vm = require('vm');
const P = require('../tools/wasm-replay/page-observer.cjs');
const R = require('../tools/wasm-replay/record.js'), S = require('../tools/wasm-replay/wasm-sigs.js');
const L = require('../tools/wasm-replay/log-format.js'), C = require('../tools/perf-compressed-endpoint-consumer.cjs');
const { compile } = require('../tools/watx.js'), { gexport } = require('../tools/wasm-replay/gexport.js');
const sha = b => require('crypto').createHash('sha256').update(b).digest('hex');
const keep = process.argv.find(s => s.startsWith('--keep='))?.slice(7);
const dir = keep || fs.mkdtempSync(path.join(os.tmpdir(), 'warp-page-observer-'));
if (keep) fs.mkdirSync(dir);
const pages = process.argv.includes('--full512') ? 8192 : 128;
const build = shared => gexport(Buffer.from(compile(`
 (import "host" "memory" (memory ${pages} ${pages} ${shared ? 'shared' : ''}))
 (import "host" "unknown" (func $unknown (result i32)))
 (global $n (mut i32) (i32.const 0))
 (global $fp (mut f64) (f64.const -0))
 (func (export "get") (result i32) (global.get $n))
 (func (export "load") (param i32) (result i32) (i32.load (local.get 0)))
 (func (export "store") (param i32) (effects)
   (i32.store (local.get 0) (i32.const 51)) (global.set $n (i32.add (global.get $n) (i32.const 1))))
 (func (export "unknown") (result i32) (effects) (call $unknown))
 (func (export "throw") (param i32) (effects) (i32.store (local.get 0) (i32.const 91)) (unreachable))
 `, new Map(), { mode: 'production' }).wasmBinary)).bytes;

async function capture(shared, policy, library) {
  if (global.gc) global.gc();
  const wasm = build(shared), sigs = S.parse(wasm), file = path.join(dir, `${shared}-${policy}.warp`);
  const o = C.observer(WebAssembly, sigs, sha, L.valueWords, [1, 2, 3]);
  const memory = new WebAssembly.Memory({ initial: pages, maximum: pages, shared });
  const bytes = new Uint8Array(memory.buffer), alias = new DataView(memory.buffer), buffer = Buffer.from(memory.buffer);
  const retained = new Uint32Array(memory.buffer, bytes.length - 65536, 1);
  // A prewindow value is part of the full baseline even when the kernel
  // observer is first installed after that value was written.
  retained[0] = 77;
  const rec = R.create({ file, memory, wasmBytes: wasm, maxPages: pages, from: 1, to: 3,
    sync: 'all', scanThreads: shared ? 2 : 0, completeEffects: true,
    guest: { exclude: [], globals: sigs.globals.filter(g => g.mutable).map(g => g.index) },
    ...(policy === 'marks-negative' ? { completeEffectsObservers: 'marks' } : {}),
    ...(policy === 'incremental' || policy === 'missing-library' ? { pageObserver: library } : {}) });
  let x, y;
  const host = { memory, unknown() {
    alias.setUint32(5 * 65536, 61, true);
    a.equal(y.exports.load(5 * 65536), 61);
    a.equal(y.exports.get(), 0);
    return { valueOf() { retained[0] = 62; return 13; } };
  } };
  x = rec.instantiate(rec.compileModule ? rec.compileModule() : new WebAssembly.Module(wasm), { host: { ...host } });
  y = rec.instantiate(rec.compileModule ? rec.compileModule() : new WebAssembly.Module(wasm), { host: { ...host } });
  rec.mark(1, 1);
  retained[0] = 101;
  // Old RED: an arbitrary alias is pending before an export with NO memory
  // footprint. Crossing equality must see it, not just MARK/END equality.
  x.exports.get();
  buffer[3 * 65536 + 1] = 103; x.exports.get();
  bytes.set([21, 22, 23], 7 * 65536); x.exports.get();
  bytes.copyWithin(8 * 65536, 7 * 65536, 7 * 65536 + 3); x.exports.get();
  alias.setFloat64(9 * 65536, -0, true); x.exports.get();
  // A kernel copy into a retained Buffer also uses the actual backing store.
  const input = path.join(dir, `input-${shared}-${policy}`);
  fs.writeFileSync(input, Buffer.from([31, 32, 33, 34]));
  const fd = fs.openSync(input, 'r');
  try { a.equal(fs.readSync(fd, buffer, 10 * 65536, 4, 0), 4); } finally { fs.closeSync(fd); }
  x.exports.get();
  a.equal(x.exports.load({ valueOf() { retained[0] = 107; y.exports.get(); return bytes.length - 65536; } }), 107);
  a.throws(() => x.exports.load({ valueOf() { bytes[11 * 65536] = 109; throw Error('coercion'); } }), /coercion/);
  y.exports.get();
  a.equal(x.exports.unknown(), 13);
  a.throws(() => y.exports.throw(12 * 65536), WebAssembly.RuntimeError);
  y.exports.store(13 * 65536);
  rec.mark(1, 2);
  // Late aliases and recycled ranges need no writer-range registration.
  new Uint8Array(memory.buffer, 14 * 65536, 32).fill(113); x.exports.get();
  retained[0] = 127; x.exports.get();
  buffer.fill(0, 3 * 65536, 3 * 65536 + 4); x.exports.get();
  rec.mark(1, 3); await rec.close();
  const report = rec.report(); a.ifError(report.error);
  a.equal(report.ghash.hashedBytes, pages * 65536, 'GHASH keeps every byte');
  a(report.scannerRows.every(r => r.joined && r.code === 0));
  const context = { WebAssembly: o.webAssembly, Uint8Array, Uint32Array, ArrayBuffer, SharedArrayBuffer, DataView };
  vm.createContext(context);
  vm.runInContext(fs.readFileSync(require.resolve('../tools/wasm-replay/replay-core.js'), 'utf8'), context);
  const b = fs.readFileSync(file);
  const replay = context.WarpReplay.run({ wasm, WasmSigs: S, WarpLog: L,
    log: new Uint32Array(b.buffer, b.byteOffset, b.length / 4), hash: 'full', now: () => 0, onMark: o.mark });
  a(replay.ok && replay.hash.ok);
  return { report, observations: o.finish(), warpSHA256: sha(b) };
}

(async () => {
  try {
    // Shared memory has no authority even if a caller supplies a bogus library.
    // Refuse BEFORE loading it and preserve the original full-state oracle.
    const shared = new WebAssembly.Memory({ initial: 1, maximum: 1, shared: true });
    const fallback = P.create(shared, Buffer.from(shared.buffer), '/does/not/exist.node');
    a.equal(fallback.candidates(), null); a.match(fallback.report.reason, /shared memory/); fallback.close();
    const wrong = new WebAssembly.Memory({ initial: 1 });
    const wrongBinding = P.create(wrong, Buffer.alloc(65536), '/does/not/exist.node');
    a.equal(wrongBinding.candidates(), null); a.match(wrongBinding.report.reason, /binding/);
    const absent = P.create(wrong, Buffer.from(wrong.buffer), '/does/not/exist.node');
    a.equal(absent.candidates(), null); a.equal(absent.report.status, 'full-fallback');
    let library;
    if (process.platform === 'linux') library = P.build(dir);
    else console.log('SKIP native page-table acceleration: Linux only; full fallbacks tested');
    if (library) {
      const fixture = fs.openSync(path.join(dir, 'shared-alias-fixture'), 'wx+');
      try {
        a.equal(require(library).aliasCounterexample(fixture), 5,
          'actual bytes change through another mapping while the primary PTE stays clean');
      } finally { fs.closeSync(fixture); }
    }
    const rows = [];
    for (const isShared of [false, true]) {
      const all = await capture(isShared, 'all', library);
      const optimized = await capture(isShared, library ? 'incremental' : 'missing-library', library || '/absent');
      a.deepEqual(optimized.observations, all.observations, 'unchanged full-state crossing oracle');
      a.equal(optimized.warpSHA256, all.warpSHA256, 'exact log bytes, including FULL/GHASH and raw FP globals');
      if (isShared) {
        a.equal(optimized.report.pageObserver.status, 'full-fallback');
        a.match(optimized.report.pageObserver.reason, /shared memory/);
      } else if (library) {
        a.equal(optimized.report.pageObserver.status, 'incremental');
        a(optimized.report.pageObserver.queries > 0);
        a(optimized.report.pageObserver.everDirtyChunks < pages / 2, 'actual omitted clean pages, not a relabeled full scan');
      }
      // This negative still succeeds at MARK/END but must differ in crossings.
      const old = await capture(isShared, 'marks-negative', library);
      a.deepEqual(old.observations.endpoints, all.observations.endpoints);
      a.notDeepEqual(old.observations.crossings, all.observations.crossings);
      rows.push({ shared: isShared, memoryBytes: pages * 65536, observer: optimized.report.pageObserver,
        scannerRows: optimized.report.scannerRows, crossings: optimized.observations.crossings, oldRED: old.observations.crossings,
        exactBytes: all.warpSHA256 });
    }
    if (library) {
      // Another tracker invalidates the first BEFORE resetting process state.
      // Its next crossing must full-scan, including earlier pending writes.
      const m = new WebAssembly.Memory({ initial: 16, maximum: 17 }), b = Buffer.from(m.buffer);
      const first = P.create(m, b, library); b[65536] = 141;
      const copy = path.join(dir, 'second-native-library.node'); fs.copyFileSync(library, copy);
      const foreignLibrary = P.create(m, b, copy);
      a.equal(foreignLibrary.candidates(), null); a.equal(foreignLibrary.report.status, 'full-fallback');
      a(first.candidates().includes(1), 'another physical native library cannot reset the active tracker');
      foreignLibrary.close();
      const second = P.create(m, b, library); a.equal(first.candidates(), null);
      a.match(first.report.reason, /epoch invalidated/); first.close();
      b[2 * 65536] = 143; a(second.candidates().includes(2));
      a(second.candidates().includes(2), 'dirty union is not consumed by reads');
      m.grow(1); a.equal(second.candidates(), null); a.match(second.report.reason, /binding changed/); second.close();
    }
    const result = { pass: true, node: process.version,
      nativeSHA256: library ? sha(fs.readFileSync(library)) : null,
      nativeSourceSHA256: sha(fs.readFileSync(require.resolve('../tools/wasm-replay/page-observer.cc'))),
      sharedAliasCounterexample: library ? { changedBytes: true, primaryPteDirty: false, otherPteDirty: true } : null,
      rows, scope: 'Exact unshared CPU-write observer; shared production memory deliberately full-fallback, no original feasibility or CPU claim' };
    if (keep) fs.writeFileSync(path.join(dir, 'acceptance.json'), JSON.stringify(result, null, 2) + '\n');
    console.log(JSON.stringify(result));
  } finally { if (!keep) fs.rmSync(dir, { recursive: true, force: true }); }
})().catch(error => { console.error(error); process.exitCode = 1; });
