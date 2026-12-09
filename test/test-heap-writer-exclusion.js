#!/usr/bin/env node
'use strict';

// Authored native concurrency test, not production participation evidence.
// One fixed 512 MiB shared memory, two actual instances, one native peer.
// Run with ONE weighted slot and native supervision. --emit=NEW_DIRECTORY
// retains compiler input hashes and the exact test-only exported module.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { Worker, isMainThread, parentPort, workerData } = require('node:worker_threads');
const sha = b => crypto.createHash('sha256').update(b).digest('hex');
const funcs = ['bind', 'writer_enter', 'writer_leave', 'reader_enter', 'reader_leave', 'exclusive', 'detach', 'abandon'];
const fields = ['control', 'ticket', 'depth', 'mode', 'retired'];
const extra = funcs.map(n => `(export "hx_${n}" (func $hx_${n}))`).join('\n') +
  fields.map(n => {
    const type = n === 'ticket' ? 'i64' : 'i32';
    return `(func (export "hx_get_${n}") (result ${type}) (global.get $hx_${n}))
      (func (export "hx_set_${n}") (param $v ${type}) (global.set $hx_${n} (local.get $v)))`;
  }).join('\n') + `
  ;; Test-only participants. Production publishers are deliberately unchanged.
  (func (export "hx_read") (param $g i32) (param $b i32) (param $end i32) (param $wa i32) (result i64)
    (call $heap_header_read_quiescent (local.get $g) (local.get $b) (local.get $end)
      (local.get $wa) (call $hx_exclusive)))
  (func (export "hx_publish") (param $g i32) (param $n i32) (param $b i32) (param $p i32) (result i32)
    (local $v i32)
    (if (i32.eqz (call $hx_writer_enter)) (then (return (i32.const -2))))
    (local.set $v (call $guest_page_publish_range (local.get $g) (local.get $n) (local.get $b) (local.get $p)))
    (drop (call $hx_writer_leave)) (local.get $v))
  (func (export "hx_clear") (param $g i32) (param $n i32) (result i32)
    (if (i32.eqz (call $hx_writer_enter)) (then (return (i32.const -2))))
    (drop (call $guest_page_clear_range (local.get $g) (local.get $n)))
    (call $hx_writer_leave))
  (func (export "hx_protect") (param $g i32) (param $n i32) (param $p i32) (result i32)
    (local $v i32)
    (if (i32.eqz (call $hx_writer_enter)) (then (return (i32.const -2))))
    (local.set $v (call $guest_page_protect_range (local.get $g) (local.get $n) (local.get $p)))
    (drop (call $hx_writer_leave)) (local.get $v))
  (func (export "hx_trap_writer")
    (if (i32.eqz (call $hx_writer_enter)) (then (return))) (unreachable))
  (func (export "hx_trap_reader")
    (if (i32.eqz (call $hx_reader_enter)) (then (return))) (unreachable))
  ;; Finite CPU work, no wait/import/callback. Header toggles are restored;
  ;; started/running are fixture protocol state, not guest payload.
  (func (export "hx_mutate") (param $seam i32) (param $wa i32) (result i32)
    (local $i i32) (local $old i32)
    (if (i32.eqz (call $hx_writer_enter)) (then (return (i32.const 0))))
    (local.set $old (i32.atomic.load (local.get $wa)))
    (i32.atomic.store (local.get $seam) (i32.const 1))
    (loop $work
      (i32.atomic.store (local.get $wa) (i32.xor (local.get $old) (i32.and (local.get $i) (i32.const 16))))
      (local.set $i (i32.add (local.get $i) (i32.const 1)))
      (br_if $work (i32.lt_u (local.get $i) (i32.const 30000000))))
    (i32.atomic.store (local.get $wa) (local.get $old))
    (i32.atomic.store offset=4 (local.get $seam) (i32.const 1))
    (call $hx_writer_leave))
  ;; Native race: an epoch starts both calls OUTSIDE any critical section.
  (func (export "hx_race") (param $seam i32) (param $epoch i32) (param $reader i32) (param $mark i32) (result i32)
    (local $i i32) (local $ok i32)
    (if (local.get $mark) (then (i32.atomic.store offset=16 (local.get $seam) (local.get $epoch))))
    (block $go (loop $start
      (br_if $go (i32.eq (i32.atomic.load (local.get $seam)) (local.get $epoch)))
      (local.set $i (i32.add (local.get $i) (i32.const 1)))
      (br_if $start (i32.lt_u (local.get $i) (i32.const 200000000)))))
    (if (i32.ne (i32.atomic.load (local.get $seam)) (local.get $epoch)) (then (return (i32.const -1))))
    (if (local.get $reader)
      (then (local.set $ok (call $hx_reader_enter)))
      (else (local.set $ok (call $hx_writer_enter))))
    (if (local.get $ok)
      (then
        (if (local.get $reader)
          (then
            (drop (i32.atomic.rmw.add offset=4 (local.get $seam) (i32.const 1)))
            (if (i32.atomic.load offset=8 (local.get $seam)) (then (i32.atomic.store offset=12 (local.get $seam) (i32.const 1)))))
          (else
            (drop (i32.atomic.rmw.add offset=8 (local.get $seam) (i32.const 1)))
            (if (i32.atomic.load offset=4 (local.get $seam)) (then (i32.atomic.store offset=12 (local.get $seam) (i32.const 1))))))
        (local.set $i (i32.const 0))
        (loop $finite
          (local.set $i (i32.add (local.get $i) (i32.const 1)))
          (br_if $finite (i32.lt_u (local.get $i) (i32.const 2000000))))
        (if (local.get $reader)
          (then (drop (i32.atomic.rmw.sub offset=4 (local.get $seam) (i32.const 1))) (drop (call $hx_reader_leave)))
          (else (drop (i32.atomic.rmw.sub offset=8 (local.get $seam) (i32.const 1))) (drop (call $hx_writer_leave))))))
    (local.get $ok))
`;
function transform(file, source) {
  const hnf = require('./test-heap-header-nonfaulting').transform(file, source);
  return hnf + (file === '13-exports.wat' ? extra : '');
}
function host(module, memory) {
  const h = { memory };
  for (const i of WebAssembly.Module.imports(module)) {
    assert.equal(i.module, 'host');
    if (i.kind === 'function') h[i.name] = () => { throw Error('forbidden import ' + i.name); };
    else assert.equal(i.kind, 'memory');
  }
  return h;
}
function allGlobals(e) {
  return Object.fromEntries(Object.entries(e).filter(([n]) => n.startsWith('__wrg')).map(([n, g]) => [n, g.value]));
}
if (!isMainThread) {
  let e = new WebAssembly.Instance(workerData.module, { host: host(workerData.module, workerData.memory) }).exports;
  parentPort.on('message', m => {
    if (m.op === 'quit' || m.op === 'abandonedExit') {
      parentPort.postMessage({ id: m.id, value: 'quit' }); parentPort.close(); return;
    }
    if (m.op === 'replaceRetiredInstance') {
      assert.equal(e.hx_get_retired(), 1);
      e = new WebAssembly.Instance(workerData.module, { host: host(workerData.module, workerData.memory) }).exports;
      parentPort.postMessage({ id: m.id, value: true }); return;
    }
    try { parentPort.postMessage({ id: m.id, value: m.op === 'globals' ? allGlobals(e) : e[m.op](...m.args) }); }
    catch (error) { parentPort.postMessage({ id: m.id, error: String(error.stack) }); }
  });
  parentPort.postMessage({ ready: true });
} else if (require.main === module) main().catch(error => { console.error(error.stack); process.exitCode = 1; });

