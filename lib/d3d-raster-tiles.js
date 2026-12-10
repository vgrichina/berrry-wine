// Tiled replay of software raster draws (EXPERIMENT, default off).
// Design and measurements: docs/software-raster-tiled-design.md.
//
// install(device) turns a lib/d3d9-software-backend.js Device's draw() into
// "set up now, rasterize later": each draw is prepared and its triangle setup
// validated as before, then parked. Anything that can observe or change
// pixels, depth, stencil, samples or textures goes through device.idle() (or
// releaseTextures/cancel/destroy, wrapped here), and that FLUSHES the parked
// draws first: the WAT side (src/09ah2-d3d-tiles.wat) bins the parked
// triangles per tile once and replays them tile by tile, each tile running
// its runs in submission order with triangles clamped to the tile. The JS
// only queues and orders; no pixel, triangle or sample work happens here.
//
// Configuration:
//   Node:    off unless WA_RASTER_TILES=<size>, WA_RASTER_TILES_HELPERS=<n>
//            (test/run.js --raster-tiles[=SIZE] --raster-helpers=N). The CLI
//            default stays off so CI and snapshot hashes do not move.
//   Browser: the host hands the page's ?raster-tiles[=SIZE] / ?raster-helpers=N
//            request (request(), {} when neither is given) to the render
//            Worker in render-init (configure()). resolve() is the one place
//            the browser default is decided: ON with helpers by core count
//            (recommendedHelpers) when the software executor draws and
//            helpers can run; off otherwise. URL values win; raster-tiles=0
//            or raster-helpers=0 opt out.
// Helpers are threads that block (Atomics.wait), so they run only where the
// coordinator may block too: Node, or a dedicated Worker over a shared
// Memory (crossOriginIsolated). Anywhere else an explicit request runs tiles
// on one thread, and the default stays off (tiles without helpers cost CPU).
(function (root, factory) {
  const node = typeof module !== 'undefined' && module.exports;
  const api = factory();
  if (node) module.exports = api; else root.D3DRasterTiles = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';
  const MAX_QUEUE = 256;
  // Clone slab capacity per helper, in contexts (each ~74.5 KB).
  const MAX_CONTEXTS = 32;
  // How long a stopping device waits for a helper still starting up to check
  // in and leave before it gives up and leaves the job block allocated.
  const HELPER_EXIT_MS = 2000;
  const IS_NODE = typeof process !== 'undefined' && !!(process.versions && process.versions.node)
    && typeof importScripts !== 'function';

  // configure(request): the browser render Worker (the page's request(),
  // possibly {}) and tests. It wins over env and URL; configure(null) goes
  // back to them.
  let explicit = null, resolved;
  function configure(options) {
    explicit = options ? { size: options.size, helpers: options.helpers } : null;
    resolved = undefined;
  }
  function parseSize(v) {
    if (v === null || v === undefined || v === '' || v === '0' || v === 0 || v === false) return 0;
    if (v === true || v === '1' || v === 1) return 64;
    const size = Number(v);
    if (!Number.isInteger(size) || size < 2 || size % 2 || size > 4096) throw new Error(`raster tiles: tile size ${v} must be an even integer`);
    return size;
  }
  function searchParams() {
    return typeof location !== 'undefined' && location.search && typeof URLSearchParams === 'function'
      ? new URLSearchParams(location.search) : null;
  }
  // Page query -> the explicit request: {} when neither flag is present,
  // else {size} (0 = raster-tiles=0) and/or {helpers}. The host sends this
  // to the render Worker; resolve() turns it into a configuration.
  function request(search) {
    const q = typeof search === 'string' ? new URLSearchParams(search) : search;
    const r = {};
    if (!q) return r;
    if (q.has('raster-tiles')) r.size = parseSize(q.get('raster-tiles') || '64');
    if (q.has('raster-helpers')) {
      const n = Number(q.get('raster-helpers'));
      if (!Number.isInteger(n) || n < 0) throw new Error(`raster tiles: helper count ${q.get('raster-helpers')} must be a non-negative integer`);
      r.helpers = n;
    }
    return r;
  }
  // Helpers worth starting for a core count (navigator.hardwareConcurrency).
  // Measured (docs/software-raster-tiled-design.md): 3 helpers -52..54% wall
  // on a 4-vCPU box and 2.7x presents/s on an 8-core M1 browser. Phones are
  // unmeasured and take the same rule.
  function recommendedHelpers(cores) {
    return !Number.isInteger(cores) ? 0 : cores >= 6 ? 3 : cores >= 4 ? 1 : 0;
  }
  // THE browser default, decided once where the software executor is the
  // renderer (?gl-gps=software, ?d3d-renderer=software, or the fallback when
  // WebGL is unavailable: every one of them is lib/gpu-stream-software.js,
  // the only caller of install()). env: {renderer, cores, refusal} where
  // refusal is why helpers cannot run here (helperRefusal), or null.
  // Returns {size, helpers, source: 'url'|'default'} or null (off).
  //   - not software                   -> off (WebGL users unchanged)
  //   - raster-tiles=0                 -> off
  //   - raster-helpers=0 alone         -> off
  //   - any other URL value            -> on, the URL's size/helpers; a
  //                                       missing one is 64 / recommended
  //   - no URL value                   -> on with recommendedHelpers(cores)
  //                                       helpers if that is > 0 and helpers
  //                                       can run; else off (tiles on one
  //                                       thread cost CPU, never default)
  function resolve(req, env) {
    if (!env || env.renderer !== 'software') return null;
    const r = req || {};
    if (r.size === 0) return null;
    const tilesAsked = r.size !== undefined;
    if (!tilesAsked && r.helpers === 0) return null;
    const recommended = env.refusal ? 0 : recommendedHelpers(env.cores);
    if (!tilesAsked && r.helpers === undefined)
      return recommended ? { size: 64, helpers: recommended, source: 'default' } : null;
    return { size: tilesAsked ? r.size : 64, helpers: r.helpers !== undefined ? r.helpers : recommended, source: 'url' };
  }
  function cores() {
    if (typeof navigator !== 'undefined' && Number.isInteger(navigator.hardwareConcurrency)) return navigator.hardwareConcurrency;
    return IS_NODE ? require('os').cpus().length : 0;
  }
  function moduleHostRefusal() {
    const host = typeof globalThis !== 'undefined' && globalThis.__waRasterTilesHost;
    if (!host) return 'no module host';
    const m = host.memory;
    return helperRefusal(m && m.buffer ? m.buffer : m);
  }
  // {size, helpers, source} or null; cached until the next configure().
  function settings() {
    if (resolved === undefined) {
      if (explicit) {
        // Asked from the software executor's install(), so 'software'.
        resolved = resolve(explicit, { renderer: 'software', cores: cores(), refusal: moduleHostRefusal() });
      } else if (IS_NODE) {
        const size = process.env.WA_RASTER_TILES !== undefined ? parseSize(process.env.WA_RASTER_TILES) : 0;
        resolved = size ? { size, helpers: Number(process.env.WA_RASTER_TILES_HELPERS) || 0, source: 'env' } : null;
      } else {
        // A context the host did not configure (no render Worker): only an
        // explicit page URL turns tiles on, never the default.
        const r = request(searchParams());
        resolved = r.size === undefined && r.helpers === undefined ? null
          : resolve(r, { renderer: 'software', cores: cores(), refusal: moduleHostRefusal() });
      }
    }
    return resolved;
  }
  function configured() { const s = settings(); return s ? s.size : 0; }
  function configuredHelpers() {
    const s = settings(), n = s ? s.helpers : 0;
    return Number.isInteger(n) && n > 0 ? Math.min(n, 15) : 0;
  }
  // Why helpers cannot run here, or null when they can.
  function helperRefusal(memory) {
    if (typeof SharedArrayBuffer === 'undefined' || !(memory instanceof SharedArrayBuffer)) return 'memory is not shared';
    if (IS_NODE) return typeof require === 'function' ? null : 'no require';
    if (typeof importScripts !== 'function') return 'not in a dedicated Worker (the coordinator blocks)';
    if (typeof crossOriginIsolated !== 'undefined' && !crossOriginIsolated) return 'not crossOriginIsolated';
    if (typeof Worker !== 'function') return 'no nested Worker';
    return null;
  }

  // Helper threads for one device. The module/memory/sigs come from the
  // process that instantiated the coordinator's module:
  // globalThis.__waRasterTilesHost = {module, memory, sigs?, workerUrl?}.
  function spawnHelper(host, job, part, stats) {
    if (IS_NODE) {
      const { Worker } = require('worker_threads');
      const w = new Worker(require('path').join(__dirname, 'd3d-raster-tiles-worker.js'),
        { workerData: { module: host.module, memory: host.memory, job, part } });
      w.unref();
      w.on('error', e => { stats.helperError = String(e && e.message || e); });
      return { terminate: () => w.terminate() };
    }
    const w = new Worker(host.workerUrl || 'd3d-raster-tiles-worker.js');
    w.onerror = e => { stats.helperError = String(e && e.message || e); };
    w.postMessage({ module: host.module, memory: host.memory, sigs: host.sigs, job, part });
    return { terminate: () => w.terminate() };
  }

  function install(dev, tileSize = configured()) {
    if (!tileSize || dev.rasterTiles) return dev;
    const ex = () => dev.exports();
    const names = ['draw', 'idle', 'releaseTextures', 'cancel', 'destroy'];
    const orig = {};
    for (const n of names) orig[n] = dev[n].bind(dev);
    const queue = [];
    let target = 0, depth = 0, inDraw = false, parkMark = -1;
    // Not enumerable: a snapshot of the device must not carry the experiment
    // (gps-part saves the Device's own data fields; quiesce() uninstalls).
    const stats = { tileSize, source: (settings() || {}).source || 'explicit', flushes: 0, queued: 0, direct: 0, tilesRun: 0, maxQueue: 0, binned: 0, runs: 0 };
    Object.defineProperty(dev, 'rasterTiles', { value: stats, configurable: true, enumerable: false, writable: true });
    const binning = !(IS_NODE && process.env.WA_RASTER_TILES_BIN === '0');
    const hasScopePark = typeof ex().d3d_tiles_scope_park === 'function';

    const u32 = (wa, off) => new DataView(dev.memory()).getUint32(wa + off, true);
    const queuedContexts = () => queue.reduce((n, d) => n + d.contexts.length, 0);
    // Only plain solid triangles take the tiled path: the clamp lives in the
    // triangle setup, and point/wire primitives size their own footprint.
    function tileable(draw) {
      if (draw.setup || draw.streaming || draw.streamedSamples || !draw.contexts || !draw.contexts.length) return false;
      for (const c of draw.contexts) {
        if (!c || u32(c, 0) !== 0x44535031 || u32(c, 140) !== 1 || u32(c, 128) || u32(c, 192)) return false;
        if (u32(c, 100) & 8) return false;
        const fill = u32(c, 252) & 48;
        if (fill === 16 || fill === 32) return false;
      }
      return true;
    }

    // Helpers: started lazily at the first flush, so a device that never
    // flushes (or a restored one) allocates nothing for them.
    const helperCount = configuredHelpers();
    let helpers = null, job = null, clones = null, cloneBytes = 0, helperState = 'off';
    const maxContexts = helperCount ? MAX_CONTEXTS : Infinity;
    function startHelpers() {
      helperState = 'none';
      const host = typeof globalThis !== 'undefined' && globalThis.__waRasterTilesHost;
      const refusal = !host ? 'no module host' : helperRefusal(dev.memory());
      if (refusal) { stats.helperRefusal = refusal; return; }
      job = dev.alloc(64, true, true);
      new Uint8Array(dev.memory(), job.wa, 64).fill(0);
      cloneBytes = ex().d3d_tiles_clone_bytes() >>> 0;
      clones = []; helpers = [];
      for (let p = 1; p <= helperCount; p++) {
        clones.push(dev.alloc(cloneBytes * maxContexts, true, true));
        helpers.push(spawnHelper(host, job.wa, p, stats));
      }
      stats.helpers = helperCount;
      helperState = 'running';
    }
    // Stop every helper and wait (bounded) until each has left the job; only
    // then are the job and clone slabs freed. A helper that never checks in
    // (failed to start) leaves them allocated rather than risk a late write.
    function stopHelpers() {
      if (helperState !== 'running') { helperState = 'off'; return; }
      helperState = 'off';
      const i32 = new Int32Array(dev.memory(), job.wa, 16);
      Atomics.store(i32, 10, 1); Atomics.add(i32, 8, 1); Atomics.notify(i32, 8);
      const deadline = Date.now() + HELPER_EXIT_MS;
      for (let left; (left = Atomics.load(i32, 15)) < helpers.length;) {
        const wait = deadline - Date.now();
        if (wait <= 0) break;
        Atomics.wait(i32, 15, left, Math.min(wait, 50));
      }
      const exited = Atomics.load(i32, 15) >= helpers.length;
      for (const w of helpers) { try { w.terminate(); } catch (_) {} }
      if (exited) { for (const c of clones) dev.free(c); dev.free(job); }
      else stats.helperLeak = (stats.helperLeak || 0) + 1;
      helpers = null; clones = null; job = null;
    }
    // Helpers 1..k that have all reported ready (bit p of job+44).
    function readyHelpers() {
      const bits = Atomics.load(new Int32Array(dev.memory(), job.wa, 16), 11);
      let k = 0;
      while (k < helperCount && (bits >>> (k + 1)) & 1) k++;
      return k;
    }

    function flush() {
      if (!queue.length) return;
      const draws = queue.splice(0);
      stats.flushes++;
      if (helperState === 'off' && helperCount) startHelpers();
      const t0 = Date.now();
      let error = null, scoped = false;
      try {
        // The parked draws' blocks are draw-transient: reopen their scope.
        if (hasScopePark) {
          if (!ex().d3d_tiles_scope_resume(parkMark)) throw new Error('render arena exhausted: no slot');
          scoped = true;
        }
        const contexts = [];
        let w = 0, h = 0, tris = 0;
        for (const d of draws) for (const c of d.contexts) {
          contexts.push(c);
          w = Math.max(w, u32(c, 76) + u32(c, 84)); h = Math.max(h, u32(c, 80) + u32(c, 88));
          tris += Math.ceil(u32(c, 48) / 3);
        }
        const tiles = [];
        for (let y = 0; y < h; y += tileSize) for (let x = 0; x < w; x += tileSize)
          tiles.push(x, y, Math.min(x + tileSize, w) - 1, Math.min(y + tileSize, h) - 1);
        const nTiles = tiles.length / 4;
        const parts = helperState === 'running' && contexts.length <= maxContexts ? readyHelpers() : 0;
        const bin = binning && nTiles > 1;
        const bytes = tiles.length * 4 + contexts.length * 4 * (parts + 1) + (job ? 0 : 64)
          + (bin ? nTiles * 8 + tris * 8 : 0);
        const block = dev.alloc(bytes, false, true);
        let runs = null;
        try {
          const jw = job ? job.wa : block.wa, tileAt = block.wa + (job ? 0 : 64), listAt = tileAt + tiles.length * 4;
          const binsAt = listAt + contexts.length * 4 * (parts + 1), rectsAt = binsAt + nTiles * 8;
          const mem = dev.memory(), v = new DataView(mem), i32 = new Int32Array(mem, jw, 16);
          tiles.forEach((t, i) => v.setInt32(tileAt + i * 4, t, true));
          contexts.forEach((c, i) => v.setUint32(listAt + i * 4, c, true));
          Atomics.store(i32, 0, 0); Atomics.store(i32, 5, 0); Atomics.store(i32, 6, 0); Atomics.store(i32, 7, 0);
          v.setUint32(jw + 4, nTiles, true); v.setUint32(jw + 8, tileAt, true);
          v.setUint32(jw + 12, contexts.length, true); v.setUint32(jw + 16, listAt, true);
          v.setUint32(jw + 48, 0, true); v.setUint32(jw + 52, 0, true); v.setUint32(jw + 56, tileSize, true);
          // Bin on the originals, before any clone: the clones then carry the
          // same untouched cursors (prepare's scratch is reset per run).
          if (bin) {
            v.setUint32(jw + 48, binsAt, true);
            const n = ex().d3d_tiles_bin_count(jw, rectsAt) >>> 0;
            runs = dev.alloc(Math.max(12, n * 12), false, true);
            v.setUint32(jw + 52, runs.wa, true);
            ex().d3d_tiles_bin_fill(jw, rectsAt);
            stats.binned++; stats.runs += n;
          }
          for (let p = 1; p <= parts; p++) contexts.forEach((c, i) => {
            const dst = clones[p - 1].wa + i * cloneBytes;
            if (!ex().d3d_tiles_clone(c, dst)) throw new Error('raster tiles: context not cloneable');
            v.setUint32(listAt + (p * contexts.length + i) * 4, dst, true);
          });
          Atomics.store(i32, 9, parts + 1);
          if (parts) { Atomics.add(i32, 8, 1); Atomics.notify(i32, 8); }
          stats.tilesRun += ex().d3d_tiles_work(jw, 0);
          for (let done; (done = Atomics.load(i32, 5)) < parts + 1;) Atomics.wait(i32, 5, done);
          for (let p = 1; p <= parts; p++) contexts.forEach((c, i) => ex().d3d_tiles_merge(c, clones[p - 1].wa + i * cloneBytes));
          if (parts) stats.parallelFlushes = (stats.parallelFlushes || 0) + 1;
          v.setUint32(jw + 48, 0, true); v.setUint32(jw + 52, 0, true);
          const status = Atomics.load(i32, 6);
          if (status !== 0) throw new Error(`native raster execution failed (${status})`);
          for (const c of contexts) ex().d3d_tiles_done(c);
        } finally { if (runs) dev.free(runs); dev.free(block); }
        for (const d of draws) dev.completeDraw(d);
      } catch (e) { error = e; }
      for (const d of draws) dev.release(d);
      if (scoped) ex().d3d_render_arena_scope_end();
      parkMark = -1;
      stats.flushMs = (stats.flushMs || 0) + (Date.now() - t0);
      if (error) throw error;
    }

    // Undo install: flush, stop helpers, restore the prototype methods. A
    // snapshot save calls this so nothing of the experiment is in the saved
    // state; the executor reinstalls at its next draw.
    function uninstall() {
      try { flush(); } finally {
        stopHelpers();
        for (const n of names) if (Object.prototype.hasOwnProperty.call(dev, n)) delete dev[n];
        delete dev.flushTiles; delete dev.quiesceTiles; delete dev.rasterTiles;
      }
    }

    dev.idle = function () { if (!inDraw) flush(); return orig.idle(); };
    dev.releaseTextures = function (keys) { flush(); return orig.releaseTextures(keys); };
    dev.cancel = function () { try { flush(); } finally { orig.cancel(); } return true; };
    dev.destroy = function () {
      try { if (!dev.destroyed) flush(); } finally {
        stopHelpers();
        orig.destroy();
      }
    };
    Object.defineProperty(dev, 'flushTiles', { value: flush, configurable: true, enumerable: false, writable: true });
    Object.defineProperty(dev, 'quiesceTiles', { value: uninstall, configurable: true, enumerable: false, writable: true });
    dev.draw = function (snapshot) {
      const releases = snapshot && snapshot.textureReleases;
      if (Array.isArray(releases) && releases.length) flush();
      // Set up (validate, no pixels) with the queue parked. Parked draws hold
      // their arena blocks; when this one does not fit, rasterize them (which
      // frees theirs) and set it up again.
      const setup = () => {
        inDraw = true;
        let d;
        try { d = dev.prepare(snapshot, true); } finally { inDraw = false; }
        try {
          let st = 1;
          while (st === 1 && d.setup && !d.streaming) st = dev.step(d);
          if (st !== 1 && st !== 0) throw new Error(`native raster execution failed (${st})`);
          return [d, st];
        } catch (e) { dev.release(d); throw e; }
      };
      let draw, status;
      try { [draw, status] = setup(); } catch (e) {
        // Any setup failure with draws parked is retried once after a flush:
        // a full arena does not always say so (the fixed-function compiler
        // reports an allocation miss as "lowering rejected", Quake III). A
        // real rejection fails the same way on the empty queue.
        if (!queue.length) throw e;
        stats.pressureFlushes = (stats.pressureFlushes || 0) + 1;
        flush();
        [draw, status] = setup();
      }
      try {
        if (!tileable(draw)) {
          flush();
          stats.direct++;
          while (status === 1) status = dev.step(draw);
          if (status !== 0) throw new Error(`native raster execution failed (${status})`);
          dev.completeDraw(draw);
          dev.release(draw);
          return 1;
        }
      } catch (e) { dev.release(draw); throw e; }
      const c0 = draw.contexts[0], t = u32(c0, 16), z = u32(c0, 24);
      if (queue.length && (t !== target || z !== depth || queue.length >= MAX_QUEUE || queuedContexts() + draw.contexts.length > maxContexts)) {
        try { flush(); } catch (e) { dev.release(draw); throw e; }
      }
      target = t; depth = z;
      dev.active = null;
      // Close the parked draw's arena scope; the flush reopens it.
      if (hasScopePark && draw.scope) {
        const mark = ex().d3d_tiles_scope_park() | 0;
        draw.scope = false;
        if (!queue.length) parkMark = mark;
      }
      queue.push(draw);
      stats.queued++;
      stats.maxQueue = Math.max(stats.maxQueue, queue.length);
      return 1;
    };
    return dev;
  }

  return { install, configure, configured, configuredHelpers, request, resolve, recommendedHelpers, helperRefusal };
});
