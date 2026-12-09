#!/usr/bin/env node
'use strict';

// Actual production guest_alloc/guest_free, two instances, ONE fixed shared
// 512 MiB memory, native peer. No game/media/run-folder dependency. Imports
// throw: an admitted allocator cannot escape through a callback or paging.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { Worker, isMainThread, parentPort, workerData } = require('node:worker_threads');
const sha = b => crypto.createHash('sha256').update(b).digest('hex');
const fields = ['image_base', 'heap_ptr', 'heap_end', 'heap_arena_record', 'free_list',
  'heap_large_free', 'heap_stat_allocs', 'heap_stat_frees', 'heap_stat_steps', 'heap_arena_hint',
  ...Array.from({ length: 31 }, (_, i) => 'heap_bin' + i)];
const type = f => f === 'heap_stat_steps' || f.startsWith('heap_bin') ? 'i64' : 'i32';
const ops = ['bind', 'writer_enter', 'writer_leave', 'reader_enter', 'reader_leave', 'exclusive', 'detach', 'abandon'];
const extra = ops.map(n => `(export "dw_${n}" (func $hx_${n}))`).join('\n') +
  fields.map(f => `(func (export "dw_get_${f}") (result ${type(f)}) (global.get $${f}))
    (func (export "dw_set_${f}") (param $v ${type(f)}) (global.set $${f} (local.get $v)))`).join('\n') + `
  (export "dw_bin_set" (func $heap_bin_set))
  (export "dw_bin_get" (func $heap_bin_get))
  (export "dw_global_free" (func $heap_global_free))
  (export "dw_span" (func $hp_direct_span))
  (export "dw_member" (func $hp_member))
  (func (export "dw_depth") (result i32) (global.get $hx_depth))
  (func (export "dw_trap")
    (if (i32.eqz (call $hx_writer_enter)) (then (unreachable))) (unreachable))
`;
function transform(file, source) { return source + (file === '13-exports.wat' ? extra : ''); }
function host(module, memory) {
  const h = { memory };
  for (const i of WebAssembly.Module.imports(module)) {
    assert.equal(i.module, 'host');
    if (i.kind === 'function') h[i.name] = () => { throw Error('forbidden import ' + i.name); };
    else assert.equal(i.kind, 'memory');
  }
  return h;
}
const globals = e => Object.fromEntries(Object.entries(e).filter(([n]) => n.startsWith('__wrg')).map(([n, g]) => [n, g.value]));
function write(file, value) {
  const fd = fs.openSync(file, 'wx');
  try { fs.writeFileSync(fd, JSON.stringify(value, (_, v) => typeof v === 'bigint' ? String(v) + 'n' : v, 2) + '\n'); fs.fsyncSync(fd); }
  finally { fs.closeSync(fd); }
}
if (!isMainThread) {
  let e = new WebAssembly.Instance(workerData.module, { host: host(workerData.module, workerData.memory) }).exports;
  parentPort.on('message', m => {
    if (m.op === 'quit') { parentPort.postMessage({ id: m.id, value: 'quit' }); parentPort.close(); return; }
    try {
      let value;
      if (m.op === 'globals') value = globals(e);
      else if (m.op === 'restoreGlobals') {
        // Private detached globals only; never reset shared protocol storage.
        for (const [name, saved] of Object.entries(m.args[0])) e[name].value = saved;
        value = true;
      } else if (m.op === 'freshRetired') {
        e = new WebAssembly.Instance(workerData.module, { host: host(workerData.module, workerData.memory) }).exports;
        value = true;
      } else value = e[m.op](...m.args);
      parentPort.postMessage({ id: m.id, value });
    } catch (error) { parentPort.postMessage({ id: m.id, error: String(error.stack) }); }
  });
  parentPort.postMessage({ ready: true });
} else if (require.main === module) main().catch(error => { console.error(error.stack); process.exitCode = 1; });

