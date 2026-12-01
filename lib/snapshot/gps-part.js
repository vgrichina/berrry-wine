'use strict';
// snapshot/gps-part.js -- the `gps` snapshot part: GPU stream v2 consumers
// (Glide, D3DIM, GL, D3D9 bridges; docs/snapshot.md, stages C and S10).
//
//   tl;dr
//   Two executor kinds, one rule: nothing is read back from the GPU.
//   - SOFTWARE executor: every pixel, depth sample and texture level lives in
//     the main wasm memory (Native.Device allocates through guest_alloc), so
//     its JS side is plain data: resource/shader/layout/sampler tables and
//     block descriptors into the restored memory. Saved whole; restore opens
//     a fresh executor (a canvas, no allocation) and assigns the tables, the
//     native device rebuilt without its constructor.
//   - any other executor (WebGL): driven through a GpsJournal (gps-journal.js)
//     from the moment it opens while a snapshot session is active. Saved: the
//     journal (a CPU keyframe plus the records since). Restore opens a fresh
//     executor and replays keyframe + tail into it -- texture and buffer
//     uploads from the saved guest bytes, targets re-cleared, the current
//     frame drawn again -- and shows the last PRESENT it replays.
//   Both: the presenter (stamp, counters, its window) and the frame layer
//   object the renderer part saved for that window are re-linked.
//   - the CLI render owner (--d3dim-render-owner, a Node Worker): its
//     executor journals inside the Worker; settle fetches the journal,
//     restore replays it into a fresh owner.
//   A --gpu-stream-dump tee on a local executor is diagnostic: the bridge's
//   executor is read through it, and the dump's path, byte length and record
//   count are saved; restore cuts the same file back to that length and
//   appends, so a save+load run writes the straight run's dump.
//   Refuses: the browser's render-Worker route, a dump tee on the render
//   owner, a non-software executor opened before the session armed its
//   journal, a pending executor error.
const codec = require('./codec');
const { GpsJournal, Tracker, journaled } = require('./gps-journal');

const EXEC_WIRING = new Set(['options', 'canvas', 'nowMs']);
const DEVICE_WIRING = new Set(['options']);

