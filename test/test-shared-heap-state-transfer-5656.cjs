#!/usr/bin/env node
'use strict';
// Trusted scoped authority core; deliberately no session or transport adoption.
const assert = require('node:assert/strict');
const { SharedHeap, BASE, CAPACITY } = require(process.env.HEAP5656_IMPLEMENTATION || '../lib/shared-heap');
const { encode, decode } = require('../lib/snapshot/codec');
const clone = x => { const e = encode(x); return decode(e.json, e.blobs); };
const identities = prefix => [
  { process: prefix + 'A', session: prefix + 'SA', incarnation: prefix + 'PA', threads: [{ tid: 1, incarnation: prefix + 'T1' }, { tid: 2, incarnation: prefix + 'T2' }] },
  { process: prefix + 'B', session: prefix + 'SB', incarnation: prefix + 'PB', threads: [{ tid: 1, incarnation: prefix + 'T3' }] },
];
function actor(scope, process = 0, thread = 0) {
  const p = scope[process], t = p.threads[thread];
  return { process: p.process, session: p.session, processIncarnation: p.incarnation, tid: t.tid, tidIncarnation: t.incarnation };
}
function bindings(source, target) {
  return source.map((p, i) => ({ sourceProcess: p.process, targetProcess: target[i].process,
    threads: p.threads.map((t, j) => ({ sourceTid: t.tid, sourceIncarnation: t.incarnation,
      targetTid: target[i].threads[j].tid, targetIncarnation: target[i].threads[j].incarnation })) }));
}
let pinnedGeneration;
const opts = (h, s, t, replace = false, sourceGeneration = pinnedGeneration) => ({ sourceIdentities: s, sourceGeneration, bindings: bindings(s, t), expectedEpoch: h.epoch, expectedGeneration: h.generation, replace });
const call = (h, who, op, a = 0, b = 0, c = 0, d = 0) => h.call(op, a, b, c, d, who);
const cs = (h, who, op, p, generation = 0) => call(h, who, op, p, who.tid, generation, 0);
const alloc = (h, who, n) => call(h, who, 3, h.handle, 8, n).value;
let checks = 0;
function test(name, fn) { fn(); checks++; console.log('PASS ' + name); }
function digest(h, scope) { return require('../lib/snapshot/codec').digest({ epoch: h.epoch, state: h.exportState(scope) }); }
function model() {
  const s = identities('old'), t = identities('fresh'), peerScope = identities('peer');
  t[0].threads[0].tid = 9; t[0].threads[1].tid = 10; t[1].threads[0].tid = 11;
  const a = actor(s), b = actor(s, 0, 1), c = actor(s, 1), x = actor(t), y = actor(t, 0, 1), z = actor(t, 1);
  const source = new SharedHeap({ identities: s }), target = new SharedHeap({ identities: t });
  const peer = new SharedHeap({ identities: peerScope }), pa = actor(peerScope), pp = alloc(peer, pa, 64);
  cs(peer, pa, 20, pp); cs(peer, pa, 21, pp); cs(peer, pa, 22, pp); cs(peer, pa, 22, pp);
  const p = alloc(source, a, 64), hole = alloc(source, a, 24), tail = alloc(source, c, 32);
  call(source, a, 4, source.handle, 0, hole);
  call(source, a, 11, p + 32, 4, 0xdecafbad);
  cs(source, a, 20, p); cs(source, a, 21, p); cs(source, a, 22, p); cs(source, a, 22, p);
  cs(source, b, 22, p); cs(source, c, 22, p);
  // Capture all backing bytes, including stale freed/tail storage.
  source.bytes[CAPACITY - 1] = 123;
  const saved = source.exportState(s); pinnedGeneration = saved.generation;
  test('immutable detached export and codec Uint8Array', () => {
    assert(Object.isFrozen(saved)); assert(Object.isFrozen(saved.sections[0].waiters));
    const bytes = saved.bytes; bytes[32] ^= 255;
    assert.notEqual(bytes[32], saved.bytes[32]); assert.deepEqual(clone(saved), saved);
    assert.throws(() => { saved.live[0].size = 99; }, TypeError);
  });
  test('snapshot envelope maps only checked fresh identities; all bytes and metadata remain significant', () => {
    const { logicalSnapshotState } = require('../lib/snapshot/shared-heap-part');
    const codec = require('../lib/snapshot/codec');
    const old = [s[0]], fresh = identities('roundtrip').slice(0, 1);
    const heap = new SharedHeap({ identities: old }), ptr = alloc(heap, actor(old), 32);
    cs(heap, actor(old), 20, ptr); cs(heap, actor(old), 22, ptr);
    const state = heap.exportState(old), target = new SharedHeap({ identities: fresh });
    target.commitImport(target.prepareImport(state, { sourceIdentities: old, sourceGeneration: state.generation,
      bindings: bindings(old, fresh), expectedEpoch: target.epoch, expectedGeneration: target.generation, replace: false }));
    const envelope = x => ({ state: x, sourceGeneration: x.generation, sourceIdentities: clone(x.identities),
      holders: x.identities[0].threads.map((t, i) => ({ handle: i ? 123 : null, tid: t.tid, incarnation: t.incarnation })) });
    const a = envelope(state), b = envelope(target.exportState(fresh));
    const digest = x => codec.digest(logicalSnapshotState(x));
    assert.equal(digest(a), digest(b));
    for (const change of [x => x.state.bytes[100] ^= 1, x => x.state.live[0].size++,
      x => x.holders[1].handle++, x => x.state.sections[0].recursion++, x => x.extra = 'retained',
      x => x.state.sections[0].creator.extra = 'retained',
      x => { x.state.identities[0].extra = 'retained'; x.sourceIdentities[0].extra = 'retained'; }]) {
      const changed = clone(b); change(changed); assert.notEqual(digest(a), digest(changed));
    }
    for (const change of [x => x.sourceGeneration++, x => x.sourceIdentities[0].session += 'stale',
      x => x.holders[0].incarnation += 'stale', x => x.holders[1].handle = null,
      x => x.state.sections[0].owner.session += 'stale', x => x.state.sections[0].creator.session += 'stale']) {
      const changed = clone(b); change(changed); assert.throws(() => digest(changed), { code: 'ESHAREDHEAP_IDENTITY' });
    }
  });
  const peerBefore = digest(peer, peerScope), sourceBefore = digest(source, s);
  test('prepare does not mutate any authority; commit rebinds actual identities', () => {
    const before = digest(target, t), tx = target.prepareImport(saved, opts(target, s, t));
    assert.equal(digest(target, t), before); assert.equal(digest(source, s), sourceBefore);
    target.commitImport(tx); assert.equal(digest(peer, peerScope), peerBefore);
    const expected = saved.bytes; new DataView(expected.buffer).setUint32(12, 9, true);
    assert.equal(Buffer.compare(target.bytes, expected), 0, 'all backing bytes match including rebound owner TID'); assert.equal(target.handle, source.handle);
    assert.equal(target.sections.get(p).owner.session, x.session);
    assert.equal(target.sections.get(p).owner.tidIncarnation, x.tidIncarnation);
    assert.deepEqual([...target.sections.get(p).waiters.keys()], [y.process + ':10', z.process + ':11']);
    assert.throws(() => target.commitImport(tx), { code: 'ESHAREDHEAP_TRANSACTION' });
  });
  test('roundtrip public operation sizes, Validate, bytes and allocation reuse', () => {
    for (const [h, who] of [[source, a], [target, x]]) {
      assert.deepEqual(call(h, who, 6, h.handle, 0, p), { value: 64, error: 0 });
      assert.equal(call(h, who, 7, h.handle, 0, tail).value, 1);
      assert.equal(call(h, who, 10, p + 32, 4).value, 0xdecafbad);
      assert.equal(alloc(h, who, 16), hole); assert.equal(alloc(h, who, 8), hole + 16);
      assert.equal(alloc(h, who, 17), BASE + 120);
    }
  });
  test('recursion, FIFO reserved grant and no barging after actual TID rebind', () => {
    for (const [h, actors] of [[source, [a, b, c]], [target, [x, y, z]]]) {
      const [owner, first, second] = actors;
      cs(h, owner, 22, p); assert.equal(h.sections.get(p).recursion, 3);
      cs(h, owner, 24, p); cs(h, owner, 24, p); cs(h, owner, 24, p);
      assert.equal(h.sections.get(p).owner.tid, first.tid); assert.equal(h.sections.get(p).owner.granted, true);
      assert.equal(cs(h, owner, 23, p).value, 0); assert.equal(cs(h, first, 23, p).value, 0);
      assert.equal(cs(h, first, 24, p).error, 288);
      cs(h, first, 22, p); assert.equal(h.sections.get(p).recursion, 1);
      cs(h, first, 22, p); assert.equal(h.sections.get(p).recursion, 2);
      cs(h, first, 24, p); cs(h, first, 24, p);
      assert.equal(h.sections.get(p).owner.process, second.process);
      cs(h, second, 22, p); cs(h, second, 24, p);
      assert.equal(h.sections.get(p).owner, null);
    }
  });
  test('prepare isolates candidate from later input mutation', () => {
    const h = new SharedHeap({ identities: t }), state = clone(saved), tx = h.prepareImport(state, opts(h, s, t));
    state.bytes.fill(99); state.live[0].size = 1; state.sections[0].owner.session = 'external';
    h.commitImport(tx); assert.equal(h.live.get(p).size, 64); assert.equal(h.bytes[32], saved.bytes[32]);
    assert.equal(h.sections.get(p).owner.session, x.session);
  });
  test('private section transfers creator restriction and recursive owner', () => {
    const h = new SharedHeap({ identities: s }), q = alloc(h, a, 24);
    cs(h, a, 20, q, 123); cs(h, a, 22, q); cs(h, a, 22, q);
    const fresh = new SharedHeap({ identities: t }); fresh.commitImport(fresh.prepareImport(h.exportState(s), opts(fresh, s, t, false, h.generation)));
    assert.equal(cs(fresh, z, 22, q).error, 6); assert.equal(fresh.sections.get(q).recursion, 2);
    assert.equal(fresh.view.getUint32(q - BASE + 20, true), 123); cs(fresh, x, 24, q); cs(fresh, x, 24, q);
    assert.equal(cs(fresh, x, 23, q).value, 1);
  });
  test('reserved grant can itself transfer and be consumed exactly once', () => {
    const h = new SharedHeap({ identities: s }), q = alloc(h, a, 24);
    cs(h, a, 20, q); cs(h, a, 21, q); cs(h, a, 22, q); cs(h, b, 22, q); cs(h, a, 24, q);
    const fresh = new SharedHeap({ identities: t }); fresh.commitImport(fresh.prepareImport(h.exportState(s), opts(fresh, s, t, false, h.generation)));
    assert.equal(fresh.sections.get(q).owner.granted, true);
    assert.equal(cs(fresh, y, 23, q).value, 0); cs(fresh, y, 22, q);
    assert.equal(fresh.sections.get(q).recursion, 1); cs(fresh, y, 24, q);
    assert.equal(fresh.sections.get(q).owner, null);
  });
  test('creator retirement preserves global lifetime and private restrictions', () => {
    for (const [h, one, two] of [[source, a, c], [target, x, z]]) {
      const q = alloc(h, one, 24); cs(h, one, 20, q);
      assert.equal(cs(h, two, 22, q).error, 6); cs(h, one, 21, q); cs(h, one, 22, q); cs(h, two, 22, q);
      h.retireSections(one.process, 0, one.session);
      assert.equal(h.sections.get(q).owner.process, two.process);
      cs(h, two, 22, q); cs(h, two, 24, q); assert.equal(cs(h, two, 23, q).value, 1);
    }
  });
  function reject(name, mutate, code = 'ESHAREDHEAP_STATE', alterOptions) {
    test('reject ' + name + ' without mutation/foreign effects', () => {
      const h = new SharedHeap({ identities: t }), state = clone(saved), options = opts(h, s, t);
      mutate(state); if (alterOptions) alterOptions(options);
      const before = digest(h, t);
      assert.throws(() => h.prepareImport(state, options), { code });
      assert.equal(digest(h, t), before); assert.equal(digest(peer, peerScope), peerBefore);
    });
  }
  reject('wrong generation', v => { v.generation ^= 1; });
  reject('consistently forged generation and handle', v => { v.generation = (v.generation ^ 2) || 1; v.handle = (0xd5000000 | v.generation) >>> 0; });
  reject('live overlap', v => { v.live[1].offset = 8; v.live[1].address = BASE + 8; });
  reject('free/live alias', v => { v.free[0].offset = 8; });
  reject('uncoalesced free', v => { v.free = [{ offset: 64, size: 8 }, { offset: 72, size: 16 }]; });
  reject('unaligned extent', v => { v.live[0].extent = 63; });
  reject('sparse allocations', v => { delete v.live[0]; });
  reject('invalid top', v => { v.top = CAPACITY + 8; });
  reject('foreign CS address', v => { v.sections[0].address = BASE + 64; });
  reject('stale creator session', v => { v.sections[0].creator.session = 'dead'; }, 'ESHAREDHEAP_EXTERNAL');
  reject('typed-byte subclass/transport', v => { v.bytes = Buffer.from(v.bytes); });
  reject('forged owner', v => { v.sections[0].owner.process = 'unowned'; }, 'ESHAREDHEAP_EXTERNAL');
  reject('TID incarnation', v => { v.sections[0].owner.tidIncarnation = 'retired'; }, 'ESHAREDHEAP_EXTERNAL');
  reject('stale session', v => { v.sections[0].waiters[0].session = 'old-dead-session'; }, 'ESHAREDHEAP_EXTERNAL');
  reject('duplicate waiter', v => { v.sections[0].waiters.push({ ...v.sections[0].waiters[0] }); });
  reject('invalid reserved grantee', v => { v.sections[0].owner.granted = true; });
  reject('owner recursion mismatch', v => { v.sections[0].owner = null; });
  reject('byte record disagreement', v => { new DataView(v.bytes.buffer).setUint32(8, 77, true); });
  reject('transport object', v => { v.sections[0].socket = {}; });
  reject('missing owned process', () => {}, 'ESHAREDHEAP_EXTERNAL', o => { o.sourceIdentities = [s[0]]; });
  reject('nonbijective mapping', () => {}, 'ESHAREDHEAP_IDENTITY', o => { o.bindings[1].targetProcess = t[0].process; });
  reject('wrong target incarnation', () => {}, 'ESHAREDHEAP_IDENTITY', o => { o.bindings[0].threads[0].targetIncarnation = 'dead'; });
  reject('wrong target generation', () => {}, 'ESHAREDHEAP_STALE', o => { o.expectedGeneration ^= 1; });
  test('owned external peer in same target authority cannot be overwritten', () => {
    const combined = [...t, ...peerScope], h = new SharedHeap({ identities: combined });
    const q = alloc(h, pa, 64); cs(h, pa, 20, q); cs(h, pa, 21, q); cs(h, pa, 22, q); cs(h, pa, 22, q);
    const before = digest(h, combined);
    assert.throws(() => h.prepareImport(saved, opts(h, s, t, true)), { code: 'ESHAREDHEAP_IDENTITY' });
    assert.equal(digest(h, combined), before); assert.equal(h.sections.get(q).recursion, 2);
    cs(h, pa, 24, q); cs(h, pa, 24, q); assert.equal(h.sections.get(q).owner, null);
  });
  test('shared connection session can own several distinct processes', () => {
    const sameSession = identities('sameSession'); sameSession[1].session = sameSession[0].session;
    const h = new SharedHeap({ identities: sameSession });
    const aa = actor(sameSession), bb = actor(sameSession, 1), q = alloc(h, aa, 24);
    cs(h, aa, 20, q); cs(h, aa, 21, q); cs(h, aa, 22, q); cs(h, bb, 22, q);
    const fresh = new SharedHeap({ identities: t }); fresh.commitImport(fresh.prepareImport(h.exportState(sameSession), opts(fresh, sameSession, t, false, h.generation)));
    assert.equal(fresh.sections.get(q).waiters.size, 1);
  });
  test('commit epoch and later-stage failure leave target and peer unchanged', () => {
    const h = new SharedHeap({ identities: t }), tx = h.prepareImport(saved, opts(h, s, t));
    alloc(h, x, 8); const before = digest(h, t);
    assert.throws(() => h.commitImport(tx), { code: 'ESHAREDHEAP_STALE' }); assert.equal(digest(h, t), before);
    const other = new SharedHeap({ identities: t }), token = other.prepareImport(saved, opts(other, s, t));
    const original = digest(other, t);
    Object.defineProperty(other, 'nextSection', { writable: false });
    assert.throws(() => other.commitImport(token), { code: 'ESHAREDHEAP_TARGET' }); assert.equal(digest(other, t), original);
    assert.equal(digest(peer, peerScope), peerBefore);
  });
  test('nonempty target requires explicit replacement; no foreign identity adoption', () => {
    const h = new SharedHeap({ identities: t }); alloc(h, x, 8); const before = digest(h, t);
    assert.throws(() => h.prepareImport(saved, opts(h, s, t)), { code: 'ESHAREDHEAP_TARGET' }); assert.equal(digest(h, t), before);
    h.commitImport(h.prepareImport(saved, opts(h, s, t, true))); assert.equal(h.top, 120);
    const sameScope = new SharedHeap({ identities: s });
    assert.throws(() => sameScope.prepareImport(saved, opts(sameScope, s, s)), { code: 'ESHAREDHEAP_IDENTITY' });
    assert.throws(() => new SharedHeap().exportState(s), { code: 'ESHAREDHEAP_SCOPE' });
    assert.throws(() => source.exportState(peerScope), { code: 'ESHAREDHEAP_EXTERNAL' });
    assert.throws(() => call(source, pa, 3, source.handle, 0, 8), { code: 'ESHAREDHEAP_EXTERNAL' });
    assert.equal(digest(peer, peerScope), peerBefore);
  });
}
async function guest() {
  const s = identities('guestOld'), t = identities('guestFresh');
  const a = actor(s), x = actor(t), original = new SharedHeap({ identities: s }), restored = new SharedHeap({ identities: t });
  let selected = original, who = a;
  const apis = { create: ['HeapCreate', 3], alloc: ['HeapAlloc', 3], free: ['HeapFree', 3], size: ['HeapSize', 3], validate: ['HeapValidate', 3],
    init: ['InitializeCriticalSection', 1], promote: ['MakeCriticalSectionGlobal', 1], enter: ['EnterCriticalSection', 1], leave: ['LeaveCriticalSection', 1], try: ['TryEnterCriticalSection', 1] };
  const extraWat = Object.entries(apis).map(([name, [api, count]]) => `(func (export "heap5656_${name}") (param $a i32) (param $b i32) (param $c i32) (result i32)
    (local $esp i32) (local.set $esp (i32.load offset=16 (global.get $reg_base)))
    (call $handle_${api} (local.get $a) (local.get $b) (local.get $c) (i32.const 0) (i32.const 0) (i32.const 0))
    (if (i32.eqz (global.get $yield_flag)) (then (if (i32.ne (i32.load offset=16 (global.get $reg_base)) (i32.add (local.get $esp) (i32.const ${(count + 1) * 4}))) (then (unreachable)))))
    (i32.store offset=16 (global.get $reg_base) (local.get $esp)) (i32.load (global.get $reg_base)))`).join('\n');
  // One authored PE/harness is an API caller only. Its execution state is not
  // purported to be transferred; the fresh scoped authority is the subject.
  const h = await require('./render-helper').bootRenderHarness({ extraWat, fonts: 'none', extraHostOverrides: {
    shared_heap(op, ...args) {
      const r = selected.call(op >>> 0, ...args.map(v => v >>> 0), who);
      if (r.error) return op === 7 ? 0 : (0xf0000000 | r.error);
      return r.value | 0;
    },
  } });
  const e = h.exports, image = require('./helpers/global-cs-carrier-5620.cjs').carrier();
  new Uint8Array(h.memory.buffer).set(image, e.get_staging()); require('../lib/process-boot').checkLoadPeEntry(e.load_pe(image.length));
  const run = (n, ...args) => e['heap5656_' + n](...args) >>> 0;
  const heap = run('create', 0x04000000, 0, 0), p = run('alloc', heap, 8, 64), hole = run('alloc', heap, 8, 24);
  run('alloc', heap, 8, 32); run('free', heap, 0, hole); run('init', p); run('promote', p); run('enter', p); run('enter', p);
  const saved = original.exportState(s); restored.commitImport(restored.prepareImport(clone(saved), opts(restored, s, t, false, original.generation)));
  function suffix(authority, identity) {
    selected = authority; who = identity;
    const out = [run('size', heap, 0, p), run('validate', heap, 0, p)];
    assert.deepEqual(out, [64, 1], 'actual public guest HeapSize/Validate match before any CS access');
    assert.equal(authority.sections.get(p).owner.session, identity.session);
    run('enter', p); out.push(authority.sections.get(p).recursion);
    run('leave', p); run('leave', p); run('leave', p);
    out.push(run('try', p)); run('leave', p); out.push(run('alloc', heap, 8, 16));
    return out;
  }
  assert.deepEqual(suffix(original, a), [64, 1, 3, 1, hole]);
  assert.deepEqual(suffix(restored, x), [64, 1, 3, 1, hole]);
  console.log('PASS actual authored guest HeapSize/HeapValidate/CS recursion/release/TryEnter/free reuse comparison'); checks++;
}

