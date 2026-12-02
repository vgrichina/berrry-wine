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
//   lockstep in a session's process tree, each poll of a COM wait for
//            another process (an activation, a remote QueryInterface or
//            call) is a TURN instead of a 2 ms sleep: this process steps its
//            own children one batch, then -- when it is itself a child --
//            asks its parent for a turn (lib/snapshot/process-tree.js), which
//            services the parent's own COM, steps the waiter's siblings and
//            climbs the tree. So a server anywhere in the tree (a sibling, a
//            parent, a cousin) runs a counted number of batches per wait.
//   clock    the waits' deadlines (30 s per call/QI, 60 s per activation,
//            30 s per guest callback) run on a virtual clock that each turn
//            advances by one batch of guest time (--tick-ms-per-batch), not
//            the wall; the authority's own activation deadline is off in a
//            session (op 'lockstep'). Saved with the part.
//   settle   a COM service still running (a guest callback frame, a remote
//            wait) finishes before any save point looks.
//   Without a snapshot flag the part is registered and never called.
const codec = require('./codec');
const comIds = require('../com-ids');

function registerComPart(registry, runtime, { tree = null, tickMs = 0 } = {}) {
  const clock = { ms: 0 };
  if (tree) {
    const per = tickMs > 0 ? tickMs : 2;
    runtime.now = () => clock.ms;
    runtime.turn = async () => {
      clock.ms += per;
      let ran = false;
      if (!tree.released && tree.hasChildren()) { await tree.step(); ran = true; }
      if (await tree.turn()) ran = true;
      if (!ran) await new Promise(resolve => setTimeout(resolve, 2));
    };
    // A child's turn reaches this process: serve what it may be waiting on.
    tree.setTurnHook(async () => {
      const r = runtime.runtime;
      if (!r) return;
      await r.localServer.drain();
      await r.m.drain();
    });
  }
  const value = () => ({ ids: comIds.state(), clock: clock.ms, runtime: runtime.snapshotState().state });
  registry.register({
    id: 'com', version: 1, owner: 'lib/com-interface-runtime.js', after: ['desktop'],
    settle: () => runtime.settle(),
    // After settle a service still running, or a callback frame open outside
    // one, is an invariant break (thrown), never a refusal.
    quiesce: () => {
      const r = runtime.snapshotState().reason;
      if (r) require('./refusals').invariant(r);
      return null;
    },
    live: () => {
      const s = runtime.snapshotState().state;
      if (!s || !s.owner) return null;
      const parked = s.pending.filter(([, v]) => v.activation && !v.complete).length;
      const automation = s.automation ? s.automation.rows.length : 0;
      const n = s.exports.length + s.identities.length + s.registrations.length + parked + automation;
      return n ? `${s.exports.length} export(s), ${s.identities.length} proxy identit(ies), ` +
        `${s.registrations.length} class registration(s)` +
        (parked ? `, ${parked} parked activation(s)` : '') + (automation ? `, ${automation} automation object(s)` : '') : null;
    },
    save: () => codec.encode(value()),
    digest: () => codec.digest(value()),
    restore: ({ json, blobs }) => {
      const v = codec.decode(json, blobs);
      comIds.restore(v.ids);
      clock.ms = v.clock || 0;
      runtime.restoreState(v.runtime);
    },
  });
}
module.exports = { registerComPart };
