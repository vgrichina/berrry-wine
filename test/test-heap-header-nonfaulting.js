#!/usr/bin/env node
'use strict';

// Authored native fixture. Two actual instances, one shared memory, no game.
// Run with weighted admission (one slot by default; --large-memory takes TWO
// slots and exercises the shipped 2 GiB maximum).
// Optional --emit=NEW_DIRECTORY retains the exact synthetic module and pins.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { Worker, isMainThread, parentPort, workerData } = require('node:worker_threads');
const sha = bytes => {
  const hash = crypto.createHash('sha256');
  // Hash.update's native binding rejects a single >=2GiB input. Cover every
  // byte of the largest supported memory with bounded, noncopying views.
  for (let at = 0; at < bytes.byteLength; at += 16 * 1024 * 1024)
    hash.update(bytes.subarray(at, Math.min(bytes.byteLength, at + 16 * 1024 * 1024)));
  return hash.digest('hex');
};
const globals = e => Object.fromEntries(Object.entries(e)
  .filter(([name]) => name.startsWith('__wrg')).map(([name, global]) => [name, global.value]));
function host(module, memory) {
  const h = { memory };
  for (const i of WebAssembly.Module.imports(module)) {
    assert.equal(i.module, 'host');
    if (i.kind === 'function') h[i.name] = () => { throw Error('forbidden host import ' + i.name); };
    else assert.equal(i.kind, 'memory');
  }
  return h;
}
const extra = `
  (export "hnf_span" (func $heap_header_span_quiescent))
  (export "hnf_read" (func $heap_header_read_quiescent))
  (func (export "hnf_publish") (param $g i32) (param $n i32) (param $b i32) (param $p i32) (result i32)
    (call $guest_page_publish_range (local.get $g) (local.get $n) (local.get $b) (local.get $p)))
  (export "hnf_clear" (func $guest_page_clear_range))
  (export "hnf_commit" (func $virtual_map_commit))
  (export "hnf_decommit" (func $virtual_map_decommit_zero))
  (func (export "hnf_image") (param $base i32) (global.set $image_base (local.get $base)))
  (func (export "hnf_put") (param $wa i32) (param $v i32)
    (i32.atomic.store (local.get $wa) (local.get $v)))
`;
function transform(file, source) {
  return source + (file === '13-exports.wat' ? extra : '');
}

if (!isMainThread) {
  const e = new WebAssembly.Instance(workerData.module, { host: host(workerData.module, workerData.memory) }).exports;
  parentPort.on('message', m => {
    if (m.op === 'quit') { parentPort.postMessage({ id: m.id, value: 'quit' }); parentPort.close(); return; }
    try { parentPort.postMessage({ id: m.id, value: m.op === 'globals' ? globals(e) : e[m.op](...m.args) }); }
    catch (error) { parentPort.postMessage({ id: m.id, error: String(error.stack) }); }
  });
  parentPort.postMessage({ ready: true });
} else if (require.main === module) main().catch(error => { console.error(error.stack); process.exitCode = 1; });

