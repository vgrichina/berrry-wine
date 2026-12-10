// Tiled replay of software raster draws (EXPERIMENT, default off).
// Design and measurements: docs/software-raster-tiled-design.md.
//
// install(device) turns a lib/d3d9-software-backend.js Device's draw() into
// "set up now, rasterize later": each draw is prepared and its triangle setup
// validated as before, then parked. Anything that can observe or change
// pixels, depth, stencil, samples or textures goes through device.idle() (or
// releaseTextures/cancel/destroy, wrapped here), and that FLUSHES the parked
// draws first: the WAT side (src/09ah2-d3d-tiles.wat) replays them tile by
// tile, each tile running every parked context in submission order with
// triangles clamped to the tile. The JS only queues and orders; no pixel,
// triangle or sample work happens here.
//
// Enabled by WA_RASTER_TILES=<tile size> in Node (test/run.js --raster-tiles
// sets it) or ?raster-tiles[=size] in a browser worker.
(function (root, factory) {
  const node = typeof module !== 'undefined' && module.exports;
  const api = factory();
  if (node) module.exports = api; else root.D3DRasterTiles = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';
  const MAX_QUEUE = 256;

  let configuredSize;
  function configured() {
    if (configuredSize === undefined) configuredSize = readConfigured();
    return configuredSize;
  }
  function readConfigured() {
    let v = null;
    if (typeof process !== 'undefined' && process.env && process.env.WA_RASTER_TILES) v = process.env.WA_RASTER_TILES;
    else if (typeof location !== 'undefined' && location.search) {
      const m = /[?&]raster-tiles(?:=(\d+))?(?:&|$)/.exec(location.search);
      if (m) v = m[1] || '64';
    }
    if (v === null || v === '0') return 0;
    const size = v === '1' ? 64 : Number(v);
    if (!Number.isInteger(size) || size < 2 || size % 2) throw new Error(`raster tiles: tile size ${v} must be an even integer`);
    return size;
  }

  function configuredHelpers() {
    const v = typeof process !== 'undefined' && process.env ? process.env.WA_RASTER_TILES_HELPERS : null;
    const n = v ? Number(v) : 0;
    return Number.isInteger(n) && n > 0 && n < 16 ? n : 0;
  }

  function install(dev, tileSize = configured()) {
    if (!tileSize || dev.rasterTiles) return dev;
    const ex = () => dev.exports();
    const orig = {
      draw: dev.draw.bind(dev), idle: dev.idle.bind(dev), releaseTextures: dev.releaseTextures.bind(dev),
      cancel: dev.cancel.bind(dev), destroy: dev.destroy.bind(dev),
    };
    const queue = [];
    let target = 0, depth = 0, inDraw = false;
    const stats = dev.rasterTiles = { tileSize, flushes: 0, queued: 0, direct: 0, tilesRun: 0, maxQueue: 0 };

    const u32 = (wa, off) => new DataView(dev.memory()).getUint32(wa + off, true);
    // Only plain solid triangles take the tiled path: the clamp lives in the
    // triangle setup, and point/wire primitives size their own footprint.
    const queuedContexts = () => queue.reduce((n, d) => n + d.contexts.length, 0);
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

    // Helpers (experiment): N worker_threads instances of the same module over
    // the same memory, each spinning in d3d_tiles_helper on one shared job.
    const helperCount = configuredHelpers();
    const helpers = [];
    let job = null, clones = null, cloneBytes = 0;
    const maxContexts = helperCount ? 32 : Infinity;
    if (helperCount) startHelpers();
    function startHelpers() {
      const host = typeof globalThis !== 'undefined' && globalThis.__waRasterTilesHost;
      if (!host || typeof require !== 'function') return;
      const { Worker } = require('worker_threads');
      job = dev.alloc(64, true, true);
      new Uint8Array(dev.memory(), job.wa, 64).fill(0);
      cloneBytes = ex().d3d_tiles_clone_bytes() >>> 0;
      clones = [];
      for (let p = 1; p <= helperCount; p++) {
        clones.push(dev.alloc(cloneBytes * maxContexts, true, true));
        const w = new Worker(require('path').join(__dirname, 'd3d-raster-tiles-worker.js'),
          { workerData: { module: host.module, memory: host.memory, job: job.wa, part: p } });
        w.unref();
        w.on('error', e => { stats.helperError = String(e && e.message || e); });
        helpers.push(w);
      }
      stats.helpers = helperCount;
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
      const t0 = Date.now();
      let error = null;
      try {
        const contexts = [];
        let w = 0, h = 0;
        for (const d of draws) for (const c of d.contexts) {
          contexts.push(c);
          w = Math.max(w, u32(c, 76) + u32(c, 84)); h = Math.max(h, u32(c, 80) + u32(c, 88));
        }
        const tiles = [];
        for (let y = 0; y < h; y += tileSize) for (let x = 0; x < w; x += tileSize)
          tiles.push(x, y, Math.min(x + tileSize, w) - 1, Math.min(y + tileSize, h) - 1);
        const parts = job && contexts.length <= maxContexts ? readyHelpers() : 0;
        const bytes = tiles.length * 4 + contexts.length * 4 * (parts + 1) + (job ? 0 : 64);
        const block = dev.alloc(bytes, false, true);
        try {
          const jw = job ? job.wa : block.wa, tileAt = block.wa + (job ? 0 : 64), listAt = tileAt + tiles.length * 4;
          const mem = dev.memory(), v = new DataView(mem), i32 = new Int32Array(mem, jw, 16);
          tiles.forEach((t, i) => v.setInt32(tileAt + i * 4, t, true));
          contexts.forEach((c, i) => v.setUint32(listAt + i * 4, c, true));
          for (let p = 1; p <= parts; p++) contexts.forEach((c, i) => {
            const dst = clones[p - 1].wa + i * cloneBytes;
            if (!ex().d3d_tiles_clone(c, dst)) throw new Error('raster tiles: context not cloneable');
            v.setUint32(listAt + (p * contexts.length + i) * 4, dst, true);
          });
          Atomics.store(i32, 0, 0); Atomics.store(i32, 5, 0); Atomics.store(i32, 6, 0); Atomics.store(i32, 7, 0);
          v.setUint32(jw + 4, tiles.length / 4, true); v.setUint32(jw + 8, tileAt, true);
          v.setUint32(jw + 12, contexts.length, true); v.setUint32(jw + 16, listAt, true);
          Atomics.store(i32, 9, parts + 1);
          if (parts) { Atomics.add(i32, 8, 1); Atomics.notify(i32, 8); }
          stats.tilesRun += ex().d3d_tiles_work(jw, 0);
          for (let done; (done = Atomics.load(i32, 5)) < parts + 1;) Atomics.wait(i32, 5, done);
          for (let p = 1; p <= parts; p++) contexts.forEach((c, i) => ex().d3d_tiles_merge(c, clones[p - 1].wa + i * cloneBytes));
          if (parts) stats.parallelFlushes = (stats.parallelFlushes || 0) + 1;
          const status = Atomics.load(i32, 6);
          if (status !== 0) throw new Error(`native raster execution failed (${status})`);
        } finally { dev.free(block); }
        for (const d of draws) dev.completeDraw(d);
      } catch (e) { error = e; }
      for (const d of draws) dev.release(d);
      stats.flushMs = (stats.flushMs || 0) + (Date.now() - t0);
      if (error) throw error;
    }

    dev.idle = function () { if (!inDraw) flush(); return orig.idle(); };
    dev.releaseTextures = function (keys) { flush(); return orig.releaseTextures(keys); };
    dev.cancel = function () { try { flush(); } finally { orig.cancel(); } return true; };
    dev.destroy = function () {
      try { if (!dev.destroyed) flush(); } finally {
        if (job) {
          const i32 = new Int32Array(dev.memory(), job.wa, 16);
          Atomics.store(i32, 10, 1); Atomics.add(i32, 8, 1); Atomics.notify(i32, 8);
          for (const w of helpers) w.terminate();
        }
        orig.destroy();
      }
    };
    dev.flushTiles = flush;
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
        if (!queue.length || !/arena exhausted|budget exceeded/.test(String(e && e.message))) throw e;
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
      queue.push(draw);
      stats.queued++;
      stats.maxQueue = Math.max(stats.maxQueue, queue.length);
      return 1;
    };
    return dev;
  }

  return { install, configured };
});
