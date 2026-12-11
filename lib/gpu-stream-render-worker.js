// One GPU stream v2 endpoint inside the process-owned render Worker
// (docs/gpu-stream-v2.md). API-neutral: it drains whichever WAT-written
// GpsRing it is kicked with into a WebGL executor (software when WebGL is
// unavailable) and presents PRESENT records as ImageBitmaps. Glide is the
// first API on it; D3D9, D3DIM and GL rings take the same endpoint.
//
// Two ways records reach it:
//   - a {t:'gps-kick', ring, mode} request (open, CLOSE, and any producer
//     that cannot use the doorbell); the reply comes after the drain;
//   - the doorbell (lib/gpu-stream-doorbell.js): after the first kick the
//     endpoint marks the ring's `consumer` word and waits on write_pos with
//     Atomics.waitAsync. A producer's ASYNC kick is then one Atomics.notify
//     and its SYNC kick an Atomics.wait on done_seq, with no message at all.
// Doorbell drains are scheduled through options.schedule, the Worker's one
// message chain, so they never interleave with another endpoint's work.
// It creates no Worker and never runs a compositor or guest callback.
(function(root, factory) {
  const node = typeof module !== 'undefined' && module.exports;
  const api = factory(node ? require('./gpu-backend') : root.GpuBackend,
    node ? require('./gpu-stream') : root.GpuStream,
    node ? require('./gpu-stream-doorbell') : root.GpuStreamDoorbell,
    node ? require('./gpu-stream-webgl') : root.GpuStreamWebGL,
    node ? require('./gpu-stream-software') : root.GpuStreamSoftware,
    node ? require('./gpu-stream-switch') : root.GpuStreamSwitch);
  if (node) module.exports = api;
  else root.GpuStreamRenderWorker = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function(Gpu, GpuStream, Doorbell, WebGLExec, SoftwareExec, Switch) {
  'use strict';
  // Snapshot journal (lib/snapshot/gps-journal.js + codec.js), loaded only
  // by an endpoint opened with options.journal (a snapshot session).
  function snapshotModules() {
    if (typeof module !== 'undefined' && module.exports && typeof require === 'function')
      return { journal: require('./snapshot/gps-journal'), codec: require('./snapshot/codec') };
    const g = typeof globalThis !== 'undefined' ? globalThis : {};
    if (g.GpsJournal && g.SnapshotCodec) return { journal: g.GpsJournal, codec: g.SnapshotCodec };
    throw new Error('GPU stream render endpoint: the snapshot journal is not loaded in this Worker');
  }
  function create(options) {
    // current: the executor this endpoint drains into and what it owns
    // ({ executor, gpu, glRenderer, role }); executor: what drain() drives
    // (current's, or the snapshot journal around it).
    let current = null, executor = null, ring = null, ringAddr = 0, closed = false, glRenderer = null;
    // The renderer the next open uses; a {t:'gps-switch'} moves it, and a
    // running executor follows at a PRESENT boundary (gpu-stream-switch.js).
    const requested = { backend: options.backend,
      softwareQuality: options.options ? options.options.softwareQuality : undefined };
    let switcher = null;
    let armedRing = 0, armedGeneration = null, i32 = null;
    const api = (options.options && options.options.api) || 'gpu-stream';
    const journalOn = !!(options.options && options.options.journal);
    // drainMs: this Worker's wall time executing ring records (WebGL calls
    // included), the render side of a frame's time split.
    const stats = { kicks: 0, records: 0, doorbellDrains: 0, drainMs: 0 };
    // A snapshot replay re-executes saved records: its PRESENTs are not new
    // frames (the restored frame layer already shows the last one).
    let silent = false;
    const sendFrame = frame => {
      if (silent) { if (frame.bitmap && frame.bitmap.close) frame.bitmap.close(); return; }
      options.sendFrame(frame, frame.bitmap ? [frame.bitmap] : [frame.pixels.buffer]);
    };
    const buffer = () => options.memory.buffer;
    const words = () => (i32 && i32.buffer === buffer()) ? i32 : (i32 = new Int32Array(buffer()));
    // The executor's own counters (draws, triangles, presents, readbacks)
    // plus this endpoint's kick/record counts, as the page route reports.
    const snapshot = () => ({ ...(executor && executor.stats ? executor.stats() : {}), ...stats,
      doorbell: armedRing !== 0 });
    // One executor entry. With fallback, a WebGL that cannot be created
    // becomes software (the guest's open must not fail); a live switch asks
    // without it and is refused instead.
    function open(name, softwareQuality, fallback = true) {
      const software = () => ({ role: 'software', gpu: null, glRenderer: null,
        executor: new SoftwareExec.Executor({ getExports: () => options.instance.exports,
          softwareQuality,
          getMemory: buffer, presentPixels: frame => sendFrame({ kind: 'gps', api, pixels: frame.pixels,
            hwnd: frame.hwnd, width: frame.width, height: frame.height, dstX: frame.dstX, dstY: frame.dstY,
            stamp: frame.stamp, rt: frame.rt, presentSeq: frame.presentSeq, stats: snapshot() }) }) });
      if (name === 'software') return software();
      // ?d3d9-gps=null / ?gl-gps=null in Threads mode: validate and count
      // records, draw nothing (the same executor the page-local route uses).
      if (name === 'null') return { role: 'null', gpu: null, glRenderer: null, executor: new GpuStream.NullExecutor() };
      if (name !== 'webgl') throw new Error('Unknown GPU stream renderer: ' + name);
      let gpu = null;
      try {
        if (typeof OffscreenCanvas === 'undefined') throw new Error('OffscreenCanvas is unavailable in render Worker');
        const canvas = new OffscreenCanvas(1, 1);
        gpu = new Gpu.WebGLBackend(canvas);
        const gl = gpu.gl, debug = gl.getExtension('WEBGL_debug_renderer_info');
        const renderer = gl.getParameter(debug ? debug.UNMASKED_RENDERER_WEBGL : gl.RENDERER);
        return { role: 'webgl', gpu, glRenderer: renderer, executor: new WebGLExec.Executor({ canvas, backend: gpu, onPresent(frame) {
          // GPU-to-GPU presentation: no getImageData/readPixels round trip.
          const bitmap = frame.surface.transferToImageBitmap();
          try { sendFrame({ kind: 'gps', api, bitmap, hwnd: frame.hwnd, width: frame.width,
            height: frame.height, dstX: frame.dstX, dstY: frame.dstY, stamp: frame.stamp,
            rt: frame.rt, presentSeq: frame.presentSeq,
            stats: snapshot() }); }
          catch (error) { bitmap.close(); throw error; }
        } }) };
      } catch (error) {
        if (gpu) gpu.destroy();
        if (!fallback) throw error;
        // No WebGL here: execute in software rather than failing the
        // guest's open (same fallback as lib/gpu-stream-host.js).
        console.warn('[gpu-stream] ' + error.message + ' — using the software executor');
        return software();
      }
    }
    function dispose(entry) {
      if (!entry) return;
      try { if (entry.executor && entry.executor.close) entry.executor.close(); }
      finally { if (entry.gpu) entry.gpu.destroy(); }
    }
    function ownsRing(addr) {
      // A replacement endpoint can attach before our queued wake or teardown.
      // The shared token, including its BUSY bit, belongs to that new owner.
      const token = ((options.endpointId | 0) & (Doorbell.BUSY - 1)) || 1;
      return (Atomics.load(words(), ((addr >>> 0) >> 2) + Doorbell.W.consumer)
        & (Doorbell.BUSY - 1)) === token;
    }
    function disarm() {
      if (!armedRing) return;
      const addr = armedRing;
      armedRing = 0;
      armedGeneration = null;
      try {
        if (!ownsRing(addr)) return;
        Doorbell.detach(words(), addr);
        Doorbell.ring(words(), addr); // release our own pending waitAsync
      } catch (_) { /* memory gone with the process */ }
    }
    function destroy() {
      disarm();
      if (switcher) switcher.cancel(ring);
      const old = current;
      current = null; executor = null; switcher = null; ring = null; ringAddr = 0;
      dispose(old);
    }
    function openExecutor() {
      current = open(requested.backend, requested.softwareQuality);
      glRenderer = current.glRenderer;
      if (!journalOn) {
        // A Worker that did not load gpu-stream-switch.js cannot switch live.
        switcher = Switch ? new Switch.Switcher({ onSwitch: switched }) : null;
        return current.executor;
      }
      const J = snapshotModules().journal;
      return J.journaled(current.executor, new J.GpsJournal());
    }
    // The switcher's verdict, at the PRESENT boundary it chose (or a
    // refusal of the rebuild): adopt the new executor, tell the page.
    function switched(result) {
      if (result.ok) {
        const old = current;
        current = result.entry; executor = current.executor; glRenderer = current.glRenderer;
        try { dispose(old); } catch (error) { console.warn('[gpu-stream] disposing the previous executor: ' + error.message); }
      }
      if (options.send) options.send({ t: 'gps-switched', api, ok: !!result.ok, cancelled: !!result.cancelled,
        backend: current ? current.role : null, reason: result.reason || null, lost: result.lost || [],
        records: result.records || 0, ms: result.ms || 0, glRenderer });
    }
    // {t:'gps-switch', backend?, softwareQuality?}: the page's GPU selects.
    // Returns at once; a running executor switches at its next PRESENT and
    // the endpoint then sends {t:'gps-switched'}.
    function switchTo(message) {
      const name = message.backend || requested.backend;
      const quality = 'softwareQuality' in message ? message.softwareQuality : requested.softwareQuality;
      if (name !== 'webgl' && name !== 'software') return { status: 'refused', reason: `no live switch to ${name}` };
      if (journalOn) return { status: 'refused', reason: 'a snapshot session journals this executor' };
      requested.backend = name; requested.softwareQuality = quality;
      if (!current) return { status: 'applied', reason: 'no executor yet: the next open uses it' };
      if (!switcher) return { status: 'refused', reason: 'gpu-stream-switch.js is not loaded in the render Worker' };
      if (name === current.role) {
        switcher.cancel(ring);
        if (name !== 'software') return { status: 'same', backend: current.role };
        switcher.requestQuality(quality);
        return { status: 'pending', quality: true, backend: current.role };
      }
      const r = switcher.request(ring, current.executor, () => {
        const entry = open(name, quality, false);
        return Object.assign(entry, { dispose: () => dispose(entry) });
      });
      return Object.assign({ backend: current.role }, r);
    }
    const JOURNAL_CODEC = () => {
      const J = snapshotModules().journal;
      return { classes: { GpsJournal: J.GpsJournal, Tracker: J.Tracker } };
    };
    // {t:'gps-journal'}: every record published so far (a doorbell drain may
    // not have run yet: drain the ring first), as the codec encodes it.
    function journalReply() {
      if (!journalOn) throw new Error('GPU stream render endpoint has no snapshot journal');
      if (!executor) executor = openExecutor();
      if (ringAddr) drainOnce(ringAddr);
      // Tiled raster (experiment): no parked draws or helpers across a save.
      const native = (executor.inner || executor).native;
      if (native && typeof native.quiesceTiles === 'function') native.quiesceTiles();
      return { journal: snapshotModules().codec.encode(executor.journal, JOURNAL_CODEC()), stats: snapshot() };
    }
    // {t:'gps-replay', journal, ring}: a fresh endpoint becomes the saved one.
    // The ring's consumer word came back with the restored memory naming the
    // old endpoint: re-arm it as this one.
    function replay(message) {
      if (!journalOn) throw new Error('GPU stream render endpoint has no snapshot journal');
      if (executor) throw new Error('GPU stream render endpoint: replay into a used executor');
      const { codec } = snapshotModules();
      executor = openExecutor();
      const saved = codec.decode(message.journal.json, message.journal.blobs, JOURNAL_CODEC());
      silent = true;
      try { saved.replayInto(executor.inner); } finally { silent = false; }
      executor.journal = saved;
      const addr = message.ring >>> 0;
      if (addr) { ring = new GpuStream.Ring(buffer, addr); ringAddr = addr; arm(addr); }
      return { result: 1, replayed: true, glRenderer, stats: snapshot() };
    }
    function drainOnce(addr) {
      if (!executor) executor = openExecutor();
      if (!ring || ringAddr !== addr) { ring = new GpuStream.Ring(buffer, addr); ringAddr = addr; }
      const t0 = performance.now();
      try {
        stats.records += GpuStream.drain([ring], executor,
          switcher ? { observe: (rec, ex) => switcher.observe(rec, ex) } : undefined).records;
      } catch (error) {
        // drain stored error_seq/error_code in the ring; the producer stops.
        destroy();
        throw error;
      } finally { stats.drainMs += performance.now() - t0; }
    }
    // Doorbell: wait for write_pos to move, drain, wait again.
    function listen(addr, generation) {
      if (closed || armedRing !== addr || armedGeneration !== generation || !ownsRing(addr)) return;
      const seen = Doorbell.writePos(words(), addr);
      const wake = () => options.schedule(() => {
        if (closed || armedRing !== addr || armedGeneration !== generation || !executor || !ownsRing(addr)) return;
        stats.doorbellDrains++;
        // A SYNC waiter allows a busy consumer far longer than an idle one
        // (gpu-stream-doorbell.js BUSY_STALL_MS): one record may compile.
        Doorbell.busy(words(), addr, true);
        try { drainOnce(addr); }
        catch (error) {
          if (options.send) options.send({ t: 'gps-error', ring: addr, error: String(error && error.stack || error) });
          return;
        } finally { Doorbell.busy(words(), addr, false); }
        listen(addr, generation);
      });
      if (seen !== Atomics.load(words(), ((addr >>> 0) >> 2) + Doorbell.W.read_pos)) { wake(); return; }
      Doorbell.whenPublished(words(), addr, seen).then(wake);
    }
    function arm(addr) {
      if (armedRing === addr || !options.schedule || !Doorbell.supported()) return;
      disarm();
      armedRing = addr;
      // The same address can be reopened before a retired waitAsync callback
      // runs. Address equality alone must not adopt that old subscription.
      armedGeneration = {};
      Doorbell.attach(words(), addr, options.endpointId);
      listen(addr, armedGeneration);
    }
    function execute(message) {
      if (closed) throw new Error('GPU stream render endpoint is closed');
      if (message && message.t === 'gps-journal') return journalReply();
      if (message && message.t === 'gps-replay') return replay(message);
      if (message && message.t === 'gps-switch') return switchTo(message);
      if (!message || message.t !== 'gps-kick') throw new Error('Unknown GPU stream render message');
      const addr = message.ring >>> 0, mode = message.mode | 0;
      stats.kicks++;
      drainOnce(addr);
      if (mode === GpuStream.CONST.KICK_CLOSE) destroy();
      else arm(addr);
      return { result: 1, glRenderer, stats: snapshot() };
    }
    // Passive owner inspection. Return the actual live objects, never the
    // requested backend: WebGL creation may have fallen back to software.
    // No drain, fence, export call or GL synchronization is performed here.
    function identity() {
      const core = current ? current.executor : null, backend = current ? current.gpu : null;
      return { api, closed, executor: core, backend, context: backend?.gl || null,
        executorRole: core instanceof WebGLExec.Executor ? 'webgl' :
          core instanceof SoftwareExec.Executor ? 'software' : null,
        contextLost: backend?.gl ? backend.gl.isContextLost() : null,
        glRenderer, ring: ringAddr, armed: armedRing !== 0,
        error: ring ? ring.word('error_code') : null, stats: snapshot() };
    }
    return { execute, identity, destroy() { closed = true; destroy(); } };
  }
  return { create };
});
