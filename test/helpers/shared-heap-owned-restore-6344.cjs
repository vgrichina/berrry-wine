'use strict';
const assert = require('node:assert/strict');
const codec = require('../../lib/snapshot/codec'), wasm = require('../../lib/snapshot/wasm-state');
const { ThreadManager } = require('../../lib/thread-manager');
let manager;
const register = ThreadManager.prototype.registerSnapshot;
ThreadManager.prototype.registerSnapshot = function(...args) { manager = this; return register.apply(this, args); };
const api = require('../../lib/snapshot/session'), create = api.createSnapshotSession;
api.createSnapshotSession = options => {
  const snap = create(options), load = options.getArg('snapshot-load', null), mode = process.env.HEAP6344_MODE;
  const extra = { value: load ? 0 : 37 };
  snap.registry.register({ id: 'late-6344', version: 1, after: ['shared-heap'],
    save: () => codec.encode(extra), restore: chunk => Object.assign(extra, codec.decode(chunk.json, chunk.blobs)),
    prepareRestore: () => ({ commit: () => { if (mode === 'fail') throw Error('6344:later-commit-failure'); },
      rollback: () => {}, finish: () => {} }),
  });
  let memory, globals;
  const bind = snap.bindMemory, prepare = snap.prepareBytes, restore = snap.restoreAtStart;
  snap.bindMemory = m => { memory = m; return bind(m); };
  snap.prepareBytes = bytes => { globals = wasm.mutableGlobals(bytes); return prepare(bytes); };
  snap.restoreAtStart = async (...args) => {
    if (!load) return restore(...args);
    const e = manager.mainInstance.exports, heap = manager._heapSnapshotRuntime;
    const call = (op, a = 0, b = 0, c = 0) => heap.operation(e.get_process_id(), e, op, a, b, c, 0).value;
    const handle = call(1), address = call(3, handle, 8, 96);
    call(20, address, e.get_current_thread_id()); call(21, address, e.get_current_thread_id());
    call(22, address, e.get_current_thread_id()); call(22, address, e.get_current_thread_id());
    call(11, address + 32, 4, 0x6344cafe);
    snap.registry.boot();
    const part = snap.registry.get('shared-heap'); await part.settle();
    const state = codec.decode(part.save().json, part.save().blobs);
    assert(state.state.top > 0 && state.state.sections[0].recursion === 2);
    const before = { memory: wasm.saveMemory(memory).data, instances: snap.natives.slice(),
      globals: wasm.saveGlobals(snap.natives.map(n => n.exports), globals), state: codec.digest(state),
      digests: snap.registry.digests(), loaded: snap.loadedMeta() };
    try {
      const batch = await restore(...args);
      assert.equal(mode, 'success'); await part.settle();
      const after = codec.decode(part.save().json, part.save().blobs);
      assert.notEqual(after.holders[0].incarnation, state.holders[0].incarnation);
      console.log('6344:populated-boot-restore:PASS'); return batch;
    } catch (error) {
      assert.equal(mode, 'fail'); assert.match(error.message, /6344:later-commit-failure/);
      assert.equal(Buffer.compare(wasm.saveMemory(memory).data, before.memory), 0);
      assert.deepEqual(snap.natives, before.instances);
      assert.deepEqual(wasm.saveGlobals(snap.natives.map(n => n.exports), globals), before.globals);
      assert.deepEqual(snap.loadedMeta(), before.loaded);
      await part.settle();
      assert.equal(codec.digest(codec.decode(part.save().json, part.save().blobs)), before.state);
      assert.deepEqual(snap.registry.digests(), before.digests);
      assert.equal(call(10, address + 32, 4) >>> 0, 0x6344cafe);
      assert.equal(extra.value, 0);
      console.log('6344:populated-boot-memory-globals-instances-export-census-registry-session-rollback:PASS');
      throw error;
    }
  };
  return snap;
};
