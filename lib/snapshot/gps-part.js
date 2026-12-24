(function() {
'use strict';
// snapshot/gps-part.js -- the `gps` snapshot part: GPU stream v2 consumers
// (Glide, D3DIM, GL, D3D9 bridges; docs/snapshot.md, stages C and S10).
//
//   tl;dr
//   Two executor kinds, one rule: nothing is read back from the GPU.
//   - SOFTWARE executor: every pixel, depth sample and texture level lives in
//     the main wasm memory (Native.Device allocates from its render arena,
//     09ai1, and page-backed mapped views; the arena's cursors are instance
//     globals, which the snapshot saves), so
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
//   - the browser's render-Worker route (stage D, options.createRenderEndpoint):
//     the same journal, kept by the endpoint (lib/gpu-stream-render-worker.js,
//     opened with {journal:true} in a session). Settle waits for in-flight
//     kicks (workerTail) and the open (endpointReady), then asks the endpoint
//     for its journal ({t:'gps-journal'}); restore opens a fresh endpoint and
//     replays it ({t:'gps-replay'}), which also re-arms the ring's doorbell.
//   A --gpu-stream-dump tee on a local executor is diagnostic: the bridge's
//   executor is read through it, and the dump's path (or that it went to the
//   run's sink function), byte length and record count are saved; restore
//   cuts the same file back to that length and appends (a sink: re-tees to
//   the run's options.dumpSink and counts on), so a save+load run writes the
//   straight run's dump.
//   Never refuses. Invariants throw (refusals.invariant): an owner, endpoint
//   or non-software executor opened without the journal, a dump tee on the
//   render owner or not teeing the executor, a pending executor error.
const codec = (typeof require === 'function' ? require('./codec') : globalThis.SnapshotCodec);
const { GpsJournal, Tracker, journaled } = (typeof require === 'function' ? require('./gps-journal') : globalThis.GpsJournal);
const { invariant, settleWatch } = (typeof require === 'function' ? require('./refusals') : globalThis.SnapshotRefusals);

// Await a hermetic operation however long it takes, one log line per 10 s.
async function settled(promise, what) {
  const watch = settleWatch(what);
  const timer = setInterval(() => watch(), 1000);
  try { return await promise; } finally { clearInterval(timer); }
}

const EXEC_WIRING = new Set(['options', 'canvas', 'nowMs']);
const DEVICE_WIRING = new Set(['options']);

function registerGpsPart(registry, ctx, options = {}) {
  const SoftwareExec = (typeof require === 'function' ? require('../gpu-stream-software') : globalThis.GpuStreamSoftware);
  const Native = (typeof require === 'function' ? require('../d3d9-software-backend') : globalThis.D3D9SoftwareBackend);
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
  const dumpState = b => b.dump ? { path: b.options.dumpPath || null, sink: !b.options.dumpPath,
    bytes: b.dump.bytes, records: b.dump.records } : null;
  // The browser render Worker (stage D): its executor and journal live in
  // that Worker; settle fetches the journal as of the bridge's kick count.
  const endpointOf = b => b.endpointReady || b.endpoint ? b : null;
  const endpointJournals = new WeakMap();   // bridge -> { kicks, journal }
  const endpointJournal = b => {
    const c = endpointJournals.get(b);
    if (!c || c.kicks !== b.stats.kicks) invariant('gps: render Worker journal not settled at this batch');
    return c.journal;
  };
  // Invariants of a session's bridges: each holds at a settled save point.
  const check = (api, b) => {
    if (b.workerAsyncError) {
      const e = b.workerAsyncError;
      throw new Error(`snapshot invariant: ${api}: pending executor error: ${e && e.message || e}`, { cause: e });
    }
    if (endpointOf(b)) {
      if (!b.endpointJournaled) invariant(`${api}: GPU stream render Worker opened without the snapshot journal`);
      return;
    }
    if (ownerOf(b)) {
      if (!b.nodeOwner.journaled) invariant(`${api}: render owner opened without the snapshot journal`);
      // The owner path never tees (gpu-stream-host.js kick): a dump here is a bug.
      if (b.dump) invariant(`${api}: GPU stream dump tee attached to the render owner`);
      return;
    }
    if (b.dump && b.executor && b.executor.writer !== b.dump)
      invariant(`${api}: GPU stream dump open but not teeing this executor`);
    if (b.executor && !softwareExecutor(b) && !journalOf(b))
      invariant(`${api}: ${core(b) && core(b).constructor ? core(b).constructor.name : 'GPU'} executor opened without the snapshot journal`);
  };
  // The CLI render owner (--d3dim-render-owner: a Node Worker whose executor
  // lives in that Worker's own memory) keeps its journal over there; settle
  // fetches it, as of the bridge's kick count, for save and digest.
  const ownerOf = b => b.nodeOwner && !b.nodeOwner.closed ? b.nodeOwner : null;
  const JCOPTS = { classes: { GpsJournal, Tracker } };
  const ownerJournals = new WeakMap();   // bridge -> { kicks, journal }
  const ownerJournal = b => {
    const c = ownerJournals.get(b);
    if (!c || c.kicks !== b.stats.kicks) invariant('gps: render owner journal not settled at this batch');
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
    check(api, b);
    if (endpointOf(b))
      return [api, { endpoint: { ring: b.workerRing >>> 0, consumer: endpointJournals.get(b)?.consumer ?? 0, journal: endpointJournal(b) }, stats: b.stats, presenter: presenterState(b) }];
    if (ownerOf(b)) return [api, { owner: { ring: b.nodeOwnerRing, journal: ownerJournal(b) }, stats: b.stats, presenter: presenterState(b) }];
    const j = journalOf(b);
    if (j) return [api, { journal: j, stats: b.stats, presenter: presenterState(b), dump: dumpState(b) }];
    const ex = core(b), o = {};
    // Tiled raster (experiment): rasterize parked draws, stop helpers and
    // uninstall, so the saved Device is the plain one; it reinstalls lazily.
    if (ex.native && typeof ex.native.quiesceTiles === 'function') ex.native.quiesceTiles();
    for (const k of Object.keys(ex)) if (!EXEC_WIRING.has(k) && typeof ex[k] !== 'function') o[k] = ex[k];
    const presenter = presenterState(b);
    const saved = { exec: o, stats: b.stats, presenter, dump: dumpState(b) };
    // A windowless software PRESENT has no renderer-owned canvas to save.
    // Keep its CPU pixels here, including which object owns that surface.
    const canvas = b.presenter.layer && b.presenter.layer.canvas;
    if (presenter.hwnd === null && canvas) {
      const width = canvas.width, height = canvas.height;
      saved.presenterSurface = {
        role: canvas === b.presenter.canvas ? 'own' : canvas === ex.canvas ? 'executor' : 'surface',
        width, height,
        pixels: width && height ? Uint8Array.from(canvas.getContext('2d').getImageData(0, 0, width, height).data) : new Uint8Array(),
      };
    }
    return [api, saved];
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
    if (surface) layer.canvas = surface;
    if (s.layer.canvas === 'own') p.canvas = layer.canvas;
    p.layer = layer;
  };

  const admitSoftwareSurface = rec => {
    if (!rec.exec) return;
    const p = rec.presenter, s = rec.presenterSurface;
    if (!s) {
      if (p && p.hwnd === null && p.layer && p.layer.canvas)
        throw new Error('snapshot gps: windowless software presenter surface was not saved; recapture this snapshot');
      return;
    }
    if (!p || p.hwnd !== null || !p.layer || !p.layer.canvas ||
        !['own', 'executor', 'surface'].includes(s.role) ||
        (s.role === 'own') !== (p.layer.canvas === 'own') ||
        !Number.isSafeInteger(s.width) || s.width < 0 || !Number.isSafeInteger(s.height) || s.height < 0 ||
        !Number.isSafeInteger(s.width * s.height * 4) ||
        !(s.pixels instanceof Uint8Array) || s.pixels.byteLength !== s.width * s.height * 4)
      throw new Error('snapshot gps: invalid windowless software presenter surface');
  };
  const restoreSoftwareSurface = (b, ex, s) => {
    if (!s) return null;
    const canvas = s.role === 'own' ? b.presenter._ownCanvas(s.width, s.height)
      : s.role === 'executor' ? (ex.canvas || (ex.canvas = b._canvas())) : b._canvas();
    if (!canvas) throw new Error('snapshot gps: cannot recreate software presenter surface');
    canvas.width = s.width; canvas.height = s.height;
    if (s.width && s.height) {
      const context = canvas.getContext('2d'), image = context.createImageData(s.width, s.height);
      image.data.set(s.pixels); context.putImageData(image, 0, 0);
    }
    return canvas;
  };

  registry.register({
    id: 'gps', version: 2, stage: 'C', owner: 'lib/gpu-stream-host.js', after: ['renderer'],
    claims: ['Bridge', 'Executor', 'Presenter'],
    // Admission precedes memory and host mutation in the session. Legacy
    // window-owned snapshots are unchanged; old windowless snapshots omitted
    // these pixels and cannot be restored exactly.
    admit: ({ json, blobs }) => {
      for (const [, rec] of codec.decode(json, blobs, copts)) admitSoftwareSurface(rec);
    },
    settle: async () => {
      for (const [api, b] of bridges()) {
        // A KICK_CLOSE retires its owner or Worker asynchronously: let it finish.
        if (b.workerClosing) await settled(b.workerClosing.catch(() => {}), `${api} GPU stream consumer retiring`);
        if (b.endpointReady) {
          // Every kick request posted so far, and the open itself.
          for (;;) {
            const tail = b.workerTail, ready = b.endpointReady;
            await settled(Promise.all([tail, ready && ready.catch(() => {})]), `${api} GPU stream render Worker kicks`);
            if (tail === b.workerTail && ready === b.endpointReady) break;
          }
          if (b.workerClosing) await settled(b.workerClosing.catch(() => {}), `${api} GPU stream render Worker retiring`);
        }
        if (!opened(b)) continue;
        check(api, b);
        if (endpointOf(b)) {
          const kicks = b.stats.kicks, endpoint = await b.endpointReady;
          const reply = await settled(endpoint.request({ t: 'gps-journal' }), `${api} GPU stream render Worker journal`);
          check(api, b);
          endpointJournals.set(b, { kicks, consumer: reply.consumer ?? 0, journal: codec.decode(reply.journal.json, reply.journal.blobs, JCOPTS) });
          continue;
        }
        const owner = ownerOf(b);
        if (!owner) continue;
        const kicks = b.stats.kicks, enc = await settled(owner.journal(), `${api} render owner journal`);
        ownerJournals.set(b, { kicks, journal: codec.decode(enc.json, enc.blobs, JCOPTS) });
      }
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
      for (const [, b] of live) {
        if (b.endpointReady) await b._retireWorker();
        else if (opened(b) && b._closeLocal) b._closeLocal();
      }
      for (const [w, k, v] of layers) w[k] = v;
      for (const [api, rec] of saved) {
        let b = live.get(api);
        if (!b && api === 'd3dim' && ctx.ensureD3dimGpsBridge) b = ctx.ensureD3dimGpsBridge();
        if (!b && api === 'gl' && ctx.ensureGlGpsBridge) b = ctx.ensureGlGpsBridge();
        if (!b && api === 'd3d9' && ctx.ensureD3d9GpsBridge) b = ctx.ensureD3d9GpsBridge();
        if (!b) throw new Error(`snapshot gps: no ${api} bridge after boot`);
        if (rec.endpoint) {
          // A fresh render Worker endpoint, the journal replayed into its
          // executor (silently: the renderer part restored the layer).
          if (!b.options.createRenderEndpoint) throw new Error(`snapshot gps: ${api} saved on the render Worker; this run has none`);
          b._openWorker();
          if (!b.endpointJournaled) throw new Error(`snapshot gps: ${api} render Worker opened without the journal on restore`);
          const endpoint = await b.endpointReady;
          const ring = rec.endpoint.ring >>> 0;
          const reply = await endpoint.request({ t: 'gps-replay', ring, consumer: rec.endpoint.consumer, journal: codec.encode(rec.endpoint.journal, JCOPTS) });
          if (reply && reply.glRenderer !== undefined && b.device) b.device.glRenderer = reply.glRenderer;
          b.workerRing = ring;
          codec.assignInPlace(b.stats, rec.stats);
          endpointJournals.set(b, { kicks: b.stats.kicks, consumer: rec.endpoint.consumer ?? 0, journal: rec.endpoint.journal });
          if (rec.presenter) restorePresenter(b, rec.presenter, null);
          continue;
        }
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
        const DumpWriter = (typeof require === 'function' ? require('../gpu-stream') : globalThis.GpuStream).DumpWriter;
        if (rec.dump && rec.dump.sink) {
          // Re-tee to this run's sink function; the counts go on.
          if (b.options.dumpPath || typeof b.options.dumpSink !== 'function')
            throw new Error(`snapshot gps: ${api} dump went to a sink function; this run has ${b.options.dumpPath || 'no sink'}`);
          b.dump = new DumpWriter(b.options.dumpSink, rec.dump);
        } else if (rec.dump) {
          if (rec.dump.path !== (b.options.dumpPath || null))
            throw new Error(`snapshot gps: ${api} dump was ${rec.dump.path}, this run dumps to ${b.options.dumpPath || 'nothing'} (resume needs the same --gpu-stream-dump)`);
          b.dump = new DumpWriter(rec.dump.path, rec.dump);
        } else if (b.options.dumpPath || b.options.dumpSink)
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
          surface = restoreSoftwareSurface(b, ex, rec.presenterSurface);
        }
        // A live renderer switch rebuilds from a ledger of every record the
        // executor ran (lib/gpu-stream-switch.js); the restored one ran
        // none here, so this device is not switchable live.
        b.switcher = null;
        codec.assignInPlace(b.stats, rec.stats);
        if (rec.presenter) restorePresenter(b, rec.presenter, surface);
      }
    },
  });
}

if (typeof module !== 'undefined' && module.exports) module.exports = { registerGpsPart };
else globalThis.SnapshotGpsPart = { registerGpsPart };

})();