async function main() {
  assert.match(process.versions.node, /^24\./);
  const { compileSrcWasm } = require('./compile-src');
  const { watxSourceClosure } = require('../tools/watx-closure');
  const { gexport } = require('../tools/wasm-replay/gexport');
  const r = require('../lib/region-map.generated');
  const root = path.join(__dirname, '..');
  // Seal the pure reachable boundary, independently of native throwing imports.
  const source = fs.readFileSync(root + '/src/10-helpers.wat', 'utf8');
  const slice = source.split('  (func $hp_direct_span ')[1].split('  ;; Free-list allocator.')[0];
  assert(slice);
  const called = new Set([...slice.matchAll(/\(call\s+(\$[^\s()]+)/g)].map(m => m[1]));
  assert.deepEqual([...called].sort(), ['$hp_direct_apply', '$hp_direct_claim_apply', '$hp_direct_span', '$hp_member', '$heap_bin_get', '$heap_bin_set', '$heap_bin_index', '$heap_fl_forget', '$hp_bin_push', '$hp_bins_flush_apply', '$hx_publication_enter', '$hx_publication_leave'].sort());
  assert.doesNotMatch(slice, /\((?:call_indirect|return_call|[if]\d+\.atomic\.wait|memory\.grow)\b/);
  // Reading the direct-window hole bounds ($g2w_direct_end/$g2w_hole_end,
  // 279719018) is a plain global read; any translation ($g2w*, g2w-fast) is not.
  const translation = /\$g2w(?!_direct_end\b|_hole_end\b)|\(g2w-fast\b/;
  assert.doesNotMatch(slice, /\$heap_header_(?:read|span)_quiescent|\$host_|\$lock_acquire/);
  assert.doesNotMatch(slice, translation);
  assert.match(slice, /i32\.const 262144/);
  const readerBoundary = source.split('  (func $hp_inspect ')[1].split('  ;; Participating direct-arena allocator slice.')[0];
  assert(readerBoundary);
  assert.deepEqual([...new Set([...readerBoundary.matchAll(/\(call\s+(\$[^\s()]+)/g)].map(m => m[1]))].sort(),
    ['$hp_direct_apply', '$hx_reader_enter', '$hx_reader_leave'].sort());
  assert.doesNotMatch(readerBoundary, /\((?:call_indirect|return_call|[if]\d+\.atomic\.wait|memory\.grow)\b/);
  assert.doesNotMatch(readerBoundary, /\$host_|\$lock_acquire|global\.set|i32\.store/);
  assert.doesNotMatch(readerBoundary, translation);
  const productionExports = fs.readFileSync(root + '/src/13-exports.wat', 'utf8');
  assert.match(productionExports, /\(func \(export "get_free_list"\)[\s\S]*?\(call \$hp_inspect/);
  assert.match(source, /\(func \(export "heap_bins_flush"\) \(result i32\)/);

  const emit = process.argv.find(a => a.startsWith('--emit='))?.slice(7);
  const inputs = watxSourceClosure().inputs;
  const exported = gexport(compileSrcWasm(transform)), bytes = exported.bytes;
  assert.deepEqual(watxSourceClosure().inputs, inputs);
  if (emit) {
    fs.writeFileSync(path.join(emit, 'tested-module.wasm'), bytes, { flag: 'wx' });
    write(path.join(emit, 'compiler-inputs.json'), inputs);
  }
  const module = new WebAssembly.Module(bytes);
  const memory = new WebAssembly.Memory({ initial: 8192, maximum: 8192, shared: true });
  const e = new WebAssembly.Instance(module, { host: host(module, memory) }).exports;
  const worker = new Worker(__filename, { workerData: { module, memory } });
  let serial = 0, readyResolve, exited = false;
  const pending = new Map(), ready = new Promise(resolve => { readyResolve = resolve; });
  const exit = new Promise((resolve, reject) => {
    worker.on('error', reject);
    worker.on('exit', code => { exited = true; code === 0 ? resolve() : reject(Error('peer exit ' + code)); });
  });
  exit.catch(() => {});
  worker.on('message', m => {
    if (m.ready) return readyResolve();
    const p = pending.get(m.id); assert(p); pending.delete(m.id);
    m.error ? p.reject(Error(m.error)) : p.resolve(m.value);
  });
  const peer = (op, ...args) => new Promise((resolve, reject) => {
    const id = ++serial; pending.set(id, { resolve, reject }); worker.postMessage({ id, op, args });
  });
  const view = new Uint8Array(memory.buffer), dv = new DataView(memory.buffer);
  const table = r.BASE.HEAP_ARENAS, rec = table + 16;
  const image = 0x400000, base = r.BASE.GUEST_HEAP_BASE - r.GUEST_BASE + image;
  const wa = g => g - image + r.GUEST_BASE;
  const control = r.BASE.VIRTUAL_BACKING_BASE + 0x1000000;
  const report = { moduleSha256: sha(bytes), memoryBytes: memory.buffer.byteLength,
    instances: 2, nativeWorkers: 1, globalsPerInstance: exported.added, checks: [],
    cpu: null, fps: null, originalRuns: 0, compactorAdmissionEnabled: false };
  const snapshot = async () => ({ memory: sha(view), globals: [globals(e), await peer('globals')] });
  const check = async (name, fn) => {
    await fn(); report.checks.push({ name, pass: true }); console.log('PASS ' + name);
  };
  const u32 = (a, v) => dv.setUint32(a, v >>> 0, true);
  function record(blocks, live, reserve = 0x10000) {
    view.fill(0, table, table + 16400); u32(table, 1);
    const total = blocks.reduce((a, n) => a + (n & ~7), 0);
    [base, base + reserve, base + total, live].forEach((v, i) => u32(rec + i * 4, v));
    view.fill(0, wa(base), wa(base) + reserve);
    let at = base;
    for (const n of blocks) { u32(wa(at), n); at += n & ~7; }
    return at;
  }
  async function setup(blocks, live, free = 0, reserve) {
    const end = record(blocks, live, reserve);
    for (const [f, v] of Object.entries({ image_base: image, heap_ptr: end, heap_end: base + (reserve || 0x10000),
      heap_arena_record: rec, free_list: free, heap_large_free: 0, heap_stat_allocs: 0, heap_stat_frees: 0,
      heap_stat_steps: 0n, heap_arena_hint: 0 })) {
      e['dw_set_' + f](v); await peer('dw_set_' + f, v);
    }
    for (let i = 0; i < 31; i++) { e.dw_bin_set(i, 0n); await peer('dw_bin_set', i, 0n); }
  }
  async function unchanged(name, op, args = [], expected = 0) {
    const before = await snapshot(), value = await peer(op, ...args), after = await snapshot();
    assert.deepEqual(after, before, name + ': all memory and every global in BOTH instances');
    assert.equal(value, expected, name);
    report.checks.push({ name, pass: true, memoryUnchanged: true, bothInstancesAllGlobalsUnchanged: true });
  }
  // Expected complete-memory digest without copying another 512 MiB image.
  function patchedDigest(patches) {
    const hash = crypto.createHash('sha256'); let pos = 0;
    for (const [at, b] of patches.sort((a, b) => a[0] - b[0])) {
      assert(at >= pos); hash.update(view.subarray(pos, at)); hash.update(b); pos = at + b.length;
    }
    hash.update(view.subarray(pos)); return hash.digest('hex');
  }
  const word = (at, v) => { const b = Buffer.alloc(4); b.writeUInt32LE(v >>> 0); return [at, b]; };
  const names = {};
  async function mutation(name, op, args, expected, patches, changed) {
    const before = await snapshot(), expectedMemory = patchedDigest(patches);
    const expectedGlobals = before.globals.map(g => ({ ...g }));
    for (const [f, v] of Object.entries(changed)) expectedGlobals[1][names[f]] = v;
    assert.equal(await peer(op, ...args), expected);
    const after = await snapshot();
    assert.equal(after.memory, expectedMemory, name + ': exact full memory delta');
    assert.deepEqual(after.globals, expectedGlobals, name + ': exact full globals delta');
    report.checks.push({ name, pass: true, exactMemoryDelta: true, exactBothGlobalDelta: true });
  }
  try {
    await ready;
    // Discover the actual compiler-added index of each private field rather
    // than assuming source-order global indexes.
    for (const f of fields) {
      const before = await peer('globals');
      const old = await peer('dw_get_' + f);
      await peer('dw_set_' + f, type(f) === 'i64' ? 123n : 123);
      const after = await peer('globals');
      const changed = Object.keys(after).filter(k => before[k] !== after[k]);
      assert.equal(changed.length, 1); names[f] = changed[0];
      await peer('dw_set_' + f, old); assert.deepEqual(await peer('globals'), before);
    }
    await check('never-bound production allocator/free retains ordinary bins', async () => {
      await setup([], 0);
      const p = await peer('guest_alloc', 20); assert.equal(p, base + 4);
      assert.equal(await peer('guest_free', p), 1);
      assert.notEqual(await peer('dw_bin_get', 1), 0n);
      assert.equal(await peer('guest_alloc', 20), p);
      assert.equal(await peer('guest_free', p), 1);
      assert.equal(await peer('heap_free_census', 32), 1, 'never-bound census still flushes');
      assert.equal(await peer('dw_bin_get', 1), 0n);
      assert.equal(await peer('get_free_list'), p - 4);
      assert.equal(await peer('heap_bins_flush'), 1);
    });
    await setup([], 0);
    assert.equal(e.dw_bind(control), 1); assert.equal(await peer('dw_bind', control), 1);
    await check('contested public operations refuse before every allocator write', async () => {
      assert.equal(e.dw_reader_enter(), 1);
      await unchanged('contested guest_alloc', 'guest_alloc', [20]);
      await unchanged('contested guest_free', 'guest_free', [base + 4]);
      await unchanged('no same-instance observer upgrade', 'guest_alloc', [20]);
      assert.equal(e.dw_reader_leave(), 1);
      assert.equal(await peer('dw_reader_enter'), 1);
      await unchanged('same-instance reader alloc upgrade', 'guest_alloc', [20]);
      await unchanged('same-instance reader free upgrade', 'guest_free', [base + 4]);
      assert.equal(await peer('dw_reader_leave'), 1);
    });
    await check('real bump allocation and arena high-water/charge exact deltas', async () => {
      await setup([], 0);
      await mutation('direct bump', 'guest_alloc', [20], base + 4,
        [word(wa(base), 24), word(rec + 8, base + 24), word(rec + 12, 24)],
        { heap_ptr: base + 24, heap_stat_allocs: 1, heap_stat_steps: 0n });
    });
    await check('nested production allocation/free balance only their own depth', async () => {
      await setup([], 0);
      assert.equal(await peer('dw_writer_enter'), 1);
      const p = await peer('guest_alloc', 20); assert.equal(p, base + 4);
      assert.equal(await peer('dw_depth'), 1); assert.equal(dv.getBigInt64(control, true), 1n);
      assert.equal(e.dw_reader_enter(), 0);
      assert.equal(await peer('guest_free', p), 1); assert.equal(await peer('dw_depth'), 1);
      assert.equal(dv.getBigInt64(control, true), 1n);
      assert.equal(await peer('dw_writer_leave'), 1); assert.equal(dv.getBigInt64(control, true), 0n);
    });
    await check('a participating peer writer may free a transferred owned block', async () => {
      await setup([], 0);
      assert.equal(e.dw_writer_enter(), 1);
      const p = await peer('guest_alloc', 20); assert.equal(p, base + 4);
      assert.equal(dv.getBigInt64(control, true), 1n);
      assert.equal(e.guest_free(p), 1);
      assert.equal(dv.getBigInt64(control, true), 1n);
      assert.equal(e.dw_reader_enter(), 0);
      assert.equal(e.dw_writer_leave(), 1);
      assert.equal(e.guest_alloc(20), p);
      assert.equal(dv.getBigInt64(control, true), 0n);
    });
    await check('direct span validates the whole window and refuses paging/private aliases', async () => {
      await setup([32], 32);
      for (const [label, g, n] of [
        ['zero span', base, 0], ['low guest null', 0x100, 8],
        ['wrapped span', 0xfffffff8, 16], ['sparse span', 0x30000000, 8],
        ['private band', r.REGIONS.GUEST_BASE.end - r.GUEST_BASE + image, 8],
        ['direct window crossing', r.REGIONS.GUEST_HEAP_BASE.end - r.GUEST_BASE + image - 8, 16],
      ]) await unchanged(label, 'dw_span', [g, n]);
      const before = await snapshot(); assert.equal(await peer('dw_span', base, 32), wa(base));
      assert.deepEqual(await snapshot(), before);
    });
    await check('small free insertion changes precisely its link, count and bin root/tail', async () => {
      await setup([48, 32], 80);
      await mutation('production checked free', 'guest_free', [base + 52], 1,
        [word(wa(base + 48) + 4, 0), word(rec + 12, 48)], { heap_bin2: (BigInt(base + 48) << 32n) | BigInt(base + 48), heap_stat_frees: 1 });
      await unchanged('duplicate checked free', 'guest_free', [base + 52]);
    });
    await check('first-fit split preserves remainder and zeros full recycled payload', async () => {
      await setup([80], 0, base); view.fill(0x5a, wa(base) + 8, wa(base) + 80);
      await mutation('end split', 'guest_alloc', [20], base + 60,
        [word(wa(base), 56), word(wa(base + 56), 24), [wa(base + 60), Buffer.alloc(20)], word(rec + 12, 24)],
        { heap_stat_allocs: 1, heap_stat_steps: 3n });
    });
    await check('whole block handles short remainder and removes non-head link', async () => {
      await setup([16, 32], 0, base); u32(wa(base) + 4, base + 16);
      view.fill(0x73, wa(base + 16) + 4, wa(base + 48));
      // Its link is part of the free block and must remain a valid NULL.
      u32(wa(base + 16) + 4, 0);
      await mutation('non-head whole', 'guest_alloc', [20], base + 20,
        [word(wa(base) + 4, 0), [wa(base + 20), Buffer.alloc(28)], word(rec + 12, 32)],
        { heap_stat_allocs: 1, heap_stat_steps: 7n });
    });
    await check('late malformed list refuses a fit without partial split', async () => {
      await setup([80, 16], 0, base); u32(wa(base) + 4, base + 80); u32(wa(base + 80), 6);
      await unchanged('late malformed header', 'guest_alloc', [20]);
      await unchanged('late malformed free preflight', 'guest_free', [base + 4]);
    });
    await check('exact membership rejects plausible interior payload and predecessor corruption', async () => {
      await setup([80], 80); u32(wa(base + 16), 16);
      await unchanged('plausible interior free', 'guest_free', [base + 20]);
      await setup([16, 32], 48); u32(wa(base), 8);
      await unchanged('malformed predecessor', 'guest_free', [base + 20]);
    });
    await check('cycles consume one aggregate 262144 visit budget then refuse unchanged', async () => {
      await setup([32, 32], 0, base); u32(wa(base) + 4, base + 32); u32(wa(base + 32) + 4, base);
      await unchanged('cycle allocation', 'guest_alloc', [20]);
      const before = await snapshot();
      assert.equal(await peer('dw_member', base, 262143, 0), 0n);
      assert.deepEqual(await snapshot(), before);
      assert.equal(await peer('dw_member', base, 262141, 0), (262144n << 32n) | BigInt(rec));
    });
    await check('malformed registry/count/charge and overlaps all fail closed', async () => {
      for (const [name, modify] of [
        ['count', () => u32(table, 1025)],
        ['allocated end', () => u32(rec + 8, base + 0x10008)],
        ['reserved end', () => u32(rec + 4, base + 17)],
        ['charge underflow', () => u32(rec + 12, 0)],
        ['recycled charge', () => u32(rec + 12, 0xffffffff)],
        ['overlapping record', () => { u32(table, 2); [base + 8, base + 0x8000, base + 8, 0].forEach((v, i) => u32(rec + 16 + i * 4, v)); }],
      ]) {
        await setup([32], 32); modify(); await unchanged(name, 'guest_free', [base + 4]);
      }
    });
    await check('unsupported refill/sparse/malformed-bin/large/global requests refuse unchanged', async () => {
      await setup([16], 16, 0, 16);
      await unchanged('arena exhausted no refill', 'guest_alloc', [20]);
      await setup([], 0); await unchanged('large request', 'guest_alloc', [0x100000]);
      await unchanged('huge overflow request no host OOM callback', 'guest_alloc', [0xffffffff]);
      await peer('dw_bin_set', 0, 1n); await unchanged('unpaired bin refuses alloc', 'guest_alloc', [20]);
      await unchanged('unpaired bin refuses free', 'guest_free', [base + 4]);
      await setup([32], 32); u32(wa(base), 33);
      await unchanged('generic tagged free', 'guest_free', [base + 4]);
      // GlobalFree is integrated; incomplete charges still refuse before claim.
      u32(rec + 12, 0);
      await unchanged('Global claim rejects incomplete live charge', 'dw_global_free', [base + 4]);
      u32(rec + 12, 32);
      await peer('dw_set_heap_large_free', base);
      await unchanged('large-list adoption refused', 'guest_alloc', [20]);
    });
    const bin = (head, tail = head) => (BigInt(tail) << 32n) | BigInt(head);
    // Production flush/inspection use the SAME complete plan as allocation.
    // These are actual shipping exports, not fixture-supplied admission.
    const inspectOps = [ ['heap_bins_flush', [], 0], ['heap_free_census', [32], -1], ['get_free_list', [], 0] ];
    const refusedInspections = async label => {
      for (const [op, args, expected] of inspectOps) await unchanged(label + ' ' + op, op, args, expected);
    };
    await check('production inspection empty census and empty ordinary root are pure', async () => {
      await setup([], 0);
      await unchanged('empty total census', 'heap_free_census', [32], 0);
      await unchanged('empty bucket census', 'heap_free_census', [4], 0);
      await unchanged('empty ordinary root', 'get_free_list', [], 0);
      await unchanged('empty writer flush', 'heap_bins_flush', [], 1);
    });
    await check('production census includes every bin and ordinary node without flushing', async () => {
      await setup([16, 16, 24, 320, 32], 32, base + 56);
      u32(wa(base) + 4, base + 16);
      await peer('dw_bin_set', 0, bin(base, base + 16));
      await peer('dw_bin_set', 1, bin(base + 32));
      for (const [bucket, count] of [[32, 4], [4, 3], [8, 1], [3, 0], [33, 0], [-1, 0]])
        await unchanged('complete pure census bucket ' + bucket, 'heap_free_census', [bucket], count);
      await unchanged('raw root refuses incomplete binned representation', 'get_free_list', [], 0);
      assert.equal(await peer('dw_reader_enter'), 1);
      const before = await snapshot();
      assert.equal(await peer('heap_free_census', 32), 4);
      assert.deepEqual(await snapshot(), before, 'nested reader balances only own interval');
      assert.equal(await peer('dw_depth'), 1);
      await unchanged('no reader to flush upgrade', 'heap_bins_flush');
      assert.equal(e.dw_writer_enter(), 0);
      assert.equal(await peer('dw_reader_leave'), 1);
    });
    await check('checked public flush validates and splices exact multi-bin order with either ordinary root', async () => {
      for (const populated of [false, true]) {
        await setup([16, 16, 24, 320], 0, populated ? base + 56 : 0);
        u32(wa(base) + 4, base + 16);
        await peer('dw_bin_set', 0, bin(base, base + 16));
        await peer('dw_bin_set', 1, bin(base + 32));
        await mutation('public multi-bin flush root=' + populated, 'heap_bins_flush', [], 1,
          [word(wa(base + 16) + 4, populated ? base + 56 : 0), word(wa(base + 32) + 4, base)],
          { free_list: base + 32, heap_bin0: 0n, heap_bin1: 0n });
        await unchanged('validated postflush root=' + populated, 'get_free_list', [], base + 32);
        await unchanged('validated postflush census=' + populated, 'heap_free_census', [32], populated ? 4 : 3);
        await unchanged('idempotent public flush=' + populated, 'heap_bins_flush', [], 1);
      }
    });
    await check('checked flush nests writer depth while all readers refuse writer ownership', async () => {
      await setup([24, 24], 24); await peer('dw_bin_set', 1, bin(base));
      assert.equal(await peer('dw_writer_enter'), 1);
      await unchanged('own writer census refuses', 'heap_free_census', [32], -1);
      await unchanged('own writer raw root refuses', 'get_free_list');
      await mutation('nested checked flush', 'heap_bins_flush', [], 1,
        [word(wa(base) + 4, 0)], { free_list: base, heap_bin1: 0n });
      assert.equal(await peer('dw_depth'), 1); assert.equal(dv.getBigInt64(control, true), 1n);
      assert.equal(e.dw_reader_enter(), 0);
      assert.equal(await peer('dw_writer_leave'), 1);
      assert.equal(e.dw_writer_enter(), 1);
      await unchanged('peer writer census refuses', 'heap_free_census', [32], -1);
      await unchanged('peer writer raw root refuses', 'get_free_list');
      await unchanged('peer writer checked flush balances its own count', 'heap_bins_flush', [], 1);
      assert.equal(dv.getBigInt64(control, true), 1n);
      assert.equal(e.dw_writer_leave(), 1);
    });
    await check('raw root has only synchronous or already-held exclusive lifetime', async () => {
      await setup([320], 0, base);
      assert.equal(await peer('dw_reader_enter'), 1);
      await unchanged('root under exclusive lease', 'get_free_list', [], base);
      assert.equal(await peer('dw_depth'), 1);
      const before = await snapshot(); assert.equal(e.guest_alloc(300), 0);
      assert.deepEqual(await snapshot(), before);
      assert.equal(await peer('dw_reader_leave'), 1);
      assert.equal(await peer('guest_alloc', 316), base + 4);
      assert.equal(await peer('get_free_list'), 0, 'old raw root now names a live allocation, not a lease');
    });
    await check('competing reader excludes every public operation without partial state', async () => {
      await setup([24, 320], 0, base + 24); await peer('dw_bin_set', 1, bin(base));
      assert.equal(e.dw_reader_enter(), 1);
      await refusedInspections('competing reader');
      assert.equal(e.dw_reader_leave(), 1);
      assert.equal(await peer('dw_reader_enter'), 1);
      await unchanged('same exclusive census', 'heap_free_census', [32], 2);
      assert.equal(await peer('dw_depth'), 1); assert.equal(await peer('dw_exclusive'), 1);
      await unchanged('exclusive flush upgrade refused', 'heap_bins_flush');
      assert.equal(await peer('dw_reader_leave'), 1);
    });
    await check('inspection and flush require complete bins/list exact membership and termination', async () => {
      const cases = [
        ['unpaired-head', async () => peer('dw_bin_set', 1, BigInt(base))],
        ['unpaired-tail', async () => peer('dw_bin_set', 1, BigInt(base) << 32n)],
        ['wrong-tail', async () => peer('dw_bin_set', 1, bin(base, base + 24))],
        ['wrong-class', async () => peer('dw_bin_set', 2, bin(base))],
        ['interior', async () => { u32(wa(base + 8), 24); await peer('dw_bin_set', 1, bin(base + 8)); }],
        ['late-bin-header', async () => { u32(wa(base) + 4, base + 24); u32(wa(base + 24), 6); await peer('dw_bin_set', 1, bin(base, base + 24)); }],
        ['bin-cycle', async () => { u32(wa(base) + 4, base); await peer('dw_bin_set', 1, bin(base)); }],
        ['cross-bin-alias', async () => { await peer('dw_bin_set', 1, bin(base)); await peer('dw_bin_set', 2, bin(base)); }],
        ['cross-chain-alias', async () => { await peer('dw_bin_set', 1, bin(base)); await peer('dw_set_free_list', base); }],
        ['late-ordinary-alias', async () => { await peer('dw_bin_set', 1, bin(base)); await peer('dw_set_free_list', base + 24); u32(wa(base + 24) + 4, base); }],
        ['late-ordinary-malformed', async () => { await peer('dw_bin_set', 1, bin(base)); await peer('dw_set_free_list', base + 24); u32(wa(base + 24) + 4, base + 48); u32(wa(base + 48), 6); }],
        ['ordinary-cycle', async () => { await peer('dw_set_free_list', base + 24); u32(wa(base + 24) + 4, base + 48); u32(wa(base + 48) + 4, base + 24); }],
        ['late-class30', async () => { await peer('dw_bin_set', 1, bin(base)); await peer('dw_bin_set', 30, bin(base + 24)); }],
        ['large-list', async () => peer('dw_set_heap_large_free', base)],
        ['bad-registry', async () => { await peer('dw_bin_set', 1, bin(base)); u32(table, 1025); }],
      ];
      for (const [label, modify] of cases) {
        await setup([24, 24, 24], 0); await modify(); await refusedInspections(label);
      }
    });
    await check('public flush and readers share ONE aggregate262144 budget across bins and ordinary list', async () => {
      const n = 362;
      await setup(Array(n * 2).fill(16), 0, base + n * 16);
      for (let i = 0; i < n * 2; i++) u32(wa(base + i * 16) + 4,
        i === n - 1 || i === n * 2 - 1 ? 0 : base + (i + 1) * 16);
      await peer('dw_bin_set', 0, bin(base, base + (n - 1) * 16));
      await refusedInspections('aggregate budget exhausted');
      const below = 721;
      assert.equal(below * (below + 5) / 2, 261723);
      assert.equal((below + 1) * (below + 6) / 2, 262447);
      await setup(Array(below).fill(16), 0, base);
      for (let i = 0; i < below - 1; i++) u32(wa(base + i * 16) + 4, base + (i + 1) * 16);
      await unchanged('near-budget complete census', 'heap_free_census', [32], below);
      await unchanged('near-budget complete root', 'get_free_list', [], base);
      await unchanged('near-budget validated empty-bin flush', 'heap_bins_flush', [], 1);
      await setup(Array(below + 1).fill(16), 0, base);
      for (let i = 0; i < below; i++) u32(wa(base + i * 16) + 4, base + (i + 1) * 16);
      await refusedInspections('ordinary-only budget exhausted');
    });
    await check('bin exact head pop preserves tail and zeroes complete reused payload', async () => {
      await setup([24, 24], 0); u32(wa(base) + 4, base + 24);
      await peer('dw_bin_set', 1, bin(base, base + 24));
      view.fill(0x71, wa(base) + 8, wa(base) + 24);
      await mutation('bin head pop', 'guest_alloc', [20], base + 4,
        [[wa(base) + 4, Buffer.alloc(20)], word(rec + 12, 24)],
        { heap_bin1: bin(base + 24), heap_stat_allocs: 1, heap_stat_steps: 7n });
    });
    await check('single-node larger bin split inserts remainder into its exact bin', async () => {
      await setup([64], 0); await peer('dw_bin_set', 6, bin(base));
      view.fill(0x62, wa(base) + 8, wa(base) + 64);
      await mutation('bin split and rebin', 'guest_alloc', [20], base + 44,
        [word(wa(base), 40), word(wa(base) + 4, 0), word(wa(base) + 40, 24),
          [wa(base) + 44, Buffer.alloc(20)], word(rec + 12, 24)],
        { heap_bin6: 0n, heap_bin3: bin(base), heap_stat_allocs: 1, heap_stat_steps: 3n });
    });
    await check('short bin remainder consumes whole block and clears both roots', async () => {
      await setup([32], 0); await peer('dw_bin_set', 2, bin(base));
      view.fill(0x27, wa(base) + 8, wa(base) + 32);
      await mutation('bin whole short remainder', 'guest_alloc', [20], base + 4,
        [[wa(base) + 4, Buffer.alloc(28)], word(rec + 12, 32)],
        { heap_bin2: 0n, heap_stat_allocs: 1, heap_stat_steps: 3n });
    });
    await check('small free prepends to nonempty bin without changing its tail', async () => {
      await setup([24, 24], 24); await peer('dw_bin_set', 1, bin(base));
      await mutation('bin insertion nonempty', 'guest_free', [base + 28], 1,
        [word(wa(base + 24) + 4, base), word(rec + 12, 0)],
        { heap_bin1: bin(base + 24, base), heap_stat_frees: 1 });
      await unchanged('binned duplicate free', 'guest_free', [base + 4]);
    });
    await check('successful larger allocation flushes validated bins; larger free preserves bins', async () => {
      await setup([24, 320], 0, base + 24); await peer('dw_bin_set', 1, bin(base));
      view.fill(0x35, wa(base + 24) + 8, wa(base + 344));
      await mutation('ordinary split with resident bin', 'guest_alloc', [300], base + 44,
        [word(wa(base) + 4, base + 24), word(wa(base + 24), 16), word(wa(base + 40), 304), [wa(base + 44), Buffer.alloc(300)], word(rec + 12, 304)],
        { free_list: base, heap_bin1: 0n, heap_stat_allocs: 1, heap_stat_steps: 7n });
      await setup([24, 320], 320); await peer('dw_bin_set', 1, bin(base));
      await mutation('ordinary insertion with resident bin', 'guest_free', [base + 28], 1,
        [word(wa(base + 24) + 4, 0), word(rec + 12, 0)],
        { free_list: base + 24, heap_stat_frees: 1 });
    });
    await check('multi-bin flush plans every tail and keeps exact ascending-class prepend order', async () => {
      await setup([16, 16, 24], 0); u32(wa(base) + 4, base + 16);
      await peer('dw_bin_set', 0, bin(base, base + 16));
      await peer('dw_bin_set', 1, bin(base + 32));
      await mutation('larger bump and multi-bin flush', 'guest_alloc', [300], base + 60,
        [word(wa(base + 16) + 4, 0), word(wa(base + 32) + 4, base),
          word(wa(base + 56), 304), word(rec + 8, base + 360), word(rec + 12, 304)],
        { free_list: base + 32, heap_bin0: 0n, heap_bin1: 0n,
          heap_ptr: base + 360, heap_stat_allocs: 1, heap_stat_steps: 12n });
    });
    await check('larger allocation refuses malformed flush tails and insufficient capacity without flushing', async () => {
      await setup([24], 0, 0, 24); await peer('dw_bin_set', 1, bin(base));
      await unchanged('larger OOM keeps bin', 'guest_alloc', [300]);
      await setup([24, 24], 0); await peer('dw_bin_set', 1, bin(base, base + 24));
      await unchanged('larger flush wrong tail', 'guest_alloc', [300]);
    });
    await check('resident bins preserve nested writer ownership and refuse reader contention', async () => {
      await setup([24, 24], 24); await peer('dw_bin_set', 1, bin(base));
      assert.equal(e.dw_reader_enter(), 1);
      await unchanged('contested binned allocation', 'guest_alloc', [20]);
      await unchanged('contested binned insertion', 'guest_free', [base + 28]);
      assert.equal(e.dw_reader_leave(), 1);
      assert.equal(await peer('dw_writer_enter'), 1);
      const p = await peer('guest_alloc', 20); assert.equal(p, base + 4);
      assert.equal(await peer('dw_depth'), 1); assert.equal(dv.getBigInt64(control, true), 1n);
      assert.equal(await peer('guest_free', p), 1);
      assert.equal(await peer('dw_depth'), 1); assert.equal(dv.getBigInt64(control, true), 1n);
      assert.equal(await peer('dw_writer_leave'), 1);
    });
    await check('bin plans reject malformed later chains, tails, aliases and cycles before any write', async () => {
      const cases = [
        ['head-only', async () => peer('dw_bin_set', 1, BigInt(base))],
        ['tail-only', async () => peer('dw_bin_set', 1, BigInt(base) << 32n)],
        ['wrong-tail', async () => peer('dw_bin_set', 1, bin(base, base + 24))],
        ['wrong-class', async () => peer('dw_bin_set', 2, bin(base))],
        ['interior-head', async () => { u32(wa(base + 8), 24); await peer('dw_bin_set', 1, bin(base + 8)); }],
        ['later-invalid', async () => { u32(wa(base) + 4, base + 24); u32(wa(base + 24), 6); await peer('dw_bin_set', 1, bin(base, base + 24)); }],
        ['cycle', async () => { u32(wa(base) + 4, base); await peer('dw_bin_set', 1, bin(base)); }],
        ['ordinary-alias', async () => { await peer('dw_set_free_list', base); await peer('dw_bin_set', 1, bin(base)); }],
        ['late-ordinary', async () => { await peer('dw_bin_set', 1, bin(base)); await peer('dw_set_free_list', base + 24); u32(wa(base + 24), 6); }],
        ['late-other-class', async () => { await peer('dw_bin_set', 1, bin(base)); await peer('dw_bin_set', 30, bin(base + 24)); }],
      ];
      for (const [label, modify] of cases) {
        await setup([24, 24, 24], 24); await modify();
        await unchanged(label + ' bin alloc', 'guest_alloc', [20]);
        await unchanged(label + ' bin free', 'guest_free', [base + 52]);
      }
    });
    await check('bins and ordinary chains cannot each restart the aggregate visit budget', async () => {
      const n = 362;
      // Bin membership alone: sum(3..364)=66427. Ordinary membership
      // alone: sum(365..726)=197471. Each fits, their total 263898 does
      // not; same-class cross-chain comparisons only add to shared work.
      assert.equal(n * (3 + n + 2) / 2, 66427);
      assert.equal(n * (n + 3 + n * 2 + 2) / 2, 197471);
      assert(66427 < 262144 && 197471 < 262144 && 66427 + 197471 > 262144);
      await setup(Array(n * 2 + 1).fill(16), 16, base + n * 16);
      for (let i = 0; i < n * 2; i++)
        u32(wa(base + i * 16) + 4, i === n - 1 || i === n * 2 - 1 ? 0 : base + (i + 1) * 16);
      await peer('dw_bin_set', 0, bin(base, base + (n - 1) * 16));
      await unchanged('aggregate bin and ordinary work allocation', 'guest_alloc', [12]);
      await unchanged('aggregate bin and ordinary work insertion', 'guest_free', [base + n * 2 * 16 + 4]);
    });
    await check('two owned arenas support mixed real allocations and cross-instance frees', async () => {
      await setup([], 0);
      const other = base + 0x10000, otherRec = rec + 16;
      view.fill(0, wa(other), wa(other) + 0x10000); u32(table, 2);
      [other, other + 0x10000, other, 0].forEach((v, i) => u32(otherRec + i * 4, v));
      await peer('dw_set_heap_ptr', other); await peer('dw_set_heap_end', other + 0x10000);
      await peer('dw_set_heap_arena_record', otherRec);
      let seed = 0x7361824, tag = 0, reuses = 0;
      const random = n => { seed ^= seed << 13; seed ^= seed >>> 17; seed ^= seed << 5; return (seed >>> 0) % n; };
      const live = new Map(), freed = new Set();
      const call = (side, op, ...args) => side ? peer(op, ...args) : Promise.resolve(e[op](...args));
      function validate() {
        const charged = [0, 0];
        for (const [p, b] of live) {
          for (let i = 0; i < b.requested; i++) assert.equal(view[wa(p) + i], b.tag, 'preserved live payload');
          charged[p < other ? 0 : 1] += b.blockSize;
        }
        assert.equal(dv.getUint32(rec + 12, true), charged[0]);
        assert.equal(dv.getUint32(otherRec + 12, true), charged[1]);
        assert.equal(dv.getBigInt64(control, true), 0n);
      }
      for (let i = 0; i < 300; i++) {
        if (live.size === 0 || random(100) < 58) {
          const requested = 1 + random(600), p = await call(random(2), 'guest_alloc', requested);
          assert(p, 'bounded owned arena allocation');
          const blockSize = dv.getUint32(wa(p) - 4, true);
          for (const [q, b] of live) assert(p - 4 + blockSize <= q - 4 || p - 4 >= q - 4 + b.blockSize, 'no overlapping live blocks');
          if (freed.has(p)) reuses++;
          tag = tag % 250 + 1; view.fill(tag, wa(p), wa(p) + requested);
          live.set(p, { requested, blockSize, tag });
        } else {
          const p = [...live.keys()][random(live.size)];
          assert.equal(await call(random(2), 'guest_free', p), 1); live.delete(p); freed.add(p);
        }
        validate();
      }
      for (const p of live.keys()) assert.equal(await call(random(2), 'guest_free', p), 1);
      live.clear(); validate(); assert(reuses > 0);
      report.mixedProductionOperations = 300; report.reusedAddresses = reuses;
    });
    await check('control bytes cannot be aliased by a direct arena', async () => {
      // Distinct storage outside every later setup/zero span. Never reset a
      // detached protocol domain, even after both fixture peers leave it.
      const c2 = wa(base) + 0x20000;
      assert.equal(e.dw_detach(), 1); assert.equal(await peer('dw_detach'), 1);
      await setup([32], 32, 0, 0x30000);
      assert.equal(e.dw_bind(c2), 1); assert.equal(await peer('dw_bind', c2), 1);
      await unchanged('arena overlapping owned control', 'guest_free', [base + 4]);
      assert.equal(e.dw_detach(), 1); assert.equal(await peer('dw_detach'), 1);
      assert.equal(e.dw_bind(control), 1); assert.equal(await peer('dw_bind', control), 1);
    });
    await check('detach/private restore refuses legacy escape; rebind uses a fresh ticket', async () => {
      await setup([24, 24], 24); await peer('dw_bin_set', 1, bin(base));
      assert.equal(await peer('dw_detach'), 1);
      const saved = await peer('globals'), issued = dv.getBigInt64(control + 8, true);
      await unchanged('detached production alloc', 'guest_alloc', [20]);
      await unchanged('detached production free', 'guest_free', [base + 4]);
      await refusedInspections('detached inspections');
      assert.equal(await peer('dw_bind', control), 1); assert.equal(dv.getBigInt64(control + 8, true), issued + 1n);
      assert.equal(await peer('dw_detach'), 1); await peer('restoreGlobals', saved);
      await unchanged('restored detached allocator', 'guest_alloc', [20]);
      await refusedInspections('restored detached inspections');
      assert.equal(await peer('dw_bind', control), 1); assert.equal(dv.getBigInt64(control + 8, true), issued + 2n);
    });
    await check('dead/trapping writer retains count; poison cannot be recycled', async () => {
      await setup([24, 24], 24); await peer('dw_bin_set', 1, bin(base));
      await assert.rejects(peer('dw_trap'), /unreachable/);
      assert.equal(dv.getBigInt64(control, true), 1n); assert.equal(e.dw_reader_enter(), 0);
      e.dw_abandon(); assert(dv.getBigInt64(control, true) < 0n);
      await unchanged('poisoned production alloc', 'guest_alloc', [20]);
      await unchanged('poisoned production free', 'guest_free', [base + 4]);
      await refusedInspections('poisoned inspections');
      const retained = dv.getBigInt64(control, true);
      await peer('dw_abandon'); await peer('freshRetired');
      assert.equal(await peer('dw_bind', control), 0);
      assert.equal(dv.getBigInt64(control, true), retained);
      await unchanged('failed poisoned bind closes legacy', 'guest_alloc', [20]);
      await unchanged('failed poisoned bind free', 'guest_free', [base + 4]);
      await refusedInspections('retired inspections');
      const terminal = dv.getBigInt64(control, true), issued = dv.getBigInt64(control + 8, true);
      assert.equal(await peer('quit'), 'quit'); await exit;
      assert.equal(e.guest_alloc(20), 0); assert.equal(e.guest_free(base + 4), 0);
      assert.equal(dv.getBigInt64(control, true), terminal); assert.equal(dv.getBigInt64(control + 8, true), issued);
      report.deadPeerRetainsPoison = true;
    });
  } finally {
    if (!exited) { assert.equal(await peer('quit'), 'quit'); await exit; }
    report.peerJoined = true; report.inputsHeld = 0; report.pendingRequests = pending.size;
    if (emit) write(path.join(emit, 'acceptance.json'), report);
  }
  console.log('PASS direct allocator writer ' + report.checks.length + ' checks');
}
module.exports = { transform };