// A fresh CLI has already run DLL initializers before loading its snapshot.
// Exercise the real private owner channel with a populated bootstrap heap.
async function bootstrapBroker() {
  const { NamedEventAuthority, NamedEventClient } = require('../lib/named-event-authority');
  const owner = new NamedEventAuthority();
  const client = new NamedEventClient(owner.endpoint);
  let other;
  try {
    const session = client._call({ op: 'heapSession' });
    const fresh = [{ process: 'bootstrap', session, incarnation: 'bootstrap-process',
      threads: [{ tid: 1, incarnation: 'bootstrap-thread' }] }];
    client._call({ op: 'heapRegister', identity: fresh[0] });
    const request = (action, a = 0, b = 0, c = 0, d = 0) => client._call({
      op: 'sharedHeap', action, a, b, c, d, actor: fresh[0].threads[0] });
    const heap = request(1).value;
    const bootstrap = request(3, heap, 8, 24).value;
    assert(bootstrap, 'real bootstrap allocation');
    const sourceScope = [{ process: 'saved', session: 'saved-session', incarnation: 'saved-process',
      threads: [{ tid: 1, incarnation: 'saved-thread' }] }];
    const source = new SharedHeap({ identities: sourceScope });
    const p = alloc(source, actor(sourceScope), 64);
    call(source, actor(sourceScope), 11, p, 4, 0xdecafbad);
    const state = source.exportState(sourceScope);
    const prepare = { op: 'prepare', sessions: [session], state,
      sourceIdentities: sourceScope, sourceGeneration: state.generation,
      bindings: bindings(sourceScope, fresh) };
    const before = await owner.control({ op: 'export', sessions: [session] });
    const digest = s => require('../lib/snapshot/codec').digest(s);
    await assert.rejects(owner.control(prepare), { code: 'ESHAREDHEAP_TARGET' });
    assert.equal(digest(await owner.control({ op: 'export', sessions: [session] })), digest(before));
    const id = await owner.control({ ...prepare, replace: true });
    assert.equal(digest(await owner.control({ op: 'candidate', id })), digest({ ...state, identities: fresh }));
    assert.throws(() => request(6, heap, 0, bootstrap), { code: 'EBUSY' });
    await owner.control({ op: 'commit', id });
    await owner.control({ op: 'abort', id });
    assert.equal(digest(await owner.control({ op: 'export', sessions: [session] })), digest(before), 'installed candidate rollback restores entire bootstrap');
    const committed = await owner.control({ ...prepare, replace: true });
    await owner.control({ op: 'commit', id: committed });
    await owner.control({ op: 'finish', id: committed });
    assert.equal(request(6, source.handle, 0, p).value, 64);
    assert.equal(request(10, p, 4).value >>> 0, 0xdecafbad);
    const restored = await owner.control({ op: 'export', sessions: [session] });
    assert.equal(digest(restored), digest({ ...state, identities: fresh }), 'entire saved allocator and bytes installed');
    // Replacement does not admit a second unenumerated live participant.
    other = new NamedEventClient(owner.endpoint);
    const otherSession = other._call({ op: 'heapSession' });
    assert.throws(() => other._call({ op: 'heapRegister', identity: { process: 'foreign', session: otherSession,
      incarnation: 'foreign-process', threads: [{ tid: 1, incarnation: 'foreign-thread' }] } }), { code: 'ESHAREDHEAP_EXTERNAL' });
    await assert.rejects(owner.control({ ...prepare, replace: true, sessions: [] }), { code: 'ESHAREDHEAP_EXTERNAL' });
    assert.equal(request(10, p, 4).value >>> 0, 0xdecafbad);
    console.log('PASS populated bootstrap: explicit replacement, exact rollback/commit, busy and external census'); checks++;
  } finally {
    await other?.shutdown();
    await client.shutdown();
    await owner.close();
  }
}

(async () => { if (!process.argv.includes('--broker-only')) { if (!process.argv.includes('--guest-only')) model(); if (!process.argv.includes('--model-only')) await guest(); } if (!process.argv.includes('--guest-only')) await bootstrapBroker(); console.log('PASS heap5656 checks=' + checks); })().catch(e => { console.error(e); process.exitCode = 1; });
