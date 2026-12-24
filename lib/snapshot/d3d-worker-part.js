(function() {
'use strict';
// snapshot/d3d-worker-part.js -- the `d3d-worker` snapshot part
// (docs/snapshot.md, S10): the CLI's --d3d-worker software-OpenGL render
// Worker (lib/d3d-command-stream.js Encoder + lib/d3d-render-worker.js).
//
//   tl;dr
//   The Worker rasterizes into the shared memory (saved with it); its own
//   state is a second instance's globals (heap arena, GL scratch, counters)
//   plus the producer's slot sequence numbers and counters.
//     settle   Encoder.snapshotSettle(): wait for readiness, submit queued
//              records, wait until every batch replayed (no fence counted, no
//              time bound, a log line per 10 s); then ask the Worker for its
//              globals. A failed Worker throws (a fault, not a save point).
//     restore  the run's own fresh Encoder (same --d3d-worker flag) adopts:
//              slots and control words, then the Worker's globals
//   Never refuses. main's encoder is never explicit-fence (only a guest
//   Worker's shared-render encoder is): asserted.
//   The producer's batch boundaries race the consumer (an "Idle" submit), so
//   the digest holds only what the guest determines: the Worker's globals
//   and the queued/fenced counts, never waits or wall-clock replay time.
const codec = (typeof require === 'function' ? require('./codec') : globalThis.SnapshotCodec);
const { invariant } = (typeof require === 'function' ? require('./refusals') : globalThis.SnapshotRefusals);

const DETERMINED = ['queued', 'glQueued', 'glTexQueued', 'fences', 'fallbacks', 'bytes'];

function registerD3dWorkerPart(registry, ctx) {
  let settled = null;
  const enc = () => ctx.d3dCommands || null;
  const mark = e => [e.lastSubmitted, e.stats.queued, e.stats.glTexQueued || 0, e.stats.fences].join(',');
  const pick = () => {
    const e = enc();
    if (!e) return null;
    if (!settled || settled.encoder !== e || settled.mark !== mark(e) || !e.snapshotIdle())
      invariant('d3d-worker: render Worker state not settled at this point');
    return { producer: e.snapshotState(), worker: settled.worker };
  };
  registry.register({
    id: 'd3d-worker', version: 1, stage: 'C', owner: 'lib/d3d-command-stream.js', after: ['gps'],
    claims: ['Encoder'],
    settle: async () => {
      const e = enc();
      if (!e) return;
      if (e.explicitFence) invariant('d3d-worker: main\'s --d3d-worker encoder is explicit-fence');
      await e.snapshotSettle();
      settled = { encoder: e, mark: mark(e), worker: await e.snapshotWorker() };
    },
    save: () => codec.encode(pick()),
    digest: () => {
      const s = pick();
      if (!s) return codec.digest(null);
      return codec.digest({ globals: s.worker.globals, verticesGuest: s.worker.verticesGuest,
        stats: DETERMINED.map(k => s.producer.stats[k] || 0) });
    },
    restore: async ({ json, blobs }) => {
      const saved = codec.decode(json, blobs);
      const e = enc();
      if (!saved) {
        if (e) throw new Error('snapshot d3d-worker: saved without --d3d-worker; this run has one');
        return;
      }
      if (!e) throw new Error('snapshot d3d-worker: saved on --d3d-worker; this run has none');
      await e.snapshotAdopt(saved.producer, saved.worker);
      settled = { encoder: e, mark: mark(e), worker: saved.worker };
    },
  });
}

if (typeof module !== 'undefined' && module.exports) module.exports = { registerD3dWorkerPart };
else globalThis.SnapshotD3dWorkerPart = { registerD3dWorkerPart };

})();
