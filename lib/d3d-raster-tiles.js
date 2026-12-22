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
  // Job block: 128-byte header (src/09ah2-d3d-tiles.wat) + 16 participants x
  // 32 bytes of times {start f64, end f64, items u32} (job +100 points here).
  const JOB_HEAD = 128, JOB_BYTES = JOB_HEAD + 16 * 32;
  const statsAt = jw => jw + JOB_HEAD;
  const now = typeof performance !== 'undefined' && performance.timeOrigin
    ? () => performance.timeOrigin + performance.now() : () => Date.now();
  // One participant's share of a job: claim items under the job's policy and
  // run them, stamp start/end (and, job +104, per-item records), check out.
  // The helper Worker (d3d-raster-tiles-worker.js) runs the same loop.
  function participate(e, mem, job, part, clock) {
    const v = new DataView(mem), st = v.getUint32(job + 100, true), rec = v.getUint32(job + 104, true);
    const t0 = clock();
    let n = 0;
    if (rec) {
      for (let t; (t = e.d3d_tiles_claim(job, part)) >= 0; n++) {
        const a = clock(); e.d3d_tiles_run_one(job, part, t); const b = clock(), r = rec + t * 24;
        v.setFloat64(r, a, true); v.setFloat64(r + 8, b, true); v.setInt32(r + 16, part, true); v.setInt32(r + 20, n, true);
      }
    } else for (let t; (t = e.d3d_tiles_claim(job, part)) >= 0; n++) e.d3d_tiles_run_one(job, part, t);
    if (st) { const p = st + part * 32; v.setFloat64(p, t0, true); v.setFloat64(p + 8, clock(), true); v.setUint32(p + 16, n, true); }
    e.d3d_tiles_checkout(job);
    return n;
  }
  const IS_NODE = typeof process !== 'undefined' && !!(process.versions && process.versions.node)
    && typeof importScripts !== 'function';

  // configure(request): the browser render Worker (the page's request(),
  // possibly {}) and tests. It wins over env and URL; configure(null) goes
  // back to them.
  let explicit = null, resolved;
  function configure(options) {
    explicit = options ? { size: options.size, helpers: options.helpers, order: options.order, tileH: options.tileH, stats: options.stats, regions: options.regions } : null;
    resolved = undefined;
  }
  // How a flush's work is cut into items and handed to participants
  // (docs/software-raster-tiled-design.md "Assignment and partitioning").
  // Never changes a pixel: every pixel belongs to one item and sees its
  // fragments in submission order. Names:
  //   tiles, binned (size x tileH grid):
  //     dynamic       row-major, one shared cursor (the original)
  //     ORDER[/POLICY] ORDER row|col|morton|hilbert|cost (cost = largest
  //                   estimated area first); POLICY dynamic (shared cursor),
  //                   static (contiguous equal-count chunks), steal (chunks,
  //                   then take other chunks' last tiles), balanced (chunks of
  //                   equal estimated area, then steal)
  //     bands = row/static, cols = col/static, chunked-steal = row/steal,
  //     cost-balanced = row/balanced, lpt = cost/dynamic
  //   regions, unbinned: one rectangle per participant, every context replayed
  //   clipped to it (a context whose vertex bounds miss it is skipped whole):
  //     split (horizontal bands), split-v (vertical strips), split-grid
  //     (rows x cols), split-balanced (bands from the measured per-row cost
  //     of earlier flushes)
  //   interleave-N: every participant walks the whole screen, only quad rows
  //     with (y / N) mod P = its index (N even, 2..64)
  const ORDER_ALIASES = { dynamic: 'row/dynamic', bands: 'row/static', cols: 'col/static', morton: 'morton/dynamic',
    hilbert: 'hilbert/dynamic', 'chunked-steal': 'row/steal', 'hilbert-steal': 'hilbert/steal',
    'cost-balanced': 'row/balanced', lpt: 'cost/dynamic' };
  function parseOrder(v) {
    const name = v === undefined || v === null || v === '' ? 'dynamic' : String(v);
    const m = /^interleave-(\d+)$/.exec(name);
    if (m) {
      const rows = Number(m[1]);
      if (rows < 2 || rows > 64 || (rows & (rows - 1))) throw new Error(`raster tiles: interleave rows ${m[1]} must be a power of two 2..64`);
      return { name, kind: 'interleave', rows };
    }
    const layouts = { split: 'hbands', 'split-v': 'vstrips', 'split-grid': 'grid', 'split-balanced': 'balanced', 'split-est': 'estimate' };
    if (layouts[name]) return { name, kind: 'regions', layout: layouts[name] };
    const [order, policy = 'dynamic'] = (ORDER_ALIASES[name] || name).split('/');
    if (!['row', 'col', 'morton', 'hilbert', 'cost'].includes(order) || !['dynamic', 'static', 'steal', 'balanced'].includes(policy))
      throw new Error(`raster tiles: unknown order ${name}`);
    return { name, kind: 'tiles', order, policy };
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
    if (q.has('raster-order')) { parseOrder(q.get('raster-order')); r.order = q.get('raster-order'); }
    if (q.has('raster-tile-h')) r.tileH = parseSize(q.get('raster-tile-h'));
    if (q.has('raster-stats')) r.stats = q.get('raster-stats') !== '0' ? (q.get('raster-stats') || '1') : '';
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
    const extra = o => {
      if (r.order) o.order = r.order;
      if (r.tileH) o.tileH = r.tileH;
      if (r.stats) o.stats = r.stats;
      if (r.regions) o.regions = r.regions;
      return o;
    };
    if (!tilesAsked && r.helpers === undefined)
      return recommended ? extra({ size: 64, helpers: recommended, source: 'default' }) : null;
    return extra({ size: tilesAsked ? r.size : 64, helpers: r.helpers !== undefined ? r.helpers : recommended, source: 'url' });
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
        if (resolved && process.env.WA_RASTER_ORDER) resolved.order = process.env.WA_RASTER_ORDER;
        if (resolved && process.env.WA_RASTER_TILE_H) resolved.tileH = parseSize(process.env.WA_RASTER_TILE_H);
        if (resolved && process.env.WA_RASTER_STATS && process.env.WA_RASTER_STATS !== '0') resolved.stats = process.env.WA_RASTER_STATS;
        if (resolved && Number(process.env.WA_RASTER_REGIONS) > 0) resolved.regions = Number(process.env.WA_RASTER_REGIONS);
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
    const names = ['draw', 'idle', 'releaseTextures', 'cancel', 'destroy', ...(typeof dev.readColor === 'function' ? ['readColor'] : [])];
    const orig = {};
    for (const n of names) orig[n] = dev[n].bind(dev);
    const queue = [];
    let target = 0, depth = 0, inDraw = false, parkMark = -1;
    // Not enumerable: a snapshot of the device must not carry the experiment
    // (gps-part saves the Device's own data fields; quiesce() uninstalls).
    const conf = settings() || {};
    const scheme = parseOrder(conf.order), tileH = conf.tileH || tileSize, statsOn = conf.stats || '';
    let drawSetupMs = 0, lastFlushEnd = 0;
    const stats = { tileSize, tileH, order: scheme.name, source: conf.source || 'explicit', flushes: 0, queued: 0, direct: 0, tilesRun: 0, maxQueue: 0, binned: 0, runs: 0,
      binMs: 0, cloneMs: 0, parMs: 0, mergeMs: 0, busyMs: 0, idleMs: 0, slotMs: 0 };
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
      clones = []; helpers = [];
      try {
        job = dev.alloc(JOB_BYTES, true, true);
        new Uint8Array(dev.memory(), job.wa, JOB_BYTES).fill(0);
        cloneBytes = ex().d3d_tiles_clone_bytes() >>> 0;
        for (let p = 1; p <= helperCount; p++) {
          clones.push(dev.alloc(cloneBytes * maxContexts, true, true));
          helpers.push(spawnHelper(host, job.wa, p, stats));
        }
        stats.helpers = helperCount;
        helperState = 'running';
      } catch (error) {
        // A later constructor/allocation can fail after earlier helpers
        // started. Retire those readers before releasing their shared slabs.
        stopHelpers();
        throw error;
      }
    }
    // Stop every helper and wait (bounded) until each has left the job; only
    // then are the job and clone slabs freed. A helper that never checks in
    // (failed to start) leaves them allocated rather than risk a late write.
    function stopHelpers() {
      if (!job) { helperState = 'off'; return; }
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

    // Per-row cost profiles (8-row buckets) for split-balanced, learned from
    // the participants' measured times: one profile per flush ordinal within
    // a frame (a readback -- present -- ends the frame), since a frame's
    // flushes are different passes (sky, world, effects, HUD) with different
    // vertical cost. split-est instead takes this flush's own estimate (rows
    // covered by each context's vertex bounds, weighted by its width).
    const profiles = new Map();
    let rowCost = null, flushOrd = 0;
    const ROW_BUCKET = 8;
    function profileFor(h) {
      const nb = Math.ceil(h / ROW_BUCKET);
      let p = profiles.get(flushOrd);
      if (!p || p.length !== nb) profiles.set(flushOrd, p = new Float64Array(nb).fill(1));
      return p;
    }
    function estimateRows(h, v, boundsAt, n) {
      const nb = Math.ceil(h / ROW_BUCKET), cost = new Float64Array(nb).fill(1e-3);
      for (let i = 0; i < n; i++) {
        const b = boundsAt + i * 16;
        const x0 = Math.max(0, v.getFloat32(b, true)), y0 = Math.max(0, v.getFloat32(b + 4, true));
        const x1 = v.getFloat32(b + 8, true), y1 = Math.min(h - 1, v.getFloat32(b + 12, true));
        if (!(x1 >= x0 && y1 >= y0)) continue;
        // Fixed per-row overhead per draw plus its width.
        const wgt = (x1 - x0 + 1) + 32;
        for (let k = Math.floor(y0 / ROW_BUCKET); k <= Math.floor(y1 / ROW_BUCKET) && k < nb; k++) cost[k] += wgt;
      }
      return cost;
    }
    function balancedBands(h, P, cost) {
      const nb = Math.ceil(h / ROW_BUCKET);
      rowCost = cost;
      let total = 0; for (const c of rowCost) total += c;
      const cuts = [0];
      let acc = 0, p = 1;
      for (let b = 0; b < nb && p < P; b++) {
        acc += rowCost[b];
        while (p < P && acc >= total * p / P) { cuts.push(Math.min(h, (b + 1) * ROW_BUCKET)); p++; }
      }
      while (cuts.length < P) cuts.push(h);
      cuts.push(h);
      // Every band at least one bucket, in order.
      for (let i = 1; i < cuts.length - 1; i++) cuts[i] = Math.max(cuts[i], cuts[i - 1] + ROW_BUCKET);
      for (let i = cuts.length - 2; i > 0; i--) cuts[i] = Math.min(cuts[i], cuts[i + 1] - ROW_BUCKET);
      return cuts.map(c => Math.max(0, c));
    }
    function learnBands(rects, times, P) {
      for (let p = 0; p < P; p++) {
        const y0 = rects[p * 4 + 1], y1 = rects[p * 4 + 3];
        if (y1 < y0 || !(times[p] >= 0)) continue;
        const dens = times[p] / (y1 - y0 + 1) * ROW_BUCKET;
        for (let b = Math.floor(y0 / ROW_BUCKET); b * ROW_BUCKET <= y1 && b < rowCost.length; b++)
          rowCost[b] = rowCost[b] * 0.5 + dens * 0.5;
      }
    }
    // The flush's items: {rects (x0,y0,x1,y1 inclusive), cols, rows, bin, rowShift}.
    function planItems(w, h, P) {
      const ev = x => x & ~1, rects = [];
      const push = (x0, y0, x1, y1) => rects.push(x0, y0, x1, y1);
      if (scheme.kind === 'interleave') {
        for (let p = 0; p < P; p++) push(0, 0, w - 1, h - 1);
        return { rects, bin: false, rowShift: Math.log2(scheme.rows), rowMod: P };
      }
      if (scheme.kind === 'regions') {
        if (scheme.layout === 'hbands' || scheme.layout === 'balanced' || scheme.layout === 'estimate') {
          const cuts = scheme.layout === 'balanced' ? balancedBands(h, P, rowCost) : [...Array(P + 1).keys()].map(i => i === P ? h : ev(Math.round(h * i / P)));
          for (let p = 0; p < P; p++) push(0, cuts[p], w - 1, cuts[p + 1] - 1);
        } else {
          let r = scheme.layout === 'vstrips' ? 1 : Math.floor(Math.sqrt(P));
          while (P % r) r--;
          const c = P / r;
          for (let i = 0; i < r; i++) for (let j = 0; j < c; j++)
            push(ev(Math.round(w * j / c)), ev(Math.round(h * i / r)),
              j === c - 1 ? w - 1 : ev(Math.round(w * (j + 1) / c)) - 1, i === r - 1 ? h - 1 : ev(Math.round(h * (i + 1) / r)) - 1);
        }
        return { rects, bin: false, rowShift: 0, rowMod: 1 };
      }
      let cols = 0, rows = 0;
      for (let y = 0; y < h; y += tileH, rows++) for (let x = 0; x < w; x += tileSize) {
        if (!rows) cols++;
        push(x, y, Math.min(x + tileSize, w) - 1, Math.min(y + tileH, h) - 1);
      }
      return { rects, cols, rows, bin: binning && rects.length > 4, rowShift: 0, rowMod: 1 };
    }
    // Claim order for a tile grid (null = row-major identity).
    function claimOrder(order, cols, rows, cost) {
      const n = cols * rows, idx = [...Array(n).keys()];
      if (order === 'row') return null;
      if (order === 'col') return idx.sort((a, b) => (a % cols) - (b % cols) || a - b);
      if (order === 'cost') return idx.sort((a, b) => cost[b] - cost[a] || a - b);
      let side = 1; while (side < cols || side < rows) side <<= 1;
      const key = order === 'morton'
        ? (x, y) => { let k = 0; for (let b = 0; b < 16; b++) k |= (((x >> b) & 1) << (2 * b)) | (((y >> b) & 1) << (2 * b + 1)); return k >>> 0; }
        : (x, y) => { let d = 0; for (let s = side >> 1; s > 0; s >>= 1) {
            const rx = (x & s) ? 1 : 0, ry = (y & s) ? 1 : 0;
            d += s * s * ((3 * rx) ^ ry);
            if (!ry) { if (rx) { x = s - 1 - x; y = s - 1 - y; } const t = x; x = y; y = t; }
          } return d; };
      const k = idx.map(i => key(i % cols, Math.floor(i / cols)));
      return idx.sort((a, b) => k[a] - k[b]);
    }
    // Contiguous ranges of the claim order, one per participant: equal
    // counts, or (balanced) equal summed cost.
    function ranges(n, P, slotCost) {
      const out = [];
      if (!slotCost) { for (let p = 0; p <= P; p++) out.push(Math.round(n * p / P)); return out; }
      let total = 0; for (const c of slotCost) total += c;
      out.push(0);
      let acc = 0, p = 1;
      for (let i = 0; i < n && p < P; i++) { acc += slotCost[i]; while (p < P && acc >= total * p / P) { out.push(i + 1); p++; } }
      while (out.length < P) out.push(n);
      out.push(n);
      return out;
    }

    function flush() {
      if (!queue.length) return;
      const draws = queue.splice(0);
      stats.flushes++;
      const t0 = now();
      let error = null, scoped = false;
      try {
        // The parked draws' blocks are draw-transient: reopen their scope.
        if (hasScopePark) {
          if (!ex().d3d_tiles_scope_resume(parkMark)) throw new Error('render arena exhausted: no slot');
          scoped = true;
        }
        // Startup can throw too: queued draws already own texture pins and
        // parked arena blocks, so it belongs inside their failure cleanup.
        if (helperState === 'off' && helperCount) startHelpers();
        const contexts = [];
        let w = 0, h = 0, tris = 0, blended = 0;
        for (const d of draws) for (const c of d.contexts) {
          contexts.push(c);
          w = Math.max(w, u32(c, 76) + u32(c, 84)); h = Math.max(h, u32(c, 80) + u32(c, 88));
          tris += Math.ceil(u32(c, 48) / 3);
          if (statsOn && (u32(c, 224) & 1)) blended++;
        }
        const parts = helperState === 'running' && contexts.length <= maxContexts ? readyHelpers() : 0;
        const P = parts + 1;
        // WA_RASTER_REGIONS (A/B only): that many regions/interleave groups
        // whatever P, so one thread can price the redundant per-region walk.
        if (scheme.kind === 'regions' && scheme.layout === 'balanced') rowCost = profileFor(h);
        const items = planItems(w, h, scheme.kind !== 'tiles' && conf.regions ? conf.regions : P);
        const tiles = items.rects, nTiles = tiles.length / 4;
        const bin = items.bin;
        const tileOrder = scheme.kind === 'tiles' && P > 1 ? scheme.order : 'row';
        const policy = scheme.kind === 'tiles' ? (P > 1 ? scheme.policy : 'dynamic') : 'static';
        const needCost = bin && (tileOrder === 'cost' || policy === 'balanced');
        const recs = statsOn === 'items';
        const bytes = tiles.length * 4 + contexts.length * 4 * (parts + 1) + (job ? 0 : JOB_BYTES)
          + (bin ? nTiles * 8 + tris * 8 : 0) + nTiles * 4 /* order */ + P * 8 /* ranges */
          + (needCost ? nTiles * 4 : 0) + (bin ? 0 : contexts.length * 16) + (recs ? nTiles * 24 : 0) + 64;
        const block = dev.alloc(bytes, false, true);
        let runs = null;
        try {
          const jw = job ? job.wa : block.wa;
          let at = block.wa + (job ? 0 : JOB_BYTES);
          const take = n => { const a = at; at += n; at = (at + 7) & ~7; return a; };
          const tileAt = take(tiles.length * 4), listAt = take(contexts.length * 4 * (parts + 1));
          const binsAt = bin ? take(nTiles * 8) : 0, rectsAt = bin ? take(tris * 8) : 0;
          const orderAt = take(nTiles * 4), rangesAt = take(P * 8);
          const costAt = needCost ? take(nTiles * 4) : 0, boundsAt = bin ? 0 : take(contexts.length * 16);
          const recAt = recs ? take(nTiles * 24) : 0;
          const mem = dev.memory(), v = new DataView(mem), i32 = new Int32Array(mem, jw, 16);
          tiles.forEach((t, i) => v.setInt32(tileAt + i * 4, t, true));
          contexts.forEach((c, i) => v.setUint32(listAt + i * 4, c, true));
          Atomics.store(i32, 0, 0); Atomics.store(i32, 5, 0); Atomics.store(i32, 6, 0); Atomics.store(i32, 7, 0);
          v.setUint32(jw + 4, nTiles, true); v.setUint32(jw + 8, tileAt, true);
          v.setUint32(jw + 12, contexts.length, true); v.setUint32(jw + 16, listAt, true);
          v.setUint32(jw + 48, 0, true); v.setUint32(jw + 52, 0, true); v.setUint32(jw + 56, tileSize, true);
          for (let o = 64; o < JOB_HEAD; o += 4) v.setUint32(jw + o, 0, true);
          v.setUint32(jw + 88, tileH, true);
          v.setUint32(jw + 80, items.rowShift, true); v.setUint32(jw + 84, items.rowMod, true);
          v.setUint32(jw + 100, statsAt(jw), true); v.setUint32(jw + 104, recAt, true);
          new Uint8Array(mem, statsAt(jw), 16 * 32).fill(0);
          const tb = now();
          // Bin on the originals, before any clone: the clones then carry the
          // same untouched cursors (prepare's scratch is reset per run).
          if (bin) {
            v.setUint32(jw + 48, binsAt, true);
            if (costAt) v.setUint32(jw + 92, costAt, true);
            const n = ex().d3d_tiles_bin_count(jw, rectsAt) >>> 0;
            runs = dev.alloc(Math.max(12, n * 12), false, true);
            v.setUint32(jw + 52, runs.wa, true);
            ex().d3d_tiles_bin_fill(jw, rectsAt);
            stats.binned++; stats.runs += n;
          } else if (scheme.kind === 'regions' && contexts.length) {
            v.setUint32(jw + 96, boundsAt, true);
            ex().d3d_tiles_bounds(jw);
            if (scheme.layout === 'estimate' && nTiles > 1) {
              const cuts = balancedBands(h, nTiles, estimateRows(h, v, boundsAt, contexts.length));
              for (let p = 0; p < nTiles; p++) {
                tiles[p * 4 + 1] = cuts[p]; tiles[p * 4 + 3] = cuts[p + 1] - 1;
                v.setInt32(tileAt + (p * 4 + 1) * 4, cuts[p], true); v.setInt32(tileAt + (p * 4 + 3) * 4, cuts[p + 1] - 1, true);
              }
            }
          }
          // Claim order and per-participant ranges.
          let cost = null;
          if (costAt) cost = new Uint32Array(mem.slice(costAt, costAt + nTiles * 4));
          const ord = scheme.kind === 'tiles' ? claimOrder(tileOrder, items.cols, items.rows, cost) : null;
          if (ord) { ord.forEach((t, i) => v.setUint32(orderAt + i * 4, t, true)); v.setUint32(jw + 72, orderAt, true); }
          if (policy !== 'dynamic') {
            const slotCost = policy === 'balanced' && cost ? (ord || [...Array(nTiles).keys()]).map(t => cost[t] + 64) : null;
            const r = ranges(nTiles, P, slotCost);
            for (let p = 0; p < P; p++) { v.setInt32(rangesAt + p * 8, r[p], true); v.setInt32(rangesAt + p * 8 + 4, r[p + 1], true); }
            v.setUint32(jw + 64, 1, true); v.setUint32(jw + 68, policy === 'static' ? 0 : 1, true);
            v.setUint32(jw + 76, rangesAt, true);
          }
          const tc = now();
          for (let p = 1; p <= parts; p++) contexts.forEach((c, i) => {
            const dst = clones[p - 1].wa + i * cloneBytes;
            if (!ex().d3d_tiles_clone(c, dst)) throw new Error('raster tiles: context not cloneable');
            v.setUint32(listAt + (p * contexts.length + i) * 4, dst, true);
          });
          const tk = now();
          Atomics.store(i32, 9, parts + 1);
          if (parts) { Atomics.add(i32, 8, 1); Atomics.notify(i32, 8); }
          stats.tilesRun += participate(ex(), mem, jw, 0, now);
          for (let done; (done = Atomics.load(i32, 5)) < parts + 1;) Atomics.wait(i32, 5, done);
          const tj = now();
          for (let p = 1; p <= parts; p++) contexts.forEach((c, i) => ex().d3d_tiles_merge(c, clones[p - 1].wa + i * cloneBytes));
          if (parts) stats.parallelFlushes = (stats.parallelFlushes || 0) + 1;
          const tm = now();
          // Participant times: busy (start..end of its share) and the idle
          // tail each spent waiting for the last one (load imbalance).
          const sAt = statsAt(jw), busy = [], ends = [], counts = [];
          for (let p = 0; p < P; p++) {
            const a = v.getFloat64(sAt + p * 32, true), b = v.getFloat64(sAt + p * 32 + 8, true);
            busy.push(b - a); ends.push(b); counts.push(v.getUint32(sAt + p * 32 + 16, true));
          }
          const last = Math.max(...ends), par = tj - tk;
          let idle = 0; for (let p = 0; p < P; p++) idle += last - ends[p];
          stats.binMs += tc - tb; stats.cloneMs += tk - tc; stats.parMs += par; stats.mergeMs += tm - tj;
          stats.busyMs += busy.reduce((x, y) => x + y, 0); stats.idleMs += idle; stats.slotMs += par * P;
          if (scheme.kind === 'regions' && scheme.layout === 'balanced' && P > 1) learnBands(tiles, busy, P);
          if (statsOn) flushRow({ v, mem, jw, contexts, tris, blended, P, nTiles, bin, busy, ends, counts, recAt,
            t0, tb, tc, tk, tj, tm, w, h, tiles });
          v.setUint32(jw + 48, 0, true); v.setUint32(jw + 52, 0, true);
          for (let o = 64; o < JOB_HEAD; o += 4) v.setUint32(jw + o, 0, true);
          const status = Atomics.load(i32, 6);
          if (status !== 0) throw new Error(`native raster execution failed (${status})`);
          for (const c of contexts) ex().d3d_tiles_done(c);
        } finally { if (runs) dev.free(runs); dev.free(block); }
        for (const d of draws) dev.completeDraw(d);
      } catch (e) { error = e; }
      for (const d of draws) dev.release(d);
      if (scoped) ex().d3d_render_arena_scope_end();
      parkMark = -1;
      stats.flushMs = (stats.flushMs || 0) + (now() - t0);
      lastFlushEnd = now();
      flushOrd++;
      if (error) throw error;
    }

    // Stats mode: one row per flush (serial/parallel breakdown, per-participant
    // busy/idle, items, and the draw-state working set each participant saw).
    function flushRow(f) {
      const { v, jw, contexts, P, recAt, tiles } = f;
      const touched = [], switches = [];
      if (f.bin) {
        // Items in the order each participant ran them (records), or by owner.
        const bins = v.getUint32(jw + 48, true), runsAt = v.getUint32(jw + 52, true);
        const per = [...Array(P)].map(() => []);
        if (recAt) for (let t = 0; t < f.nTiles; t++)
          per[v.getInt32(recAt + t * 24 + 16, true)].push([v.getInt32(recAt + t * 24 + 20, true), t]);
        for (let p = 0; p < P; p++) {
          const mark = new Uint8Array(contexts.length); let last = -1, sw = 0, distinct = 0;
          for (const [, t] of per[p].sort((a, b) => a[0] - b[0])) {
            const first = v.getUint32(bins + t * 8, true), n = v.getUint32(bins + t * 8 + 4, true);
            for (let r = 0; r < n; r++) {
              const ci = v.getUint32(runsAt + (first + r) * 12, true);
              if (!mark[ci]) { mark[ci] = 1; distinct++; }
              if (ci !== last) sw++;
              last = ci;
            }
          }
          touched.push(distinct); switches.push(sw);
        }
      } else {
        const bAt = v.getUint32(jw + 96, true);
        for (let p = 0; p < P; p++) {
          let n = 0;
          for (let i = 0; i < contexts.length; i++) {
            if (!bAt) { n++; continue; }
            const b = bAt + i * 16;
            if (!(v.getFloat32(b, true) > tiles[p * 4 + 2] || v.getFloat32(b + 8, true) < tiles[p * 4]
              || v.getFloat32(b + 4, true) > tiles[p * 4 + 3] || v.getFloat32(b + 12, true) < tiles[p * 4 + 1])) n++;
          }
          touched.push(n); switches.push(n);
        }
      }
      const items = [];
      if (recAt) for (let t = 0; t < f.nTiles; t++)
        items.push([v.getInt32(recAt + t * 24 + 16, true), +(v.getFloat64(recAt + t * 24 + 8, true) - v.getFloat64(recAt + t * 24, true)).toFixed(3)]);
      (stats.rows ||= []).push({ ctx: contexts.length, tris: f.tris, blended: f.blended, P, items: f.nTiles, w: f.w, h: f.h,
        gapMs: lastFlushEnd ? +(f.t0 - lastFlushEnd).toFixed(3) : null, setupMs: +drawSetupMs.toFixed(3),
        prepMs: +(f.tb - f.t0).toFixed(3), binMs: +(f.tc - f.tb).toFixed(3), cloneMs: +(f.tk - f.tc).toFixed(3),
        parMs: +(f.tj - f.tk).toFixed(3), mergeMs: +(f.tm - f.tj).toFixed(3),
        busy: f.busy.map(x => +x.toFixed(3)), endLag: f.ends.map(x => +(Math.max(...f.ends) - x).toFixed(3)),
        counts: f.counts, touched, switches, ...(recAt ? { itemMs: items } : {}) });
      drawSetupMs = 0;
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
    if (orig.readColor) dev.readColor = function (...a) { try { return orig.readColor(...a); } finally { flushOrd = 0; } };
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
      const ts = statsOn ? now() : 0;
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
      if (statsOn) drawSetupMs += now() - ts;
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

  return { install, configure, configured, configuredHelpers, request, resolve, recommendedHelpers, helperRefusal, parseOrder, participate, JOB_BYTES };
});
