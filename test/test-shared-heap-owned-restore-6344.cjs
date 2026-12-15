'use strict';
// Win98 emulator authority: populated boot graph replacement must stage the
// new identity graph without changing the boot heap's owners or waiters.
const assert = require('node:assert/strict');
const { NamedEventAuthority, NamedEventClient } = require('../lib/named-event-authority');
const { SharedHeap, CAPACITY } = require('../lib/shared-heap');
const codec = require('../lib/snapshot/codec');
const clone = x => structuredClone(x);
const sourceIdentity = [{ process: 'saved', session: 'saved-session', incarnation: 'saved-process',
  threads: [1, 2].map(tid => ({ tid, incarnation: 'saved-thread-' + tid })) }];
const actor = (p, tid) => ({ process: p.process, session: p.session, processIncarnation: p.incarnation,
  tid, tidIncarnation: p.threads.find(t => t.tid === tid).incarnation });
const source = new SharedHeap({ identities: sourceIdentity });
const sc = (op, a = 0, b = 0, c = 0, tid = 1) => source.call(op, a, b, c, 0, actor(sourceIdentity[0], tid));
const ptr = sc(3, source.handle, 8, 64).value;
sc(3, source.handle, 8, 24); sc(3, source.handle, 8, 32); sc(4, source.handle, 0, ptr + 64);
sc(20, ptr, 1); sc(21, ptr, 1); sc(22, ptr, 1); sc(22, ptr, 1); sc(22, ptr, 2, 0, 2);
sc(11, ptr + 32, 4, 0x6344cafe);
source.bytes[CAPACITY - 1] = 77;
const saved = source.exportState(sourceIdentity);

async function fixture(fn) {
  const owner = new NamedEventAuthority(), client = new NamedEventClient(owner.endpoint);
  const session = client._call({ op: 'heapSession' });
  const boot = { process: 'owned-live', session, incarnation: 'owned-process',
    threads: [1, 2].map(tid => ({ tid, incarnation: 'boot-thread-' + tid })) };
  client._call({ op: 'heapRegister', identity: boot });
  const call = (action, a = 0, b = 0, c = 0, tid = 1) => client._call({ op: 'sharedHeap',
    action, a, b, c, d: 0, actor: boot.threads.find(t => t.tid === tid) });
  const handle = call(1).value, address = call(3, handle, 8, 96).value;
  call(20, address, 1); call(21, address, 1); call(22, address, 1); call(22, address, 1);
  call(22, address, 2, 0, 2); call(11, address + 32, 4, 0xdead6344);
  const fresh = { ...boot, threads: boot.threads.map(t => ({ ...t, incarnation: 'fresh-' + t.tid })) };
  const request = { op: 'prepare', sessions: [session], replace: true, state: saved,
    targetIdentities: [fresh], sourceIdentities: sourceIdentity, sourceGeneration: saved.generation,
    bindings: [{ sourceProcess: 'saved', targetProcess: fresh.process, threads: sourceIdentity[0].threads.map((t, i) =>
      ({ sourceTid: t.tid, sourceIncarnation: t.incarnation, targetTid: fresh.threads[i].tid,
        targetIncarnation: fresh.threads[i].incarnation })) }] };
  const exportNow = () => owner.control({ op: 'export', sessions: [session] });
  try { await fn({ owner, client, boot, fresh, call, handle, address, session, request, exportNow }); }
  finally { await client.shutdown(); await owner.close(); }
}

