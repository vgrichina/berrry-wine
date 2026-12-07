#!/usr/bin/env node
'use strict';

// Actual production HeapValidate/helpers, two instances, ONE fixed shared
// 512 MiB memory, native peer. No game/media/run-folder dependency. Imports
// throw: an admitted allocator cannot escape through a callback or paging.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { Worker, isMainThread, parentPort, workerData } = require('node:worker_threads');
const sha = b => crypto.createHash('sha256').update(b).digest('hex');
const fields = ['image_base', 'heap_ptr', 'heap_end', 'heap_arena_record', 'free_list',
  'heap_large_free', 'reg_base', 'last_error', 'heap_stat_allocs', 'heap_stat_frees', 'heap_stat_steps', 'heap_arena_hint',
  ...Array.from({ length: 31 }, (_, i) => 'heap_bin' + i)];
const type = f => f === 'heap_stat_steps' || f.startsWith('heap_bin') ? 'i64' : 'i32';
const ops = ['bind', 'writer_enter', 'writer_leave', 'reader_enter', 'reader_leave', 'exclusive', 'detach', 'abandon'];
const extra = ops.map(n => `(export "dw_${n}" (func $hx_${n}))`).join('\n') +
  fields.map(f => `(func (export "dw_get_${f}") (result ${type(f)}) (global.get $${f}))
    (func (export "dw_set_${f}") (param $v ${type(f)}) (global.set $${f} (local.get $v)))`).join('\n') + `
  (export "hv_exact" (func $heap_validate_exact_block))
  (export "hv_excludes" (func $heap_validate_free_list_excludes))
  (export "hv_accounts" (func $heap_validate_arena_accounts_live))
  (export "hv_live" (func $heap_validate_live_block))
  (export "hv_all" (func $heap_validate_all_arenas))
  (export "hv_handle" (func $heap_validate_handle))
  (func (export "hv_validate") (param $h i32) (param $flags i32) (param $ptr i32) (result i32)
    (call $handle_HeapValidate (local.get $h) (local.get $flags) (local.get $ptr)
      (i32.const 0) (i32.const 0) (i32.const 0))
    (i32.load (global.get $reg_base)))
  (func (export "hv_compact") (param $h i32) (result i32)
    (call $handle_HeapCompact (local.get $h) (i32.const 0) (i32.const 0)
      (i32.const 0) (i32.const 0) (i32.const 0))
    (i32.load (global.get $reg_base)))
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
  // Seal the participating validator's complete pure call boundary.
  const source = fs.readFileSync(root + '/src/09a0b-handlers-base-late.wat', 'utf8');
  const plan = source.split('  (func $heap_validation_plan ')[1].split('  ;; Compact this instance')[0];
  assert(plan);
  assert.deepEqual([...new Set([...plan.matchAll(/\(call\s+(\$[^\s()]+)/g)].map(m => m[1]))].sort(),
    ['$heap_validation_plan_after', '$hp_member', '$hp_direct_span', '$heap_bin_get', '$heap_bin_index'].sort());
  assert.doesNotMatch(plan, /\((?:call_indirect|return_call|global\.set|memory\.(?:grow|copy|fill)|[if]\d+\.(?:store|atomic\.(?:store|rmw|wait)))/);
  assert.match(plan, /262144/);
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
      heap_stat_steps: 0n, heap_arena_hint: 0, last_error: 0x13572468 })) {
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
    const processHeap = 0x00beef00;
    const bin = (head, tail = head) => (BigInt(tail) << 32n) | BigInt(head);
    const reg = e.dw_get_reg_base();
    const api = async (label, h, flags, p, expected) => {
      u32(reg, 0x13572468); u32(reg + 16, 0x300000);
      await mutation(label, 'hv_validate', [h, flags, p], expected,
        [word(reg, expected), word(reg + 16, 0x300010)], {});
    };
    const valid = async label => {
      await unchanged(label + ' all helper', 'hv_all', [], 1);
      await api(label + ' HeapValidate', processHeap, 0, 0, 1);
    };
    const refuse = async label => {
      await unchanged(label + ' all helper', 'hv_all');
      await unchanged(label + ' live helper', 'hv_live', [base + 4]);
      await unchanged(label + ' exact helper', 'hv_exact', [base + 4]);
      await unchanged(label + ' exclusion helper', 'hv_excludes', [0]);
      await unchanged(label + ' accounts helper', 'hv_accounts', [rec, 0]);
      await unchanged(label + ' handle helper', 'hv_handle', [processHeap]);
      await api(label + ' HeapValidate', processHeap, 0, 0, 0);
    };
    await setup([16, 24], 24);
    await peer('dw_bin_set', 0, bin(base));
    await check('never-bound helpers preserve legacy flush semantics', async () => {
      await mutation('legacy validation flush', 'hv_all', [], 1, [],
        {free_list: base, heap_bin0: 0n, heap_arena_hint: rec});
    });
    assert.equal(e.dw_bind(control), 1); assert.equal(await peer('dw_bind', control), 1);
    await setup([], 0);
    await valid('empty resident arena');
    u32(table, 0); await valid('empty registry');
    await check('dangling root with no published arena fails closed', async () => {
      await peer('dw_set_free_list', base); await refuse('empty registry dangling root');
    });
    await setup([16, 16, 24, 320, 32], 32, base + 56);
    u32(wa(base) + 4, base + 16);
    await peer('dw_bin_set', 0, bin(base, base + 16));
    await peer('dw_bin_set', 1, bin(base + 32));
    await valid('complete multibin and ordinary view');
    await unchanged('exact free block remains structurally valid', 'hv_exact', [base + 4], 16);
    await unchanged('binned free is not live', 'hv_live', [base + 4]);
    await unchanged('ordinary free is not live', 'hv_live', [base + 60]);
    await unchanged('live block with bins', 'hv_live', [base + 380], 1);
    await unchanged('all lists exclude live block', 'hv_excludes', [base + 376], 1);
    await unchanged('exclusion finds bin block', 'hv_excludes', [base + 32]);
    await unchanged('arena accounts for bins and ordinary list', 'hv_accounts', [rec, base + 376], 1);
    await unchanged('unpublished accounting record', 'hv_accounts', [rec + 16, 0]);
    await unchanged('null live helper rejects', 'hv_live', [0]);
    await api('live pointer actual handler', processHeap, 1, base + 380, 1);
    await api('binned pointer actual handler', processHeap, 0, base + 4, 0);
    await api('bad flags actual handler', processHeap, 8, 0, 0);
    await api('shared heap unsupported participating handler', 0xd5000001, 0, 0, 0);
    for (const p of [base + 381, base + 396, 0xfffffff4])
      await api('invalid pointer ' + p, processHeap, 0, p, 0);
    await check('nested reader retains exclusive ownership and exact depth', async () => {
      assert.equal(await peer('dw_reader_enter'), 1);
      const before = await snapshot();
      await valid('nested reader');
      assert.equal(await peer('dw_depth'), 1);
      assert.equal(dv.getBigInt64(control, true), 0x4000000000000002n);
      assert.equal(e.dw_writer_enter(), 0); assert.equal(e.dw_reader_enter(), 0);
      // API return registers are its only independently allowed delta.
      assert.deepEqual((await snapshot()).globals, before.globals);
      assert.equal(await peer('dw_reader_leave'), 1);
    });
    for (const op of ['dw_writer_enter', 'dw_reader_enter']) {
      assert.equal(e[op](), 1); await refuse('peer contention ' + op);
      assert.equal(e[op.replace('enter', 'leave')](), 1);
    }
    assert.equal(await peer('dw_writer_enter'), 1);
    await refuse('own writer no upgrade');
    assert.equal(await peer('dw_writer_leave'), 1);
    await check('HeapCompact refuses participating view without allocator mutation', async () => {
      u32(reg, 0x13572468); u32(reg + 16, 0x300000);
      await mutation('compactor stays off', 'hv_compact', [processHeap], 0,
        [word(reg, 0), word(reg + 16, 0x30000c)], {last_error: 87});
    });
    await check('private handle and pointer share one complete view', async () => {
      await setup([32, 24, 320], 56, base + 56); u32(wa(base) + 4, 0x50414548);
      await api('private heap full view', base + 4, 0, base + 36, 1);
      await unchanged('private handle helper', 'hv_handle', [base + 4], 1);
      u32(wa(base) + 4, 0); await api('private magic mismatch', base + 4, 0, 0, 0);
      u32(wa(base) + 4, 0x50414548);
      await peer('dw_bin_set', 2, bin(base)); u32(rec + 12, 24); u32(wa(base) + 4, 0);
      await api('freed private handle', base + 4, 0, 0, 0);
    });
    for (const [label, change] of [
      ['late malformed ordinary', async () => { u32(wa(base + 320), 6); }],
      ['late unmapped ordinary', async () => { u32(wa(base) + 4, 0x30000000); }],
      ['ordinary cycle', async () => { u32(wa(base + 320) + 4, base); }],
      ['late malformed bin', async () => { await peer('dw_bin_set', 30, bin(base + 320)); }],
      ['ordinary bin alias', async () => { await peer('dw_bin_set', 0, bin(base + 320)); }],
      ['bad live charge', async () => { u32(rec + 12, 1); }],
      ['sparse resident span', async () => { u32(rec, 0x30000000); u32(rec + 4, 0x30010000); u32(rec + 8, 0x30000000); }],
      ['registry overlap', async () => { u32(table, 2); [base + 8, base + 0x8000, base + 8, 0].forEach((v, i) => u32(rec + 16 + i * 4, v)); }],
      ['registry count', async () => { u32(table, 1025); }],
      ['unsupported large list', async () => { await peer('dw_set_heap_large_free', base); }],
    ]) {
      await setup([320, 16], 0, base); u32(wa(base) + 4, base + 320);
      await change(); await refuse(label);
    }
    for (const [label, change] of [
      ['wrong tail', async () => { await peer('dw_bin_set', 0, bin(base, base)); }],
      ['unpaired tail', async () => { await peer('dw_bin_set', 0, bin(0, base)); }],
      ['bin cycle', async () => { u32(wa(base + 16) + 4, base); }],
      ['late malformed live extent', async () => { u32(wa(base + 32), 8); }],
    ]) {
      await setup([16, 16, 24], 24); u32(wa(base) + 4, base + 16);
      await peer('dw_bin_set', 0, bin(base, base + 16));
      await change(); await refuse(label);
    }
    await setup([32], 32, 0, 32); await valid('fully allocated reserved span');
    await setup([33], 32); await valid('Global live tag structurally valid');
    await setup([32], 0); await refuse('peer-private free unaccounted');
    await check('all published arenas and retirement holes checked', async () => {
      await setup([32], 32); u32(table, 3);
      const other = base + 0x20000, otherRec = rec + 32;
      [other, other + 0x10000, other + 16, 16].forEach((v, i) => u32(otherRec + i * 4, v));
      u32(wa(other), 16); await valid('two independent full arenas with hole');
      u32(wa(other), 8); await refuse('late peer arena malformed');
    });
    await check('aggregate bounded acyclic traversal refuses without prefix mutation', async () => {
      // A valid 750-node arena fits in a linear scan; exact membership for
      // its free chain exceeds the one aggregate 262144 visit budget.
      await setup(Array(750).fill(16), 0, base, 0x10000);
      for (let i = 0; i < 749; i++) u32(wa(base + i * 16) + 4, base + (i + 1) * 16);
      await refuse('bounded complete acyclic list');
    });
    await setup([16, 24], 24); await peer('dw_bin_set', 0, bin(base));
    assert.equal(await peer('dw_detach'), 1);
    const detached = await peer('globals'); await refuse('detached no legacy escape');
    assert.equal(await peer('dw_bind', control), 1); assert.equal(await peer('dw_detach'), 1);
    await peer('restoreGlobals', detached); await refuse('restored detached no legacy escape');
    assert.equal(await peer('dw_bind', control), 1);
    await assert.rejects(peer('dw_trap'), /unreachable/);
    e.dw_abandon(); assert(dv.getBigInt64(control, true) < 0n); await refuse('poison');
    await peer('dw_abandon'); await peer('freshRetired');
    assert.equal(await peer('dw_bind', control), 0); await refuse('retired');
    report.validationTransactions = true;
  } finally {
    if (!exited) { assert.equal(await peer('quit'), 'quit'); await exit; }
    report.peerJoined = true; report.inputsHeld = 0; report.pendingRequests = pending.size;
    if (emit) write(path.join(emit, 'acceptance.json'), report);
  }
  console.log('PASS heap validation stable view ' + report.checks.length + ' checks');
}
module.exports = { transform };
