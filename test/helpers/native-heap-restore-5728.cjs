'use strict';
// Test-only observation of the real session transaction. No guest results or
// transport credentials are supplied by this probe.
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path');
const codec = require('../../lib/snapshot/codec'), wasm = require('../../lib/snapshot/wasm-state');
const auth = require('../../lib/named-event-authority'), owners = [];
const Authority = auth.NamedEventAuthority;
const registrations = [], call = auth.NamedEventClient.prototype._call;
auth.NamedEventClient.prototype._call = function(request) {
  const value = call.call(this, request);
  if (['heapRegister', 'heapUnregister'].includes(request.op)) registrations.push({ op: request.op, value });
  return value;
};
auth.NamedEventAuthority = class extends Authority {
  constructor(...args) { super(...args); owners.push(this); }
};
const api = require('../../lib/snapshot/session'), create = api.createSnapshotSession;
api.createSnapshotSession = options => {
  const snap = create(options), load = options.getArg('snapshot-load', null);
  const probe = process.env.HEAP5728_PROBE || 'normal', dir = process.env.HEAP5728_EVIDENCE;
  const state = { value: load ? 0 : 37 }, commits = [];
  let memory, globals, backend;
  snap.registry.register({ id: 'late-5728', version: 1, after: ['shared-heap'],
    save: () => codec.encode(state), restore: ({ json, blobs }) => Object.assign(state, codec.decode(json, blobs)),
    prepareRestore: async () => ({
      commit: async () => {
        // A genuine later participant commits before the failing participant.
        commits.push('late');
        if (probe === 'commit-failure') {
          const part = snap.registry.get('shared-heap'); await part.settle();
          assert(codec.decode(part.save().json, part.save().blobs).state, 'heap was already committed');
        }
      },
      rollback: () => { if (commits.includes('late')) commits.push('late-undo'); }, finish: () => {},
    }),
  });
  snap.registry.register({ id: 'fail-5728', version: 1, after: ['late-5728'],
    save: () => codec.encode(null), restore: () => {},
    prepareRestore: async () => ({
      commit: () => { if (probe === 'commit-failure') throw Error('5728:later-participant-commit-failure'); },
      rollback: () => {}, finish: () => {},
    }),
  });
  const bind = snap.bindMemory, prepare = snap.prepareBytes, setWorkers = snap.setWorkers, restore = snap.restoreAtStart;
  snap.bindMemory = m => { memory = m; return bind(m); };
  snap.prepareBytes = bytes => { globals = wasm.mutableGlobals(bytes); return prepare(bytes); };
  snap.setWorkers = (b, ...args) => { backend = b; return setWorkers(b, ...args); };
  snap.restoreAtStart = async (...args) => {
    if (!load) return restore(...args);
    // The VFS boot hook canonicalizes boot Buffers before host digests exist.
    snap.registry.boot();
    const before = wasm.saveMemory(memory).data, instances = snap.natives.slice();
    const values = wasm.saveGlobals(instances.map(n => n.exports), globals), loaded = snap.loadedMeta();
    const digests = snap.registry.digests(), keys = snap.registry.ids();
    const threadsBefore = structuredClone(snap.registry.get('threads').save().json);
    const wiring = backend && { next: backend._nextSlot, free: backend._freeSlots.slice(),
      slots: [...backend.slotTid], links: [...backend.threadLinks] };
    try {
      const batch = await restore(...args);
      if (probe !== 'normal') throw Error('5728:expected-rejection-missing');
      const part = snap.registry.get('shared-heap'); await part.settle();
      const heap = part.save();
      fs.writeFileSync(path.join(dir, 'restored-heap.host'), require('../../lib/snapshot/format').encodeHost(heap.json, heap.blobs));
      fs.writeFileSync(path.join(dir, 'restored-memory.bin'), wasm.saveMemory(memory).data);
      const registrations = [];
      for (const [slot, link] of backend.threadLinks) registrations.push({ slot, endpoint: link.endpointIdentity,
        worker: link.worker.threadId, values: await link.readExports(['get_current_thread_id', 'get_process_id',
          'writer_cpu_id', 'writer_cpu_row', 'writer_session_base']) });
      fs.writeFileSync(path.join(dir, 'adoption.json'), JSON.stringify({ registrations }, null, 2));
      return batch;
    } catch (error) {
      if (probe === 'normal') throw error;
      assert.equal(Buffer.compare(wasm.saveMemory(memory).data, before), 0, 'all memory rolled back after Worker retirement');
      assert.deepEqual(wasm.saveGlobals(instances.map(n => n.exports), globals), values, 'original globals');
      assert.deepEqual(snap.natives, instances); assert.equal(snap.loadedMeta(), loaded, 'session loaded state');
      fs.writeFileSync(path.join(dir, 'rollback-thread-diff.json'), JSON.stringify({
        first: api.firstDiff(threadsBefore, snap.registry.get('threads').save().json, '$'),
      }, null, 2));
      assert.deepEqual(snap.registry.ids(), keys); assert.deepEqual(snap.registry.digests(), digests, 'all registered host state');
      assert.equal(state.value, 0); assert(owners.length <= 1);
      if (owners.length) assert.equal(await owners[0].control({ op: 'export', sessions: [] }), null, 'heap and registration both undone');
      else assert.equal(registrations.length, 0, 'preflight never opened a heap authority');
      assert.deepEqual({ next: backend._nextSlot, free: backend._freeSlots, slots: [...backend.slotTid],
        links: [...backend.threadLinks] }, wiring, 'new physical links and scheduler wiring undone');
      assert.equal(backend._startingLinks.size, 0);
      if (probe === 'commit-failure') assert.deepEqual(commits, ['late', 'late-undo']);
      if (registrations.some(r => r.op === 'heapRegister')) assert.equal(registrations.at(-1).op, 'heapUnregister');
      fs.writeFileSync(path.join(dir, 'rollback.json'), JSON.stringify({ passed: true, commits, registrations, error: error.message }, null, 2));
      console.log('5728:rollback-memory-globals-registry-session-heap-workers:PASS');
      throw error;
    }
  };
  return snap;
};
