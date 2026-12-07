#!/usr/bin/env node
'use strict';

// Native integration regression: actual production publishers and callers.
// This does not admit a complete allocator stable view.
// ONE fixed 512 MiB shared memory; run under weighted native supervision.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { Worker, isMainThread, parentPort, workerData } = require('node:worker_threads');
const sha = bytes => crypto.createHash('sha256').update(bytes).digest('hex');
const operations = ['bind', 'writer_enter', 'writer_leave', 'reader_enter', 'reader_leave', 'exclusive', 'detach', 'abandon'];
const extra = operations.map(n => `(export "px_${n}" (func $hx_${n}))`).join('\n') + `
  (func (export "px_map_lock") (call $lock_acquire (global.get $LOCK_VIRTUAL_MAP)))
  (func (export "px_map_unlock") (call $lock_release (global.get $LOCK_VIRTUAL_MAP)))
  (export "px_publish" (func $guest_page_publish_range))
  (export "px_clear" (func $guest_page_clear_range))
  (export "px_protect" (func $guest_page_protect_range))
  (export "px_commit" (func $virtual_map_commit_protect))
  (export "px_decommit" (func $virtual_map_decommit_zero))
  (export "px_release" (func $virtual_map_release))
  (export "px_republish" (func $virtual_map_republish_locked))
  (export "px_rollback" (func $virtual_map_rollback_since_locked))
  (export "px_alloc_sparse" (func $virtual_alloc_sparse_participating))
  (export "px_direct_protect" (func $guest_page_publish_direct_locked))
  (export "px_alloc_committed" (func $virtual_alloc_committed))
  (export "px_split" (func $virtual_map_commit_split))
  (export "px_reserve" (func $virtual_reserve_at))
  (export "px_vmprotect" (func $virtual_map_protect))
  (export "px_ring_alloc" (func $quartz_vxd_ring_alloc))
  (export "px_ring_free" (func $quartz_vxd_ring_free))
  (func (export "px_thread") (param $v i32) (global.set $current_thread_id (local.get $v)))
  (export "px_span" (func $heap_header_span_quiescent))
  (export "px_read" (func $heap_header_read_quiescent))
  (func (export "px_image") (param $v i32) (global.set $image_base (local.get $v)))
  (func (export "px_state") (result i32) (global.get $hx_control))
  (func (export "px_depth") (result i32) (global.get $hx_depth))
  (func (export "px_trap")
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
  const e = new WebAssembly.Instance(workerData.module, { host: host(workerData.module, workerData.memory) }).exports;
  parentPort.on('message', m => {
    if (m.op === 'quit') { parentPort.postMessage({ id: m.id, value: 'quit' }); parentPort.close(); return; }
    try {
      let value;
      if (m.op === 'globals') value = globals(e);
      else if (m.op === 'restoreGlobals') {
        // The real mutable-global export adapter supplies the saved values;
        // this fixture restores only private instance state, never shared
        // memory or a dispenser over live peers.
        for (const [name, saved] of Object.entries(m.args[0])) e[name].value = saved;
        value = true;
      } else value = e[m.op](...m.args);
      parentPort.postMessage({ id: m.id, value });
    }
    catch (error) { parentPort.postMessage({ id: m.id, error: String(error.stack) }); }
  });
  parentPort.postMessage({ ready: true });
} else if (require.main === module) main().catch(error => { console.error(error.stack); process.exitCode = 1; });

async function main() {
  assert.match(process.versions.node, /^24\./);
  const { compileSrcWasm } = require('./compile-src');
  const { watxSourceClosure } = require('../tools/watx-closure');
  const { gexport } = require('../tools/wasm-replay/gexport');
  const r = require('../lib/region-map.generated');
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
  const back = r.BASE.VIRTUAL_BACKING_BASE, replacement = back + 0x10000;
  const control = back + 0x1000000, g = 0x30000000;
  const cell = address => r.BASE.GUEST_PAGE_TABLE + ((address >>> 10) & 0x3ffffc);
  const pte = address => dv.getUint32(cell(address), true);
  const report = { moduleSha256: sha(bytes), memoryBytes: memory.buffer.byteLength,
    instances: 2, nativeWorkers: 1, globalsPerInstance: exported.added,
    checks: [], cpu: null, fps: null, originalRuns: 0, integrationComplete: false };
  const snapshot = async () => ({ memory: sha(view), globals: [globals(e), await peer('globals')] });
  const check = async (name, fn) => {
    try { await fn(); report.checks.push({ name, pass: true }); console.log('PASS ' + name); }
    catch (error) { report.checks.push({ name, pass: false, error: String(error.stack) }); console.error('FAIL ' + name + ': ' + error.message); }
  };
  async function unchanged(name, op, args, expected) {
    const before = await snapshot(), value = await peer(op, ...args), after = await snapshot();
    const observed = { value, memoryUnchanged: after.memory === before.memory,
      globalsUnchanged: JSON.stringify(after.globals, (_, v) => typeof v === 'bigint' ? String(v) : v) === JSON.stringify(before.globals, (_, v) => typeof v === 'bigint' ? String(v) : v),
      pte: pte(g), beforeMemory: before.memory, afterMemory: after.memory };
    report.checks.push({ name: name + ' observation', observation: observed });
    assert.equal(observed.memoryUnchanged, true, 'entire memory changed during refused publisher');
    assert.deepEqual(after.globals, before.globals, 'all globals in both instances');
    if (expected !== undefined) assert.equal(value, expected);
  }
  try {
    await ready; e.px_image(0x400000); await peer('px_image', 0x400000); e.px_thread(1); await peer('px_thread', 2);
    await check('first valid bind attempt to poison permanently closes legacy fallback', async () => {
      const cb = control + 0x1000; dv.setBigInt64(cb, -0x8000000000000000n, true);
      assert.equal(e.px_bind(cb), 0);
      const before = await snapshot(); assert.equal(e.px_publish(g, 0x1000, back, 4), 0);
      assert.deepEqual(await snapshot(), before);
      assert.equal(dv.getBigInt64(cb + 8, true), 0n);
    });
    await check('legacy actual publish, protect and clear preserve their return contracts', async () => {
      assert.equal(await peer('px_publish', g, 0x2000, back, 4), 1);
      assert.equal(pte(g), back | 0x804); assert.equal(pte(g + 0x1000), (back + 0x1000) | 0x804);
      assert.equal(await peer('px_protect', g + 1, 0x1000, 2), 4);
      assert.equal(pte(g), back | 0x802); assert.equal(pte(g + 0x1000), (back + 0x1000) | 0x802);
      assert.equal(await peer('px_clear', g, 0x2000), 1);
      assert.equal(pte(g), 0); assert.equal(pte(g + 0x1000), 0);
    });
    await check('legacy invalid publication and missing-page protection change no state', async () => {
      await unchanged('unaligned publish', 'px_publish', [g + 1, 0x1000, back, 4], 0);
      await unchanged('wrapping publish', 'px_publish', [0xfffff000, 0x2000, back, 4], 0);
      await unchanged('empty publish', 'px_publish', [g, 0, back, 4], 1);
      await unchanged('missing protection', 'px_protect', [g, 0x2000, 2], -1);
    });
    assert.equal(e.px_bind(control), 1); assert.equal(await peer('px_bind', control), 1);
    await check('nested mapping writers never spin under admission; peer map lock is untouched', async () => {
      assert.equal(await peer('px_writer_enter'), 1); e.px_map_lock();
      try {
        await unchanged('nested busy-map commit', 'px_commit', [g + 0x400000, 0x1000, 4], 0);
        await unchanged('nested busy-map decommit', 'px_decommit', [g + 0x400000, 0x1000], 0);
        await unchanged('nested busy-map release', 'px_release', [g + 0x400000], 0);
        await unchanged('nested busy-map reserve', 'px_reserve', [g + 0x400000, 0x1000, 4], 0);
        await unchanged('nested busy-map protection', 'px_vmprotect', [g + 0x400000, 0x1000, 2], -1);
        await unchanged('nested busy-map section', 'guest_section_reserve', [0x1000], 0);
      } finally { e.px_map_unlock(); assert.equal(await peer('px_writer_leave'), 1); }
      await unchanged('invalid bound protection', 'px_publish', [g, 0x1000, back, 0], 0);
      const a = g + 0x400000;
      assert.equal(await peer('px_reserve', a, 0x3000, 4), 1); assert.equal(pte(a), 0);
      assert.equal(await peer('px_release', a), 1);
    });
    await check('ordinary and nested actual publisher retains balanced outer writer ownership', async () => {
      assert.equal(await peer('px_writer_enter'), 1);
      assert.equal(await peer('px_publish', g, 0x1000, back, 4), 1);
      assert.equal(await peer('px_depth'), 1); assert.equal(dv.getBigInt64(control, true), 1n);
      assert.equal(e.px_reader_enter(), 0);
      assert.equal(await peer('px_writer_leave'), 1); assert.equal(dv.getBigInt64(control, true), 0n);
    });
    assert.equal(e.px_reader_enter(), 1);
    await check('exclusive read refuses ACTUAL publish with full memory and globals preserved', () =>
      unchanged('exclusive publish', 'px_publish', [g, 0x1000, replacement, 4], 0));
    await check('exclusive read refuses ACTUAL protect with full memory and globals preserved', () =>
      unchanged('exclusive protect', 'px_protect', [g, 0x1000, 2], -1));
    await check('exclusive read refuses ACTUAL clear with full memory and globals preserved', () =>
      unchanged('exclusive clear', 'px_clear', [g, 0x1000], 0));
    await check('actual complete mapping callers refuse before backing/records/reservations change', async () => {
      await unchanged('contested Win32 reserve and commit', 'px_alloc_sparse', [0,0x3000,0x3000,4], 0);
      await unchanged('contested direct protection', 'px_direct_protect', [0x500000,0x1000,r.BASE.GUEST_BASE+0x100000,2], 0);
      await unchanged('contested reserve and commit', 'px_alloc_committed', [0x3000], 0);
      await unchanged('contested speculative commit', 'px_commit', [g + 0x400000, 0x3000, 4], 0);
      await unchanged('contested decommit', 'px_decommit', [g, 0x1000], 0);
      await unchanged('contested release', 'px_release', [g], 0);
      await unchanged('contested protect', 'px_vmprotect', [g, 0x1000, 2], -1);
      await unchanged('contested rollback', 'px_rollback', [0, g, 0x1000], 0);
      await unchanged('contested section commit', 'guest_section_commit', [g, 0, 0x1000, 4], 0);
      await unchanged('contested section free', 'guest_section_free', [g], 0);
    });
    await check('two-native-executor race: actual publisher cannot change mapping while exclusive read is held', async () => {
      // Start the native publisher and read on the other executor before joining.
      // A held exclusive interval removes scheduler-dependent race outcomes.
      const before = pte(g), publication = peer('px_publish', g, 0x100000, back, 4);
      const beforeRead = e.px_span(g, 8, e.px_exclusive());
      const value = await publication, afterRead = e.px_span(g, 8, e.px_exclusive());
      report.race = { beforePte: before, afterPte: pte(g), beforeRead, afterRead, publisherResult: value };
      assert.equal(value, 0); assert.equal(pte(g), before); assert.equal(afterRead, beforeRead);
    });
    assert.equal(e.px_reader_leave(), 1);
    await check('fresh reader detects replaced/cleared backing; stale addresses are not proof', async () => {
      assert.equal(await peer('px_publish', g, 0x1000, back, 4), 1);
      dv.setUint32(back, 32, true); dv.setUint32(back + 4, 17, true);
      assert.equal(e.px_reader_enter(), 1);
      assert.equal(e.px_read(g, g, g + 0x1000, back, e.px_exclusive()), (17n << 32n) | 32n);
      assert.equal(e.px_reader_leave(), 1);
      assert.equal(await peer('px_publish', g, 0x1000, replacement, 4), 1);
      assert.equal(e.px_reader_enter(), 1);
      assert.equal(e.px_read(g, g, g + 0x1000, back, e.px_exclusive()), 0n);
      assert.equal(e.px_reader_leave(), 1);
      await peer('px_clear', g, 0x1000);
      assert.equal(e.px_reader_enter(), 1); assert.equal(e.px_span(g, 8, e.px_exclusive()), 0);
      assert.equal(e.px_reader_leave(), 1);
    });
    await check('ordinary production commit/decommit/recommit/protect/release and nested writers', async () => {
      const a = g + 0x400000;
      assert.equal(await peer('px_commit', a, 0x3000, 4), a);
      const originalBack = pte(a) & 0xfffff000; dv.setUint32(originalBack, 0x76543210, true);
      assert.equal(e.px_reader_enter(), 1);
      try {
        await unchanged('live contested decommit', 'px_decommit', [a, 0x1000], 0);
        await unchanged('live contested release', 'px_release', [a], 0);
        await unchanged('live contested protection', 'px_vmprotect', [a, 0x1000, 2], -1);
      } finally { assert.equal(e.px_reader_leave(), 1); }
      assert.equal(await peer('px_writer_enter'), 1);
      assert.equal(await peer('px_decommit', a, 0x1000), 1);
      assert.equal(pte(a), 0); assert.equal(dv.getUint32(originalBack, true), 0);
      assert.equal(await peer('px_depth'), 1);
      assert.equal(await peer('px_commit', a, 0x1000, 4), a);
      assert.equal(pte(a) & 0xfffff000, originalBack);
      assert.equal(await peer('px_vmprotect', a, 0x3000, 2), 4);
      assert.equal(await peer('px_release', a), 1);
      assert.equal(pte(a), 0); assert.equal(await peer('px_depth'), 1);
      assert.equal(await peer('px_writer_leave'), 1);
      assert.equal(dv.getBigInt64(control, true), 0n);
    });
    await check('complete island commit plans before changing old pages or allocating new backing', async () => {
      const a = g + 0x800000;
      assert.equal(await peer('px_commit', a + 0x1000, 0x1000, 4), a + 0x1000);
      const old = pte(a + 0x1000) & 0xfffff000; dv.setUint32(old, 0x12345678, true);
      assert.equal(await peer('px_commit', a, 0x3000, 4), a);
      assert.equal(pte(a + 0x1000) & 0xfffff000, old); assert.equal(dv.getUint32(old, true), 0x12345678);
      assert.notEqual(pte(a) & 0xfffff000, old); assert.notEqual(pte(a + 0x2000) & 0xfffff000, old);
      assert.equal(await peer('px_rollback', 0, a, 0x3000), 1);
    });
    await check('late-island OOM and split refusal preserve all memory and both global sets', async () => {
      const state = r.BASE.VIRTUAL_MAP_STATE, table = r.BASE.VIRTUAL_MAP_TABLE;
      const savedState = Buffer.from(view.subarray(state, state + 32));
      const savedTable = Buffer.from(view.subarray(table, table + 48));
      const a = g + 0xc00000, pool = r.SIZE.VIRTUAL_BACKING_BASE;
      // Only one free page, but the request has two missing islands. Its old
      // island is decommitted, so an eager republish would be observable too.
      dv.setUint32(state, 2, true);
      for (const [i, base, size, backing] of [[0, 0x50000000, pool - 0x2000, back + 0x1000], [1, a + 0x1000, 0x1000, back + pool - 0x1000]]) {
        [base, size, backing, 4].forEach((v, j) => dv.setUint32(table + i * 16 + j * 4, v, true));
      }
      try {
        await unchanged('whole request OOM', 'px_commit', [a, 0x3000, 4], 0);
        await unchanged('Win32 reserve and commit OOM', 'px_alloc_sparse', [0,0x3000,0x3000,4], 0);
        await unchanged('reserve and commit OOM', 'px_alloc_committed', [0x3000], 0);
        await unchanged('split OOM', 'px_split', [a, 0x3000, 4], 0);
        await unchanged('rollback invalid checkpoint', 'px_rollback', [3, a, 0x3000], 0);
      } finally { view.set(savedTable, table); view.set(savedState, state); }
    });
    await check('section reserve, recommit and protection form one admitted operation', async () => {
      const a = await peer('guest_section_reserve', 0x5000); assert(a);
      assert.equal(await peer('guest_section_commit', a, 0x1000, 0x1000, 2), a + 0x1000);
      const old = pte(a + 0x1000) & 0xfffff000; dv.setUint32(old, 0x55667788, true);
      assert.equal(await peer('px_decommit', a + 0x1000, 0x1000), 1);
      assert.equal(await peer('guest_section_commit', a, 0, 0x5000, 4), a);
      for (let off=0; off<0x5000; off+=0x1000) assert.equal(pte(a+off)&0x7ff, 4);
      assert.equal(pte(a + 0x1000) & 0xfffff000, old); assert.equal(dv.getUint32(old, true), 0);
      assert.equal(e.px_reader_enter(), 1);
      await unchanged('live section contested commit', 'guest_section_commit', [a, 0, 0x5000, 4], 0);
      await unchanged('live section contested free', 'guest_section_free', [a], 0);
      await unchanged('contested section reserve', 'guest_section_reserve', [0x1000], 0);
      assert.equal(e.px_reader_leave(), 1);
      assert.equal(await peer('guest_section_free', a), 1); assert.equal(pte(a), 0);
    });
    await check('malformed later view extent refuses before any section release', async () => {
      const a = await peer('guest_section_reserve', 0x3000), registry=r.BASE.MAPPED_VIEW_TABLE;
      assert(a); assert.equal(await peer('guest_section_commit', a, 0, 0x1000, 4), a);
      const saved = view.slice(registry, registry + 24);
      try {
        dv.setUint32(registry + 16, 0xfffff000, true); dv.setUint32(registry + 20, 0x2000, true); dv.setUint32(registry, 2, true);
        await unchanged('malformed later view', 'guest_section_free', [a], 0);
      } finally { view.set(saved, registry); }
      assert.equal(await peer('guest_section_free', a), 1);
    });
    await check('actual ring allocation and complete alias validation precede destructive cleanup', async () => {
      const input=0x500000, output=input+8, bytes=input+16;
      const wa = address => address - 0x400000 + r.BASE.GUEST_BASE;
      dv.setUint32(wa(input), 2, true);
      assert.equal(e.px_reader_enter(), 1);
      await unchanged('contested ring allocation', 'px_ring_alloc', [input,4,output,4,bytes], 8);
      assert.equal(e.px_reader_leave(), 1);
      assert.equal(await peer('px_ring_alloc', input,4,output,4,bytes), 0);
      const a=dv.getUint32(wa(output),true), old=pte(a+0x3000);assert(a);assert.equal(dv.getUint32(wa(bytes),true),4);
      assert.equal(pte(a),pte(a+0x2000));assert.equal(pte(a+0x1000),old);
      dv.setUint32(wa(input),a,true);dv.setUint32(cell(a+0x3000),0,true);
      await unchanged('last alias malformed', 'px_ring_free', [input,4,bytes], 87);
      assert.equal(pte(a+0x2000),pte(a));dv.setUint32(cell(a+0x3000),old,true);
      assert.equal(e.px_reader_enter(), 1);
      await unchanged('contested ring cleanup', 'px_ring_free', [input,4,bytes], 8);
      assert.equal(e.px_reader_leave(), 1);
      assert.equal(await peer('px_ring_free',input,4,bytes),0);assert.equal(pte(a),0);assert.equal(pte(a+0x2000),0);
    });
    await check('DLL group validates later rows before clearing any earlier image, row or auto-root', async () => {
      const table=r.BASE.DLL_TABLE, life=r.BASE.DLL_LIFECYCLE_TABLE, count=r.BASE.DLL_SHARED;
      const savedCount=dv.getUint32(count,true), rows=Buffer.from(view.subarray(table,table+64)), lives=Buffer.from(view.subarray(life,life+128));
      dv.setUint32(count,2,true);
      for(let i=0;i<2;i++){
        const base=0x600000+i*0x10000;
        [base,0x1000].forEach((v,j)=>dv.setUint32(table+i*32+j*4,v,true));
        for(const [off,v]of [[0,3],[4,10+i],[32,0],[40,0x1000],[44,77]])dv.setUint32(life+i*64+off,v,true);
        dv.setUint32(base-0x400000+r.BASE.GUEST_BASE,0xfeed0000+i,true);
      }
      try {
        dv.setUint32(life+64+40,0x1001,true);
        await unchanged('malformed second DLL row', 'finish_dll_group_locked',[3n,77],0);
        dv.setUint32(life+64+40,0x1000,true);
        assert.equal(e.px_reader_enter(),1);
        await unchanged('contested direct DLL row','finish_dll_unload_locked',[0,10,77],0);
        await unchanged('contested DLL group','finish_dll_group_locked',[3n,77],0);
        assert.equal(e.px_reader_leave(),1);
        assert.equal(await peer('finish_dll_group_locked',3n,77),1);
        assert.equal(dv.getUint32(life,true),0);assert.equal(dv.getUint32(life+64,true),0);
        for(let i=0;i<2;i++)assert.equal(dv.getUint32(0x600000+i*0x10000-0x400000+r.BASE.GUEST_BASE,true),0);
      } finally { view.set(rows,table);view.set(lives,life);dv.setUint32(count,savedCount,true); }
    });
    await check('detached production writer never falls back to legacy; rebind consumes a fresh ticket', async () => {
      assert.equal(await peer('px_detach'), 1);
      await unchanged('detached publication', 'px_publish', [g, 0x1000, back, 4], 0);
      await unchanged('detached mapping commit', 'px_commit', [g + 0x400000, 0x1000, 4], 0);
      const saved = await peer('globals'), issued = dv.getBigInt64(control + 8, true);
      assert.equal(await peer('px_bind', control), 1); assert.equal(dv.getBigInt64(control + 8, true), issued + 1n);
      assert.equal(await peer('px_detach'), 1);
      assert.equal(await peer('restoreGlobals', saved), true);
      await unchanged('restored detached instance', 'px_publish', [g, 0x1000, back, 4], 0);
      await unchanged('restored detached commit', 'px_commit', [g + 0x400000, 0x1000, 4], 0);
      assert.equal(await peer('px_bind', control), 1); assert.equal(dv.getBigInt64(control + 8, true), issued + 2n);
    });
    await check('trap retains ownership and peer poison prevents further publication', async () => {
      await assert.rejects(peer('px_trap'), /unreachable/);
      assert.equal(dv.getBigInt64(control, true), 1n); assert.equal(e.px_reader_enter(), 0);
      e.px_abandon(); assert(dv.getBigInt64(control, true) < 0n);
      await unchanged('poisoned publisher', 'px_publish', [g, 0x1000, back, 4], 0);
      await unchanged('poisoned mapping', 'px_commit', [g + 0x400000, 0x1000, 4], 0);
      const word = dv.getBigInt64(control, true), issued = dv.getBigInt64(control + 8, true);
      assert.equal(await peer('quit'), 'quit'); await exit;
      assert.equal(e.px_reader_enter(), 0); assert.equal(e.px_publish(g, 0x1000, back, 4), 0);
      assert.equal(dv.getBigInt64(control, true), word); assert.equal(dv.getBigInt64(control + 8, true), issued);
      report.deadPeerRetainsPoisonAndCount = true;
    });
  } finally {
    if (!exited) { assert.equal(await peer('quit'), 'quit'); await exit; }
    report.peerJoined = true; report.inputsHeld = 0;
    report.failures = report.checks.filter(x => x.pass === false).length;
    if (emit) write(path.join(emit, 'acceptance.json'), report);
  }
  assert.equal(report.failures, 0, 'page publisher integration acceptance remains unmet');
}
module.exports = { transform };
