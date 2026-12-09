#!/usr/bin/env node
'use strict';

// Actual production Global allocation/tag/query/claim/free, two instances, ONE fixed shared
// 512 MiB memory, native peer. No game/media/run-folder dependency. Imports
// throw: an admitted allocator cannot escape through a callback or paging.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { Worker, isMainThread, parentPort, workerData } = require('node:worker_threads');
const sha = b => crypto.createHash('sha256').update(b).digest('hex');
// $heap_alloc's miss summary is a cache over the free list (derivable, pinned
// address-for-address by test-heap-miss-index.js). Every setup() forgets it,
// and the exact-delta comparisons below leave it and its skip counter out.
const MISS_SUMMARY = ['heap_stat_miss_skips', 'heap_fl_known', 'heap_fl_head', 'heap_fl_count', 'heap_fl_floor',
  'heap_fl_top0', 'heap_fl_top1', 'heap_fl_top2', 'heap_fl_top3'];
const fields = ['image_base', 'heap_ptr', 'heap_end', 'heap_arena_record', 'free_list',
  'heap_large_free', 'reg_base', 'last_error', 'heap_stat_allocs', 'heap_stat_frees', 'heap_stat_steps', 'heap_stat_misses', 'heap_stat_miss_steps', 'heap_arena_hint',
  ...Array.from({ length: 31 }, (_, i) => 'heap_bin' + i), ...MISS_SUMMARY];
