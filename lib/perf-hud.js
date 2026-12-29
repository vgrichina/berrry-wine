// Debug-mode performance HUD.
//
// Jank in this emulator is not a rendering problem, it is a scheduling one:
// the run loop in host.js is a `setTimeout(step, 0)` chain, and every step
// runs a guest slice, then the worker threads, then a repaint, all on the
// main thread. Anything the browser wants to do — paint, hit-test, handle a
// click — waits for the whole step. So "a frame was late" is not the useful
// measurement; "which phase of which step held the thread" is.
//
// External profilers can only see the outside of that: rAF cadence and
// longtask totals, with no attribution. This measures it from the inside.
// host.js calls mark() around each phase; everything else here is display.
//
// Cost: four performance.now() calls per step. The guest already makes
// ~500k clock reads per second through GetTickCount, so this is noise.

(function (global) {
  'use strict';

  const HISTORY = 240;          // steps kept in the ring, ~4s at 60/s
  const PHASES = [
    { key: 'main',    label: 'guest',   color: '#4ade80' },
    { key: 'workers', label: 'threads', color: '#38bdf8' },
    { key: 'present', label: 'paint',   color: '#e879f9' },
    { key: 'other',   label: 'other',   color: '#94a3b8' },
  ];

  const now = () => (typeof performance !== 'undefined' && performance.now
    ? performance.now() : Date.now());

  // GL GPS fallback readout (src/09a8gt-gl-gps.wat exports). Reason names
  // come from lib/gl-gps-declines.generated.js, generated from the WAT table.
  const GL_GPS_POLL_MS = 500;
  // Shared GPU-stream accounting (src/09a8gs-gpu-stream.wat gps_stat): the
  // API that presented last and its frames, readbacks and uploads so far.
  // Read in the same poll as the GL exports.
  const GPS_EXPORTS = ['gps_stat_active', 'gps_stat_frames', 'gps_stat_readbacks', 'gps_stat_uploads'];
  const GL_GPS_EXPORTS = ['gl_gps_active', 'gl_gps_decline_seq', 'gl_gps_last_decline',
    'gl_gps_last_decline_eip', 'gl_gps_readback_count', ...GPS_EXPORTS];
  const GPS_API_NAMES = { 1: 'Glide', 2: 'D3DIM', 3: 'GL', 4: 'D3D9' };
  // Per-frame rates between two polls of the same API (carried over a poll
  // in which no frame was presented); null until an API presented.
  function gpsState(values, prev) {
    const api = values && values.gps_stat_active != null ? values.gps_stat_active >>> 0 : 0;
    if (!api) return prev || null;
    const cur = { api, apiName: GPS_API_NAMES[api] || `api ${api}`, frames: values.gps_stat_frames >>> 0,
      readbacks: values.gps_stat_readbacks >>> 0, uploads: values.gps_stat_uploads >>> 0,
      readbacksPerFrame: null, uploadsPerFrame: null };
    if (prev && prev.api === api) {
      const df = (cur.frames - prev.frames) >>> 0;
      if (df) {
        cur.readbacksPerFrame = ((cur.readbacks - prev.readbacks) >>> 0) / df;
        cur.uploadsPerFrame = ((cur.uploads - prev.uploads) >>> 0) / df;
      } else {
        cur.readbacksPerFrame = prev.readbacksPerFrame;
        cur.uploadsPerFrame = prev.uploadsPerFrame;
      }
    }
    return cur;
  }
  function gpsLine(s) {
    return `${s.apiName} GPS/frame: rb ${s.readbacksPerFrame.toFixed(1)} up ${s.uploadsPerFrame.toFixed(1)}`;
  }
  const declineNames = () => global.GlGpsDeclines
    || (typeof module !== 'undefined' && module.exports ? require('./gl-gps-declines.generated') : null);
  // values: the five exports (null when the instance lacks one). prev: the
  // previous state, to tell a fallback still happening from an old one.
  function glGpsState(values, prev, at) {
    if (!values || values.gl_gps_decline_seq == null) return prev || null;
    const declines = values.gl_gps_decline_seq >>> 0, reason = values.gl_gps_last_decline >>> 0;
    const names = declineNames();
    const fallingBack = !!(declines && (!prev ? true : declines !== prev.declines));
    return {
      active: !!values.gl_gps_active,
      declines,
      reason,
      reasonName: reason ? (names ? names.name(reason) : `reason ${reason}`) : null,
      eip: values.gl_gps_last_decline_eip >>> 0,
      readbacks: (values.gl_gps_readback_count >>> 0) || 0,
      fallingBack,
      lastFallbackAt: fallingBack ? at : (prev ? prev.lastFallbackAt : null),
    };
  }
  // Tiled software raster (lib/d3d-raster-tiles.js) as the software executor
  // reports it: "raster: tiles×3" for the browser default; size/source when
  // they differ from it; "1 thread" (and why) when no helper runs.
  function rasterTilesLine(t) {
    if (!t) return null;
    const notes = [];
    if (t.source && t.source !== 'default') notes.push(t.source);
    if (!t.helpers && t.helperRefusal) notes.push(t.helperRefusal);
    const size = t.tileSize && t.tileSize !== 64 ? ` ${t.tileSize}px` : '';
    const head = t.helpers ? `raster: tiles\u00d7${t.helpers}${size}` : `raster: tiles${size}, 1 thread`;
    return notes.length ? `${head} (${notes.join('; ')})` : head;
  }
  // The software GPU-stream executors' tile counters, read from the page's
  // bridges (their device.stats come back from the render Worker).
  function rasterTilesState(wine) {
    const ctx = wine && wine.hostCtx;
    if (!ctx) return null;
    for (const get of [ctx.getGlGpsBridge, ctx.getD3d9GpsBridge, ctx.getD3dimBridge]) {
      try {
        const bridge = typeof get === 'function' ? get() : null;
        const t = bridge && bridge.device && bridge.device.stats && bridge.device.stats.rasterTiles;
        if (t) return t;
      } catch (_) {}
    }
    return null;
  }
  function glGpsLine(s) {
    const hex = '0x' + s.eip.toString(16).padStart(8, '0');
    const head = !s.active ? 'GL SW, arm off' : s.fallingBack ? 'GL SW' : 'GL was SW';
    return `${head}: ${s.reasonName} x${s.declines} rb ${s.readbacks} @${hex}`;
  }

  function percentile(sorted, p) {
    if (!sorted.length) return 0;
    const i = Math.min(sorted.length - 1, Math.max(0, Math.round((p / 100) * (sorted.length - 1))));
    return sorted[i];
  }

  class PerfHud {
    markBoot(phase) {
      if (this.boot[phase] == null) this.boot[phase] = now();
    }

    addGuestSample(delta) {
      if (delta.calls) for (const [name, count] of Object.entries(delta.calls)) {
        this.importCounts[name] = (this.importCounts[name] || 0) + count;
        this.importTotal += count;
      }
      if (delta.uops) this.uopTotal += delta.uops;
    }

    constructor() {
      this.boot = { runtime: now() };
      this.importCounts = Object.create(null);
      this.importTotal = this.uopTotal = 0;
      this.enabled = false;
      this.steps = [];            // ring of {main, workers, present, other, total, at}
      this.frames = [];           // ring of rAF intervals
      this.longTasks = [];        // ring of {at, ms}
      // A page painting at 60fps says nothing about how fast the emulated
      // machine is running. These two are the guest's presentation rate and
      // retired basic-block throughput. Presentation rate is deliberately not called game
      // FPS: an application may present more than once per logical frame.
      this.guestFrames = [];      // ring of timestamps of presented guest frames
      this.guestBlocks = [];      // ring of {at, blocks}; blocks vary in instruction count
      this.uploads = [];          // ring of timestamps of canvas uploads (<= 1 per display frame)
      this.presentFlushes = [];   // ring of {at, ms} per presentation flush, uploaded or not
      this._uploadTotal = 0;
      this._blockTotal = 0;
      // Cumulative, like _blockTotal: the rings above only cover the last few
      // seconds, so a rate over a whole sample needs a counter it can difference.
      this._frameTotal = 0;
      this.logicalFrameMetric = null;
      this.logicalFrameCounts = []; // ring of {at, count, verifier}
      // Pointer input, which the phase bars cannot see at all. A step
      // histogram can be perfect while the game still feels laggy, because
      // pointer-to-paddle latency is not made of step time: it is how long a
      // move sits in the queue before the guest's message pump takes it, and
      // how many moves the guest gets per second once it does. Those are the
      // two numbers that separate "the emulator is slow" from "the emulator
      // is fine and the input path is behind".
      this.inputMoves = [];       // ring of timestamps of enqueued pointer moves
      this.inputCoalesced = [];   // ring of timestamps of moves replaced while queued
      this.inputTaken = [];       // ring of {at, ageMs} for moves the guest consumed
      this._cur = null;
      this._lastStepEnd = 0;
      this._lastFrameAt = 0;
      this._rafHandle = 0;
      this._observer = null;
      this._dom = null;
      this._startedAt = now();
    }

    // ---- instrumentation seam (called from host.js) --------------------

    stepBegin() {
      const t = now();
      // Time between the end of the previous step and the start of this one
      // is the browser's: paint, input, GC, and setTimeout's own clamping.
      // It is the only part of the budget the emulator is not spending.
      this._cur = { main: 0, workers: 0, present: 0, other: 0, at: t, total: 0, gap: this._lastStepEnd ? t - this._lastStepEnd : 0 };
    }

    // One guest presentation boundary: an explicit DirectDraw/GL present, or
    // a non-empty canonical GDI surface flush. Called from host imports.
    guestFrame() {
      if (this.paceLog) this.paceLog.present.push(now());
      if (!this.enabled) return;
      if (!this._frameTotal) this.markBoot('firstPresent');
      this._frameTotal++;
      this.guestFrames.push(now());
      if (this.guestFrames.length > HISTORY * 2) this.guestFrames.shift();
      if (this._streamTimer) this._streamGuest = (this._streamGuest || 0) + 1;
    }

    // One frame end the present cap governed (dx_trace kind 30 from
    // $present_pace): the wait it asked for and the guest ms it decided at.
    pacedFrame(waitMs, guestMs) {
      if (this.paceLog) this.paceLog.paced.push([now(), waitMs, guestMs]);
    }

    // Unbounded timestamp log of paced frames, presents and display refreshes
    // for tools/page-probes/arm-pace-log.js; lib/frame-intervals.js reads it.
    // Off (null) unless a probe asks, so a normal page keeps nothing.
    recordPacing(on) {
      if (!on) { this.paceLog = null; return; }
      this.paceLog = { startedAt: now(), paced: [], present: [], raf: [] };
      const log = this.paceLog;
      const tick = t => {
        if (this.paceLog !== log) return;
        log.raf.push(t);
        requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    }

    // One presentation flush from host.js's _presentNow: the DirectDraw
    // upload plus the desktop composite, `uploaded` 1 when pixels actually
    // reached the screen canvas. This is a different count from guestFrame:
    // the guest may present 90 times a second and the page still uploads at
    // most once per display frame, so uploads/s <= page fps by construction
    // and PRESENT/s is free to exceed both.
    //
    // It normally runs from requestAnimationFrame, between steps. Its time
    // is still main-thread time the guest could not use, so outside a step it
    // becomes a bar of its own (present only) rather than vanishing into the
    // next step's gap; inside one (a Worker boundary flush) it is the step's
    // present phase, as before.
    frameUpload(ms, uploaded) {
      if (!this.enabled || !(ms >= 0)) return;
      if (uploaded) {
        this._uploadTotal = (this._uploadTotal || 0) + 1;
        this.uploads.push(now());
        if (this.uploads.length > HISTORY * 2) this.uploads.shift();
      }
      this.presentFlushes.push({ at: now(), ms });
      if (this.presentFlushes.length > HISTORY) this.presentFlushes.shift();
      if (this._cur) { this.mark('present', ms); return; }
      const t = now();
      this.steps.push({ main: 0, workers: 0, present: ms, other: 0, at: t - ms, total: ms, gap: 0, frame: true });
      if (this.steps.length > HISTORY) this.steps.shift();
    }

    setLogicalFrameMetric(metric) {
      this.logicalFrameMetric = metric ? {
        label: String(metric.label || 'GAME').slice(0, 12) || 'GAME',
        verifier: !!metric.verifier,
      } : null;
      this.logicalFrameCounts.length = 0;
    }

    logicalFrameCount(count, verifier) {
      if (!this.enabled || !this.logicalFrameMetric) return;
      this.logicalFrameCounts.push({
        at: now(),
        count: count >>> 0,
        verifier: verifier == null ? null : verifier >>> 0,
      });
      if (this.logicalFrameCounts.length > HISTORY) this.logicalFrameCounts.shift();
    }

    // Actual retired blocks from the guest result, including zero-work slices.
    countBlocks(n) {
      if (!this.enabled || !Number.isFinite(n) || n < 0) return;
      this._blockTotal += n;
      this.guestBlocks.push({ at: now(), blocks: n, total: this._blockTotal });
      if (this.guestBlocks.length > HISTORY) this.guestBlocks.shift();
    }

    // Deprecated compatibility seam; the unit is blocks, never instructions.
    countSteps(n) { this.countBlocks(n); }

    // ---- pointer input seam (called from lib/renderer-input.js) ---------
    //
    // Three separate events, because collapsing them would hide the failure
    // mode. A move ENQUEUED that is later COALESCED away is a browser sample
    // the guest never saw -- normal and desirable in bulk, since Windows
    // coalesces too, but a high coalesce rate next to a low taken rate means
    // the guest is sampling the pointer far below the rate the hand is
    // moving it. A move TAKEN carries its queue age, which is the part of
    // pointer-to-photon latency that belongs to us rather than to the
    // display.
    inputMove(coalesced) {
      if (!this.enabled) return;
      const ring = coalesced ? this.inputCoalesced : this.inputMoves;
      ring.push(now());
      if (ring.length > HISTORY) ring.shift();
    }

    inputTake(queuedAt) {
      if (!this.enabled) return;
      this.inputTaken.push({ at: now(), ageMs: queuedAt > 0 ? Math.max(0, now() - queuedAt) : 0 });
      if (this.inputTaken.length > HISTORY) this.inputTaken.shift();
    }

    // Whether this step's worker budget ran out with work still pending.
    markThrottled(hit) {
      if (this._cur) this._cur.throttled = !!(this._cur.throttled || hit);
    }

    mark(phase, ms) {
      if (!this._cur || !(ms >= 0)) return;
      if (this._cur[phase] === undefined) this._cur[phase] = 0;
      this._cur[phase] += ms;
    }

    stepEnd() {
      const cur = this._cur;
      if (!cur) return;
      this._cur = null;
      const t = now();
      cur.total = t - cur.at;
      // Whatever the step spent outside the three marked phases: yield
      // handling, DLL loads, the logging path, thread spawn. Unattributed
      // time showing up here is a finding, not an accounting error.
      cur.other = Math.max(0, cur.total - cur.main - cur.workers - cur.present);
      this._lastStepEnd = t;
      this.steps.push(cur);
      if (this.steps.length > HISTORY) this.steps.shift();
      if (this._streamSteps) this._streamSteps.push(cur);
    }

    // ---- lifecycle -----------------------------------------------------

    start(opts) {
      const draw = !opts || opts.draw !== false;
      if (draw) {
        this._ensureDom();
        this._dom.root.style.display = 'block';
        this._visible = true;
      }
      if (this.enabled) return;
      this.enabled = true;
      this._startedAt = now();

      if (typeof PerformanceObserver !== 'undefined' && !this._observer) {
        try {
          this._observer = new PerformanceObserver((list) => {
            for (const e of list.getEntries()) {
              this.longTasks.push({ at: now(), ms: e.duration });
              if (this.longTasks.length > HISTORY) this.longTasks.shift();
            }
          });
          this._observer.observe({ entryTypes: ['longtask'] });
        } catch (_) {
          // Safari has no longtask entry type. The per-step bars carry the
          // same information there, which is why they are the primary graph.
          this._observer = null;
        }
      }

      const tick = () => {
        if (!this.enabled) return;
        const t = now();
        if (this._lastFrameAt) {
          const dt = t - this._lastFrameAt;
          this.frames.push(dt);
          if (this.frames.length > HISTORY) this.frames.shift();
          if (this._streamFrames) this._streamFrames.push(dt);
        }
        this._lastFrameAt = t;
        this._sampleGlGps(t);
        if (this._visible) this._draw();
        this._rafHandle = requestAnimationFrame(tick);
      };
      this._rafHandle = requestAnimationFrame(tick);
    }

    stop() {
      // A stream outlives the overlay: someone can hide the panel and keep
      // recording, which is the usual shape of "play normally and send me
      // the data".
      if (this._streamTimer) {
        this._visible = false;
        if (this._dom) this._dom.root.style.display = 'none';
        return;
      }
      this._visible = false;
      this.enabled = false;
      if (this._rafHandle) cancelAnimationFrame(this._rafHandle);
      this._rafHandle = 0;
      if (this._observer) { try { this._observer.disconnect(); } catch (_) {} this._observer = null; }
      if (this._dom) this._dom.root.style.display = 'none';
    }

    toggle(on) {
      const want = on === undefined ? !this.enabled : !!on;
      if (want) this.start(); else this.stop();
    }

    reset() {
      this.importCounts = Object.create(null);
      this.importTotal = this.uopTotal = 0;
      this.steps.length = 0;
      this.frames.length = 0;
      this.longTasks.length = 0;
      this.logicalFrameCounts.length = 0;
      this.guestFrames.length = 0;
      this.guestBlocks.length = 0;
      this.uploads.length = 0;
      this.presentFlushes.length = 0;
      this._uploadTotal = 0;
      this._blockTotal = 0;
      this._frameTotal = 0;
      this.inputMoves.length = 0;
      this.inputCoalesced.length = 0;
      this.inputTaken.length = 0;
      this._cur = null;
      this._lastStepEnd = 0;
      this._lastFrameAt = 0;
      if (this._streamSteps) this._streamSteps.length = 0;
      if (this._streamFrames) this._streamFrames.length = 0;
      this._streamGuest = 0;
      this._startedAt = now();
    }

    // ---- streaming -----------------------------------------------------

    // Post batched samples to a sink (tools/dev-server.js serves /api/perf).
    // The point is to capture a session someone is actually playing, in
    // their own browser, rather than a scripted puppeteer run: the jank a
    // player reports and the jank a script reproduces are not reliably the
    // same thing, and only the first one is the bug.
    startStream(url, everyMs) {
      if (this._hotBlockWine) this.stopStream();
      this.streamUrl = url || '/api/perf';
      this._streamSteps = [];
      this._streamFrames = [];
      this._streamGuest = 0;
      this._streamSeq = 0;
      this._session = (Math.random().toString(36).slice(2, 8)) + '-' + String(Date.now()).slice(-6);
      this._guestCounters = null;
      this._guestCounterBusy = false;
      this._hotBlocks = null;
      this._hotBlockWine = null;
      this._hotBlockPrev = null;
      this._hotBlockPrevAt = 0;
      this._hotBlockCollisions = 0;
      if (!this.enabled) this.start({ draw: false });
      if (this._streamTimer) clearInterval(this._streamTimer);
      this._streamTimer = setInterval(() => {
        this._sampleGuestCounters();
        this._sampleGlGps(now());
        this._flushStream();
      }, Math.max(250, everyMs || 1000));
      this._sampleGuestCounters();
      // A page closed mid-session should still deliver its last batch;
      // sendBeacon survives unload where fetch does not.
      window.addEventListener('pagehide', () => this._flushStream(true));
      return this._session;
    }

    stopStream() {
      if (this._streamTimer) clearInterval(this._streamTimer);
      this._streamTimer = 0;
      this.streamUrl = '';
      if (this._hotBlockWine) {
        const wine = this._hotBlockWine;
        try {
          const stop = wine.guestWorker && wine.guestWorker.callExport
            ? wine.guestWorker.callExport('set_handler_hist_enabled', 0)
            : wine.instance.exports.set_handler_hist_enabled(0);
          Promise.resolve(stop).catch(() => {});
        } catch (_) {}
        this._hotBlockWine = null;
      }
    }

    _captureHotBlocks(wine, values) {
      const memory = wine.memory && wine.memory.buffer;
      const base = values.get_hot_block_hist_base;
      const count = values.get_hot_block_hist_count;
      if (!memory || !Number.isInteger(base) || !Number.isInteger(count) ||
          base < 0 || count < 1 || count > 32768 || base + count * 8 > memory.byteLength) return;
      const current = new Uint32Array(memory, base, count * 2);
      const previous = this._hotBlockPrev;
      const at = Date.now();
      if (previous && previous.length === current.length) {
        const top = [];
        let total = 0;
        for (let i = 0; i < count; i++) {
          const eip = current[i * 2] >>> 0;
          const hits = current[i * 2 + 1] >>> 0;
          if (!eip || !hits) continue;
          const delta = eip === previous[i * 2]
            ? (hits - previous[i * 2 + 1]) >>> 0 : hits;
          if (!delta) continue;
          total += delta;
          let rank = 0;
          while (rank < top.length && top[rank].hits >= delta) rank++;
          if (rank < 12) {
            top.splice(rank, 0, { eip, hits: delta });
            if (top.length > 12) top.pop();
          }
        }
        const collisions = values.get_hot_block_hist_collisions >>> 0;
        this._hotBlocks = {
          at, windowMs: at - this._hotBlockPrevAt, total,
          collisions: (collisions - this._hotBlockCollisions) >>> 0, top,
        };
      }
      this._hotBlockPrev = new Uint32Array(current);
      this._hotBlockPrevAt = at;
      this._hotBlockCollisions = values.get_hot_block_hist_collisions >>> 0;
    }

    // The gameplay hot-loop counters are per-WASM-instance globals. A Worker
    // guest's page-side instance cannot report them, but its existing
    // readExports RPC can. Sample only while perf streaming (never per step),
    // and retain the last answer so a slow phone cannot pile up requests.
    _sampleGuestCounters() {
      if (this._guestCounterBusy || !this.streamUrl) return;
      const apps = global.wineShell && global.wineShell.runningApps;
      const app = Array.isArray(apps) && apps.slice().reverse()
        .find(item => item && item.wine && item.wine.running !== false);
      const wine = app && app.wine;
      if (!wine) return;
      const hotBlocks = !!(global.location &&
        new URLSearchParams(global.location.search).has('hot-blocks'));
      if (hotBlocks && this._hotBlockWine !== wine) {
        this._guestCounterBusy = true;
        try {
          const start = wine.guestWorker && wine.guestWorker.callExport
            ? wine.guestWorker.callExport('set_handler_hist_enabled', 1)
            : wine.instance.exports.set_handler_hist_enabled(1);
          Promise.resolve(start).then(() => {
            this._hotBlockWine = wine;
            this._hotBlockPrev = null;
            this._hotBlocks = null;
          }).catch(() => {}).finally(() => { this._guestCounterBusy = false; });
        } catch (_) { this._guestCounterBusy = false; }
        return;
      }
      const names = ['get_loop_xlat_stosb_candidates',
        'get_loop_xlat_stosb_matches', 'get_loop_xlat_stosb_runs',
        'get_loop_lut_runs'];
      if (hotBlocks) names.push('get_hot_block_hist_base',
        'get_hot_block_hist_count', 'get_hot_block_hist_collisions');
      let read = null;
      try {
        read = wine.guestWorker && wine.guestWorker.readExports
          ? wine.guestWorker.readExports(names)
          : wine.instance && wine.instance.exports
            ? Object.fromEntries(names.map(name => [name,
              typeof wine.instance.exports[name] === 'function'
                ? wine.instance.exports[name]() >>> 0 : null]))
            : null;
      } catch (_) { return; }
      if (!read) return;
      this._guestCounterBusy = true;
      Promise.resolve(read).then(values => {
        this._guestCounters = { at: Date.now(), app: app.name, values };
        if (hotBlocks) this._captureHotBlocks(wine, values);
      }).catch(() => {}).finally(() => { this._guestCounterBusy = false; });
    }

    // GL-on-GPU-stream fallback state (src/09a8gt-gl-gps.wat): five
    // zero-argument global reads, polled at most every GL_GPS_POLL_MS from
    // the HUD's own rAF tick or stream timer -- never per draw or per step.
    // A Worker guest answers through its readExports RPC (one round trip,
    // never two in flight); a page-side instance is read directly.
    // this._glGps stays null until an instance exports them.
    _sampleGlGps(at) {
      if (this._glGpsBusy || at - (this._glGpsAt || 0) < GL_GPS_POLL_MS) return;
      this._glGpsAt = at;
      const apps = global.wineShell && global.wineShell.runningApps;
      const app = Array.isArray(apps) && apps.slice().reverse()
        .find(item => item && item.wine && item.wine.running !== false);
      const wine = app && app.wine;
      if (!wine) return;
      this._rasterTiles = rasterTilesState(wine);
      let read = null;
      try {
        read = wine.guestWorker && wine.guestWorker.readExports
          ? wine.guestWorker.readExports(GL_GPS_EXPORTS)
          : wine.instance && wine.instance.exports
            ? Object.fromEntries(GL_GPS_EXPORTS.map(name => [name,
              typeof wine.instance.exports[name] === 'function'
                ? wine.instance.exports[name]() >>> 0 : null]))
            : null;
      } catch (_) { return; }
      if (!read) return;
      this._glGpsBusy = true;
      Promise.resolve(read).then(values => {
        this._glGps = glGpsState(values, this._glGps, Date.now());
        this._gps = gpsState(values, this._gps);
      }).catch(() => {}).finally(() => { this._glGpsBusy = false; });
    }

    // One place that posts, one place that records what happened to it.
    // A stream that fails invisibly is worse than no stream: it looks like
    // the app is fine and it costs whoever is watching the log real time.
    // The failure that actually happened here — posting to a server without
    // the sink route — is a 404, i.e. a *successful* fetch, so catching
    // exceptions alone would still have shown nothing.
    _post(body, beacon) {
      const note = s => {
        if (this.streamStatus === s) return;
        this.streamStatus = s;
        if (typeof console !== 'undefined') console.warn('[perf] stream', s, this.streamUrl);
      };
      try {
        if (beacon && navigator.sendBeacon) {
          navigator.sendBeacon(this.streamUrl, new Blob([body], { type: 'application/json' }));
          return;
        }
        // No `keepalive`: Safari has historically rejected or dropped
        // keepalive fetches, and this one runs every second in a live page
        // where the unload case is already covered by sendBeacon above.
        fetch(this.streamUrl, {
          method: 'POST', headers: { 'Content-Type': 'application/json' }, body,
        }).then(r => {
          note(r.ok ? 'ok' : `HTTP ${r.status} — is this server the one with the sink?`);
        }).catch(e => note('failed: ' + (e && e.message || e)));
      } catch (e) {
        note('threw: ' + (e && e.message || e));
      }
    }

    _flushStream(beacon) {
      if (!this.streamUrl) return;
      const steps = this._streamSteps || [];
      const frames = this._streamFrames || [];
      this._streamSteps = [];
      this._streamFrames = [];
      const guest = this._streamGuest || 0;
      this._streamGuest = 0;
      // Skipping empty batches made silence ambiguous: a page with nothing
      // launched, a backgrounded tab (no rAF, setTimeout clamped to ~1/sec)
      // and a closed tab all produced exactly no output. Send a heartbeat
      // instead, so the log says which one it is.
      if (!steps.length && !frames.length && !guest) {
        const since = now() - (this._lastBeatAt || 0);
        if (since < 5000) return;
        this._lastBeatAt = now();
        this._post(JSON.stringify({
          session: this._session, seq: this._streamSeq++, at: Date.now(),
          idle: true, hidden: !!(typeof document !== 'undefined' && document.hidden),
          steps: [], frames: [], guestFrames: 0, snapshot: this.snapshot(),
          wasmIdentity: global.WINE_WASM_IDENTITY || null,
          hotBlocks: this._hotBlocks,
        }));
        return;
      }
      this._lastBeatAt = now();
      const r = v => Math.round(v * 10) / 10;
      const body = JSON.stringify({
        session: this._session,
        seq: this._streamSeq++,
        at: Date.now(),
        // Per step, compact and positional: total, guest, threads, paint,
        // other, throttled. Full fidelity at ~60/s is only a few KB/s, and
        // aggregates computed here could not be re-cut later.
        steps: steps.map(s => [r(s.total), r(s.main), r(s.workers), r(s.present), r(s.other), s.throttled ? 1 : 0]),
        frames: frames.map(r),
        guestFrames: guest,
        snapshot: this.snapshot(),
        guestCounters: this._guestCounters,
        wasmIdentity: global.WINE_WASM_IDENTITY || null,
        hotBlocks: this._hotBlocks,
        ua: navigator.userAgent,
        app: (typeof document !== 'undefined' && document.title) || '',
      });
      this._post(body, beacon);
    }

    // ---- readout for headless tools ------------------------------------

    // tools/profile-web-frames.js reads this instead of inferring phases
    // from the outside. Same numbers the HUD is drawing.
    // Rate of events in a recent window, in per-second. Uses the window the
    // samples actually span rather than a fixed divisor, so a rate stays
    // honest when the ring covers less than the window asked for.
    _rate(times, windowMs = 2000) {
      const t = now();
      let n = 0, oldest = t;
      for (let i = times.length - 1; i >= 0; i--) {
        const at = times[i];
        if (t - at > windowMs) break;
        n++; oldest = at;
      }
      const span = t - oldest;
      return (n > 1 && span > 0) ? ((n - 1) * 1000) / span : 0;
    }

    _counterRate(samples, key, windowMs = 2000) {
      const t = now();
      let newest = null, oldest = null;
      for (let i = samples.length - 1; i >= 0; i--) {
        const sample = samples[i];
        if (!newest) newest = sample;
        if (t - sample.at > windowMs) break;
        oldest = sample;
      }
      if (!newest || !oldest || newest === oldest) return 0;
      const span = newest.at - oldest.at;
      const delta = ((newest[key] >>> 0) - (oldest[key] >>> 0)) >>> 0;
      return span > 0 ? (delta * 1000) / span : 0;
    }

    snapshot() {
      // The ring also holds out-of-step present flushes (frameUpload). They
      // count toward phase time, not toward step count or step latency.
      const all = this.steps.slice();
      const steps = all.filter(s => !s.frame);
      const totals = steps.map(s => s.total).sort((a, b) => a - b);
      const frames = this.frames.slice().sort((a, b) => a - b);
      const sum = k => all.reduce((a, s) => a + s[k], 0);
      const sampledNow = now();
      const recentFlushes = this.presentFlushes.filter(f => sampledNow - f.at <= 2000);
      const flushSpan = recentFlushes.length ? Math.max(1, sampledNow - recentFlushes[0].at) : 0;
      const wall = Math.max(1, now() - this._startedAt);
      const sampledAt = now();
      const recentBlocks = this.guestBlocks.filter(s => sampledAt - s.at <= 2000);
      const blockSpan = recentBlocks.length ? sampledAt - recentBlocks[0].at : 0;
      // The earliest sample is the interval boundary, not work performed
      // inside that interval. Counter differences stay correct when the ring
      // evicts old samples and when zero-work slices extend the interval.
      const blocksPerSec = recentBlocks.length >= 2 && blockSpan > 0
        ? (recentBlocks[recentBlocks.length - 1].total - recentBlocks[0].total) * 1000 / blockSpan : 0;
      const logicalRate = this._counterRate(this.logicalFrameCounts, 'count');
      const logicalVerifierRate = this.logicalFrameMetric && this.logicalFrameMetric.verifier
        ? this._counterRate(this.logicalFrameCounts.filter(s => s.verifier != null), 'verifier')
        : 0;
      return {
        wallMs: Math.round(wall),
        steps: steps.length,
        stepMs: { p50: percentile(totals, 50), p90: percentile(totals, 90), p99: percentile(totals, 99), max: totals.length ? totals[totals.length - 1] : 0 },
        frameMs: { p50: percentile(frames, 50), p90: percentile(frames, 90), p99: percentile(frames, 99), max: frames.length ? frames[frames.length - 1] : 0 },
        fps: this.frames.length ? 1000 / (this.frames.reduce((a, b) => a + b, 0) / this.frames.length) : 0,
        // page FPS is compositor cadence; guestFps is retained as the external
        // field name for compatibility but measures guest presentations/s.
        // It need not equal an application's own logical animation-loop FPS.
        guestFps: this._rate(this.guestFrames),
        // Canvas uploads, paced by the display: <= fps. guestFps / uploadsPerSec
        // is how many guest presents each shown frame stands for.
        uploadsPerSec: this._rate(this.uploads),
        uploadsTotal: this._uploadTotal,
        // Main-thread ms per wall second spent in presentation flushes over
        // the last 2s -- absolute, so it compares across runs whose step mix
        // differs, which a share of phase time does not.
        presentMsPerSec: flushSpan
          ? recentFlushes.reduce((a, f) => a + f.ms, 0) * 1000
            / Math.max(1, Math.min(2000, sampledNow - this._startedAt)) : 0,
        logicalFps: this.logicalFrameMetric ? {
          label: this.logicalFrameMetric.label,
          fps: logicalRate,
          verifierFps: logicalVerifierRate,
          mismatch: !!(this.logicalFrameMetric.verifier &&
            Math.abs(logicalRate - logicalVerifierRate) > Math.max(1, logicalRate * 0.05)),
        } : null,
        blocksPerSec,
        blocksTotal: this._blockTotal,
        presentsTotal: this._frameTotal,
        stepsPerSec: blocksPerSec, // Deprecated alias; this has units of blocks/s.
        // movesPerSec is the hand, takenPerSec is what the guest actually
        // sampled, and ageMs is how stale each sample was when it got there.
        // A paddle that trails the pointer shows up here and nowhere else.
        input: (() => {
          const ages = this.inputTaken.map(t => t.ageMs).sort((a, b) => a - b);
          return {
            movesPerSec: this._rate(this.inputMoves),
            coalescedPerSec: this._rate(this.inputCoalesced),
            takenPerSec: this._rate(this.inputTaken.map(t => t.at)),
            ageMs: { p50: percentile(ages, 50), p90: percentile(ages, 90), p99: percentile(ages, 99), max: ages.length ? ages[ages.length - 1] : 0 },
          };
        })(),
        phaseMs: { main: sum('main'), workers: sum('workers'), present: sum('present'), other: sum('other') },
        throttledPct: steps.length ? (steps.filter(s => s.throttled).length / steps.length) * 100 : 0,
        longTasks: this.longTasks.length,
        blockedMs: Math.round(this.longTasks.reduce((a, t) => a + t.ms, 0)),
        // Always present in the detailed stats (null before an instance
        // with the GL GPS exports has been read); see glGpsState.
        glGps: this._glGps || null,
        // Shared GPU-stream readbacks/uploads per frame; see gpsState.
        gps: this._gps || null,
        // Tiled software raster counters (null unless the software executor
        // runs tiles); see rasterTilesLine.
        rasterTiles: this._rasterTiles || null,
      };
    }

    // ---- display -------------------------------------------------------

    _ensureDom() {
      if (this._dom) return;
      const root = document.createElement('div');
      root.id = 'perf-hud';
      root.style.cssText = [
        'position:absolute', 'top:6px', 'right:6px', 'z-index:40',
        'background:rgba(8,12,20,0.86)', 'border:1px solid #334155',
        'padding:4px', 'display:none', 'pointer-events:none',
        'font:10px/1.3 ui-monospace,Menlo,monospace', 'color:#e2e8f0',
      ].join(';');
      const canvas = document.createElement('canvas');
      canvas.width = 300;
      canvas.height = 168;
      // index.html styles every <canvas> as the full-bleed screen surface,
      // and its fullscreen rules do it with `height: 0 !important`. Inline
      // styles lose to !important, so opt out with a rule of our own.
      //
      // That opt-out used to enumerate the body states to beat -- page-
      // fullscreen, no-debug.exclusive-fullscreen, and so on -- which is a
      // list that goes stale every time index.html grows another state, and
      // silently: the HUD does not disappear, it collapses to a 0px-tall
      // canvas inside its own border. It had already gone stale.
      // `body:not(.no-debug).exclusive-fullscreen canvas:not(#touch-cursor)`
      // is (1,2,2) and beat the plain `#perf-hud canvas` at (1,0,1), so a
      // game that asks for the screen -- SimGolf -- lost the graph in exactly
      // the session that can turn it on, since the FPS toggle lives in the
      // ?debug toolbar and ?debug is what makes that `:not(.no-debug)` true.
      //
      // So stop enumerating. `#perf-hud#perf-hud canvas` repeats the id for
      // (2,0,1): two ids beats one, whatever classes the body is wearing and
      // wherever the HUD is attached. Nothing in the shell can outrank it
      // without naming #perf-hud, which would be deliberate.
      if (!document.getElementById('perf-hud-style')) {
        const style = document.createElement('style');
        style.id = 'perf-hud-style';
        const hudCanvasSelectors = '#perf-hud#perf-hud canvas';
        style.textContent = '#perf-hud#perf-hud {'
          + 'position:absolute !important; top:6px !important; right:6px !important;'
          + 'left:auto !important; bottom:auto !important; z-index:40 !important;'
          + 'width:auto !important; height:auto !important; min-width:0 !important;'
          + 'min-height:0 !important; max-width:none !important; max-height:none !important;'
          + 'display:block; flex:none !important;'
          + '}'
          + hudCanvasSelectors + ' {'
          + 'position:static !important; inset:auto !important;'
          + 'width:300px !important; height:168px !important;'
          + 'max-width:none !important; max-height:none !important;'
          + 'flex:none !important; display:block !important;'
          + 'image-rendering:auto !important; background:transparent !important;'
          + '}';
        document.head.appendChild(style);
      }
      root.appendChild(canvas);
      (document.getElementById('screen-wrap') || document.body).appendChild(root);
      this._dom = { root, canvas, ctx: canvas.getContext('2d') };
    }

    _draw() {
      const { canvas, ctx } = this._dom;
      const W = canvas.width, H = canvas.height;
      ctx.clearRect(0, 0, W, H);

      const snap = this.snapshot();
      const pad = 4;

      // --- header ------------------------------------------------------
      ctx.font = '10px ui-monospace,Menlo,monospace';
      const blockedPct = snap.wallMs ? (snap.blockedMs / snap.wallMs) * 100 : 0;
      // Never an ambiguous bare "fps". A proven app-specific logical counter
      // gets the lead; otherwise PRESENT remains the guest-side readout.
      if (snap.logicalFps) {
        ctx.fillStyle = snap.logicalFps.mismatch ? '#f87171' : '#4ade80';
        ctx.fillText(`${snap.logicalFps.label} ${snap.logicalFps.fps.toFixed(1)}/s`, pad, 10);
        ctx.fillStyle = snap.guestFps < 20 ? '#f87171' : '#94a3b8';
        ctx.fillText(`PRESENT ${snap.guestFps.toFixed(1)}/s`, pad + 90, 10);
        ctx.fillStyle = '#94a3b8';
        ctx.fillText(`page ${snap.fps.toFixed(0)}  upload ${snap.uploadsPerSec.toFixed(0)}/s`
          + `  ${(snap.blocksPerSec / 1e6).toFixed(1)}M blocks/s`, pad, 22);
      } else {
        ctx.fillStyle = snap.guestFps < 20 ? '#f87171' : '#4ade80';
        ctx.fillText(`PRESENT ${snap.guestFps.toFixed(1)}/s`, pad, 10);
        ctx.fillStyle = '#94a3b8';
        // `upload` is canvas uploads, paced to the display: it can never
        // exceed page fps, while PRESENT (the guest's own rate) can.
        ctx.fillText(`page ${snap.fps.toFixed(0)} upload ${snap.uploadsPerSec.toFixed(0)}`
          + `  ${(snap.blocksPerSec / 1e6).toFixed(1)}M blk/s`, pad + 102, 10);
      }
      ctx.fillStyle = blockedPct > 5 ? '#f87171' : '#94a3b8';
      ctx.fillText(`step p50 ${snap.stepMs.p50.toFixed(1)} p99 ${snap.stepMs.p99.toFixed(1)}ms  blocked ${blockedPct.toFixed(0)}%`, pad, 34);
      // Pointer line, only once there is pointer traffic to report -- an
      // idle row of zeros would just be noise on a keyboard-driven app.
      // Red when the guest samples the pointer at under half the rate the
      // hand is moving it, or when a move waits longer than a frame.
      if (snap.input.movesPerSec > 0) {
        const starved = snap.input.takenPerSec < snap.input.movesPerSec / 2;
        ctx.fillStyle = (starved || snap.input.ageMs.p99 > 16.7) ? '#f87171' : '#94a3b8';
        ctx.fillText(`mouse ${snap.input.movesPerSec.toFixed(0)}/s in`
          + ` ${snap.input.takenPerSec.toFixed(0)}/s taken`
          + `  age p50 ${snap.input.ageMs.p50.toFixed(1)} p99 ${snap.input.ageMs.p99.toFixed(1)}ms`, pad, 46);
      }
      // Which scheduler produced these numbers. Every timing here means
      // something different between the cooperative scheduler and real
      // threads, so a reading without the mode attached is not comparable.
      if (typeof window !== 'undefined' && window.WINE_THREADS) {
        const iso = typeof crossOriginIsolated !== 'undefined' && crossOriginIsolated;
        ctx.fillStyle = '#fbbf24';
        ctx.fillText(iso ? 'threads: isolated, cooperative sched' : 'threads: NOT isolated', pad, H - 26);
      }
      // If a stream was asked for, its state belongs on screen. Whoever
      // turned it on is usually not the person reading the server log.
      if (this.streamUrl) {
        const ok = this.streamStatus === 'ok';
        ctx.fillStyle = ok ? '#4ade80' : '#f87171';
        ctx.fillText(ok ? `● streaming ${this._session}` : `● stream ${this.streamStatus || 'starting'}`, pad, H - 14);
      }

      // --- stacked per-step bars ---------------------------------------
      // One column per step; height is where the main thread went. This is
      // the graph that answers "what is janking", because a tall column is
      // literally a step the browser could not interrupt.
      // The pointer line and optional logical-FPS line need reserved space:
      // a graph that moves up and down as app hints or mouse traffic appear is
      // unreadable.
      const g1y = 52, g1h = 50;
      const steps = this.steps;
      // Scale to the worst recent step, floored at 33ms so a healthy run
      // does not get auto-scaled into looking dramatic.
      let peak = 33;
      for (const s of steps) if (s.total > peak) peak = s.total;
      const barW = Math.max(1, W / HISTORY);

      ctx.fillStyle = '#0f172a';
      ctx.fillRect(0, g1y, W, g1h);

      for (const ms of [16.7, 33]) {
        const y = g1y + g1h - (ms / peak) * g1h;
        ctx.strokeStyle = ms === 33 ? '#7f1d1d' : '#1e3a8a';
        ctx.beginPath(); ctx.moveTo(0, y + 0.5); ctx.lineTo(W, y + 0.5); ctx.stroke();
      }

      for (let i = 0; i < steps.length; i++) {
        const s = steps[i];
        const x = i * barW;
        let y = g1y + g1h;
        for (const ph of PHASES) {
          const h = (s[ph.key] / peak) * g1h;
          if (h <= 0) continue;
          ctx.fillStyle = ph.color;
          ctx.fillRect(x, y - h, Math.max(1, barW - 0.2), h);
          y -= h;
        }
      }
      ctx.fillStyle = '#64748b';
      ctx.fillText(`${peak.toFixed(0)}ms`, W - 32, g1y + 9);

      // --- frame interval line -----------------------------------------
      const g2y = g1y + g1h + 14, g2h = 40;
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(0, g2y, W, g2h);
      let fpeak = 33;
      for (const f of this.frames) if (f > fpeak) fpeak = f;
      ctx.strokeStyle = '#1e3a8a';
      const y167 = g2y + g2h - (16.7 / fpeak) * g2h;
      ctx.beginPath(); ctx.moveTo(0, y167 + 0.5); ctx.lineTo(W, y167 + 0.5); ctx.stroke();
      ctx.strokeStyle = '#fbbf24';
      ctx.beginPath();
      for (let i = 0; i < this.frames.length; i++) {
        const x = i * barW;
        const y = g2y + g2h - Math.min(g2h, (this.frames[i] / fpeak) * g2h);
        if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      }
      ctx.stroke();
      ctx.fillStyle = '#64748b';
      ctx.fillText('frame interval', pad, g2y - 3);
      ctx.fillText(`${fpeak.toFixed(0)}ms`, W - 32, g2y + 9);

      // --- legend with per-phase share ---------------------------------
      const totalPhase = Math.max(1, snap.phaseMs.main + snap.phaseMs.workers + snap.phaseMs.present + snap.phaseMs.other);
      let lx = pad;
      const ly = H - 3;
      for (const ph of PHASES) {
        const pct = (snap.phaseMs[ph.key] / totalPhase) * 100;
        ctx.fillStyle = ph.color;
        ctx.fillRect(lx, ly - 7, 6, 6);
        ctx.fillStyle = '#cbd5e1';
        const text = `${ph.label} ${pct.toFixed(0)}%`;
        ctx.fillText(text, lx + 9, ly);
        lx += 9 + ctx.measureText(text).width + 8;
      }

      // GL on the GPU stream: shown only once something fell back to the
      // software rasterizer -- red while it is still happening (the count
      // moved in the last poll), amber once the frames are GPU again. Drawn
      // last, over the top of the step graph, so the graph cannot cover it.
      const shared = snap.gps;
      if (shared && shared.uploadsPerFrame != null) {
        const text = gpsLine(shared);
        ctx.fillStyle = 'rgba(8,12,20,0.85)';
        ctx.fillRect(pad - 2, 67, ctx.measureText(text).width + 4, 12);
        ctx.fillStyle = '#93c5fd';
        ctx.fillText(text, pad, 76);
      }
      const raster = rasterTilesLine(snap.rasterTiles);
      if (raster) {
        ctx.fillStyle = 'rgba(8,12,20,0.85)';
        ctx.fillRect(pad - 2, 79, ctx.measureText(raster).width + 4, 12);
        ctx.fillStyle = '#86efac';
        ctx.fillText(raster, pad, 88);
      }
      const gps = snap.glGps;
      if (gps && gps.declines > 0) {
        const text = glGpsLine(gps);
        ctx.fillStyle = 'rgba(8,12,20,0.85)';
        ctx.fillRect(pad - 2, 55, ctx.measureText(text).width + 4, 12);
        ctx.fillStyle = gps.fallingBack ? '#f87171' : '#fbbf24';
        ctx.fillText(text, pad, 64);
      }
    }
  }

  global.WinePerf = new PerfHud();
  if (typeof window !== 'undefined' && global.location) {
    const hud = global.WinePerf;
    const query = new URLSearchParams(global.location.search);
    const imports = query.has('perf-imports'), uops = query.has('perf-uops');
    if (imports || uops) hud.probeOptions = Object.freeze({ imports, uops });
    if (imports || uops || query.has('perf-stats')) hud.start({ draw: false });
    // A frozen value snapshot, with no mutable HUD buffers or guest references.
    Object.defineProperty(global, '__winePerf', { value: Object.freeze({
      snapshot() {
        return Object.freeze({
          enabled: hud.enabled, bootMs: Object.freeze({ ...hud.boot }),
          presents: hud._frameTotal, uploads: hud._uploadTotal, blocks: hud._blockTotal,
          hostImports: imports ? hud.importTotal : null,
          importsByName: imports ? Object.freeze({ ...hud.importCounts }) : null,
          uops: uops ? hud.uopTotal : null,
        });
      },
    }) });
  }
  if (typeof module !== 'undefined' && module.exports) module.exports = { PerfHud, glGpsState, glGpsLine, gpsState, gpsLine, rasterTilesLine, rasterTilesState };
})(typeof window !== 'undefined' ? window : globalThis);