async function main() {
  assert.match(process.versions.node, /^24\./, 'use Node24');
  const { compileSrcWasm } = require('./compile-src');
  const { watxSourceClosure } = require('../tools/watx-closure');
  // Read-only binary export adapter; no replay/recording path is executed.
  const { gexport } = require('../tools/wasm-replay/gexport');
  const regions = require('../lib/region-map.generated');
  const source = fs.readFileSync(path.join(__dirname, '../src/03-registers.wat'), 'utf8');
  const pure = source.slice(source.indexOf('  (func $heap_header_span_quiescent'),
    source.indexOf('  ;; Resolve a complete sparse span'));
  // Pin the entire reachable call graph, not merely a missing direct import.
  assert.deepEqual([...pure.matchAll(/\(call\s+(\$\S+)/g)].map(m => m[1]), ['$heap_header_span_quiescent']);
  assert.doesNotMatch(pure, /\((?:global\.set|[if]\d+\.(?:store|atomic\.(?:store|rmw))|memory\.(?:grow|copy|fill)|call_indirect|return_call)/);
  assert.match(fs.readFileSync(path.join(__dirname, '../src/01-header.wat'), 'utf8'),
    /\(import "host" "memory" \(memory 8192 32768 shared\)\)/,
    'production is memory32; memory64 is not supported by this primitive');
  const inputs = watxSourceClosure().inputs;
  const raw = compileSrcWasm(transform), exported = gexport(raw), bytes = exported.bytes;
  assert.deepEqual(watxSourceClosure().inputs, inputs, 'source did not change during compile');
  const mod = new WebAssembly.Module(bytes);
  const pages = process.argv.includes('--large-memory') ? 32768 : 8192;
  const memory = new WebAssembly.Memory({ initial: pages, maximum: pages, shared: true });
  const e = new WebAssembly.Instance(mod, { host: host(mod, memory) }).exports;
  const worker = new Worker(__filename, { workerData: { module: mod, memory } });
  let serial = 0, readyResolve, exited = false;
  const pending = new Map(), ready = new Promise(resolve => { readyResolve = resolve; });
  const exit = new Promise((resolve, reject) => {
    worker.on('error', reject);
    worker.on('exit', code => { exited = true; code === 0 ? resolve(code) : reject(Error('peer exit ' + code)); });
  });
  // Observe immediately, even if a fixture assertion fails before final join.
  exit.catch(() => {});
  worker.on('message', m => {
    if (m.ready) { readyResolve(); return; }
    const p = pending.get(m.id); assert(p); pending.delete(m.id);
    m.error ? p.reject(Error(m.error)) : p.resolve(m.value);
  });
  const peer = (op, ...args) => new Promise((resolve, reject) => {
    const id = ++serial; pending.set(id, { resolve, reject }); worker.postMessage({ id, op, args });
  });
  const report = { moduleSha256: sha(bytes), memoryBytes: memory.buffer.byteLength,
    tests: [], globalsPerInstance: null, cpu: null, fps: null, originalRuns: 0 };
  report.mutableGlobalsExported = exported.added;
  const emit = process.argv.find(a => a.startsWith('--emit='))?.slice(7);
  if (emit) {
    assert(fs.statSync(emit).isDirectory());
    fs.writeFileSync(path.join(emit, 'tested-module.wasm'), bytes, { flag: 'wx' });
    fs.writeFileSync(path.join(emit, 'compiler-inputs.json'), JSON.stringify(inputs, null, 2) + '\n', { flag: 'wx' });
  }
  try {
    await ready;
    e.hnf_image(0x400000); await peer('hnf_image', 0x400000);
    const R = regions.REGIONS, base = 0x30000000, back = regions.BASE.VIRTUAL_BACKING_BASE;
    const dv = new DataView(memory.buffer), put = (p, v) => dv.setUint32(p, v, true);
    const full = () => sha(new Uint8Array(memory.buffer));
    const state = async () => ({ memory: full(), globals: [globals(e), await peer('globals')] });
    const liveAt = regions.BASE.GUEST_HEAP_BASE + 0x8000;
    const live = new Uint8Array(memory.buffer, liveAt, 4096);
    for (let i = 0; i < live.length; i++) live[i] = (i * 37 + 19) & 255;
    const liveHash = sha(live);
    async function unchanged(name, check) {
      // Peer is idle after its acknowledged message. JS invokes only these
      // synchronous pure Wasm functions until the next acknowledgement.
      const before = await state(); await check(); const after = await state();
      assert.deepEqual(after, before, name + ': full memory AND all globals of BOTH instances');
      assert.equal(sha(live), liveHash, name + ': independent live payload');
      report.globalsPerInstance = Object.keys(before.globals[0]).length;
      assert.equal(report.globalsPerInstance, exported.added);
      report.tests.push(name); console.log('PASS ' + name);
    }
    const span = (g, n = 8, q = 1) => e.hnf_span(g, n, q) >>> 0;
    const read = (g, b = base, end = base + 0x3000, wa = span(g), q = 1) =>
      e.hnf_read(g, b, end, wa, q);
    // Real production commit/decommit/republication paths in the peer.
    assert.equal(await peer('hnf_commit', base, 0x3000), base);
    const wa = span(base); assert(wa); put(wa, 32); put(wa + 4, 0x12345678);
    await unchanged('ordinary/global headers and refusal without a quiescent interval', async () => {
      assert.equal(read(base), 0x1234567800000020n);
      assert.equal(await peer('hnf_read', base, base, base + 0x3000, wa, 1), read(base));
      for (const q of [0, 2, -1]) { assert.equal(span(base, 8, q), 0); assert.equal(read(base, base, base + 0x3000, wa, q), 0n); }
    });
    for (const raw of [0, 8, 34, 36, 0xfffffff8]) {
      put(wa, raw);
      await unchanged('malformed raw ' + raw, () => { assert.equal(read(base), 0n); });
    }
    put(wa, 33);
    await unchanged('Global mark preserved as data, not free-list acceptance', () => { assert.equal(read(base), 0x1234567800000021n); });
    put(wa, 32);
    await unchanged('range alignment overflow and stale arbitrary backing refusal', () => {
      for (const g of [0, 0xf0, 0x100, base + 1, base + 4, 0xfffffff8, 0xfffffffc]) assert.equal(read(g), 0n);
      for (const n of [0, 1, 3, 5, 12, 17, -1]) assert.equal(span(base, n), 0);
      for (const [b, end] of [[base + 8, base + 0x1000], [base, base], [base, base + 8], [base, base + 17], [base, 0xfffffff8], [0xfffffff8, 8]])
        assert.equal(read(base, b, end), 0n);
      assert.equal(read(base, base, base + 0x3000, wa + 4), 0n);
      assert.equal(span(0xfffffffc, 8), 0);
    });
    // A forged aligned interior is readable. This deliberately does NOT pass
    // an exact membership assertion: the independently authored chain steps
    // from base directly to base+32 and never reaches base+16.
    put(wa + 16, 16); put(wa + 20, 0);
    await unchanged('interior data is not a membership proof', () => {
      assert.equal(read(base + 16), 16n);
      assert.notEqual(base + 32, base + 16);
      assert.equal(read(base + 8), 0n); // zero-filled malformed interior
    });
    await unchanged('cross-page spans inspect both pages; true aligned headers cannot straddle', () => {
      assert.equal(span(base + 0xffc, 8), wa + 0xffc);
      assert.equal(span(base + 0xff8, 16), wa + 0xff8);
      assert.equal(read(base + 0xffc), 0n); // heap headers are 8-aligned
    });
    assert.equal(await peer('hnf_decommit', base + 0x1000, 0x1000), 1);
    await unchanged('peer decommit refuses a stale span and cross-page hole', () => {
      assert.equal(span(base + 0x1000), 0);
      assert.equal(span(base + 0xffc, 8), 0);
      assert.equal(read(base + 0x1000, base, base + 0x3000, wa + 0x1000), 0n);
    });
    assert.equal(await peer('hnf_commit', base + 0x1000, 0x1000), base + 0x1000);
    await unchanged('peer record republication restores zeroed committed backing', () => {
      assert.equal(span(base + 0x1000), wa + 0x1000);
      assert.equal(read(base + 0x1000), 0n);
      assert.equal(read(base), 0x1234567800000020n);
    });
    // Exercise exact PTE publisher too, with intentionally noncontiguous pages.
    const other = back + 0x10000;
    put(wa + 0x1000, 64); put(wa + 0x1004, 0xdeadbeef);
    assert.equal(await peer('hnf_publish', base + 0x1000, 0x1000, other, 4), 1);
    put(other, 24); put(other + 4, 0);
    await unchanged('peer mapping replacement rejects old translated address', () => {
      assert.equal(read(base + 0x1000, base, base + 0x3000, wa + 0x1000), 0n);
      assert.equal(read(base + 0x1000), 24n);
      assert.equal(span(base + 0xffc, 8), 0);
    });
    // Equal republication is not a generation: make that limitation executable.
    await peer('hnf_clear', base + 0x1000, 0x1000);
    await peer('hnf_publish', base + 0x1000, 0x1000, other, 4);
    await unchanged('ABA has no membership or cross-interval validity claim', () => { assert.equal(read(base + 0x1000), 24n); });
    for (const protection of [1, 0x10, 0x104, 0x404, 0x80, 0]) {
      await peer('hnf_publish', base + 0x1000, 0x1000, other, protection);
      await unchanged('nonreadable/guard/invalid protection ' + protection, () => { assert.equal(span(base + 0x1000), 0); });
    }
    await peer('hnf_publish', base + 0x1000, 0x1000, 0xfffff000, 4);
    await unchanged('corrupt PTE backing cannot trap or alias private tables', () => { assert.equal(span(base + 0x1000), 0); });
    await peer('hnf_publish', base + 0x1000, 0x1000, regions.BASE.GUEST_PAGE_TABLE, 4);
    await unchanged('private table backing refused', () => { assert.equal(span(base + 0x1000), 0); });
    await peer('hnf_publish', base + 0x1000, 0x1000, 0x7ffff000, 4);
    if (pages === 32768) {
      put(0x7ffffff0, 16); put(0x7ffffff4, 0xfedcba98);
      await unchanged('memory32 unsigned upper backing and i64 byte bound', () => {
        assert.equal(span(base + 0x1ff0, 16), 0x7ffffff0);
        assert.equal(read(base + 0x1ff0), BigInt.asIntN(64, 0xfedcba9800000010n));
      });
    } else await unchanged('absent extension and out-of-memory PTE backing refused', () => {
      assert.equal(span(base + 0x1ff0, 16), 0);
      assert.equal(read(base + 0x1ff0, base, base + 0x3000, 0x7ffffff0), 0n);
    });
    const guest = w => w - regions.GUEST_BASE + 0x400000;
    const low = guest(regions.BASE.GUEST_HEAP_BASE);
    put(regions.BASE.GUEST_HEAP_BASE, 16); put(regions.BASE.GUEST_HEAP_BASE + 4, 0);
    await unchanged('resident direct heap, private band and direct boundary', () => {
      assert.equal(read(low, low, low + 0x1000), 16n);
      assert.equal(span(guest(R.GUEST_BASE.end)), 0);
      assert.equal(span(guest(R.GUEST_BASE.end - 4), 8), 0);
      assert.equal(span(guest(R.GUEST_HEAP_BASE.end - 4), 8), 0);
      assert.equal(span(guest(regions.GUEST_BASE - 4)), 0);
    });
    for (const g of [0x50000000, 0x80000000]) await peer('hnf_publish', g, 0x1000, other, 4);
    await unchanged('DIB and host shared heap excluded despite present PTE', () => {
      assert.equal(span(0x50000000), 0); assert.equal(span(0x80000000), 0);
    });
    await peer('quit'); await exit; assert(exited); assert.equal(pending.size, 0);
    report.peerNormalQuit = true; report.allPreservationChecksPassed = true;
    if (emit) fs.writeFileSync(path.join(emit, 'fixture-report.json'), JSON.stringify(report, null, 2) + '\n', { flag: 'wx' });
    console.log(JSON.stringify(report));
  } finally {
    if (!exited) { await peer('quit'); await exit; }
    console.log(JSON.stringify({ peerNormalQuitAndJoined: exited, pendingRequests: pending.size }));
  }
}

module.exports = { transform };