function registerGpsPart(registry, ctx, options = {}) {
  const SoftwareExec = require('../gpu-stream-software');
  const Native = require('../d3d9-software-backend');
  const bridges = () => {
    const out = [];
    const add = (api, b) => { if (b) out.push([api, b]); };
    add('glide', ctx.glideBridge);
    add('d3dim', ctx.d3dimBridge);
    add('gl', ctx.getGlGpsBridge && ctx.getGlGpsBridge());
    add('d3d9', ctx.getD3d9GpsBridge && ctx.getD3d9GpsBridge());
    return out;
  };
  const opened = b => !!(b.executor || b.nodeOwner || b.endpointReady || b.endpoint);
  // The executor under a --gpu-stream-dump tee (GpuStream.tee).
  const core = b => b.executor && b.dump && b.executor.writer === b.dump ? b.executor.inner : b.executor;
  const softwareExecutor = b => core(b) instanceof SoftwareExec.Executor;
  const journalOf = b => core(b) && core(b).journal instanceof GpsJournal ? core(b).journal : null;
  const dumpState = b => b.dump ? { path: b.options.dumpPath || null, bytes: b.dump.bytes, records: b.dump.records } : null;
  // The CLI render owner (--d3dim-render-owner: a Node Worker whose executor
  // lives in that Worker's own memory) keeps its journal over there; settle
  // fetches it, as of the bridge's kick count, for save and digest.
  const ownerOf = b => b.nodeOwner && !b.nodeOwner.closed ? b.nodeOwner : null;
  const JCOPTS = { classes: { GpsJournal, Tracker } };
  const ownerJournals = new WeakMap();   // bridge -> { kicks, journal }
  const ownerJournal = b => {
    const c = ownerJournals.get(b);
    if (!c || c.kicks !== b.stats.kicks) throw new Error('snapshot gps: render owner journal not settled at this batch');
    return c.journal;
  };
  const renderer = () => ctx.renderer || null;

  // The journal goes on as an executor opens, so it has seen every record
  // that executor ever ran. Software executors keep their state in memory.
  if (options.journal) {
    ctx.gpsWrapExecutor = executor =>
      executor instanceof SoftwareExec.Executor ? executor : journaled(executor, new GpsJournal());
  }

  // A non-software executor's present surface is GPU state: the renderer part
  // saves a token for it, and the restore below puts the replayed one back.
  ctx.snapshotGpsSurface = v => {
    if (!v) return false;
    for (const [, b] of bridges()) {
      const j = journalOf(b);
      if (!j) continue;
      const inner = core(b).inner;
      if (v === inner.canvas || (inner.backend && v === inner.backend.canvas) ||
        (b.presenter.layer && v === b.presenter.layer.canvas && v !== b.presenter.canvas)) return true;
    }
    return false;
  };
  ctx.snapshotGpsLayerOwned = layer => bridges().some(([, b]) => b.presenter && b.presenter.layer === layer);

  const presenterState = b => {
    const p = b.presenter, r = renderer();
    let hwnd = null;
    if (p.win && r && r.windows) for (const [h, w] of Object.entries(r.windows)) if (w === p.win) { hwnd = +h; break; }
    const layer = p.layer;
    return {
      hwnd, presents: p.presents, stale: p.stale, stamp: p.stamp,
      layer: layer ? { kind: layer.kind, api: layer.api, writeSeq: layer.writeSeq, mergedIntoWindow: !!layer.mergedIntoWindow,
        canvas: !layer.canvas ? null : layer.canvas === p.canvas ? 'own' : 'surface' } : null,
    };
  };
  const pick = () => bridges().filter(([, b]) => opened(b)).map(([api, b]) => {
    if (ownerOf(b)) return [api, { owner: { ring: b.nodeOwnerRing, journal: ownerJournal(b) }, stats: b.stats, presenter: presenterState(b) }];
    const j = journalOf(b);
    if (j) return [api, { journal: j, stats: b.stats, presenter: presenterState(b), dump: dumpState(b) }];
    const ex = core(b), o = {};
    for (const k of Object.keys(ex)) if (!EXEC_WIRING.has(k) && typeof ex[k] !== 'function') o[k] = ex[k];
    return [api, { exec: o, stats: b.stats, presenter: presenterState(b), dump: dumpState(b) }];
  });
  const copts = {
    classes: { NativeDevice: Native.Device, GpsJournal, Tracker },
    // *CpuMs are wall-clock profiling tallies, not state.
    skip: (k, v, path) => typeof v === 'function' || /CpuMs$/.test(k) ||
      (/^\$\[\d+\]\[1\]\.exec\.native$/.test(path) && DEVICE_WIRING.has(k)),
  };

  // Put the presenter back on the layer object the renderer part restored for
  // its window (one object: win._gpuFrameLayer, win._dxFrameLayer and
  // presenter.layer), or on a fresh one when it had no window.
  const restorePresenter = (b, s, surface) => {
    const p = b.presenter, r = renderer();
    p.presents = s.presents; p.stale = s.stale; p.stamp = s.stamp;
    const win = s.hwnd !== null && r && r.windows ? r.windows[s.hwnd] || null : null;
    if (s.hwnd !== null && !win) throw new Error(`snapshot gps: presenter window ${s.hwnd} is not in the restored renderer`);
    p.win = win;
    if (!s.layer) { p.layer = null; return; }
    let layer = win && win._gpuFrameLayer && win._gpuFrameLayer.api === s.layer.api ? win._gpuFrameLayer : null;
    if (!layer) layer = { kind: s.layer.kind, api: s.layer.api, canvas: null, writeSeq: 0 };
    layer.writeSeq = s.layer.writeSeq; layer.mergedIntoWindow = s.layer.mergedIntoWindow;
    if (s.layer.canvas === 'own') p.canvas = layer.canvas;
    else if (s.layer.canvas === 'surface' && surface) layer.canvas = surface;
    p.layer = layer;
  };

  registry.register({
    id: 'gps', version: 2, stage: 'C', owner: 'lib/gpu-stream-host.js', after: ['renderer'],
    claims: ['Bridge', 'Executor', 'Presenter'],
    settle: async () => {
      for (const [, b] of bridges()) {
        // A KICK_CLOSE retires its owner asynchronously: let it finish.
        if (b.workerClosing) await b.workerClosing.catch(() => {});
        const owner = ownerOf(b);
        if (!owner || !owner.journaled) continue;
        const kicks = b.stats.kicks, enc = await owner.journal();
        ownerJournals.set(b, { kicks, journal: codec.decode(enc.json, enc.blobs, JCOPTS) });
      }
    },
    quiesce: () => {
      for (const [api, b] of bridges()) {
        if (!opened(b)) continue;
        // The browser's render Worker (stage D, out of scope for the CLI).
        if (b.endpointReady || b.endpoint) return `${api}: GPU stream browser render-Worker route (stage D: not saved)`;
        if (b.nodeOwner && !b.nodeOwner.closed) {
          if (!b.nodeOwner.journaled) return `${api}: render owner opened without the snapshot journal`;
          if (b.dump) return `${api}: GPU stream dump tee attached to the render owner`;
          if (b.workerAsyncError) return `${api}: pending executor error`;
          continue;
        }
        if (b.dump && !b.options.dumpPath) return `${api}: GPU stream dump tee to a sink function`;
        if (b.dump && b.executor && b.executor.writer !== b.dump) return `${api}: GPU stream dump open but not teeing this executor`;
        if (b.workerAsyncError) return `${api}: pending executor error`;
        if (!softwareExecutor(b) && !journalOf(b))
          return `${api}: ${b.executor && b.executor.constructor ? b.executor.constructor.name : 'GPU'} executor opened without the snapshot journal`;
      }
      return null;
    },
    save: () => {
      for (const [api, b] of bridges()) {
        const j = journalOf(b);
        if (!j) continue;
        const lost = j.lostIds();
        console.log(`[snapshot] gps ${api}: journal tail ${j.tail.length} record(s) ${j.tailBytes} bytes, ` +
          `${j.rebases} keyframe(s) (${j.lossyRebases} lossy)` +
          (lost.length ? `; GPU-derived content restored as created: id(s) ${lost.join(',')}` : ''));
      }
      return codec.encode(pick(), copts);
    },
    digest: () => codec.digest(pick(), copts),
    restore: async ({ json, blobs }) => {
      const saved = codec.decode(json, blobs, copts);
      const live = new Map(bridges());
      // _closeLocal resets the presenter, detaching it from its window: keep
      // the layers the renderer part just restored on the windows.
      const r = renderer();
      const LAYER_KEYS = ['_gpuFrameLayer', '_dxFrameLayer'];
      const layers = r && r.windows ? Object.values(r.windows).flatMap(w =>
        LAYER_KEYS.filter(k => k in w).map(k => [w, k, w[k]])) : [];
      for (const [, b] of live) if (opened(b) && b._closeLocal) b._closeLocal();
      for (const [w, k, v] of layers) w[k] = v;
      for (const [api, rec] of saved) {
        let b = live.get(api);
        if (!b && api === 'd3dim' && ctx.ensureD3dimGpsBridge) b = ctx.ensureD3dimGpsBridge();
        if (!b && api === 'gl' && ctx.ensureGlGpsBridge) b = ctx.ensureGlGpsBridge();
        if (!b && api === 'd3d9' && ctx.ensureD3d9GpsBridge) b = ctx.ensureD3d9GpsBridge();
        if (!b) throw new Error(`snapshot gps: no ${api} bridge after boot`);
        if (rec.owner) {
          // A fresh render owner, the journal replayed into its executor
          // (its replayed PRESENTs post no frames: the renderer part restored
          // the layer's pixels).
          if (!b.options.createNodeRenderOwner) throw new Error(`snapshot gps: ${api} saved on the render owner; this run has none (--d3dim-render-owner)`);
          const owner = b._openNodeOwner(rec.owner.ring);
          if (!owner.journaled) throw new Error(`snapshot gps: ${api} render owner opened without the journal on restore`);
          await owner.replay(codec.encode(rec.owner.journal, JCOPTS));
          codec.assignInPlace(b.stats, rec.stats);
          ownerJournals.set(b, { kicks: b.stats.kicks, journal: rec.owner.journal });
          if (rec.presenter) restorePresenter(b, rec.presenter, null);
          continue;
        }
        // The dump continues the saved file; _openLocal tees with b.dump.
        if (b.dump) { b.dump.close(); b.dump = null; }
        if (rec.dump) {
          if (rec.dump.path !== (b.options.dumpPath || null))
            throw new Error(`snapshot gps: ${api} dump was ${rec.dump.path}, this run dumps to ${b.options.dumpPath || 'nothing'} (resume needs the same --gpu-stream-dump)`);
          b.dump = new (require('../gpu-stream').DumpWriter)(rec.dump.path, rec.dump);
        } else if (b.options.dumpPath)
          throw new Error(`snapshot gps: ${api} had no dump when saved; a dump started mid-stream would miss its creates`);
        const outer = b._openLocal();
        const ex = outer.writer === b.dump && b.dump ? outer.inner : outer;
        let surface = null;
        if (rec.journal) {
          if (!(ex.journal instanceof GpsJournal)) throw new Error(`snapshot gps: ${api} bridge opened an executor without the journal on restore`);
          const inner = ex.inner;
          // Replayed PRESENTs draw again but are not new frames: the last one
          // is the picture the layer shows.
          const onPresent = inner.onPresent;
          inner.onPresent = frame => { surface = frame.surface || null; };
          try { rec.journal.replayInto(inner); }
          finally { inner.onPresent = onPresent; }
          ex.journal = rec.journal;
          b.executor = outer;
        } else {
          if (!(ex instanceof SoftwareExec.Executor)) throw new Error(`snapshot gps: ${api} bridge opened a non-software executor on restore`);
          Object.assign(ex, rec.exec);
          if (ex.native) {
            ex.native.options = { width: ex.native.width, height: ex.native.height,
              getExports: ex.options.getExports, getMemory: ex.options.getMemory };
            if (ex.canvas) { ex.canvas.width = ex.width; ex.canvas.height = ex.height; }
          }
          b.executor = outer;
        }
        codec.assignInPlace(b.stats, rec.stats);
        if (rec.presenter) restorePresenter(b, rec.presenter, surface);
      }
    },
  });
}

module.exports = { registerGpsPart };
