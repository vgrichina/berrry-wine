'use strict';
// Test-only rollback probe around the real CLI session. Never alters a guest
// result or a production snapshot fingerprint; the extra part is present in
// both source and fresh probe processes.
const assert = require('node:assert/strict');
const codec = require('../../lib/snapshot/codec');
const wasm = require('../../lib/snapshot/wasm-state');
const authority = require('../../lib/named-event-authority');
const owners = [], Authority = authority.NamedEventAuthority;
authority.NamedEventAuthority = class extends Authority {
  constructor(...args) { super(...args); owners.push(this); }
};
const api = require('../../lib/snapshot/session'), create = api.createSnapshotSession;
api.createSnapshotSession = options => {
  const snap = create(options), load = !!options.getArg('snapshot-load', null);
  const state = { value: load ? 0 : 37 };
  snap.registry.register({ id: 'late-5672', version: 1, after: ['shared-heap'],
    save: () => codec.encode(state),
    restore: ({ json, blobs }) => {
      state.value = codec.decode(json, blobs).value;
      if (process.env.HEAP5672_PROBE === 'late-failure' && state.value === 37)
        throw Error('5672:authored-late-part-failure');
      if (process.env.HEAP5672_PROBE === 'digest-failure' && state.value === 37) state.value = 38;
    },
    prepareRestore: async () => process.env.HEAP5672_PROBE === 'commit-failure' ? {
      commit: () => { throw Error('5672:authored-later-commit-failure'); },
      rollback: () => {}, finish: () => {},
    } : null,
  });
  let memory, globals;
  const bind = snap.bindMemory, prepare = snap.prepareBytes, restore = snap.restoreAtStart;
  snap.bindMemory = m => { memory = m; return bind(m); };
  snap.prepareBytes = bytes => { globals = wasm.mutableGlobals(bytes); return prepare(bytes); };
  snap.restoreAtStart = async (...args) => {
    if (!load || process.env.HEAP5672_PROBE === 'normal') return restore(...args);
    const before = wasm.saveMemory(memory).data;
    const instances = snap.natives.slice();
    const values = wasm.saveGlobals(instances.map(n => n.exports), globals);
    try { await restore(...args); throw Error('5672:expected-rejection-missing'); }
    catch (error) {
      assert.equal(Buffer.compare(wasm.saveMemory(memory).data, before), 0, 'all wasm memory rolled back');
      assert.deepEqual(wasm.saveGlobals(instances.map(n => n.exports), globals), values, 'all original globals rolled back');
      assert.deepEqual(snap.natives, instances, 'all new native instances removed');
      assert.equal(state.value, 0, 'later host part rolled back');
      assert.equal(owners.length, 1, 'one fresh private authority');
      assert.equal(await owners[0].control({ op: 'export', sessions: [] }), null, 'fresh authority still has no heap');
      console.log('5672:rollback-memory-globals-instances-host-authority:PASS');
      throw error;
    }
  };
  return snap;
};
