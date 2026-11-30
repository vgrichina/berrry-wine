'use strict';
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
//             dropped and rebuilt on demand by getWindowCanvas().
//
// Restore order: gdi (recreate presentations) -> renderer (resolve tokens).
const codec = require('./codec');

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
  '_immutableCaptureRequest', '_taskButtonsHost', '_dropdownOverlayPaintState',
  'colors', 'font', 'fontBold', 'fontSmall', 'traceComposite', '_isNode',
]);
// Per-window fields derived from a canvas (rebuilt when the token resolves).
const WINDOW_DERIVED = new Set(['_backCtx', 'wasm', 'wasmMemory']);
// flushCount/flushedPixels count lazy canvas flushes (compositor diagnostics);
// a restored surface flushes whole once, so they are not state.
const PRES_FIELDS = ['version', 'uploaded', 'writeSeq',
  'targetHwnd', 'targetOverlay', 'targetDesktop', 'pendingGuestUpload', 'writeRegions',
  'owedPresentRequest'];

const isCanvas = v => v && typeof v === 'object' && typeof v.getContext === 'function';

function registerHostParts({ registry, ctx, host, gdi, renderer }) {
  const presentations = gdi.surfacePresentations;
  const mem = () => new Uint8Array(ctx.getMemory());

  registry.register({
    id: 'gdi', version: 1, owner: 'lib/snapshot/host-parts.js', claims: ['_gdiSurfacePresentations'],
    quiesce: () => {
      for (const p of presentations.values()) if (!p.surface) return `presentation ${p.id} has no surface`;
      return Object.keys(gdi.regionPresentations).length ? 'region presentations live' : null;
    },
    save: () => codec.encode([...presentations.values()].map(p => {
      const m = p.masks || [0, 0, 0];
      const rec = { create: [p.id, p.width, p.height, p.surface.bpp, p.bitsWa, p.surface.stride,
        p.surface.topDown ? 1 : 0, p.paletteWa, p.paletteCount, m[0], m[1], m[2]] };
      for (const k of PRES_FIELDS) if (p[k] !== undefined) rec[k] = p[k];
      return rec;
    })),
    restore: ({ json, blobs }) => {
      for (const id of [...presentations.keys()]) host.gdi_surface_delete(id);
      const m = mem();
      for (const rec of codec.decode(json, blobs)) {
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
  const canvasToken = v => {
    const p = v._waCanonicalPresentation;
    return { canvas: p && presentations.get(p.id) === p ? p.id : null };
  };
  const reviveToken = t => {
    if ('canvas' in t) return t.canvas == null ? null : presentations.get(t.canvas).canvas;
    if (t.wasm === 'main') return renderer.wasm;
    if (t.exports === 'main') return mainExports();
    if (t.memory === 'main') return renderer.wasmMemory;
    if (t.ctx) return ctx[t.ctx];
    throw new Error('snapshot renderer: bad token ' + JSON.stringify(t));
  };
  const copts = {
    replace: (v, path) => {
      if (isCanvas(v)) return canvasToken(v);
      if (renderer.wasm && v === renderer.wasm) return { wasm: 'main' };
      if (v === mainExports()) return { exports: 'main' };
      if (renderer.wasmMemory && v === renderer.wasmMemory) return { memory: 'main' };
      if (ctx.windowLookupLifetime && v === ctx.windowLookupLifetime) return { ctx: 'windowLookupLifetime' };
      if (v instanceof WebAssembly.Memory || v instanceof WebAssembly.Instance)
        throw new Error(`snapshot renderer: wasm object at ${path} (a thread instance's window?)`);
      if (v instanceof WeakMap) throw new Error(`snapshot renderer: WeakMap at ${path}`);
      return undefined;
    },
    revive: reviveToken,
    skip: (k, v, path) => typeof v === 'function' ||
      (path === '$' && RENDERER_WIRING.has(k)) ||
      (/^\$\.windows\.[^.]+$/.test(path) && WINDOW_DERIVED.has(k)),
  };
  const pick = () => {
    const o = {};
    for (const k of Object.keys(renderer)) o[k] = renderer[k];
    return o;
  };
  registry.register({
    id: 'renderer', version: 1, owner: 'lib/snapshot/host-parts.js', after: ['gdi'],
    quiesce: () => renderer._animatedRect ? 'DrawAnimatedRects animation running'
      : Object.values(renderer.windows).some(w => w._dxFrameLayer)
        ? 'a DirectDraw frame layer is attached to a window (stage C)' : null,
    save: () => codec.encode(pick(), copts),
    restore: ({ json, blobs }) => {
      const s = codec.decode(json, blobs, copts);
      for (const k of Object.keys(s)) {
        if (k === 'windows') continue;
        renderer[k] = s[k];
      }
      for (const k of Object.keys(renderer.windows)) delete renderer.windows[k];
      for (const [hwnd, win] of Object.entries(s.windows)) {
        win.wasm = renderer.wasm; win.wasmMemory = renderer.wasmMemory;
        if ('_backCanvas' in win) win._backCtx = win._backCanvas ? win._backCanvas.getContext('2d') : null;
        renderer.windows[hwnd] = win;
      }
      if (s._dropdownOverlay && s._dropdownOverlay.canvas)
        renderer._dropdownOverlay = { canvas: s._dropdownOverlay.canvas, ctx: s._dropdownOverlay.canvas.getContext('2d') };
      if (renderer.scheduleRepaint) renderer.scheduleRepaint();
    },
  });
}

module.exports = { registerHostParts };
