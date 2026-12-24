(function() {
'use strict';
const Buffer = typeof module !== 'undefined' && module.exports ? globalThis.Buffer : globalThis.SnapshotBytes;
// snapshot/host-parts.js -- snapshot parts for host state that is DERIVED from
// guest memory and only needs its bindings recorded (docs/snapshot.md).
//
//   tl;dr
//   gdi       one record per canonical GDI surface presentation: the
//             gdi_surface_create arguments + attach targets + counters.
//             Restore calls gdi_surface_create again (pixels come from the
//             restored memory) -- the canvas is a cache, never saved.
//   renderer  the window list and the renderer's own fields. A canvas is
//             saved as a token naming the presentation that owns it; a
//             canvas no presentation owns (a grey fallback back-canvas) is
//             dropped and rebuilt on demand by getWindowCanvas(). A GPU
//             frame layer no GPU stream bridge owns is saved as its pixels
//             and restored as an equivalent pixel layer.
//   Neither refuses: gdi's invariants (a presentation without its surface,
//   a region presentation that is not a region) throw.
//
// Restore order: gdi (recreate presentations) -> renderer (resolve tokens).
const codec = (typeof require === 'function' ? require('./codec') : globalThis.SnapshotCodec);
const { invariant } = (typeof require === 'function' ? require('./refusals') : globalThis.SnapshotRefusals);

// Renderer fields that are wiring or browser presentation, not state the
// guest can observe. Everything else on the renderer is saved, so a new field
// is either saved or fails the save naming its path.
const RENDERER_WIRING = new Set([
  'canvas', 'ctx', 'surface', 'wasm', 'wasmMemory', 'mainWasm', 'mainWasmMemory',
  'presentationCanvas', 'presentationFilter', '_presentationScaleCanvas',
  '_exclusivePresentationCanvas', '_exclusivePresentationSource',
  '_caretBlinkState', '_caretBlinkActiveStates', '_caretBlinkTimer',
  '_repaintRaf', '_animatedRectRaf', '_wallpaperCanvas', '_wallpaperDib',
  '_canonicalScreenReadbackCache', '_currentDisplayRecord', '_currentDisplayPixels',
  '_immutableCaptureRequest', '_taskButtonsHost', '_taskButtons', '_dropdownOverlayPaintState',
  'colors', 'font', 'fontBold', 'fontSmall', 'traceComposite', '_isNode',
  // renderer-input: wall-clock heuristics (browser pointer recentring, wake
  // bookkeeping) and caches. Headless guest behaviour does not read them.
  '_recentMessageWakeAt', '_recentringUntil', '_captureHintCache', '_cursorWarp',
  '_paintStatusPointerCache', '_buttonHoldTimer', '_inputHooksByOwner',
  '_keyboardInputWasm', '_pointerInputWasm',
  // Physical host wake subscriptions, installed by each fresh WineAssembly.
  // Input queue and guest owner identity are serialized separately below.
  '_stepWakeHooks',
  '_inputPendingPublishers', '_mousePointPublishers', '_guestWorkerFocusPublishers',
]);
// _cursorWarpSerial is state: queued mouse messages compare it to decide
// whether a later guest SetCursorPos supersedes their GetCursorPos snapshot.
// Per-window fields derived from a canvas (rebuilt when the token resolves).
const WINDOW_DERIVED = new Set(['_backCtx', 'wasm', 'wasmMemory']);
// flushCount/flushedPixels count lazy canvas flushes (compositor diagnostics);
// a restored surface flushes whole once, so they are not state.
const PRES_FIELDS = ['version', 'uploaded', 'writeSeq',
  'targetHwnd', 'targetOverlay', 'targetDesktop', 'pendingGuestUpload', 'writeRegions',
  'owedPresentRequest'];

const isCanvas = v => v && typeof v === 'object' && typeof v.getContext === 'function';
const is2d = v => !!v && typeof v === 'object' && typeof v.getImageData === 'function' && isCanvas(v.canvas);

function registerHostParts({ registry, ctx, host, gdi, renderer }) {
  // Default single-process references are plain scalar access/inherit metadata.
  // The actual process identity and exit state remain owned by guest memory.
  if (gdi.processReferences) registry.register({
    // v2 may contain odd sync references, ambiguous with OVERLAPPED flags.
    id: 'process-references', version: 3, owner: 'lib/snapshot/host-parts.js',
    claims: ['_defaultProcessReferences', '_syncObjects', '_syncNamedObjects', '_syncReferenceFlags', '_nextSyncHandle'],
    save: () => codec.encode(gdi.processReferences.save()),
    restore: ({ json, blobs }) => gdi.processReferences.restore(codec.decode(json, blobs)),
  });
  const presentations = gdi.surfacePresentations;
  const mem = () => new Uint8Array(ctx.getMemory());

  const checkGdi = () => {
    for (const p of presentations.values()) if (!p.surface) invariant(`gdi: presentation ${p.id} has no surface`);
    for (const [h, r] of Object.entries(gdi.regionPresentations))
      if (r.type !== 'region') invariant(`gdi: region presentation ${h} is a ${r.type}`);
  };
  const regionRecs = () => Object.entries(gdi.regionPresentations).map(([h, r]) =>
    [h >>> 0, r.rects.map(q => [q.x, q.y, q.x + q.w, q.y + q.h])]);
  registry.register({
    id: 'gdi', version: 1, owner: 'lib/snapshot/host-parts.js', claims: ['_gdiSurfacePresentations'],
    // Invariants (every presentation is built with its surface; every region
    // presentation is a region): thrown, never a refusal.
    settle: () => checkGdi(),
    save: () => checkGdi() || codec.encode({ regions: regionRecs(), surfaces: [...presentations.values()].map(p => {
      const m = p.masks || [0, 0, 0];
      const rec = { create: [p.id, p.width, p.height, p.surface.bpp, p.bitsWa, p.surface.stride,
        p.surface.topDown ? 1 : 0, p.paletteWa, p.paletteCount, m[0], m[1], m[2]] };
      for (const k of PRES_FIELDS) if (p[k] !== undefined) rec[k] = p[k];
      // Never set and consumed both mean "no guest upload pending".
      rec.pendingGuestUpload = !!p.pendingGuestUpload;
      return rec;
    }) }),
    restore: ({ json, blobs }) => {
      for (const id of [...presentations.keys()]) host.gdi_surface_delete(id);
      const m = mem();
      const saved = codec.decode(json, blobs);
      // Regions: WAT owns the geometry; the host cache is rebuilt from the
      // saved bands through the import that builds it, over a scratch page.
      for (const h of Object.keys(gdi.regionPresentations)) delete gdi.regionPresentations[h];
      const SCRATCH = 0x1000, keep = m.slice(SCRATCH, SCRATCH + 208 * 16);
      for (const [h, bands] of saved.regions) {
        const dv = new DataView(m.buffer);
        bands.forEach((b, i) => b.forEach((x, j) => dv.setInt32(SCRATCH + i * 16 + j * 4, x, true)));
        if (!host.gdi_set_region_bands(h, SCRATCH, bands.length))
          throw new Error(`snapshot gdi: region ${h} rebuild failed`);
      }
      m.set(keep, SCRATCH);
      for (const rec of saved.surfaces) {
        const [id, , h, , bitsWa, stride] = rec.create;
        // gdi_surface_create seeds a new window surface with COLOR_BTNFACE;
        // the restored memory already holds the real pixels.
        const keep = m.slice(bitsWa, bitsWa + stride * h);
        if (!host.gdi_surface_create(...rec.create))
          throw new Error(`snapshot gdi: gdi_surface_create(${id >>> 0}) failed on restore`);
        m.set(keep, bitsWa);
        const p = presentations.get(id >>> 0);
        for (const k of PRES_FIELDS) if (k in rec) p[k] = rec[k];
        p.surface.markDirty(0, 0, p.width, p.height);
      }
    },
  });

  if (!renderer) return;
  const mainExports = () => (renderer.wasm && renderer.wasm.exports) || ctx.exports;
  const b64 = d => Buffer.from(d.buffer, d.byteOffset, d.byteLength).toString('base64');
  const canvasToken = v => {
    const p = v._waCanonicalPresentation;
    if (p && presentations.get(p.id) === p) return { canvas: p.id };
    // An offscreen canvas of its own (a parent-background snapshot): pixels.
    const w = v.width | 0, h = v.height | 0, c = w && h ? v.getContext('2d') : null;
    // Tokens are plain JSON: a typed array inside one would be written as
    // {"0":..} and come back as nothing, so the pixels travel as base64.
    return { canvas: null, w, h, rgba: c ? b64(c.getImageData(0, 0, w, h).data) : null };
  };
  // A GPU frame layer no GPU stream bridge of this process owns (a browser
  // layer another thread's or process's bridge presented): saved as its
  // pixels, read back from the layer's canvas (a WebGL canvas through a 2D
  // copy), and restored as an equivalent pixel layer. A layer is referenced
  // twice (_dxFrameLayer and _gpuFrameLayer), so tokens carry a per-save id.
  const unownedGpuLayer = v => !!v && typeof v === 'object' && v.kind === 'gpu' && 'canvas' in v &&
    typeof v.getContext !== 'function' && !(ctx.snapshotGpsLayerOwned && ctx.snapshotGpsLayerOwned(v));
  const canvasPixels = cv => {
    const w = cv ? cv.width | 0 : 0, h = cv ? cv.height | 0 : 0;
    if (!w || !h) return { w, h, rgba: null };
    let c = typeof cv.getContext === 'function' ? cv.getContext('2d') : null;
    if (!c || typeof c.getImageData !== 'function') {
      c = renderer._createOffscreen(w, h).getContext('2d');
      c.drawImage(cv, 0, 0);
    }
    return { w, h, rgba: b64(c.getImageData(0, 0, w, h).data) };
  };
  let layerIds = new Map(), layerRevived = new Map();
  const layerToken = v => {
    if (!layerIds.has(v)) layerIds.set(v, layerIds.size);
    const id = layerIds.get(v);
    const t = { gpuLayer: id, api: v.api || null, writeSeq: v.writeSeq || 0, mergedIntoWindow: !!v.mergedIntoWindow };
    if (v.d3dimRT !== undefined) t.d3dimRT = v.d3dimRT;
    if (v.canvas) Object.assign(t, canvasPixels(v.canvas)); else t.w = t.h = 0;
    return t;
  };
  const pixelCanvas = (w, h, rgba) => {
    const cv = renderer._createOffscreen(w, h);
    if (!rgba) return cv;
    const c = cv.getContext('2d');
    const img = c.createImageData(w, h);
    img.data.set(Buffer.from(rgba, 'base64'));
    c.putImageData(img, 0, 0);
    return cv;
  };
  const reviveLayer = t => {
    if (layerRevived.has(t.gpuLayer)) return layerRevived.get(t.gpuLayer);
    const layer = { kind: 'gpu', api: t.api, canvas: t.w && t.h ? pixelCanvas(t.w, t.h, t.rgba) : null,
      writeSeq: t.writeSeq, mergedIntoWindow: t.mergedIntoWindow };
    if (t.d3dimRT !== undefined) layer.d3dimRT = t.d3dimRT;
    layerRevived.set(t.gpuLayer, layer);
    return layer;
  };
  const reviveToken = t => {
    if (t.processSendBroker) {
      if (!renderer._processSendBroker) throw Error('snapshot renderer: process-send broker is not bound');
      return renderer._processSendBroker;
    }
    if (t.pointerProcessOwners) {
      const instances = ctx.snapshotInstances?.() || [renderer.wasm], owners = new WeakMap();
      for (const index of t.pointerProcessOwners) {
        if (!instances[index] || !ctx.windowLookupLifetime) throw Error('snapshot renderer: pointer process owner missing');
        owners.set(instances[index], ctx.windowLookupLifetime);
      }
      return owners;
    }
    if (t.guestWorkerWasms) {
      const instances = ctx.snapshotInstances?.() || [renderer.wasm];
      const set = new WeakSet();
      for (const index of t.guestWorkerWasms) {
        if (!instances[index]) throw Error('snapshot renderer: guest Worker instance missing');
        set.add(instances[index]);
      }
      return set;
    }
    // A GPU executor's present surface: the gps part puts the replayed one back.
    if (t.gpsSurface) return null;
    if ('gpuLayer' in t) return reviveLayer(t);
    if ('canvas' in t && t.canvas != null) return presentations.get(t.canvas).canvas;
    if ('canvas' in t) {
      const cv = renderer._createOffscreen(t.w, t.h);
      if (!t.rgba) return cv;
      const c = cv.getContext('2d');
      const img = c.createImageData(t.w, t.h);
      img.data.set(Buffer.from(t.rgba, 'base64'));
      c.putImageData(img, 0, 0);
      return cv;
    }
    if (t.wasm === 'main') return renderer.wasm;
    if (t.exports === 'main') return mainExports();
    if (t.memory === 'main') return renderer.wasmMemory;
    if (t.ctx) return ctx[t.ctx];
    if ('rgn' in t) return gdi.regionPresentations[t.rgn];
    if ('mousePoints' in t) {
      const m = new WeakMap();
      if (t.mousePoints && renderer.wasmMemory) m.set(renderer.wasmMemory, t.mousePoints);
      return m;
    }
    if (t.weak) return new WeakRef(ctx[t.weak]);
    throw new Error('snapshot renderer: bad token ' + JSON.stringify(t));
  };
  const copts = {
    replace: (v, path) => {
      if (v && v === renderer._processSendBroker) return { processSendBroker: 1 };
      if (path === '$._pointerProcessOwners' && v instanceof WeakMap) {
        const instances = ctx.snapshotInstances?.() || [renderer.wasm];
        return { pointerProcessOwners: instances.flatMap((instance,index) => {
          if (!v.has(instance)) return [];
          if (v.get(instance) !== ctx.windowLookupLifetime) throw Error('snapshot renderer: foreign pointer process owner');
          return [index];
        }) };
      }
      if (path === '$._guestWorkerWasms' && v instanceof WeakSet) {
        const instances = ctx.snapshotInstances?.() || [renderer.wasm];
        return { guestWorkerWasms: instances.flatMap((instance, index) => v.has(instance) ? [index] : []) };
      }
      if (unownedGpuLayer(v)) return layerToken(v);
      if (ctx.snapshotGpsSurface && ctx.snapshotGpsSurface(v)) return { gpsSurface: 1 };
      if (isCanvas(v)) return canvasToken(v);
      if (renderer.wasm && v === renderer.wasm) return { wasm: 'main' };
      if (v === mainExports()) return { exports: 'main' };
      if (v && v.type === 'region' && Array.isArray(v.branches)) {
        for (const [h, r] of Object.entries(gdi.regionPresentations)) if (r === v) return { rgn: h >>> 0 };
        throw new Error(`snapshot renderer: region not in the presentation table at ${path}`);
      }
      if (renderer.wasmMemory && v === renderer.wasmMemory) return { memory: 'main' };
      if (ctx.windowLookupLifetime && v === ctx.windowLookupLifetime) return { ctx: 'windowLookupLifetime' };
      if (v instanceof WebAssembly.Memory || v instanceof WebAssembly.Instance)
        throw new Error(`snapshot renderer: wasm object at ${path} (a thread instance's window?)`);
      if (path === '$._directInputMousePoints' && v instanceof WeakMap) {
        const p = v.get(renderer.wasmMemory) || v.get(renderer.wasmMemory && renderer.wasmMemory.buffer);
        return { mousePoints: p ? { x: p.x, y: p.y } : null };
      }
      if (typeof WeakRef !== 'undefined' && v instanceof WeakRef) {
        if (v.deref() === ctx.diKeyboardBuffers) return { weak: 'diKeyboardBuffers' };
        throw new Error(`snapshot renderer: WeakRef to a non-main object at ${path}`);
      }
      if (v instanceof WeakMap) throw new Error(`snapshot renderer: WeakMap at ${path}`);
      return undefined;
    },
    revive: reviveToken,
    // queuedAt is a perf-HUD wall-clock stamp on input events.
    // A 2D context is derived from its canvas (re-derived on restore below).
    skip: (k, v, path, owner) => typeof v === 'function' || k === 'queuedAt' || is2d(v) ||
      (path === '$' && RENDERER_WIRING.has(k)) ||
      // A window's derived fields, on whichever path first reaches the window.
      (WINDOW_DERIVED.has(k) && owner && owner.hwnd != null && renderer.windows[owner.hwnd] === owner),
  };
  const pick = () => {
    const o = {};
    for (const k of Object.keys(renderer)) o[k] = renderer[k];
    if (ctx.snapshotBrowserClock) o.snapshotDisplayCache = { logical: renderer.canvas, output: renderer.presentationCanvas || null };
    return o;
  };
  registry.register({
    id: 'renderer', version: 1, owner: 'lib/snapshot/host-parts.js', after: ['gdi'],
    // A DrawAnimatedRects outline is presentation only (it never touches
    // guest pixels) and a headless renderer never retains one; a browser
    // renderer's {from, to, current, clip} is plain data saved with the
    // renderer and re-animated from its start on restore. A GPU frame layer
    // no bridge owns is saved as pixels (unownedGpuLayer above).
    save: () => { layerIds = new Map(); return codec.encode(pick(), copts); },
    restore: ({ json, blobs }) => {
      layerRevived = new Map();
      const s = codec.decode(json, blobs, copts);
      const displayCache = s.snapshotDisplayCache; delete s.snapshotDisplayCache;
      // Restore the saved set of data fields too. Fields first created by
      // the attempted restore must disappear on rollback; physical wiring
      // and callbacks keep their existing identities.
      for (const k of Object.keys(renderer))
        if (!(k in s) && !copts.skip(k, renderer[k], '$', renderer)) delete renderer[k];
      for (const k of Object.keys(s)) {
        if (k === 'windows') continue;
        renderer[k] = s[k];
      }
      (typeof require === 'function' ? require('../gdi-display-audit') : globalThis.GdiDisplayAudit).adoptSnapshot(renderer, s);
      for (const k of Object.keys(renderer.windows)) delete renderer.windows[k];
      for (const [hwnd, win] of Object.entries(s.windows)) {
        win.wasm = renderer.wasm; win.wasmMemory = renderer.wasmMemory;
        if ('_backCanvas' in win) win._backCtx = win._backCanvas ? win._backCanvas.getContext('2d') : null;
        const layer = win._dxFrameLayer;
        if (layer && layer.canvas) layer.ctx = layer.canvas.getContext('2d');
        renderer.windows[hwnd] = win;
      }
      if (s._dropdownOverlay && s._dropdownOverlay.canvas)
        renderer._dropdownOverlay = { canvas: s._dropdownOverlay.canvas, ctx: s._dropdownOverlay.canvas.getContext('2d') };
      // DOM buttons and their installed click closures belong to this page.
      // Rebind each existing button's _taskWin to the adopted window, create
      // missing buttons, and retire buttons for rolled-back windows. Their
      // logical order/title/visibility come from the complete saved windows.
      if (!renderer._isNode) renderer.updateTaskbar?.();
      // A headless host flushes a repaint after each batch only while one is
      // scheduled, so the saved flag IS the schedule: scheduling one here
      // made a save with none pending (moorhuhn_2 at batch 129, between two
      // lazy-read parks) fail its own digest check. The screen canvas is a
      // cache the next scheduled repaint (or the exit PNG) composites. A
      // windowless process has nothing to repaint either, and scheduling one
      // would make the restored part differ from the saved one.
      if (displayCache) {
        // Reinstall the saved display cache without uploading guest surfaces,
        // invoking the compositor or publishing a new guest-visible frame.
        for (const [live, saved] of [[renderer.canvas, displayCache.logical], [renderer.presentationCanvas, displayCache.output]]) {
          if (!live || !saved || live === saved) continue;
          live.width = saved.width; live.height = saved.height;
          const paint = live.getContext('2d'); paint.save(); paint.globalCompositeOperation = 'copy'; paint.drawImage(saved, 0, 0); paint.restore();
        }
      } else if (!renderer._isNode && renderer.scheduleRepaint && Object.keys(renderer.windows).length) {
        if (ctx.snapshotRepaintAfterRelease) ctx.snapshotRepaintAfterRelease();
        else renderer.scheduleRepaint();
      }
      // The outline's wall-clock start belongs to the saving page's frames.
      if (renderer._animatedRect && !renderer._isNode && renderer._queueAnimatedRectFrame) {
        renderer._animatedRect.startedAt = null;
        if (!renderer._queueAnimatedRectFrame(renderer._animatedRect)) renderer._animatedRect = null;
      }
      // The hold deadlines are restored data; a wall-clock host re-derives
      // its wake from them (a spurious early wake only re-polls).
      renderer._buttonHoldTimer = null;
      if (renderer._armHoldWake && renderer.inputHoldDeadlineMs &&
          Number.isFinite(renderer.inputHoldDeadlineMs())) renderer._armHoldWake(0);
    },
  });

  {
    const broker = () => renderer._processSendBroker;
    const options = {
      replace: value => value && typeof value.hwnd === 'number' && renderer.windows[value.hwnd] === value
        ? { window: value.hwnd } : undefined,
      revive: token => {
        const window = renderer.windows[token.window];
        if (!window) throw Error('snapshot process-send: window owner missing');
        return window;
      },
    };
    registry.register({ id: 'process-send-broker', version: 1, owner: 'lib/process-send-broker.js', after: ['renderer'],
      settle: () => broker()?.snapshotSettle(), release: () => broker()?.snapshotRelease(),
      checkpoint: () => broker()?.snapshotCheckpoint() || (() => {}),
      save: () => codec.encode(broker()?.snapshotState() || null, options),
      restore: ({ json, blobs }) => {
        const saved = codec.decode(json, blobs, options);
        if (saved) {
          if (!broker()) throw Error('snapshot process-send: broker has not been installed');
          broker().snapshotRestore(saved);
        } else if (broker()?.processes.size) throw Error('snapshot process-send: unexpected process endpoints');
      },
    });
  }

  // The DirectDraw fallback presenter (host-imports.js _presentBestDxOffscreen):
  // which live slots it polls, the signature of the frame it last presented
  // per slot, the explicit primary pin and its sequences. Without it a restored
  // run re-presents an unchanged primary on the first poll (empty signature
  // map), recreating the _dxFrameLayer the straight run had already dropped
  // (Heroes III VERIFY at 4100+100). Signatures hash guest memory; no pixels.
  if (gdi.dxPresentState) {
    registry.register({
      id: 'dx-present', version: 1, owner: 'lib/snapshot/host-parts.js', after: ['renderer'],
      claims: ['_dxPresentedSignatures', '_dxPendingPresentSeq', '_dxLiveSurfaceSlots', '_dxAllocationGenerations'],
      save: () => codec.encode(gdi.dxPresentState.save()),
      restore: ({ json, blobs }) => gdi.dxPresentState.restore(codec.decode(json, blobs)),
    });
  }

  // DirectInput keyboard buffers of the main host (host-window.js). A
  // buffer's foreground binding names a renderer window record.
  if (ctx.diKeyboardBuffers) {
    const windowToken = v => v && typeof v === 'object' && typeof v.hwnd === 'number' &&
      renderer.windows[v.hwnd] === v ? { window: v.hwnd } : undefined;
    registry.state('di-keyboard', () => ctx.diKeyboardBuffers, {
      owner: 'lib/host-window.js', claims: ['keyboardBuffers'], after: ['renderer'],
      replace: (v, path) => path === '$' ? undefined : windowToken(v),
      revive: t => renderer.windows[t.window],
    });
  }
}

if (typeof module !== 'undefined' && module.exports) module.exports = { registerHostParts };
else globalThis.SnapshotHostParts = { registerHostParts };

})();