const type = f => f === 'heap_stat_steps' || f === 'heap_stat_miss_steps' || f.startsWith('heap_bin') || f.startsWith('heap_fl_top') ? 'i64' : 'i32';
const ops = ['bind', 'writer_enter', 'writer_leave', 'reader_enter', 'reader_leave', 'exclusive', 'detach', 'abandon'];
const extra = ops.map(n => `(export "dw_${n}" (func $hx_${n}))`).join('\n') +
  fields.map(f => `(func (export "dw_get_${f}") (result ${type(f)}) (global.get $${f}))
    (func (export "dw_set_${f}") (param $v ${type(f)}) (global.set $${f} (local.get $v)))`).join('\n') + `
  (export "hg_query" (func $heap_global_block_size))
  (export "hg_mark" (func $heap_global_mark))
  (export "hg_free" (func $heap_global_free))
  (export "hg_alloc" (func $heap_alloc))
  (export "hg_checked_free" (func $heap_free_impl))
  (export "hg_claim_alloc" (func $hp_direct_claim_apply))
  (func (export "hg_large") (result i32) (global.get $HEAP_LARGE))
  ${['Alloc','Free','Size','ReAlloc','Lock','Unlock'].map(n=>    `(func (export "api_${n}") (param $a i32) (param $b i32) (param $c i32) (result i32)
      (call $handle_Global${n} (local.get $a) (local.get $b) (local.get $c)
        (i32.const 0) (i32.const 0) (i32.const 0))
      (i32.load (global.get $reg_base)))`).join('\n')}
  ${['Alloc','Free','ReAlloc','Size','Handle','Lock','Unlock'].map(n=>
    `(func (export "api_Local${n}") (param $a i32) (param $b i32) (param $c i32) (result i32)
      (call $handle_Local${n} (local.get $a) (local.get $b) (local.get $c)
        (i32.const 0) (i32.const 0) (i32.const 0))
      (i32.load (global.get $reg_base)))`).join('\n')}
  ${['Alloc','Free','ReAlloc','Size','Create','Destroy'].map(n=>
    `(func (export "api_Heap${n}") (param $a i32) (param $b i32) (param $c i32) (param $d i32) (result i32)
      (call $handle_Heap${n} (local.get $a) (local.get $b) (local.get $c)
        (local.get $d) (i32.const 0) (i32.const 0))
      (i32.load (global.get $reg_base)))`).join('\n')}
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
      else if (m.op === 'race') {
        const gate=new Int32Array(workerData.gate);
        assert.equal(e.dw_writer_enter(),1);
        Atomics.store(gate,0,1); Atomics.notify(gate,0);
        while(Atomics.load(gate,1)===0) Atomics.wait(gate,1,0,5000);
        value=m.args[1] === 'free' ? e.hg_free(m.args[0]) : e.hg_query(m.args[0],1);
        assert.equal(e.dw_writer_leave(),1);
      } else if (m.op === 'restoreGlobals') {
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

async function main(reallocation = false, localCases = null, family = null) {
  assert.match(process.versions.node, /^24\./);
  const { compileSrcWasm } = require('./compile-src');
  const { watxSourceClosure } = require('../tools/watx-closure');
  const { gexport } = require('../tools/wasm-replay/gexport');
  const r = require('../lib/region-map.generated');
  const root = path.join(__dirname, '..');
  // Seal proof-before-mutation and the precise query/writer boundary.
  const source = fs.readFileSync(root + '/src/10-helpers.wat', 'utf8');
  const transition = source.split('  (func $hg_transition ')[1].split('  ;; Complete pure resident proof')[0];
  assert.deepEqual([...transition.matchAll(/\(call\s+(\$[^\s()]+)/g)].map(m=>m[1]),
    ['$hx_reader_enter','$hg_apply','$hx_reader_leave','$hx_publication_enter','$hg_apply','$hx_publication_leave']);
  const apply = source.split('  (func $hg_apply ')[1].split('  ;; Small-block bins')[0];
  assert.deepEqual([...new Set([...apply.matchAll(/\(call\s+(\$[^\s()]+)/g)].map(m=>m[1]))].sort(),
    ['$heap_validation_plan','$hp_direct_apply','$hp_direct_span','$hp_bin_push'].sort());
  assert.doesNotMatch(apply,/\$g2w|\$host_|\$lock_|\((?:call_indirect|return_call|memory\.grow|[if]\d+\.atomic\.wait)\b/);
  assert.doesNotMatch(apply.split('    (if (i32.eqz (local.get $kind)) (then')[0],
    /\((?:global\.set|memory\.(?:copy|fill)|[if]\d+\.(?:store|atomic\.(?:store|rmw)))/);
  const afterClaim=apply.split('    ;; Successful claim:')[1]; assert(afterClaim);
  assert.doesNotMatch(afterClaim,/\(return\b|\$hp_direct_span|\$heap_validation_plan|\$hx_|\$hp_direct_apply/);
  if (reallocation) {
    const tx = source.split('  (func $hgr_transition ')[1].split('  (func $hgr_apply ')[0];
    assert.deepEqual([...tx.matchAll(/\(call\s+(\$[^\s()]+)/g)].map(m=>m[1]),
      ['$hx_publication_enter','$hgr_apply','$hx_publication_leave']);
    const body = source.split('  (func $hgr_apply ')[1].split('  ;; Resident fixed Local APIs:')[0].split('  ;; Active resource-lookup')[0];
    assert.deepEqual([...new Set([...body.matchAll(/\(call\s+(\$[^\s()]+)/g)].map(m=>m[1]))].sort(),
      ['$heap_validation_plan','$hp_direct_span','$hp_direct_claim_apply','$hp_bin_push'].sort());
    assert.doesNotMatch(body,/\$g2w|\$host_|\$hx_|\((?:call_indirect|return_call|memory\.grow|[if]\d+\.atomic\.wait)\b/);
    const committed = body.split('    ;; Claim AND allocation committed.')[1]; assert(committed);
    assert.doesNotMatch(committed,/\(return\b|\$hp_direct_span|\$heap_validation_plan|\$hp_direct_claim_apply/);
    const allocation = source.split('  (func $hp_direct_claim_apply ')[1].split('  ;; Nonfailing apply ONLY')[0];
    const applied = allocation.split('    ;; Apply has no fallible calls')[1]; assert(applied);
    assert.doesNotMatch(applied,/\$hp_direct_span|\$hp_member|\$heap_validation_plan|\$hx_|\(return \(i32.const 0\)\)/);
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
  const gate = new SharedArrayBuffer(8);
  const worker = new Worker(__filename, { workerData: { module, memory, gate } });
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
  const regs = e.dw_get_reg_base();
  const control = r.BASE.VIRTUAL_BACKING_BASE + 0x1000000;
  const report = { moduleSha256: sha(bytes), memoryBytes: memory.buffer.byteLength,
    instances: 2, nativeWorkers: 1, globalsPerInstance: exported.added, checks: [],
    cpu: null, fps: null, originalRuns: 0, compactorAdmissionEnabled: false };
  const cached = new Set();
  const strip = g => Object.fromEntries(Object.entries(g).filter(([n]) => !cached.has(n)));
  const globalsBoth = async () => [strip(globals(e)), strip(await peer('globals'))];
  // Exact full-memory checks against ONE retained copy of the 512 MiB memory:
  // capture() is a memcpy and assertMemory() a memcmp of every byte outside
  // the expected patches plus the patches themselves. This used to be three
  // SHA-256 passes over 512 MiB per API call, which alone put this harness and
  // its two callers over the 300 s CI cap at three tests per runner (CI run
  // 48225662416: test-heap-api-composite-transactions killed at 300 s).
  // Buffer views: Buffer#copy/#equals are a plain memcpy/memcmp (~3x faster
  // than the generic Uint8Array paths over a SharedArrayBuffer).
  const mem = Buffer.from(memory.buffer), shadow = Buffer.alloc(mem.length);
  const capture = () => { mem.copy(shadow); };
  function firstDiff(a, b, at) { let i = 0; while (i < a.length && a[i] === b[i]) i++; return '0x' + (at + i).toString(16); }
  function region(a, b, at, what) {
    if (!a.equals(b)) assert.fail(`${what} at ${firstDiff(a, b, at)}`);
  }
  function assertMemory(patches, message) {
    let pos = 0;
    for (const [at, b] of [...patches].sort((x, y) => x[0] - y[0])) {
      assert(at >= pos, message + ': overlapping expected patches');
      region(mem.subarray(pos, at), shadow.subarray(pos, at), pos, message + ': unexpected change');
      region(mem.subarray(at, at + b.length), b, at, message + ': patch differs');
      pos = at + b.length;
    }
    region(mem.subarray(pos), shadow.subarray(pos), pos, message + ': unexpected change');
  }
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
      heap_stat_steps: 0n, heap_stat_misses: 0, heap_stat_miss_steps: 0n, heap_arena_hint: 0, reg_base: regs, last_error: 0x13572468, heap_fl_known: 0 })) {
      e['dw_set_' + f](v); await peer('dw_set_' + f, v);
    }
    u32(regs,0x76543210); u32(regs+16,0x100000);
    for (let i = 0; i < 31; i++) { e.dw_bin_set(i, 0n); await peer('dw_bin_set', i, 0n); }
  }
  async function unchanged(name, op, args = [], expected = 0) {
    capture();
    const before = await globalsBoth(), value = await peer(op, ...args);
    assertMemory([], name + ': all memory');
    assert.deepEqual(await globalsBoth(), before, name + ': every global in BOTH instances');
    assert.equal(value, op === 'hg_mark' ? undefined : expected, name);
    report.checks.push({ name, pass: true, memoryUnchanged: true, bothInstancesAllGlobalsUnchanged: true });
  }
  const word = (at, v) => { const b = Buffer.alloc(4); b.writeUInt32LE(v >>> 0); return [at, b]; };
  const names = {};
  async function mutation(name, op, args, expected, patches, changed, instance = 1) {
    capture();
    const expectedGlobals = (await globalsBoth()).map(g => ({ ...g }));
    for (const [f, v] of Object.entries(changed)) expectedGlobals[instance][names[f]] = v;
    assert.equal(instance === 0 ? e[op](...args) : await peer(op, ...args), expected);
    assertMemory(patches, name + ': exact full memory delta');
    assert.deepEqual(await globalsBoth(), expectedGlobals, name + ': exact full globals delta');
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
    for (const f of MISS_SUMMARY) cached.add(names[f]);
    const p = base + 4, bin = (head, tail = head) => BigInt(head) | (BigInt(tail) << 32n);
    async function api(label, name, args, expected, patches=[], changed={}, instance=1) {
      u32(regs,0x76543210); u32(regs+16,0x100000);
      await mutation(label, 'api_'+name, [...args,...Array((name.startsWith('Heap')?4:3)-args.length).fill(0)], expected,
        [...patches,word(regs,expected),word(regs+16,0x100000+(name.startsWith('Heap')?(name==='HeapReAlloc'?20:name==='HeapDestroy'?8:16):(name.replace(/^Local/,'')==='Alloc'?12:name.replace(/^Local/,'')==='ReAlloc'?16:8)))],changed,instance);
    }
    async function refuse(label, ptr=p) {
      await unchanged(label+' mark','hg_mark',[ptr],undefined);
      await unchanged(label+' query','hg_query',[ptr,0]);
      await unchanged(label+' claim','hg_query',[ptr,1]);
      await unchanged(label+' free','hg_free',[ptr]);
      await api(label+' GlobalAlloc','Alloc',[0,40],0);
      await api(label+' GlobalFree','Free',[ptr],ptr,[],{last_error:6});
      await api(label+' GlobalSize','Size',[ptr],0,[],{last_error:6});
      if (reallocation) for (const size of [0,28,60,700])
        await api(label+' GlobalReAlloc '+size,'ReAlloc',[ptr,size,64],0,[],{last_error:6});
    }
    if (localCases) await localCases({ e, peer, setup, api, unchanged, mutation, check,
      view, dv, u32, word, wa, base, p, rec, table, regs, control, bin, capture, assertMemory, report, globals });
    else {
    await check('never-bound production Global handlers retain legacy tag size free reuse behavior',async()=>{
      await setup([],0);
      await api('legacy GlobalAlloc','Alloc',[64,28],p,
        [word(wa(base),33),word(rec+8,base+32),word(rec+12,32)],
        {heap_ptr:base+32,heap_stat_allocs:1,heap_stat_misses:1,heap_arena_hint:rec});
      assert.equal(await peer('hg_query',p,0),32);
      await api('legacy size','Size',[p],28);
      await api('legacy free','Free',[p],0,
        [word(wa(base),32),word(wa(base)+4,0),word(rec+12,0)],
        {heap_bin2:bin(base),heap_stat_frees:1});
    });
    await setup([],0);
    assert.equal(e.dw_bind(control),1); assert.equal(await peer('dw_bind',control),1);
    if (reallocation) {
      await check('GlobalReAlloc fitting zero and smaller sizes keep full extent payload and tag',async()=>{
        for(const size of [0,1,20,28])for(const flags of [0,64]){
          await setup([33,25],56);view.fill(0x78,wa(p),wa(base+32));
          await api('fitting '+size+'/'+flags,'ReAlloc',[p,size,flags],p);
        }
      });
      await check('GlobalReAlloc bump claim copy free and remark is one exact transaction',async()=>{
        for(const flags of [0,64]){
          await setup([33],32);view.fill(0x58,wa(p),wa(base+32));view.fill(0x77,wa(base+32),wa(base+112));
          const payload=Buffer.alloc(60,flags?0:0x77);payload.fill(0x58,0,28);
          await api('bump growth '+flags,'ReAlloc',[p,60,flags],base+36,
            [word(wa(base),32),word(wa(base)+4,0),word(wa(base+32),65),[wa(base+36),payload],word(rec+8,base+96),word(rec+12,64)],
            {heap_ptr:base+96,heap_bin2:bin(base),heap_stat_allocs:1,heap_stat_frees:1});
          await unchanged('old handle retired '+flags,'hg_query',[p,0]);
          await unchanged('new handle marked '+flags,'hg_query',[base+36,0],64);
          // Reuse the old address, with deterministic zeroing and new tag.
          await api('old address explicit new ownership '+flags,'Alloc',[0,28],p,
            [word(wa(base),33),[wa(p),Buffer.alloc(28)],word(rec+12,96)],
            {heap_bin2:0n,heap_stat_allocs:2,heap_stat_steps:3n});
        }
      });
      await check('GlobalReAlloc complete bin split short remainder and ordinary flush plans',async()=>{
        await setup([25,128,16],24);await peer('dw_bin_set',14,bin(base+24));await peer('dw_bin_set',0,bin(base+152));
        view.fill(0x29,wa(p),wa(base+24));view.fill(0x86,wa(base+24)+8,wa(base+152));
        const payload=Buffer.alloc(60);payload.fill(0x29,0,20);
        await api('larger bin split','ReAlloc',[p,60,0],base+92,
          [word(wa(base),24),word(wa(base)+4,0),word(wa(base+24),64),word(wa(base+24)+4,0),word(wa(base+88),65),[wa(base+92),payload],word(rec+12,64)],
          {heap_bin14:0n,heap_bin6:bin(base+24),heap_bin1:bin(base),heap_stat_allocs:1,heap_stat_frees:1,heap_stat_steps:9n});
        await setup([25,40,40],24);u32(wa(base+24)+4,base+64);await peer('dw_bin_set',3,bin(base+24,base+64));
        view.fill(0x31,wa(p),wa(base+24));view.fill(0x96,wa(base+24)+8,wa(base+64));
        const full=Buffer.alloc(36);full.fill(0x31,0,20);
        await api('short bin remainder','ReAlloc',[p,28,64],base+28,
          [word(wa(base),24),word(wa(base)+4,0),word(wa(base+24),41),[wa(base+28),full],word(rec+12,40)],
          {heap_bin3:bin(base+64),heap_bin1:bin(base),heap_stat_allocs:1,heap_stat_frees:1,heap_stat_steps:9n});
        await setup([321,1024,24],320,base+320);await peer('dw_bin_set',1,bin(base+1344));
        view.fill(0x41,wa(p),wa(base+320));view.fill(0x82,wa(base+320)+8,wa(base+1344));
        const ordinary=Buffer.alloc(700);ordinary.fill(0x41,0,316);
        await api('ordinary split flush','ReAlloc',[p,700,0],base+644,
          [word(wa(base),320),word(wa(base)+4,base+1344),word(wa(base+320),320),word(wa(base+640),705),[wa(base+644),ordinary],word(wa(base+1344)+4,base+320),word(rec+12,704)],
          {free_list:base,heap_bin1:0n,heap_stat_allocs:1,heap_stat_frees:1,heap_stat_steps:9n});
        await setup([321,704],320,base+320);view.fill(0x42,wa(p),wa(base+320));
        const exact=Buffer.alloc(700);exact.fill(0x42,0,316);
        await api('ordinary exact removal','ReAlloc',[p,700,64],base+324,
          [word(wa(base),320),word(wa(base)+4,0),word(wa(base+320),705),[wa(base+324),exact],word(rec+12,704)],
          {free_list:base,heap_stat_allocs:1,heap_stat_frees:1,heap_stat_steps:4n});
      });
      await check('GlobalReAlloc old charge may belong to a noncurrent resident arena',async()=>{
        await setup([129],128);const other=base+0x10000,rr=rec+16;u32(table,2);
        [other,other+0x10000,other,0].forEach((v,i)=>u32(rr+i*4,v));
        for(const [f,v]of Object.entries({heap_ptr:other,heap_end:other+0x10000,heap_arena_record:rr}))await peer('dw_set_'+f,v);
        view.fill(0x36,wa(p),wa(base+128));const payload=Buffer.alloc(300);payload.fill(0x36,0,124);
        await api('cross arena charge','ReAlloc',[p,300,64],other+4,
          [word(wa(base),128),word(wa(base)+4,0),word(wa(other),305),[wa(other+4),payload],word(rec+12,0),word(rr+8,other+304),word(rr+12,304)],
          {heap_ptr:other+304,heap_bin14:bin(base),heap_stat_allocs:1,heap_stat_frees:1});
      });
      await check('GlobalReAlloc unsupported ownership flags and capacity refuse before claim',async()=>{
        for(const flags of [2,0x80,0x82,1,0x100,0x8000,-1])for(const size of [0,28,60]){
          await setup([33],32);await api('unsupported flags '+flags+'/'+size,'ReAlloc',[p,size,flags],0,[],{last_error:6});
        }
        for(const ptr of [0,1,p+1,p+8,base,0xfffffff4]){
          await setup([33],32);await api('invalid realloc pointer '+ptr,'ReAlloc',[ptr,60,64],0,[],{last_error:6});
        }
        await setup([32],32);await api('untagged owned allocation','ReAlloc',[p,60,64],0,[],{last_error:6});
        await setup([33],32,0,32);await api('no refill after claim','ReAlloc',[p,60,64],0,[],{last_error:6});
        for(const size of [0x7ffffff1,0xffffffff,e.hg_large()]){
          await setup([33],32);await api('unadmitted size '+size,'ReAlloc',[p,size,64],0,[],{last_error:6});
        }
        await setup([33],32);assert.equal(await peer('dw_writer_enter'),1);
        await unchanged('precommit allocation CAS failure preserves entire allocator','hg_claim_alloc',[0,60,wa(base),65]);
        assert.equal(await peer('dw_writer_leave'),1);
        for(const owner of ['dw_reader_enter','dw_writer_enter']){
          await setup([33],32);assert.equal(await peer(owner),1);assert.equal(await peer(owner),1);
          await api('nested caller '+owner,'ReAlloc',[p,60,64],0,[],{last_error:6});
          assert.equal(await peer('dw_depth'),2);const leave=owner.replace('enter','leave');assert.equal(await peer(leave),1);assert.equal(await peer(leave),1);
        }
        await setup([33],32);assert.equal(e.dw_reader_enter(),1);
        await api('actual peer reader contention','ReAlloc',[p,60,64],0,[],{last_error:6});assert.equal(e.dw_reader_leave(),1);
        // A peer writer is NOT an ownership lock. Private ownership remains an
        // explicit precondition; prove only a fitting owned operation here.
        assert.equal(e.dw_writer_enter(),1);await api('peer writer does not imply exclusion','ReAlloc',[p,28,0],p);assert.equal(e.dw_writer_leave(),1);
      });
    }
    await check('production GlobalAlloc publishes zeroed requested bytes and tag in one writer transaction',async()=>{
      for(const size of [0,1,12,13,28,253,300]) {
        await setup([],0); const need=Math.max(16,(size+11)&~7);
        view.fill(0x5a,wa(base),wa(base)+need);
        await api('bump alloc '+size,'Alloc',[64,size],p,
          [word(wa(base),need|1),[wa(p),Buffer.alloc(size)],word(rec+8,base+need),word(rec+12,need)],
          {heap_ptr:base+need,heap_stat_allocs:1});
        await unchanged('tagged exact size '+size,'hg_query',[p,0],need);
        await api('GlobalSize usable '+size,'Size',[p],need-4);
        await api('GlobalLock exact query '+size,'Lock',[p],p);
        await api('GlobalUnlock query '+size,'Unlock',[p],1);
      }
    });
    await check('mark requires exact live owned allocation and preserves complete successor',async()=>{
      await setup([32,24],56);view.fill(0x71,wa(p),wa(base+32));view.fill(0x83,wa(base+36),wa(base+56));
      await mutation('standalone mark live','hg_mark',[p],undefined,[word(wa(base),33)],{});
      await unchanged('idempotent mark','hg_mark',[p],undefined);
      await unchanged('query tagged','hg_query',[p,0],32);
      await mutation('claim exact once','hg_query',[p,1],32,[word(wa(base),32)],{});
      await unchanged('claim twice','hg_query',[p,1]);
      await unchanged('query claimed','hg_query',[p,0]);
      await mutation('remark explicit owned claimed-live','hg_mark',[p],undefined,[word(wa(base),33)],{});
      await mutation('generic cannot steal tag','hg_checked_free',[p,0],0,[],{});
    });
    await check('composite GlobalFree claims then publishes bin or ordinary member with exact charge',async()=>{
      for(const size of [16,24,32,256,264,512]){
        await setup([size|1,24],size+24);view.fill(0x39,wa(p),wa(base+size));
        const changed={heap_stat_frees:1}; if(size<=256)changed['heap_bin'+((size>>3)-2)]=bin(base);else changed.free_list=base;
        await api('composite free '+size,'Free',[p],0,
          [word(wa(base),size),word(wa(base)+4,0),word(rec+12,24)],changed);
        await unchanged('invalid double free '+size,'hg_free',[p]);
        await api('doublefree handler '+size,'Free',[p],p,[],{last_error:6});
        await unchanged('query freed '+size,'hg_query',[p,0]);
        await unchanged('cannot remark freed '+size,'hg_mark',[p],undefined);
      }
      await setup([33,32,24],56);await peer('dw_bin_set',2,bin(base+32));
      await mutation('free prepends preserves exact tail','hg_free',[p],1,
        [word(wa(base),32),word(wa(base)+4,base+32),word(rec+12,24)],{heap_bin2:bin(base,base+32),heap_stat_frees:1});
      await setup([321,320,24],344,base+320);
      await mutation('free prepends ordinary successor unchanged','hg_free',[p],1,
        [word(wa(base),320),word(wa(base)+4,base+320),word(rec+12,24)],{free_list:base,heap_stat_frees:1});
    });
    await check('same-address reuse cannot confer Global identity without new mark',async()=>{
      await setup([33,24],56);view.fill(0x7d,wa(p),wa(base+32));await peer('hg_free',p);
      await mutation('generic same address reuse','hg_alloc',[28],p,
        [[wa(p),Buffer.alloc(28)],word(rec+12,56)],{heap_bin2:0n,heap_stat_allocs:1,heap_stat_steps:3n});
      await unchanged('old Global handle invalid on untagged reuse','hg_query',[p,0]);
      await unchanged('old Global free cannot free new generic successor','hg_free',[p]);
      await mutation('new owner marks exact reused allocation','hg_mark',[p],undefined,[word(wa(base),33)],{});
      await peer('hg_free',p);
      await api('Global same address allocation+mark','Alloc',[0,28],p,
        [word(wa(base),33),[wa(p),Buffer.alloc(28)],word(rec+12,56)],
        {heap_bin2:0n,heap_stat_allocs:2,heap_stat_steps:6n});
      await unchanged('new handle valid after explicit republication','hg_query',[p,0],32);
    });
    await check('resident GlobalAlloc bin split and ordinary allocation/flush retain expected structure',async()=>{
      await setup([128,25],24);await peer('dw_bin_set',14,bin(base));view.fill(0x6d,wa(base)+8,wa(base+128));
      await api('bin split + tagged high allocation','Alloc',[0,28],base+100,
        [word(wa(base),96),word(wa(base)+4,0),word(wa(base+96),33),[wa(base+100),Buffer.alloc(28)],word(rec+12,56)],
        {heap_bin14:0n,heap_bin10:bin(base),heap_stat_allocs:1,heap_stat_steps:3n});
      await setup([512,24,25],24,base);await peer('dw_bin_set',1,bin(base+512));view.fill(0x6e,wa(base)+8,wa(base+512));
      await api('ordinary split and bounded bins flush','Alloc',[0,300],base+212,
        [word(wa(base),208),word(wa(base+208),305),[wa(base+212),Buffer.alloc(300)],word(wa(base+512)+4,base),word(rec+12,328)],
        {free_list:base+512,heap_bin1:0n,heap_stat_allocs:1,heap_stat_steps:7n});
    });
    await check('authoritative target record is independent of current bump arena',async()=>{
      await setup([33],32);const other=base+0x20000,rr=rec+16;
      u32(table,2);[other,other+64,other+24,24].forEach((v,i)=>u32(rr+i*4,v));u32(wa(other),25);
      for(const [f,v]of Object.entries({heap_ptr:other+24,heap_end:other+64,heap_arena_record:rr})){
        e['dw_set_'+f](v);await peer('dw_set_'+f,v);
      }
      await unchanged('non-current-arena Global query','hg_query',[p,0],32);
      await mutation('non-current-arena GlobalFree exact record','hg_free',[p],1,
        [word(wa(base),32),word(wa(base)+4,0),word(rec+12,0)],{heap_bin2:bin(base),heap_stat_frees:1});
      await unchanged('other arena tagged successor unchanged','hg_query',[other+4,0],24);
    });
    await check('unsupported GlobalReAlloc flags conservatively refuse BEFORE claim',async()=>{
      for(const size of [0,12,28,60,700]){
        await setup([33],32);
        await api('bound GlobalReAlloc '+size,'ReAlloc',[p,size,0x80],0,[],{last_error:6});
        await unchanged('old tag survives unsupported realloc '+size,'hg_query',[p,0],32);
      }
      await setup([33],32);await api('NULL free no-op','Free',[0],0);
    });
    await check('full authoritative proof rejects late corrupt metadata aliases cycles and invalid charges',async()=>{
      const cases=[
        ['late malformed header',async()=>u32(wa(base+48),6)],
        ['half bin',async()=>peer('dw_bin_set',1,BigInt(base+24))],
        ['wrong tail',async()=>peer('dw_bin_set',1,bin(base+24,base+48))],
        ['wrong class',async()=>peer('dw_bin_set',2,bin(base+24))],
        ['bin cycle',async()=>{u32(wa(base+24)+4,base+24);await peer('dw_bin_set',1,bin(base+24));}],
        ['ordinary cycle',async()=>{await peer('dw_set_free_list',base+24);u32(wa(base+24)+4,base+24);}],
        ['ordinary bin alias',async()=>{await peer('dw_set_free_list',base+24);await peer('dw_bin_set',1,bin(base+24));}],
        ['later alias',async()=>{await peer('dw_set_free_list',base+48);u32(wa(base+48)+4,base+24);await peer('dw_bin_set',1,bin(base+24));}],
        ['interbin alias',async()=>{await peer('dw_bin_set',1,bin(base+24));await peer('dw_bin_set',2,bin(base+24));}],
        ['late bin invalid',async()=>{u32(wa(base+48),6);u32(wa(base+24)+4,base+48);await peer('dw_bin_set',1,bin(base+24,base+48));}],
        ['tagged free member',async()=>peer('dw_bin_set',1,bin(base))],
        ['incomplete charge',async()=>u32(rec+12,24)],
        ['excess charge',async()=>u32(rec+12,80)],
        ['registry count',async()=>u32(table,1025)],
        ['large list',async()=>peer('dw_set_heap_large_free',base+24)],
        ['overlap',async()=>{u32(table,2);[base+24,base+80,base+72,48].forEach((v,i)=>u32(rec+16+i*4,v));}],
        ['late second arena corrupt',async()=>{u32(table,2);const b=base+0x20000;[b,b+64,b+24,24].forEach((v,i)=>u32(rec+16+i*4,v));u32(wa(b),6);}],
        ['sparse',async()=>{const b=0x60000000;[b,b+64,b+24,24].forEach((v,i)=>u32(rec+i*4,v));}],
      ];
      for(const [label,change]of cases){await setup([25,24,24],72);await change();await refuse(label);}
      for(const ptr of [0,1,p+1,p+8,base,0xfffffff4]){
        await setup([33],32);
        await unchanged('invalid pointer mark '+ptr,'hg_mark',[ptr],undefined);
        await unchanged('invalid pointer query '+ptr,'hg_query',[ptr,0]);
        await unchanged('invalid pointer claim '+ptr,'hg_query',[ptr,1]);
        await unchanged('invalid pointer free '+ptr,'hg_free',[ptr]);
      }
      for(const kind of ['bin','ordinary']){
        await setup([32],0,kind==='ordinary'?base:0);if(kind==='bin')await peer('dw_bin_set',2,bin(base));
        await unchanged('free target cannot mark '+kind,'hg_mark',[p],undefined);
        await unchanged('free target cannot claim '+kind,'hg_query',[p,1]);
      }
      const large=e.hg_large();await setup([large|1],large,0,large);
      await unchanged('large target mark','hg_mark',[p],undefined);
      await unchanged('large target query','hg_query',[p,0]);
      await unchanged('large target claim','hg_query',[p,1]);
      await unchanged('large target free','hg_free',[p]);
      await setup([33],32,0,32);await api('refill OOM no tag mutation','Alloc',[0,40],0);
      await setup([33],32);await api('oversized request no mutation','Alloc',[0,0x7ffffff1],0);
    });
    await check('aggregate full proof budget exhaustion cannot claim or publish any prefix',async()=>{
      const n=530;await setup([17,...Array(n-1).fill(16)],16,base+16);
      for(let i=1;i<n;i++)u32(wa(base+i*16)+4,i===n-1?0:base+(i+1)*16);
      await refuse('aggregate acyclic budget exhausted');
    });
    await check('nested owners and peer reader contention refuse without upgrade or depth damage',async()=>{
      await setup([33],32);
      assert.equal(e.dw_reader_enter(),1);await refuse('peer reader');assert.equal(e.dw_reader_leave(),1);
      assert.equal(await peer('dw_reader_enter'),1);assert.equal(await peer('dw_reader_enter'),1);
      await unchanged('own nested query','hg_query',[p,0],32);
      await unchanged('own reader cannot claim','hg_query',[p,1]);
      await unchanged('own reader cannot mark','hg_mark',[p],undefined);
      await unchanged('own reader cannot free','hg_free',[p]);
      await api('own reader cannot allocate','Alloc',[0,28],0);
      assert.equal(await peer('dw_depth'),2);assert.equal(await peer('dw_reader_leave'),1);assert.equal(await peer('dw_reader_leave'),1);
      assert.equal(await peer('dw_writer_enter'),1);
      await unchanged('own writer query cannot upgrade','hg_query',[p,0]);
      await mutation('nested writer mark idempotent','hg_mark',[p],undefined,[],{});
      await mutation('nested writer free','hg_free',[p],1,[word(wa(base),32),word(wa(base)+4,0),word(rec+12,0)],{heap_bin2:bin(base),heap_stat_frees:1});
      await api('nested writer Global allocation','Alloc',[0,28],p,
        [word(wa(base),33),[wa(p),Buffer.alloc(28)],word(rec+12,32)],
        {heap_bin2:0n,heap_stat_allocs:1,heap_stat_steps:3n});
      assert.equal(await peer('dw_depth'),1);assert.equal(dv.getBigInt64(control,true),1n);assert.equal(e.dw_reader_enter(),0);
      assert.equal(await peer('dw_writer_leave'),1);
      assert.equal(e.dw_writer_enter(),1);
      await mutation('peer writer does not lock unrelated owned mark','hg_mark',[p],undefined,[],{});
      await unchanged('query excludes peer writer','hg_query',[p,0]);assert.equal(e.dw_writer_leave(),1);
    });
    await check('real two-instance native simultaneous claim and composite free each have one winner',async()=>{
      for(const mode of ['claim','free']){
        const n=50000;await setup([17,...Array(n-1).fill(16)],n*16,0,n*16+16);
        capture();const before={globals:await globalsBoth()},patches=[word(wa(base),16)];
        if(mode==='free')patches.push(word(wa(base)+4,0),word(rec+12,(n-1)*16));
        const g=new Int32Array(gate);Atomics.store(g,0,0);Atomics.store(g,1,0);
        assert.equal(e.dw_writer_enter(),1);const remote=peer('race',p,mode);
        while(Atomics.load(g,0)===0)Atomics.wait(g,0,0,5000);
        assert.equal(dv.getBigInt64(control,true),2n);Atomics.store(g,1,1);Atomics.notify(g,1);
        const local=mode==='free'?e.hg_free(p):e.hg_query(p,1),other=await remote;
        assert.equal(e.dw_writer_leave(),1);
        assert.deepEqual([local,other].sort((a,b)=>a-b),[0,mode==='free'?1:16]);
        assertMemory(patches,mode+' race: exact full memory delta');const after={globals:await globalsBoth()};
        const expectedGlobals=before.globals.map(g=>({...g}));
        if(mode==='free'){
          const winner=local?0:1;expectedGlobals[winner][names.heap_bin0]=bin(base);expectedGlobals[winner][names.heap_stat_frees]=1;
        }
        assert.deepEqual(after.globals,expectedGlobals);
        report[mode==='free'?'nativeFreeRace':'nativeClaimRace']={local,peer:other,oneWinner:true,bothWriterHoldersActive:true,fullMemoryAndBothGlobals:true};
      }
    });
    await check('control alias and previously bound detached/restored-detached never use legacy fallback',async()=>{
      const c2=wa(base)+0x20000;assert.equal(e.dw_detach(),1);assert.equal(await peer('dw_detach'),1);
      await setup([33],32,0,0x30000);assert.equal(e.dw_bind(c2),1);assert.equal(await peer('dw_bind',c2),1);
      await refuse('control overlap');assert.equal(e.dw_detach(),1);assert.equal(await peer('dw_detach'),1);
      assert.equal(e.dw_bind(control),1);assert.equal(await peer('dw_bind',control),1);
      await setup([33],32);assert.equal(await peer('dw_detach'),1);const saved=await peer('globals');
      await refuse('detached');assert.equal(await peer('dw_bind',control),1);assert.equal(await peer('dw_detach'),1);
      await peer('restoreGlobals',saved);await refuse('restored detached');assert.equal(await peer('dw_bind',control),1);
    });
    await check('poison retired identity and joined normal quit leave no legacy escape',async()=>{
      await setup([33],32);await assert.rejects(peer('dw_trap'),/unreachable/);e.dw_abandon();
      await refuse('poison');await peer('dw_abandon');await peer('freshRetired');assert.equal(await peer('dw_bind',control),0);
      await refuse('retired');assert.equal(await peer('quit'),'quit');await exit;
      capture();const before=globals(e);
      assert.equal(e.hg_free(p),0);assert.equal(e.hg_query(p,1),0);e.hg_mark(p);
      assertMemory([],'joined quit: all memory');assert.deepEqual(globals(e),before);
    });
    }
  } finally {
    if (!exited) { assert.equal(await peer('quit'), 'quit'); await exit; }
    report.peerJoined = true; report.inputsHeld = 0; report.pendingRequests = pending.size;
    if (emit) write(path.join(emit, 'acceptance.json'), report);
  }
  console.log('PASS '+(family||(localCases?'Local':'Global'))+' transactions ' + report.checks.length + ' checks');
}
module.exports = { transform, main };
