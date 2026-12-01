'use strict';
// snapshot/com-part.js -- snapshot part `com`: a process's COM owner state.
//
//   tl;dr
//   registerComPart(registry, ctx.comInterfaces, { tree })   (test/run.js)
//
//   save     ComInterfaceRuntime.snapshotState(): exports, owned proxies and
//            channels, leases, local-server registrations, completed results
//            (lib/com-interface-runtime.js), plus this thread's identity
//            stream (lib/com-ids.js). The authority side -- OXIDs, IPIDs,
//            export/proxy tables, queued and unpolled calls, activations --
//            is part `desktop` in the namespace owner. The two name the same
//            identities, so a restored tree continues every cross-process
//            reference and call where the saved one stood.
//   restore  rebuilds the runtime over the restored wasm without registering
//            its owner again (the restored authority already holds it).
//   lockstep in a session's process tree, a COM wait for another process
//            (an activation, a remote QueryInterface or call) steps this
//            process's children one batch per turn instead of sleeping 2 ms,
//            so a local server it launched runs a counted number of batches
//            per wait -- the same in every run. A process with no children
//            to step still waits on the wall (docs/snapshot.md).
//   Without a snapshot flag the part is registered and never called.
const codec = require('./codec');
const comIds = require('../com-ids');

function registerComPart(registry, runtime, { tree = null } = {}) {
  if (tree) {
    runtime.turn = async () => {
      if (!tree.released && tree.hasChildren()) await tree.step();
      else await new Promise(resolve => setTimeout(resolve, 2));
    };
  }
  const value = () => ({ ids: comIds.state(), runtime: runtime.snapshotState().state });
  registry.register({
    id: 'com', version: 1, owner: 'lib/com-interface-runtime.js', after: ['desktop'],
    quiesce: () => runtime.snapshotState().reason || null,
    live: () => {
      const s = runtime.snapshotState().state;
      if (!s || !s.owner) return null;
      const n = s.exports.length + s.identities.length + s.registrations.length;
      return n ? `${s.exports.length} export(s), ${s.identities.length} proxy identit(ies), ` +
        `${s.registrations.length} class registration(s)` : null;
    },
    save: () => codec.encode(value()),
    digest: () => codec.digest(value()),
    restore: ({ json, blobs }) => {
      const v = codec.decode(json, blobs);
      comIds.restore(v.ids);
      runtime.restoreState(v.runtime);
    },
  });
}
module.exports = { registerComPart };
