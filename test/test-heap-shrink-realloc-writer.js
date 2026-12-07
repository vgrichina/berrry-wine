#!/usr/bin/env node
'use strict';

// Actual production heap_shrink/heap_realloc, two instances, ONE fixed shared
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
  (export "resize_shrink" (func $heap_shrink))
  (export "resize_realloc" (func $heap_realloc))
  (func (export "resize_large") (result i32) (global.get $HEAP_LARGE))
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
  // Reuse the unchanged complete pure validation proof under writer ownership.
  const source = fs.readFileSync(root + '/src/10-helpers.wat', 'utf8');
  const transaction = source.split('  (func $hsr_transition ')[1].split('  (func $hsr_apply ')[0];
  assert.deepEqual([...transaction.matchAll(/\(call\s+(\$[^\s()]+)/g)].map(m => m[1]),
    ['$hx_publication_enter', '$hsr_apply', '$hx_publication_leave']);
  const apply = source.split('  (func $hsr_apply ')[1].split('  (func $heap_shrink ')[0];
  assert.deepEqual([...new Set([...apply.matchAll(/\(call\s+(\$[^\s()]+)/g)].map(m => m[1]))].sort(),
    ['$heap_validation_plan', '$hp_direct_span', '$hp_direct_apply', '$hp_bin_push'].sort());
  assert.doesNotMatch(apply, /\((?:call_indirect|return_call|[if]\d+\.atomic\.wait|memory\.grow)\b/);
  assert.doesNotMatch(apply, /\$g2w|\$host_|\$lock_acquire|\$heap_free/);
  const beforeApply = apply.split('    (if (local.get $shrink) (then')[0];
  assert.doesNotMatch(beforeApply, /\((?:global\.set|[if]\d+\.(?:store|atomic\.(?:store|rmw))|memory\.(?:fill|copy))/);
  const irreversible = apply.split('    ;; Resident allocation succeeded.')[1];
  assert(irreversible);
  assert.doesNotMatch(irreversible, /\(return\b|\$hp_direct_span|\$hp_direct_apply|\$heap_validation_plan|\$hx_/);
  for (const [fn, next] of [['heap_shrink', 'heap_free_impl'], ['heap_realloc', 'r_base']]) {
    const body = source.split('  (func $' + fn + ' ')[1].split('  (func $' + next)[0];
    assert.match(body, /\(if \(call \$hp_was_bound\) \(then\s*\(return \(call \$hsr_transition/);
  }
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
    const p = base + 4, bin = (head, tail = head) => BigInt(head) | (BigInt(tail) << 32n);
    async function refuseBoth(label, ptr = p, size = 12) {
      await unchanged(label + ' shrink', 'resize_shrink', [ptr, size]);
      await unchanged(label + ' realloc same', 'resize_realloc', [ptr, size, 0]);
      await unchanged(label + ' realloc growth', 'resize_realloc', [ptr, 700, 64]);
      await unchanged(label + ' realloc null', 'resize_realloc', [0, 40, 64]);
    }
    await check('never-bound actual shrink/realloc preserves legacy results and tail reuse', async () => {
      await setup([128], 128);
      assert.equal(await peer('resize_shrink', p, 28), p);
      assert.equal(dv.getUint32(wa(base), true), 32);
      assert.equal(await peer('resize_realloc', p, 20, 0), p);
      const grown = await peer('resize_realloc', p, 60, 64); assert(grown && grown !== p);
      assert.equal(dv.getUint32(wa(grown) - 4, true), 64);
    });
    await setup([], 0);
    assert.equal(e.dw_bind(control), 1); assert.equal(await peer('dw_bind', control), 1);
    await check('resident shrink exact rounded minimum and too-short tails preserve every other byte', async () => {
      for (const [old, requested, need] of [[128, 28, 32], [128, 29, 40], [128, 0, 16], [48, 28, 32], [40, 28, 32], [32, 28, 32], [128, 124, 128]]) {
        await setup([old], old); view.fill(0x59, wa(p), wa(base + old));
        const tail = old - need;
        if (tail < 16) await unchanged('short/exact ' + old + '/' + requested, 'resize_shrink', [p, requested], p);
        else {
          await mutation('split ' + old + '/' + requested, 'resize_shrink', [p, requested], p,
            [word(wa(base), need), word(wa(base + need), tail), word(wa(base + need) + 4, 0), word(rec + 12, need)],
            { ['heap_bin' + ((tail >> 3) - 2)]: bin(base + need), heap_stat_frees: 1 });
          await unchanged('idempotent shrink ' + old + '/' + requested, 'resize_shrink', [p, requested], p);
        }
      }
    });
    await check('shrink prepends tails to populated bin or ordinary list without flushing', async () => {
      await setup([128, 96], 128); await peer('dw_bin_set', 10, bin(base + 128));
      await mutation('populated bin tail', 'resize_shrink', [p, 28], p,
        [word(wa(base), 32), word(wa(base + 32), 96), word(wa(base + 32) + 4, base + 128), word(rec + 12, 32)],
        { heap_bin10: bin(base + 32, base + 128), heap_stat_frees: 1 });
      await setup([1024, 320, 24], 1024, base + 1024); await peer('dw_bin_set', 1, bin(base + 1344));
      view.fill(0x3d, wa(p), wa(base + 1024));
      await mutation('ordinary tail leaves bins intact', 'resize_shrink', [p, 28], p,
        [word(wa(base), 32), word(wa(base + 32), 992), word(wa(base + 32) + 4, base + 1024), word(rec + 12, 32)],
        { free_list: base + 32, heap_stat_frees: 1 });
    });
    await check('realloc smaller/equal does not split or zero retained payload', async () => {
      for (const size of [0, 1, 20, 28]) for (const flags of [0, 64]) {
        await setup([32], 32); view.fill(0x78, wa(p), wa(base + 32));
        await unchanged('in-place ' + size + '/' + flags, 'resize_realloc', [p, size, flags], p);
      }
    });
    await check('bump realloc copies ALL old payload and zeroes requested extension only with flag', async () => {
      for (const flags of [0, 64]) {
        await setup([32], 32); view.fill(0x58, wa(p), wa(base + 32));
        view.fill(0x77, wa(base + 32), wa(base + 112));
        const payload = Buffer.alloc(60, flags ? 0 : 0x77); payload.fill(0x58, 0, 28);
        await mutation('bump growth ' + flags, 'resize_realloc', [p, 60, flags], base + 36,
          [word(wa(base) + 4, 0), word(wa(base + 32), 64), [wa(base + 36), payload],
            word(rec + 8, base + 96), word(rec + 12, 64)],
          { heap_ptr: base + 96, heap_bin2: bin(base), heap_stat_allocs: 1, heap_stat_frees: 1, heap_stat_steps: 0n });
      }
    });
    await check('bin realloc splits, rebins and returns old block after destination root changes', async () => {
      await setup([24, 128, 16], 24); await peer('dw_bin_set', 14, bin(base + 24)); await peer('dw_bin_set', 0, bin(base + 152));
      view.fill(0x29, wa(p), wa(base + 24)); view.fill(0x86, wa(base + 24) + 8, wa(base + 152));
      const payload = Buffer.alloc(60); payload.fill(0x29, 0, 20);
      await mutation('larger bin split and old bin insertion', 'resize_realloc', [p, 60, 0], base + 92,
        [word(wa(base) + 4, 0), word(wa(base + 24), 64), word(wa(base + 24) + 4, 0),
          word(wa(base + 88), 64), [wa(base + 92), payload], word(rec + 12, 64)],
        { heap_bin14: 0n, heap_bin6: bin(base + 24), heap_bin1: bin(base), heap_stat_allocs: 1, heap_stat_frees: 1, heap_stat_steps: 9n });
      await setup([24, 40, 40], 24); u32(wa(base + 24) + 4, base + 64); await peer('dw_bin_set', 3, bin(base + 24, base + 64));
      view.fill(0x31, wa(p), wa(base + 24)); view.fill(0x96, wa(base + 24) + 8, wa(base + 64));
      const full = Buffer.alloc(36); full.fill(0x31, 0, 20);
      await mutation('short bin remainder consumes whole preserves tail', 'resize_realloc', [p, 28, 64], base + 28,
        [word(wa(base) + 4, 0), [wa(base + 28), full], word(rec + 12, 40)],
        { heap_bin3: bin(base + 64), heap_bin1: bin(base), heap_stat_allocs: 1, heap_stat_frees: 1, heap_stat_steps: 9n });
    });
    await check('ordinary realloc split preserves payload and bin flush order; old ordinary prepends last', async () => {
      await setup([320, 1024, 24], 320, base + 320); await peer('dw_bin_set', 1, bin(base + 1344));
      view.fill(0x41, wa(p), wa(base + 320)); view.fill(0x82, wa(base + 320) + 8, wa(base + 1344));
      const payload = Buffer.alloc(700); payload.fill(0x41, 0, 316);
      await mutation('ordinary split flush then old free', 'resize_realloc', [p, 700, 0], base + 644,
        [word(wa(base) + 4, base + 1344), word(wa(base + 320), 320), word(wa(base + 640), 704),
          [wa(base + 644), payload], word(wa(base + 1344) + 4, base + 320), word(rec + 12, 704)],
        { free_list: base, heap_bin1: 0n, heap_stat_allocs: 1, heap_stat_frees: 1, heap_stat_steps: 9n });
      await setup([320, 704], 320, base + 320);
      view.fill(0x42, wa(p), wa(base + 320)); view.fill(0x85, wa(base + 320) + 8, wa(base + 1024));
      const exact = Buffer.alloc(700); exact.fill(0x42, 0, 316);
      await mutation('ordinary exact unlink then old root', 'resize_realloc', [p, 700, 64], base + 324,
        [word(wa(base) + 4, 0), [wa(base + 324), exact], word(rec + 12, 704)],
        { free_list: base, heap_stat_allocs: 1, heap_stat_frees: 1, heap_stat_steps: 4n });
    });
    await check('NULL realloc allocation and zeroing obey production resident planner', async () => {
      for (const flags of [0, 64]) {
        await setup([], 0); view.fill(0x67, wa(base), wa(base + 80));
        await mutation('null bump ' + flags, 'resize_realloc', [0, 60, flags], p,
          [word(wa(base), 64), ...(flags ? [[wa(p), Buffer.alloc(60)]] : []), word(rec + 8, base + 64), word(rec + 12, 64)],
          { heap_ptr: base + 64, heap_stat_allocs: 1, heap_stat_steps: 0n });
      }
      await setup([64], 0); await peer('dw_bin_set', 6, bin(base)); view.fill(0x92, wa(base) + 8, wa(base + 64));
      await mutation('null reused bin', 'resize_realloc', [0, 60, 64], p,
        [[wa(p), Buffer.alloc(60)], word(rec + 12, 64)],
        { heap_bin6: 0n, heap_stat_allocs: 1, heap_stat_steps: 3n });
    });
    await check('old charge in a retired resident arena is found independently of current bump arena', async () => {
      await setup([128], 128);
      const other = base + 0x10000, otherRec = rec + 16; u32(table, 2);
      [other, other + 0x10000, other, 0].forEach((v, i) => u32(otherRec + i * 4, v));
      await peer('dw_set_heap_ptr', other); await peer('dw_set_heap_end', other + 0x10000); await peer('dw_set_heap_arena_record', otherRec);
      view.fill(0x36, wa(p), wa(base + 128));
      const payload = Buffer.alloc(300); payload.fill(0x36, 0, 124);
      await mutation('cross-arena bump and old charge', 'resize_realloc', [p, 300, 64], other + 4,
        [word(wa(base) + 4, 0), word(rec + 12, 0), word(otherRec + 8, other + 304), word(otherRec + 12, 304),
          word(wa(other), 304), [wa(other + 4), payload]],
        { heap_ptr: other + 304, heap_bin14: bin(base), heap_stat_allocs: 1, heap_stat_frees: 1, heap_stat_steps: 0n });
    });
    await check('size overflow unsupported flags null shrink and growth-out-of-space are unchanged', async () => {
      await setup([32], 32, 0, 32);
      await unchanged('OOM growth', 'resize_realloc', [p, 60, 64]);
      await unchanged('OOM NULL', 'resize_realloc', [0, 60, 64]);
      for (const size of [29, 0x7ffffff1, 0xffffffff]) await unchanged('bad shrink size ' + size, 'resize_shrink', [p, size]);
      for (const size of [0x7ffffff1, 0xffffffff]) await unchanged('bad realloc size ' + size, 'resize_realloc', [p, size, 64]);
      await unchanged('NULL shrink', 'resize_shrink', [0, 0]);
      for (const flags of [1, 2, 8, 0x80, -1]) await unchanged('unsupported flags ' + flags, 'resize_realloc', [p, 12, flags]);
    });
    await check('full arena list bin proof rejects late invalid metadata alias cycles and hidden peer frees', async () => {
      const cases = [
        ['late unlisted header', async () => u32(wa(base + 48), 6)],
        ['late size overrun', async () => u32(wa(base + 48), 40)],
        ['head-only', async () => peer('dw_bin_set', 1, BigInt(base + 24))],
        ['tail-only', async () => peer('dw_bin_set', 1, BigInt(base + 24) << 32n)],
        ['wrong tail', async () => peer('dw_bin_set', 1, bin(base + 24, base + 48))],
        ['wrong class', async () => peer('dw_bin_set', 2, bin(base + 24))],
        ['bin cycle', async () => { u32(wa(base + 24) + 4, base + 24); await peer('dw_bin_set', 1, bin(base + 24)); }],
        ['ordinary cycle', async () => { await peer('dw_set_free_list', base + 24); u32(wa(base + 24) + 4, base + 24); }],
        ['ordinary/bin alias', async () => { await peer('dw_set_free_list', base + 24); await peer('dw_bin_set', 1, bin(base + 24)); }],
        ['later ordinary/bin alias', async () => { await peer('dw_set_free_list', base + 48); u32(wa(base + 48) + 4, base + 24); await peer('dw_bin_set', 1, bin(base + 24)); }],
        ['inter-bin alias', async () => { await peer('dw_bin_set', 1, bin(base + 24)); await peer('dw_bin_set', 2, bin(base + 24)); }],
        ['late bin invalid', async () => { u32(wa(base + 48), 6); u32(wa(base + 24) + 4, base + 48); await peer('dw_bin_set', 1, bin(base + 24, base + 48)); }],
        ['late ordinary invalid', async () => { u32(wa(base + 48), 6); u32(wa(base + 24) + 4, base + 48); await peer('dw_set_free_list', base + 24); }],
        ['beyond first fit invalid', async () => { u32(wa(base + 48), 6); await peer('dw_bin_set', 1, bin(base + 24)); }],
        ['unobservable peer-private free', async () => u32(rec + 12, 24)],
        ['invalid live charge', async () => u32(rec + 12, 80)],
        ['bad registry count', async () => u32(table, 1025)],
        ['large list', async () => peer('dw_set_heap_large_free', base + 24)],
        ['arena overlap', async () => { u32(table, 2); [base + 24, base + 80, base + 72, 48].forEach((v,i)=>u32(rec + 16 + i*4,v)); }],
        ['late second arena bad', async () => { u32(table, 2); const b=base+0x20000; [b,b+64,b+24,24].forEach((v,i)=>u32(rec+16+i*4,v)); u32(wa(b),6); }],
        ['sparse arena', async () => { const b=0x60000000; [b,b+64,b+24,24].forEach((v,i)=>u32(rec+i*4,v)); }],
      ];
      for (const [label, change] of cases) { await setup([24, 24, 24], 72); await change(); await refuseBoth(label); }
      for (const ptr of [p + 1, p + 8, base, 1, 0xfffffff4]) {
        await setup([32], 32); await unchanged('bad pointer shrink ' + ptr, 'resize_shrink', [ptr, 0]);
        await unchanged('bad pointer realloc ' + ptr, 'resize_realloc', [ptr, 60, 64]);
      }
      for (const freeKind of ['bin', 'ordinary']) {
        await setup([32], 0, freeKind === 'ordinary' ? base : 0); if (freeKind === 'bin') await peer('dw_bin_set', 2, bin(base));
        await unchanged('already free shrink ' + freeKind, 'resize_shrink', [p, 0]);
        await unchanged('already free realloc ' + freeKind, 'resize_realloc', [p, 60, 64]);
      }
      await setup([33], 32); await unchanged('Global tag shrink', 'resize_shrink', [p, 0]);
      await unchanged('Global tag no-op realloc', 'resize_realloc', [p, 12, 64]);
      await unchanged('Global tag growth', 'resize_realloc', [p, 60, 64]);
      const large=e.resize_large(); await setup([large], large, 0, large);
      await unchanged('large target shrink', 'resize_shrink', [p, 0]);
      await unchanged('large target realloc', 'resize_realloc', [p, large, 64]);
    });
    await check('aggregate complete proof budget refuses acyclic excess before tail or allocation writes', async () => {
      const n = 530; await setup(Array(n).fill(16), 16, base + 16);
      for (let i=1;i<n;i++) u32(wa(base+i*16)+4,i===n-1?0:base+(i+1)*16);
      await refuseBoth('aggregate proof exhausted');
    });
    await check('reader exclusion never upgrades and nested writer balances only its own interval', async () => {
      await setup([128], 128);
      assert.equal(e.dw_reader_enter(), 1); await refuseBoth('peer reader'); assert.equal(e.dw_reader_leave(), 1);
      assert.equal(await peer('dw_reader_enter'), 1); assert.equal(await peer('dw_reader_enter'), 1);
      await refuseBoth('own nested reader'); assert.equal(await peer('dw_depth'), 2);
      assert.equal(await peer('dw_reader_leave'), 1); assert.equal(await peer('dw_reader_leave'), 1);
      assert.equal(await peer('dw_writer_enter'), 1);
      await mutation('nested writer shrink', 'resize_shrink', [p, 28], p,
        [word(wa(base),32),word(wa(base+32),96),word(wa(base+32)+4,0),word(rec+12,32)],
        {heap_bin10:bin(base+32),heap_stat_frees:1});
      assert.equal(await peer('dw_depth'), 1); assert.equal(dv.getBigInt64(control,true),1n); assert.equal(e.dw_reader_enter(),0);
      await unchanged('nested writer realloc same', 'resize_realloc', [p,20,0],p);
      await mutation('nested realloc merges old and split remainder in same private bin', 'resize_realloc', [p,60,64], base+68,
        [word(wa(base)+4,base+32),word(wa(base+32),32),word(wa(base+32)+4,0),
          word(wa(base+64),64),[wa(base+68),Buffer.alloc(60)],word(rec+12,64)],
        {heap_bin10:0n,heap_bin2:bin(base,base+32),heap_stat_allocs:1,heap_stat_frees:2,heap_stat_steps:4n});
      assert.equal(await peer('dw_depth'),1); assert.equal(dv.getBigInt64(control,true),1n);
      assert.equal(await peer('dw_writer_leave'),1);
      // A peer writer is deliberately NOT a lock. Explicitly disjoint live
      // allocation ownership and serialized execution remain caller obligations.
      assert.equal(e.dw_writer_enter(),1);
      await unchanged('peer writer does not serialize this valid no-op', 'resize_realloc',[base+68,20,0],base+68);
      assert.equal(dv.getBigInt64(control,true),1n); assert.equal(e.dw_writer_leave(),1);
    });
    await check('control-alias arena refuses without a single byte or private-global change', async () => {
      const c2 = wa(base) + 0x20000;
      assert.equal(e.dw_detach(),1); assert.equal(await peer('dw_detach'),1);
      await setup([32],32,0,0x30000);
      assert.equal(e.dw_bind(c2),1); assert.equal(await peer('dw_bind',c2),1);
      await refuseBoth('arena overlaps protocol control');
      assert.equal(e.dw_detach(),1); assert.equal(await peer('dw_detach'),1);
      assert.equal(e.dw_bind(control),1); assert.equal(await peer('dw_bind',control),1);
    });
    await check('previously bound detached/restored-detached has no legacy escape', async () => {
      await setup([128],128); assert.equal(await peer('dw_detach'),1); const saved=await peer('globals');
      await refuseBoth('detached'); assert.equal(await peer('dw_bind',control),1); assert.equal(await peer('dw_detach'),1);
      await peer('restoreGlobals',saved); await refuseBoth('restored detached'); assert.equal(await peer('dw_bind',control),1);
    });
    await check('poison and retired identity refuse unchanged and ordinary peer quit joins', async () => {
      await setup([128],128); await assert.rejects(peer('dw_trap'),/unreachable/); e.dw_abandon();
      await refuseBoth('poison'); await peer('dw_abandon'); await peer('freshRetired'); assert.equal(await peer('dw_bind',control),0);
      await refuseBoth('retired'); assert.equal(await peer('quit'),'quit'); await exit;
      const before={memory:sha(view),globals:globals(e)};
      assert.equal(e.resize_shrink(p,0),0); assert.equal(e.resize_realloc(p,60,64),0);
      assert.deepEqual({memory:sha(view),globals:globals(e)},before);
    });
  } finally {
    if (!exited) { assert.equal(await peer('quit'), 'quit'); await exit; }
    report.peerJoined = true; report.inputsHeld = 0; report.pendingRequests = pending.size;
    if (emit) write(path.join(emit, 'acceptance.json'), report);
  }
  console.log('PASS shrink/realloc writer ' + report.checks.length + ' checks');
}
module.exports = { transform };