(async () => {
  await fixture(async ({ owner, client, boot, fresh, call, request, exportNow }) => {
    const before = await exportNow(), digest = codec.digest(before);
    await assert.rejects(owner.control({ ...request, replace: false }), { code: 'ESHAREDHEAP_TARGET' });
    const id = await owner.control(request);
    assert.equal(codec.digest(await exportNow()), digest, 'prepare preserves full populated boot export/census');
    const candidate = await owner.control({ op: 'candidate', id });
    assert.deepEqual(candidate.identities, [fresh]);
    const logical = require('../lib/snapshot/shared-heap-part').logicalState;
    assert.equal(codec.digest(logical(candidate)), codec.digest(logical(saved)));
    const envelope = state => ({ state, sourceGeneration: state.generation, sourceIdentities: clone(state.identities),
      holders: state.identities[0].threads.map((t, i) => ({ handle: i ? 123 : null, tid: t.tid, incarnation: t.incarnation })) });
    const compare = require('../lib/snapshot/shared-heap-part').compareSnapshotStates;
    assert(compare(envelope(saved), envelope(candidate)).equal);
    assert.throws(() => compare(envelope(saved), envelope(saved)), { code: 'ESHAREDHEAP_IDENTITY' });
    for (const change of [x => x.state.bytes[CAPACITY - 1] ^= 1,
      x => x.state.live[0].size--, x => x.holders[1].handle++, x => x.extra = 'significant']) {
      const bad = envelope(clone(candidate)); change(bad); assert.equal(compare(envelope(saved), bad).equal, false);
    }
    for (const change of [x => x.state.sections[0].owner.tidIncarnation += '-stale',
      x => x.sourceGeneration ^= 2, x => x.sourceIdentities[0].session += '-stale',
      x => x.holders[1].handle = null, x => x.state.sections[0].waiters.push(clone(x.state.sections[0].waiters[0]))]) {
      const bad = envelope(clone(candidate)); change(bad); assert.throws(() => compare(envelope(saved), bad));
    }
    await assert.rejects(owner.control(request), { code: 'EBUSY' });
    assert.throws(() => call(1), { code: 'EBUSY' });
    assert.throws(() => client._call({ op: 'heapRegister', identity: boot }), { code: 'EBUSY' });
    await owner.control({ op: 'commit', id });
    assert.deepEqual((await exportNow()).identities, [fresh]);
    await owner.control({ op: 'abort', id });
    assert.equal(codec.digest(await exportNow()), digest, 'later-part failure restores ALL bytes, allocator, CS and identities');
    assert.equal(call(10, before.live[0].address + 32, 4).value >>> 0, 0xdead6344);
    await assert.rejects(owner.control({ op: 'commit', id }), { code: 'ESHAREDHEAP_TRANSACTION' });
    const again = await owner.control(request);
    await owner.control({ op: 'commit', id: again }); await owner.control({ op: 'finish', id: again });
    await assert.rejects(owner.control({ op: 'abort', id: again }), { code: 'ESHAREDHEAP_TRANSACTION' });
    assert.equal(codec.digest(logical(await exportNow())), codec.digest(logical(saved)));
    console.log('PASS populated owner+waiter boot prepare/commit/later-failure rollback/finish and EBUSY');
  });
  await fixture(async ({ owner, request, exportNow, boot }) => {
    const before = codec.digest(await exportNow());
    for (const change of [r => r.targetIdentities[0].session += '-foreign',
      r => r.targetIdentities[0].incarnation += '-foreign', r => r.targetIdentities[0].process += '-foreign',
      r => r.sourceGeneration ^= 2, r => r.state.sections[0].owner.tidIncarnation += '-stale']) {
      const bad = clone(request); change(bad); await assert.rejects(owner.control(bad));
      assert.equal(codec.digest(await exportNow()), before);
    }
    const peer = new NamedEventClient(owner.endpoint);
    try {
      const session = peer._call({ op: 'heapSession' });
      peer._call({ op: 'heapRegister', identity: { ...boot, process: 'foreign', session, incarnation: 'foreign' } });
      await assert.rejects(owner.control(request), { code: 'ESHAREDHEAP_EXTERNAL' });
    } finally { await peer.shutdown(); }
    console.log('PASS stale generation/foreign target/source actor and foreign participant fail closed');
  });
  await fixture(async ({ owner, client, request }) => {
    const id = await owner.control(request);
    await client.shutdown();
    await assert.rejects(owner.control({ op: 'commit', id }), { code: 'ESHAREDHEAP_EXTERNAL' });
    await owner.control({ op: 'abort', id });
    await assert.rejects(owner.control({ ...request, sessions: [] }), { code: 'ESHAREDHEAP_EXTERNAL' });
    console.log('PASS participant retirement cannot commit or revive its old session');
  });
  const targetScope = [{ process: 'aba-target', session: 'aba-session', incarnation: 'aba-process',
    threads: [1, 2].map(tid => ({ tid, incarnation: 'aba-thread-' + tid })) }];
  for (const mutate of [h => { const p = h.allocate(8, 8).value; h.release(p); },
    h => { const next = clone(targetScope); next[0].threads[1].incarnation += '-new';
      h.reconcileOwnedThreads(next); h.reconcileOwnedThreads(targetScope); }]) {
    const h = new SharedHeap({ identities: targetScope });
    const options = { sourceIdentities: sourceIdentity, sourceGeneration: saved.generation,
      expectedEpoch: h.epoch, expectedGeneration: h.generation, replace: true,
      bindings: [{ sourceProcess: 'saved', targetProcess: targetScope[0].process,
        threads: sourceIdentity[0].threads.map((t, i) => ({ sourceTid: t.tid, sourceIncarnation: t.incarnation,
          targetTid: targetScope[0].threads[i].tid, targetIncarnation: targetScope[0].threads[i].incarnation })) }] };
    const tx = h.prepareImport(saved, options); mutate(h);
    assert.throws(() => h.commitImport(tx), { code: 'ESHAREDHEAP_STALE' });
    assert.throws(() => h.prepareImport(saved, options), { code: 'ESHAREDHEAP_STALE' });
  }
  console.log('PASS allocator ABA and participant-incarnation ABA retain monotonic epoch freshness');
  const h = new SharedHeap({ identities: targetScope }), input = clone(saved);
  const options = { sourceIdentities: sourceIdentity, sourceGeneration: saved.generation,
    expectedEpoch: h.epoch, expectedGeneration: h.generation, replace: true,
    bindings: [{ sourceProcess: 'saved', targetProcess: targetScope[0].process,
      threads: sourceIdentity[0].threads.map((t, i) => ({ sourceTid: t.tid, sourceIncarnation: t.incarnation,
        targetTid: targetScope[0].threads[i].tid, targetIncarnation: targetScope[0].threads[i].incarnation })) }] };
  const record = input.live[0];
  Object.defineProperty(input.live, 0, { enumerable: true, get() { h.allocate(8, 8); return record; } });
  assert.throws(() => h.prepareImport(input, options), { code: 'ESHAREDHEAP_STALE' });
  assert.equal(h.live.size, 1, 'reentrant caller mutation survives; snapshot never overwrites it');
  const accessor = clone(saved); let invoked = false;
  Object.defineProperty(accessor, 'top', { enumerable: true, get() { invoked = true; return saved.top; } });
  assert.throws(() => h.prepareImport(accessor, { ...options, expectedEpoch: h.epoch }), { code: 'ESHAREDHEAP_STATE' });
  assert.equal(invoked, false, 'root getters are rejected before invocation');
  console.log('PASS reentrant preparation cannot adopt its changed epoch; root accessors rejected before use');
})().catch(error => { console.error(error); process.exitCode = 1; });