async function main() {
  assert.match(process.versions.node, /^24\./);
  const root = path.join(__dirname, '..');
  const { watxSourceClosure } = require('../tools/watx-closure');
  const { compileSrcWasm } = require('./compile-src');
  const { gexport } = require('../tools/wasm-replay/gexport');
  const r = require('../lib/region-map.generated');
  const inputs = watxSourceClosure().inputs;
  const protocolSource = fs.readFileSync(root + '/src/03-registers.wat', 'utf8').split('  ;; Allocator exclusion protocol.')[1].split('  ;; Production publication boundaries.')[0];
  assert(protocolSource);
  assert.doesNotMatch(protocolSource, /\((?:call_indirect|return_call|loop|memory\.(?:grow|copy|fill)|[if]\d+\.atomic\.wait)/);
  assert.deepEqual([...protocolSource.matchAll(/\(call\s+(\$[^\s()]+)/g)].map(m => m[1]), ['$hx_exclusive']);
  // Page/mapping and direct allocator writers participate. Only the bounded
  // synchronous inspection and validation boundaries may acquire readers;
  // this does not admit compaction, legacy bodies or host lifecycle callers.
  for (const f of Object.keys(inputs)) {
    let text = fs.readFileSync(root + '/src/' + f, 'utf8');
    if (f === '03-registers.wat') text = text.split('  ;; Allocator exclusion protocol.')[0];
    if (f === '10-helpers.wat') {
      const marker = '  (func $hp_inspect ';
      assert.equal(text.split(marker).length, 2, 'one bounded inspection entry');
      const inspection = marker + text.split(marker)[1].split('  ;; Participating direct-arena allocator slice.')[0];
      assert.deepEqual([...inspection.matchAll(/\(call\s+(\$[^\s()]+)/g)].map(m => m[1]),
        ['$hx_reader_enter', '$hp_direct_apply', '$hx_reader_leave']);
      assert.doesNotMatch(inspection, /\((?:call_indirect|return_call|loop|global\.set|memory\.(?:grow|copy|fill)|[if]\d+\.(?:store|atomic\.wait))/);
      text = text.replace(inspection, '');
      const globalMarker = '  (func $hg_transition ';
      assert.equal(text.split(globalMarker).length, 2, 'one bounded Global query/writer entry');
      const globalBoundary = globalMarker + text.split(globalMarker)[1].split('  ;; Complete pure resident proof')[0];
      assert.deepEqual([...globalBoundary.matchAll(/\(call\s+(\$[^\s()]+)/g)].map(m => m[1]),
        ['$hx_reader_enter', '$hg_apply', '$hx_reader_leave', '$hx_publication_enter', '$hg_apply', '$hx_publication_leave']);
      assert.doesNotMatch(globalBoundary, /\((?:call_indirect|return_call|loop|global\.set|memory\.(?:grow|copy|fill)|[if]\d+\.(?:store|atomic\.wait))/);
      text = text.replace(globalBoundary, '');
      // The resident Local (6eae6f43e) and Heap (e2c06266f) API transactions
      // are the same shape of bounded boundary: a checked query takes one
      // balanced reader, every other kind one publication writer, nothing
      // binds control or admits a compactor.
      for (const [name, end, calls] of [
        ['$hl_transition', '  (func $hl_apply ',
          ['$hx_reader_enter', '$hl_apply', '$hx_reader_leave', '$hx_publication_enter', '$hl_apply', '$hx_publication_leave']],
        ['$hh_transition', '  ;; Exact LIVE UNTAGGED',
          ['$hx_reader_enter', '$hx_publication_enter', '$hh_apply', '$hx_reader_leave', '$hx_publication_leave']],
      ]) {
        const m = `  (func ${name} `;
        assert.equal(text.split(m).length, 2, `one bounded ${name} entry`);
        const boundary = m + text.split(m)[1].split(end)[0];
        assert.deepEqual([...boundary.matchAll(/\(call\s+(\$[^\s()]+)/g)].map(x => x[1]), calls, name);
        assert.doesNotMatch(boundary, /\((?:call_indirect|return_call|loop|global\.set|memory\.(?:grow|copy|fill)|[if]\d+\.(?:store|atomic\.wait))/);
        text = text.replace(boundary, '');
      }
    }
    if (f === '09a0b-handlers-base-late.wat') {
      const marker = '  (func $heap_validation_read ';
      assert.equal(text.split(marker).length, 2, 'one bounded validation entry');
      const validation = marker + text.split(marker)[1].split('  ;; mode 0:')[0];
      assert.deepEqual([...validation.matchAll(/\(call\s+(\$[^\s()]+)/g)].map(m => m[1]),
        ['$hx_reader_enter', '$heap_validation_plan', '$hx_reader_leave']);
      assert.doesNotMatch(validation, /\((?:call_indirect|return_call|loop|global\.set|memory\.(?:grow|copy|fill)|[if]\d+\.(?:store|atomic\.wait))/);
      text = text.replace(validation, '');
    }
    assert.doesNotMatch(text, /\((?:call|return_call)\s+\$hx_bind\b/, f + ': no production control binding');
    assert.doesNotMatch(text, /\((?:call|return_call)\s+\$hx_(?:reader_enter|exclusive)\b/, f + ': no production compactor or unintegrated reader admission');
  }
  const exported = gexport(compileSrcWasm(transform)), bytes = exported.bytes;
  assert.deepEqual(watxSourceClosure().inputs, inputs);
  const module = new WebAssembly.Module(bytes);
  const memory = new WebAssembly.Memory({ initial: 8192, maximum: 8192, shared: true });
  const e = new WebAssembly.Instance(module, { host: host(module, memory) }).exports;
  // Discover precisely the five protocol globals through function-only test
  // exports. The production writer-entry guard does not allow global exports.
  const protoNames = new Set();
  for (const field of fields) {
    const before = allGlobals(e), old = e['hx_get_' + field]();
    e['hx_set_' + field](field === 'ticket' ? 123n : 123);
    const after = allGlobals(e), changed = Object.keys(after).filter(n => after[n] !== before[n]);
    assert.equal(changed.length, 1); protoNames.add(changed[0]);
    e['hx_set_' + field](old); assert.deepEqual(allGlobals(e), before);
  }
  assert.equal(protoNames.size, 5);
  const report = { moduleSha256: sha(bytes), memoryBytes: memory.buffer.byteLength, instances: 2,
    globalsPerInstance: exported.added, tests: [], cpu: null, fps: null, originalRuns: 0, productionParticipation: false };
  const emit = process.argv.find(a => a.startsWith('--emit='))?.slice(7);
  if (emit) {
    fs.writeFileSync(path.join(emit, 'tested-module.wasm'), bytes, { flag: 'wx' });
    fs.writeFileSync(path.join(emit, 'compiler-inputs.json'), JSON.stringify(inputs, null, 2) + '\n', { flag: 'wx' });
  }
  const worker = new Worker(__filename, { workerData: { module, memory } });
  let serial = 0, readyResolve, exited = false;
  const ready = new Promise(resolve => { readyResolve = resolve; }), pending = new Map();
  const exit = new Promise((resolve, reject) => {
    worker.on('error', reject);
    worker.on('exit', code => { exited = true; code === 0 ? resolve() : reject(Error('peer exit ' + code)); });
  });
  exit.catch(() => {});
  worker.on('message', m => {
    if (m.ready) { readyResolve(); return; }
    const p = pending.get(m.id); assert(p); pending.delete(m.id);
    m.error ? p.reject(Error(m.error)) : p.resolve(m.value);
  });
  const peer = (op, ...args) => new Promise((resolve, reject) => {
    const id = ++serial; pending.set(id, { resolve, reject }); worker.postMessage({ id, op, args });
  });
  const dv = new DataView(memory.buffer), i32 = new Int32Array(memory.buffer);
  // These bytes are exclusively owned by this authored fixture, never an
  // allocated production control block. No production memory/region grows.
  const control = r.BASE.VIRTUAL_BACKING_BASE + 0x1000000, seam = control + 4096;
  const state = (p = control) => dv.getBigInt64(p, true);
  const live = new Uint8Array(memory.buffer, r.BASE.GUEST_HEAP_BASE + 0x8000, 4096);
  for (let i = 0; i < live.length; i++) live[i] = (i * 37 + 19) & 255;
  const liveHash = sha(live), g = 0x30000000, back = r.BASE.VIRTUAL_BACKING_BASE;
  const stableGlobals = o => Object.fromEntries(Object.entries(o).filter(([n]) => !protoNames.has(n)));
  function payloadHash() {
    const h = crypto.createHash('sha256'), view = new Uint8Array(memory.buffer);
    const excluded = [0, 32, 64, 96, 128].map(offset => [control + offset, control + offset + 16]);
    excluded.push([seam, seam + 20]);
    let at = 0;
    for (const [a, b] of excluded) { h.update(view.subarray(at, a)); at = b; }
    h.update(view.subarray(at));
    return h.digest('hex');
  }
  async function snapshot() {
    return { full: sha(new Uint8Array(memory.buffer)), payload: payloadHash(), globals: [allGlobals(e), await peer('globals')] };
  }
  async function preserved(name, fn, protocolChanges = false) {
    const before = await snapshot(); await fn(); const after = await snapshot();
    if (protocolChanges) {
      // Hash every byte outside the explicitly declared control/seam state.
      assert.equal(after.payload, before.payload);
    } else assert.equal(after.full, before.full, name + ': full memory');
    for (let i = 0; i < 2; i++) assert.deepEqual(stableGlobals(after.globals[i]), stableGlobals(before.globals[i]), name + ': all nonprotocol globals instance ' + i);
    if (!protocolChanges) assert.deepEqual(after.globals, before.globals, name + ': all globals including protocol');
    assert.equal(sha(live), liveHash, name + ': independent payload');
    report.tests.push(name); console.log('PASS ' + name);
  }
  try {
    await ready;
    e.hnf_image(0x400000); await peer('hnf_image', 0x400000);
    await preserved('unbound and invalid control acquisition refuses without mutation', async () => {
      for (const p of [0, 1, 8, control + 1, 0xfffffff8, memory.buffer.byteLength - 8]) assert.equal(e.hx_bind(p), 0);
      for (const op of ['writer_enter', 'writer_leave', 'reader_enter', 'reader_leave', 'exclusive', 'detach']) assert.equal(e['hx_' + op](), 0);
    });
    await preserved('two unique shared-domain identities', async () => {
      assert.equal(e.hx_bind(control), 1); assert.equal(await peer('hx_bind', control), 1);
      assert.equal(e.hx_get_ticket(), 1n); assert.equal(dv.getBigInt64(control + 8, true), 2n);
    }, true);
    await preserved('double bind and idle foreign releases refuse', async () => {
      assert.equal(e.hx_bind(control), 0); assert.equal(await peer('hx_bind', control + 16), 0);
      assert.equal(e.hx_writer_leave(), 0); assert.equal(await peer('hx_reader_leave'), 0);
    });
    await preserved('nonowner cannot decrement another instance writer count', async () => {
      assert.equal(e.hx_writer_enter(), 1); assert.equal(state(), 1n);
      assert.equal(await peer('hx_writer_leave'), 0); assert.equal(state(), 1n);
      assert.equal(e.hx_writer_leave(), 1); assert.equal(e.hx_writer_leave(), 0); assert.equal(state(), 0n);
    }, true);
    await preserved('overlapping writer instances, nesting and forbidden upgrade', async () => {
      assert.equal(e.hx_writer_enter(), 1); assert.equal(e.hx_writer_enter(), 1); assert.equal(state(), 1n);
      assert.equal(await peer('hx_writer_enter'), 1); assert.equal(state(), 2n);
      assert.equal(e.hx_reader_enter(), 0); assert.equal(await peer('hx_reader_enter'), 0);
      assert.equal(e.hx_detach(), 0); assert.equal(e.hx_reader_leave(), 0);
      assert.equal(e.hx_writer_leave(), 1); assert.equal(state(), 2n);
      assert.equal(e.hx_writer_leave(), 1); assert.equal(state(), 1n);
      assert.equal(e.hx_reader_enter(), 0); assert.equal(await peer('hx_writer_leave'), 1); assert.equal(state(), 0n);
    }, true);
    await preserved('exclusive owner nesting, peer exclusion and balanced release/reentry', async () => {
      assert.equal(e.hx_reader_enter(), 1); const owner = state(); assert.equal(owner, 0x4000000000000001n);
      assert.equal(e.hx_reader_enter(), 1); assert.equal(state(), owner);
      assert.equal(e.hx_writer_enter(), 0); assert.equal(e.hx_writer_leave(), 0);
      assert.equal(await peer('hx_writer_enter'), 0); assert.equal(await peer('hx_reader_enter'), 0);
      assert.equal(await peer('hx_reader_leave'), 0); assert.equal(await peer('hx_detach'), 1);
      assert.equal(await peer('hx_bind', control), 1); assert.equal(await peer('hx_reader_leave'), 0);
      assert.equal(e.hx_reader_leave(), 1); assert.equal(await peer('hx_writer_enter'), 0);
      assert.equal(e.hx_reader_leave(), 1); assert.equal(e.hx_exclusive(), 0); assert.equal(state(), 0n);
      assert.equal(await peer('hx_reader_enter'), 1); assert.equal(e.hx_reader_enter(), 0);
      assert.equal(await peer('hx_reader_leave'), 1); assert.equal(e.hx_reader_enter(), 1); assert.equal(e.hx_reader_leave(), 1);
    }, true);
    await preserved('aborted acquisition leaves no ownership or count', async () => {
      assert.equal(e.hx_reader_enter(), 1);
      const before = await snapshot();
      for (let i = 0; i < 16; i++) { assert.equal(await peer('hx_reader_enter'), 0); assert.equal(await peer('hx_writer_enter'), 0); }
      assert.deepEqual(await snapshot(), before);
      assert.equal(e.hx_reader_leave(), 1); assert.equal(await peer('hx_writer_enter'), 1); assert.equal(await peer('hx_writer_leave'), 1);
    }, true);
    // Publish first, then establish actual exclusion before invoking maintained
    // nonfaulting reads. Direct hnf quiescent=1 is NEVER our admission proof.
    assert.equal(await peer('hx_publish', g, 0x1000, back, 4), 1);
    dv.setUint32(back, 32, true); dv.setUint32(back + 4, 0x12345678, true);
    const read = wa => e.hx_read(g, g, g + 0x1000, wa);
    await preserved('maintained reader only under actual ownership; participating PTE/header publishers excluded', async () => {
      assert.equal(read(back), 0n); assert.equal(e.hx_reader_enter(), 1);
      assert.equal(read(back), 0x1234567800000020n);
      assert.equal(await peer('hx_publish', g, 0x1000, back + 0x1000, 4), -2);
      assert.equal(await peer('hx_clear', g, 0x1000), -2);
      assert.equal(await peer('hx_protect', g, 0x1000, 1), -2);
      assert.equal(await peer('hx_mutate', seam, back), 0);
      assert.equal(read(back), 0x1234567800000020n); assert.equal(e.hx_reader_leave(), 1);
    }, true);
    // Genuine simultaneous mutation: the peer is inside finite pure WASM CPU
    // work when main tries exclusivity, not parked at a host-mocked callback.
    await preserved('native peer actively mutating header refuses exclusivity', async () => {
      const work = peer('hx_mutate', seam, back);
      while (Atomics.load(i32, seam / 4) === 0) await new Promise(resolve => setImmediate(resolve));
      assert.equal(Atomics.load(i32, seam / 4 + 1), 0, 'peer still executing');
      assert.equal(e.hx_reader_enter(), 0); assert.equal(read(back), 0n);
      assert.equal(e.hx_writer_enter(), 1); assert.equal(state(), 2n); assert.equal(e.hx_reader_enter(), 0);
      assert.equal(e.hx_mutate(seam + 8, back + 16), 1); // nested actual mutation overlaps peer work
      assert.equal(e.hx_writer_leave(), 1);
      assert.equal(await work, 1); assert.equal(state(), 0n); assert.equal(e.hx_reader_enter(), 1);
      assert.equal(read(back), 0x1234567800000020n); assert.equal(e.hx_reader_leave(), 1);
      for (let i = 0; i < 4; i++) Atomics.store(i32, seam / 4 + i, 0);
    }, true);
    // Mapping mutations have their OWN legitimate PTE/uop-epoch effects. They
    // happen outside the preservation intervals, which cover every reader and
    // admission operation; no production mutable global is waived there.
    async function readCase(name, wa, expected) {
      await preserved(name, async () => {
        assert.equal(e.hx_reader_enter(), 1); assert.equal(read(wa), expected);
        assert.equal(e.hx_reader_leave(), 1);
      });
    }
    assert.equal(await peer('hx_clear', g, 0x1000), 1);
    await readCase('peer mapping removal invalidates stale address under exclusion', back, 0n);
    const other = back + 0x10000;
    dv.setUint32(other, 24, true); dv.setUint32(other + 4, 0, true);
    assert.equal(await peer('hx_publish', g, 0x1000, other, 4), 1);
    await readCase('peer mapping replacement rejects old backing', back, 0n);
    await readCase('new backing read under newly acquired exclusion', other, 24n);
    assert.equal(await peer('hx_protect', g, 0x1000, 1), 4);
    await readCase('peer noaccess publication refuses nonfaulting read', other, 0n);
    assert.equal(await peer('hx_protect', g, 0x1000, 4), 1);
    assert.equal(await peer('hx_clear', g, 0x1000), 1);
    assert.equal(await peer('hx_publish', g, 0x1000, back, 4), 1);
    await readCase('ABA republication only fresh interval; never cached membership', back, 0x1234567800000020n);
    await preserved('clean instance handoff and retired ticket cannot release peer owner', async () => {
      const old = e.hx_get_ticket();
      assert.equal(e.hx_detach(), 1); assert.equal(e.hx_reader_enter(), 0);
      assert.equal(await peer('hx_reader_enter'), 1);
      assert.equal(e.hx_bind(control), 1); assert(e.hx_get_ticket() > old);
      assert.equal(e.hx_reader_leave(), 0); assert.equal(await peer('hx_reader_leave'), 1);
    }, true);
    await preserved('simultaneous native reader/writer CAS races never overlap', async () => {
      let refusals = 0;
      for (let epoch = 1; epoch <= 64; epoch++) {
        Atomics.store(i32, seam / 4, 0);
        const work = peer('hx_race', seam, epoch, epoch & 1, 1);
        while (Atomics.load(i32, seam / 4 + 4) !== epoch) await new Promise(resolve => setImmediate(resolve));
        Atomics.store(i32, seam / 4, epoch);
        const local = e.hx_race(seam, epoch, 1 - (epoch & 1), 0), remote = await work;
        assert(local >= 0 && remote >= 0); assert.equal(Atomics.load(i32, seam / 4 + 3), 0);
        refusals += (local === 0) + (remote === 0);
        assert.equal(state(), 0n); assert.equal(e.hx_get_depth(), 0);
      }
      assert(refusals > 0, 'genuine simultaneous contention observed'); report.nativeRaceRefusals = refusals;
      for (let i = 0; i < 5; i++) Atomics.store(i32, seam / 4 + i, 0);
    }, true);
    const saturated = control + 128;
    dv.setBigInt64(saturated + 8, 0x3fffffffffffffffn, true);
    await preserved('exhausted identity dispenser refuses without wrapping', () => {
      assert.equal(e.hx_detach(), 1); assert.equal(e.hx_bind(saturated), 0); assert.equal(e.hx_get_control(), 0);
      assert.equal(e.hx_bind(control), 1);
    }, true);
    await preserved('writer count and nested depth overflow refuse', () => {
      dv.setBigInt64(control, 0x7fffffffn, true); assert.equal(e.hx_writer_enter(), 0); assert.equal(e.hx_reader_enter(), 0);
      dv.setBigInt64(control, 0n, true);
      assert.equal(e.hx_writer_enter(), 1); e.hx_set_depth(0x7fffffff);
      assert.equal(e.hx_writer_enter(), 0); assert.equal(e.hx_reader_enter(), 0); e.hx_set_depth(1);
      assert.equal(e.hx_writer_leave(), 1);
      assert.equal(e.hx_reader_enter(), 1); e.hx_set_depth(0x7fffffff);
      assert.equal(e.hx_reader_enter(), 0); e.hx_set_depth(1); assert.equal(e.hx_reader_leave(), 1);
    }, true);
    // Separate NEVER-reused control domains for terminal lifecycle cases.
    for (const kind of ['writer', 'reader']) {
      const cb = control + (kind === 'writer' ? 32 : 64);
      assert.equal(e.hx_detach(), 1);
      if (kind === 'writer') assert.equal(await peer('hx_detach'), 1);
      else assert.equal(await peer('hx_get_control'), 0, 'replacement is unbound');
      assert.equal(e.hx_bind(cb), 1); assert.equal(await peer('hx_bind', cb), 1);
      await preserved(kind + ' trap retains ownership; poisoning has no force unlock', async () => {
        await assert.rejects(peer('hx_trap_' + kind), /unreachable/);
        assert.notEqual(state(cb), 0n); assert.equal(e.hx_reader_enter(), 0);
        if (kind === 'writer') {
          assert.equal(e.hx_writer_enter(), 1);
          await peer('hx_abandon'); // retiring the trapped peer poisons domain
          assert.equal(e.hx_writer_leave(), 1); // cannot clear concurrent poison
        } else await peer('hx_abandon');
        assert(state(cb) < 0n); assert.equal(e.hx_writer_enter(), 0); assert.equal(e.hx_reader_enter(), 0);
        assert.equal(await peer('hx_detach'), 0); assert.equal(await peer('hx_bind', cb + 16), 0);
      }, true);
      // A replacement real instance is permitted ONLY on a fresh domain. It
      // shares the same memory; the poisoned domain stays unchanged forever.
      assert.equal(await peer('replaceRetiredInstance'), true);
      assert.equal(await peer('hx_bind', cb), 0, 'fresh instance cannot revive poisoned domain');
      report.tests.push('retired ' + kind + ' instance discarded; poisoned domain never reused');
    }
    const lost = control + 96;
    assert.equal(e.hx_detach(), 1); assert.equal(e.hx_bind(lost), 1); assert.equal(await peer('hx_bind', lost), 1);
    const abandonReader = process.argv.includes('--abandon-reader');
    assert.equal(await peer(abandonReader ? 'hx_reader_enter' : 'hx_writer_enter'), 1);
    const lostState = state(lost); assert(lostState > 0n);
    await peer('abandonedExit'); await exit;
    assert.equal(state(lost), lostState, 'dead worker ownership was NOT guessed away');
    const abandonedMemory = sha(new Uint8Array(memory.buffer)), abandonedGlobals = allGlobals(e);
    const abandonedPayload = payloadHash();
    assert.equal(e.hx_reader_enter(), 0); assert.equal(e.hx_reader_leave(), 0);
    assert.equal(sha(new Uint8Array(memory.buffer)), abandonedMemory); assert.deepEqual(allGlobals(e), abandonedGlobals);
    e.hx_abandon(); assert(state(lost) < 0n); assert.equal(e.hx_reader_enter(), 0); assert.equal(e.hx_writer_enter(), 0);
    assert.equal(e.hx_detach(), 0); assert.equal(e.hx_bind(control), 0); assert.equal(sha(live), liveHash);
    assert.equal(payloadHash(), abandonedPayload); assert.deepEqual(stableGlobals(allGlobals(e)), stableGlobals(abandonedGlobals));
    report.abandonedWorkerMode = abandonReader ? 'reader' : 'writer';
    report.tests.push('actual native worker exit holding participation denies exclusivity; no unsafe recovery');
    report.peerNormalQuitAndJoined = exited; report.pendingRequests = pending.size;
    report.instancesCreated = 4; report.maximumSimultaneousExecutors = 2;
    report.declaredProtocolBytes = 5 * 16 + 20; report.declaredProtocolGlobals = 5;
    report.allPreservationChecksPassed = true;
    if (emit) fs.writeFileSync(path.join(emit, 'fixture-report.json'), JSON.stringify(report, null, 2) + '\n', { flag: 'wx' });
    console.log(JSON.stringify(report));
  } finally {
    if (!exited) { await peer('quit'); await exit; }
    console.log(JSON.stringify({ peerNormalQuitAndJoined: exited, pendingRequests: pending.size }));
  }
}
module.exports = { transform };
