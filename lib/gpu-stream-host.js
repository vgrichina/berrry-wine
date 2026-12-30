// Process-owned GPU stream v2 consumer and window presentation
// (docs/gpu-stream-v2.md). API-neutral: a WAT frontend writes byte records
// into a GpsRing in shared wasm memory and calls gpu_stream_kick(ring, mode);
// this bridge only gets those records to an executor and hands PRESENTed
// frames to the compositor. No API state lives in JS. Glide is the first
// user (api 'glide', created in lib/host-imports.js); D3D9, D3DIM and GL rings take the same bridge.
//
// Routes:
//   - render Worker (the default wherever the page can wait for it: a guest
//     Worker owns the emulator). The Worker drains the same shared ring.
//     The first kick opens the endpoint with a request; from then on the
//     Worker listens on the ring's doorbell (lib/gpu-stream-doorbell.js), so
//     an ASYNC kick is one Atomics.notify, not a message. A guest Worker
//     rings and waits on that doorbell itself (lib/guest-rpc.js) and never
//     reaches this bridge; kicks that do (SYNC/CLOSE from the page broker,
//     or any kick before the doorbell is armed) are requests, and their
//     promise parks the guest in the import broker.
//   - local: the executor runs on this thread and the drain is synchronous.
//     Cooperative mode (the emulator itself on the page) takes it: the page
//     cannot block in a SYNC kick, so a Worker could not answer one in time.
//
// Presentation is the same for every API and route: presentFrame() puts the
// frame in the window's kind:'gpu' frame layer (`_dxFrameLayer`, the slot
// DirectDraw, OpenGL and the D3DIM GPU present use), so the single
// back-canvas rule (docs/js-libraries.md) holds. A Worker frame arrives as a
// transferred ImageBitmap and is drawn GPU to GPU; nothing is read back.
// Pixels return to the CPU only through a READBACK record.
(function(root, factory) {
  const node = typeof module !== 'undefined' && module.exports;
  // Executors load on first use: a process that never opens a GPU stream
  // device (or only dumps through the null executor) does not need them.
  const api = factory(
    node ? require('./gpu-stream') : root.GpuStream,
    node ? require('./gpu-stream-doorbell') : root.GpuStreamDoorbell,
    node ? require('./gpu-backend') : root.GpuBackend,
    name => node ? require({ webgl: './gpu-stream-webgl', software: './gpu-stream-software', switch: './gpu-stream-switch' }[name])
      : root[{ webgl: 'GpuStreamWebGL', software: 'GpuStreamSoftware', switch: 'GpuStreamSwitch' }[name]]);
  if (node) module.exports = api;
  if (root) root.GpuStreamHost = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function(GpuStream, Doorbell, GpuBackend, executorModule) {
  'use strict';
  const KICK_ASYNC = GpuStream.CONST.KICK_ASYNC, KICK_CLOSE = GpuStream.CONST.KICK_CLOSE;
  const MAX_FRAME = 4096;
  // A real browser canvas (DOM or Offscreen), which drawImage takes as a
  // source. Headless surfaces (lib/raster-canvas.js) are not, and keep the
  // `pixels` readback.
  const isBrowserCanvas = s => !!s &&
    ((typeof HTMLCanvasElement !== 'undefined' && s instanceof HTMLCanvasElement) ||
     (typeof OffscreenCanvas !== 'undefined' && s instanceof OffscreenCanvas));

  // ── presentation ──────────────────────────────────────────────────────
  // One window frame layer per device. `frame` carries either `surface` (a
  // local executor's canvas, valid until its next present, shown as is),
  // `bitmap` (a transferred ImageBitmap, drawn into the layer's own canvas
  // and closed) or `pixels` (the software executor's RGBA rows).
  class Presenter {
    constructor(options) {
      this.options = options;
      this.layer = null;
      this.win = null;
      this.canvas = null;     // the layer's own canvas, for bitmap/pixel frames
      this.presents = 0;
      this.stale = 0;         // frames dropped for an older PRESENT stamp
      this.stamp = null;      // newest stamp shown
      this.transferredSeq = null;
    }
    _renderer() {
      const r = this.options.renderer;
      return typeof r === 'function' ? r() : r;
    }
    _hwnd(frame) {
      let hwnd = frame.hwnd >>> 0;
      // A null window handle (Glide permits one) means the process's present
      // window. The guest may have created it on a Worker, so use the shared
      // window-table fallback rather than the page's thread-local main HWND.
      if (!hwnd && this.options.getExports) {
        const exports = this.options.getExports();
        if (exports && exports.get_dx_present_hwnd) hwnd = exports.get_dx_present_hwnd() >>> 0;
      }
      return hwnd;
    }
    _ownCanvas(width, height) {
      const canvas = this.canvas || (this.canvas = this.options.createCanvas
        ? this.options.createCanvas(width, height) : document.createElement('canvas'));
      if (canvas.width !== width) canvas.width = width;
      if (canvas.height !== height) canvas.height = height;
      return canvas;
    }
    // Client size of the target window, for a frame placed inside it; a
    // window the renderer does not know gets one just large enough.
    _clientSize(hwnd, frame) {
      const renderer = this._renderer();
      const win = renderer && renderer.windows && renderer.windows[hwnd];
      if (win) {
        if (typeof renderer._computeClientRect === 'function') renderer._computeClientRect(win);
        const cr = win.clientRect;
        const w = cr ? cr.w | 0 : win.w | 0, h = cr ? cr.h | 0 : win.h | 0;
        if (w > 0 && h > 0) return { w: Math.min(w, MAX_FRAME), h: Math.min(h, MAX_FRAME) };
      }
      return { w: Math.min(Math.max(1, (frame.dstX | 0) + (frame.width >>> 0)), MAX_FRAME),
        h: Math.min(Math.max(1, (frame.dstY | 0) + (frame.height >>> 0)), MAX_FRAME) };
    }
    // A frame with a window-relative destination (a windowed or child-window
    // Blt present): drawn at dstX,dstY into a client-sized layer. A first
    // frame, or one covering the client, replaces the layer outright; a
    // partial one lands over the previous frame, as on the primary.
    _place(hwnd, frame) {
      const width = frame.width >>> 0, height = frame.height >>> 0;
      if (!width || !height || width > MAX_FRAME || height > MAX_FRAME)
        throw new RangeError('Invalid GPU stream frame dimensions');
      const x = frame.dstX | 0, y = frame.dstY | 0;
      const client = this._clientSize(hwnd, frame);
      const resized = !this.canvas || this.canvas.width !== client.w || this.canvas.height !== client.h;
      const canvas = this._ownCanvas(client.w, client.h);
      const context = canvas.getContext('2d');
      const covers = x <= 0 && y <= 0 && x + width >= client.w && y + height >= client.h;
      const fresh = resized || !this.layer || this.layer.canvas !== canvas;
      // In-page WebGL route: the frame's surface is a canvas the browser can
      // draw from directly, GPU to GPU. Reading `frame.pixels` first ran its
      // lazy readPixels plus a putImageData of the whole frame on every
      // present -- 9% of the page thread in Spelunky Classic's cooperative
      // title room. `pixels` stays the fallback (headless canvases, software).
      const drawable = !frame.bitmap && isBrowserCanvas(frame.surface) ? frame.surface : null;
      if (drawable) {
        context.save();
        context.imageSmoothingEnabled = false;
        if (fresh || covers) context.clearRect(0, 0, client.w, client.h);
        else context.clearRect(x, y, width, height);
        context.drawImage(drawable, frame.srcX | 0, frame.srcY | 0, width, height, x, y, width, height);
        context.restore();
      } else if (frame.pixels) {
        if (frame.pixels.byteLength !== width * height * 4) throw new RangeError('Invalid GPU stream pixel frame');
        if (fresh || covers) context.clearRect(0, 0, client.w, client.h);
        const image = context.createImageData(width, height);
        image.data.set(frame.pixels); context.putImageData(image, x, y);
      } else {
        const source = frame.bitmap || frame.surface;
        if (!source) throw new RangeError('GPU stream frame has no pixels');
        context.save();
        context.imageSmoothingEnabled = false;
        // The frame replaces its rect, alpha included: clear, then draw.
        if (fresh || covers) context.clearRect(0, 0, client.w, client.h);
        else context.clearRect(x, y, width, height);
        context.drawImage(source, 0, 0, width, height, x, y, width, height);
        context.restore();
      }
      return canvas;
    }
    present(frame) {
      try {
        if (this.options.acceptFrame && !this.options.acceptFrame(frame)) { this.stale++; return; }
        // The stamp is the CPU-present sequence: a frame older than the one
        // already shown (out-of-order delivery) is dropped.
        if (frame.stamp !== undefined) {
          const stamp = frame.stamp >>> 0;
          if (this.stamp !== null && GpuStream.seqBefore(stamp, this.stamp)) { this.stale++; return; }
          this.stamp = stamp;
        }
        if (frame.reusedFrom !== undefined) {
          if (this.transferredSeq !== frame.reusedFrom || !this.canvas ||
              this.canvas.width !== frame.width || this.canvas.height !== frame.height)
            throw new Error('GPU stream cannot reuse a missing transferred picture');
          this._show(this._hwnd(frame), this.canvas, frame);
          return;
        }
        this.transferredSeq = null;
        // A WebGL frame's surface is the executor's whole drawable, which only a
        // whole-RT present resizes. Showing it for a smaller frame spilled the
        // unused part past the window: An Untitled Story presents 320x320 of
        // its 640x480 back buffer. Place such a frame like an offset one.
        const s = frame.surface;
        const partial = !!s && frame.width > 0 && frame.height > 0 && ((frame.srcX | 0) !== 0 || (frame.srcY | 0) !== 0 ||
          s.width > (frame.width >>> 0) || s.height > (frame.height >>> 0));
        if (partial || (frame.dstX | 0) !== 0 || (frame.dstY | 0) !== 0) {
          const hwnd = this._hwnd(frame);
          this._show(hwnd, this._place(hwnd, frame), frame);
          return;
        }
        let surface = frame.surface || null;
        if (!surface) {
          const width = frame.width >>> 0, height = frame.height >>> 0;
          if (!width || !height || width > MAX_FRAME || height > MAX_FRAME)
            throw new RangeError('Invalid GPU stream frame dimensions');
          surface = this._ownCanvas(width, height);
          const context = surface.getContext('2d');
          if (frame.bitmap) {
            // A frame replaces the layer, alpha included: never blend it
            // over the previous one.
            context.globalCompositeOperation = 'copy';
            context.drawImage(frame.bitmap, 0, 0);
            context.globalCompositeOperation = 'source-over';
          } else {
            if (!frame.pixels || frame.pixels.byteLength !== width * height * 4)
              throw new RangeError('Invalid GPU stream pixel frame');
            const image = context.createImageData(width, height);
            image.data.set(frame.pixels); context.putImageData(image, 0, 0);
          }
        }
        if (surface === this.canvas) this.transferredSeq = frame.presentSeq ?? null;
        this._show(this._hwnd(frame), surface, frame);
      } finally { if (frame.bitmap && frame.bitmap.close) frame.bitmap.close(); }
    }
    _show(hwnd, surface, frame) {
      const renderer = this._renderer();
      const win = renderer && renderer.windows && renderer.windows[hwnd];
      if (!this.layer) this.layer = { kind: 'gpu', api: this.options.api || 'gpu-stream', canvas: null, writeSeq: 0 };
      if (this.win && this.win !== win) this.detach();
      this.win = win || null;
      this.layer.canvas = surface;
      this.layer.mergedIntoWindow = false;
      this.layer.writeSeq = renderer && renderer.nextSurfaceWriteSeq
        ? renderer.nextSurfaceWriteSeq() : this.layer.writeSeq + 1;
      if (win) {
        // GPU-only windows still need their ordinary backing surface: the
        // compositor and input viewport derive window geometry from it.
        if (!win._backCanvas && renderer.getWindowCanvas) renderer.getWindowCanvas(hwnd);
        if (win.isChild) win._canonicalOwnSurface = true;
        win._gpuFrameLayer = this.layer;
        win._dxFrameLayer = this.layer;
        if (renderer.scheduleRepaint) renderer.scheduleRepaint();
      }
      this.presents++;
      if (this.options.onPresent) this.options.onPresent(this.layer, frame);
    }
    detach() {
      if (!this.win) return;
      if (this.win._gpuFrameLayer === this.layer) this.win._gpuFrameLayer = null;
      if (this.win._dxFrameLayer === this.layer) this.win._dxFrameLayer = null;
      const renderer = this._renderer();
      if (renderer && renderer.scheduleRepaint) renderer.scheduleRepaint();
      this.win = null;
    }
    reset() { this.detach(); this.layer = null; this.canvas = null; this.stamp = null; this.transferredSeq = null; }
  }

  // ── consumer bridge ───────────────────────────────────────────────────
  class Bridge {
    // options.api names the render-Worker endpoint ('glide', later 'd3d9'...).
    constructor(options = {}) {
      this.options = options;
      this.api = options.api || 'gpu-stream';
      this.executor = null;     // local route: the executor (maybe a dump tee)
      this.ring = null;         // local route: GpuStream.Ring for ringAddr
      this.ringAddr = 0;
      this.dump = null;
      this.stats = { kicks: 0, records: 0, presents: 0, doorbells: 0 };
      this.endpoint = null;
      this.endpointReady = null;
      this.workerEpoch = 0;
      this.workerClosing = null;
      this.workerAsyncError = null;
      this.workerTail = Promise.resolve();
      this.workerRing = 0;      // render-Worker route: the ring its kicks name
      this.endpointJournaled = false;
      this.device = null;       // {worker:true, glRenderer, stats} or {stats}
      this.nodeOwner = null;
      this.switcher = null;     // local route: live renderer switch (gpu-stream-switch.js)
      this.localRole = null;    // local route: 'webgl' | 'software' | null (anything else)
      this.lastSwitch = null;   // the last {t:'gps-switched'} verdict, either route
      this.presenter = new Presenter({ api: this.api, renderer: options.renderer,
        getExports: options.getExports, createCanvas: options.createCanvas,
        acceptFrame: options.acceptFrame,
        onPresent: (layer, frame) => { this.stats.presents++; if (options.onPresent) options.onPresent(layer, frame); } });
    }
    get layer() { return this.presenter.layer; }
    get win() { return this.presenter.win; }
    _buffer() {
      const memory = this.options.getMemory();
      return memory.buffer || memory;
    }
    _canvas() {
      if (this.options.createCanvas) return this.options.createCanvas(1, 1);
      if (typeof document === 'undefined') return null;
      return document.createElement('canvas');
    }
    // Executor for the local route: WebGL unless software is asked for or no
    // WebGL context exists (a GPU-less browser, headless Chrome without
    // SwiftShader); then the software executor, like D3D's fallback.
    _openLocal() {
      const onPresent = frame => this.presenter.present(frame);
      let executor = null;
      this.localRole = null;
      if (!this.options.createExecutor && this.options.backend !== 'null') {
        const entry = this._localEntry(this.options.backend || 'webgl', this.options.softwareQuality, true);
        executor = entry.executor; this.localRole = entry.role;
        this.device = { stats: {}, glRenderer: entry.glRenderer };
      }
      if (executor) { /* opened above */ } else if (this.options.createExecutor) {
        // Embedder/test-supplied executor.
        executor = this.options.createExecutor({ onPresent });
        this.device = { stats: {}, glRenderer: null };
      } else if (this.options.backend === 'null') {
        // Validates and counts records, draws nothing (dumps, frontend cost).
        executor = new GpuStream.NullExecutor();
        this.device = { stats: {}, glRenderer: null };
      }
      // A host hook around the executor (the snapshot journal,
      // lib/snapshot/gps-journal.js); it returns the executor to drive.
      if (this.options.wrapExecutor) executor = this.options.wrapExecutor(executor, this) || executor;
      if (this.options.dumpPath || this.options.dumpSink) {
        if (!this.dump) this.dump = new GpuStream.DumpWriter(this.options.dumpPath || this.options.dumpSink);
        executor = GpuStream.tee(executor, this.dump);
        executor.close = () => { const inner = executor.inner; if (inner.close) inner.close(); };
      }
      // Only a bare webgl/software executor can be switched live.
      // (A page that did not load gpu-stream-switch.js cannot switch live.)
      const Switch = executorModule('switch');
      if (Switch && this.localRole && executor === this._localCore) this.switcher = new Switch.Switcher({
        onSwitch: result => this._localSwitched(result) });
      return executor;
    }
    // One local executor: { executor, role, glRenderer }. With fallback a
    // WebGL that cannot be created becomes software (the guest's open must
    // not fail); a live switch asks without it and is refused instead.
    _localEntry(name, softwareQuality, fallback) {
      const onPresent = frame => this.presenter.present(frame);
      if (name !== 'software') {
        const WebGLExec = executorModule('webgl');
        const canvas = this._canvas();
        try {
          if (!canvas) throw new Error('no canvas for the GPU stream WebGL executor');
          const backend = this.options.createBackend ? this.options.createBackend(canvas)
            : new GpuBackend.WebGLBackend(canvas);
          const executor = new WebGLExec.Executor({ canvas, backend, onPresent });
          this._localCore = executor;
          return { executor, role: 'webgl', gpu: this.options.createBackend ? null : backend,
            glRenderer: backend.gl ? rendererName(backend.gl) : null };
        } catch (error) {
          if (!fallback) throw error;
          const message = new Error(error.message + ' — falling back to the software executor');
          if (this.options.onError) this.options.onError(message);
          else console.warn('[gpu-stream] ' + message.message);
        }
      }
      const SoftwareExec = executorModule('software');
      const executor = new SoftwareExec.Executor({
        canvas: this._canvas(),
        getExports: this.options.getExports,
        getMemory: () => this._buffer(),
        softwareQuality,
        onPresent,
      });
      this._localCore = executor;
      return { executor, role: 'software', gpu: null, glRenderer: null };
    }
    // Close a local entry: the executor, and a WebGL backend this bridge
    // made for a live switch (the executor does not own a backend it was
    // given). The launch executor's backend keeps its old lifetime.
    _disposeLocal(executor, gpu) {
      try { if (executor && executor.close) executor.close(); }
      finally { if (gpu && gpu.destroy) gpu.destroy(); }
    }
    _localSwitched(result) {
      if (result.ok) {
        const old = this.executor, oldGpu = this._localGpu;
        this.executor = result.entry.executor; this._localCore = this.executor;
        this.localRole = result.entry.role; this._localGpu = result.entry.gpu;
        if (this.device) this.device.glRenderer = result.entry.glRenderer;
        try { this._disposeLocal(old, oldGpu); }
        catch (error) { console.warn('[gpu-stream] closing the previous executor: ' + error.message); }
      }
      this._switched({ t: 'gps-switched', api: this.api, ok: !!result.ok, cancelled: !!result.cancelled,
        backend: this.localRole, reason: result.reason || null, lost: result.lost || [],
        records: result.records || 0, ms: result.ms || 0 });
    }
    _switched(verdict) {
      this.lastSwitch = verdict;
      if (this.options.onSwitched) this.options.onSwitched(verdict, this);
    }
    // The page's GPU selects, while the guest runs ({backend: 'webgl' |
    // 'software', softwareQuality}). The choice is kept for the next open
    // either way; an open executor follows at its next PRESENT (see
    // lib/gpu-stream-switch.js), and onSwitched / lastSwitch get the
    // verdict. Resolves to { status: 'pending' | 'same' | 'applied' |
    // 'refused', reason? }.
    switchBackend(request = {}) {
      const name = request.backend || this.options.backend || 'webgl';
      const quality = 'softwareQuality' in request ? request.softwareQuality : this.options.softwareQuality;
      if (name !== 'webgl' && name !== 'software')
        return Promise.resolve({ status: 'refused', reason: `no live switch to ${name}` });
      if (this.options.createNodeRenderOwner)
        return Promise.resolve({ status: 'refused', reason: 'the CLI render owner is not switchable' });
      this.options.backend = name;
      this.options.softwareQuality = quality;
      if (this.endpointReady) {
        if (this.endpointJournaled) return Promise.resolve({ status: 'refused', reason: 'a snapshot session journals this executor' });
        const epoch = this.workerEpoch;
        return this.endpointReady.then(endpoint => {
          if (epoch !== this.workerEpoch) return { status: 'applied', reason: 'the device closed: the next open uses it' };
          return endpoint.request({ t: 'gps-switch', backend: name, softwareQuality: quality });
        });
      }
      if (!this.executor) return Promise.resolve({ status: 'applied', reason: 'no executor yet: the next open uses it' });
      if (!this.switcher) return Promise.resolve({ status: 'refused',
        reason: this.dump ? 'a GPU stream dump is recording' : 'this executor is wrapped (snapshot journal or embedder)' });
      if (name === this.localRole) {
        this.switcher.cancel(this.ring);
        if (name !== 'software') return Promise.resolve({ status: 'same', backend: name });
        this.switcher.requestQuality(quality);
        return Promise.resolve({ status: 'pending', quality: true, backend: name });
      }
      const r = this.switcher.request(this.ring, this.executor, () => {
        const entry = this._localEntry(name, quality, false);
        return Object.assign(entry, { dispose: () => this._disposeLocal(entry.executor, entry.gpu) });
      });
      return Promise.resolve(Object.assign({ backend: this.localRole }, r));
    }
    _ring(addr) {
      if (!this.ring || this.ringAddr !== addr) {
        this.ring = new GpuStream.Ring(() => this._buffer(), addr);
        this.ringAddr = addr;
      }
      return this.ring;
    }
    _useWorker() {
      return !!this.endpointReady || (!this.executor && !!this.options.createRenderEndpoint
        && (!this.options.shouldUseRenderWorker || this.options.shouldUseRenderWorker()));
    }
    // gpu_stream_kick(ringHeaderWA, mode). Returns 1 when every record the
    // producer published is executed (local route) or handed to the Worker
    // (ASYNC), 0 when no executor can exist. Executor errors are stored in
    // the ring (error_seq/error_code) by drain() and rethrown here.
    kick(ring, mode) {
      ring >>>= 0; mode |= 0;
      this.stats.kicks++;
      if (this.workerAsyncError) throw this.workerAsyncError;
      if (this.options.createNodeRenderOwner) {
        if (!this.nodeOwner || this.nodeOwner.closed) this._openNodeOwner(ring);
        const result = this.nodeOwner.kick(ring, mode);
        if (mode === KICK_CLOSE) {
          const owner = this.nodeOwner;
          this.nodeOwner = null;
          this._closeLocal();
          this.workerClosing = owner.close().finally(() => { this.workerClosing = null; });
        }
        return result;
      }
      if (this._useWorker()) return this._kickWorker(ring, mode);
      if (!this.executor) this.executor = this._openLocal();
      const r = this._ring(ring);
      const sw = this.switcher;
      const { records } = GpuStream.drain([r], this.executor,
        sw ? { observe: (rec, ex) => sw.observe(rec, ex) } : undefined);
      this.stats.records += records;
      if (mode === KICK_CLOSE) this._closeLocal();
      return 1;
    }
    // The CLI's render owner (a Node Worker running the executor). In a
    // snapshot session (options.journalNodeOwner) it keeps a GPU journal the
    // gps part saves and replays (lib/snapshot/gps-part.js).
    _openNodeOwner(ring) {
      this.device = { worker: true, stats: {}, glRenderer: null };
      this.nodeOwnerRing = ring >>> 0;
      this.nodeOwner = this.options.createNodeRenderOwner({
        ring, onFrame: frame => this.presenter.present(frame),
        onStats: reply => { this.stats.records += reply.records; if (this.device) this.device.stats = reply.stats; },
        journal: !!(this.options.journalNodeOwner && this.options.journalNodeOwner()),
      });
      return this.nodeOwner;
    }
    _closeLocal() {
      this._failCurrentDisplayCapture(new Error('GPU stream display producer retired'));
      const executor = this.executor;
      if (this.switcher) this.switcher.cancel(this.ring);
      const gpu = this._localGpu;
      this.switcher = null; this._localCore = null; this.localRole = null; this._localGpu = null;
      this.executor = null; this.ring = null; this.ringAddr = 0;
      this.device = null;
      this.presenter.reset();
      this._disposeLocal(executor, gpu);
    }
    // In a snapshot session the render Worker's executor keeps a GPU journal
    // (lib/snapshot/gps-journal.js) the gps part saves and replays, as the
    // CLI render owner does (journalNodeOwner).
    _journalEndpoint() {
      const ask = this.options.journalRenderEndpoint || this.options.journalNodeOwner;
      return !!(ask && ask());
    }
    _openWorker() {
      const epoch = ++this.workerEpoch;
      this.workerAsyncError = null;
      this.workerTail = Promise.resolve();
      this.device = { worker: true, stats: {}, glRenderer: null };
      const journal = this._journalEndpoint();
      this.endpointJournaled = journal;
      const open = { api: this.api, backend: this.options.backend || 'webgl' };
      if (journal) open.journal = true;
      // A dynamic acceptance predicate can discard the base picture. The
      // journal also needs complete frames across replay/retirement.
      if (!journal && !this.options.acceptFrame) open.reusePresentation = true;
      if (this.options.softwareQuality !== undefined) open.softwareQuality = this.options.softwareQuality;
      this.endpointReady = (async () => {
        const endpoint = await this.options.createRenderEndpoint(open);
        await endpoint.ready;
        if (epoch !== this.workerEpoch) { await endpoint.terminate(); throw new Error('GPU stream open cancelled'); }
        this.endpoint = endpoint;
        endpoint.addEventListener('message', event => {
          const data = event.data;
          if (!data) return;
          if (data.t === 'frame') {
            try { this._workerFrame(data.frame, epoch); }
            catch (error) { if (epoch === this.workerEpoch) { this.workerAsyncError ||= error; this._failCurrentDisplayCapture(error); } }
          } else if (data.t === 'gps-switched' && epoch === this.workerEpoch) {
            if (data.ok && data.glRenderer !== undefined && this.device) this.device.glRenderer = data.glRenderer;
            this._switched(data);
          } else if (data.t === 'gps-error' && epoch === this.workerEpoch) {
            // A doorbell drain failed. The ring holds error_code, so the
            // producer traps on its next check; keep the text for the trap.
            this.workerAsyncError ||= new Error(data.error);
            this._failCurrentDisplayCapture(this.workerAsyncError);
            if (this.options.onError) this.options.onError(this.workerAsyncError);
          }
        });
        return endpoint;
      })();
      this.endpointReady.catch(error => {
        if (epoch !== this.workerEpoch) return;
        this.workerAsyncError ||= error; this._failCurrentDisplayCapture(error);
      });
    }
    _failCurrentDisplayCapture(error) {
      const win = this.presenter.win, renderer = this.presenter._renderer();
      if (win) renderer?.failCurrentDisplayCapture?.({ instance: win.wasm,
        processId: win.processId, window: win }, error);
    }
    _workerFrame(frame, epoch) {
      if (epoch !== this.workerEpoch || !this.device || this.workerAsyncError || this.workerClosing || this.endpoint?.closed) {
        if (frame && frame.bitmap && frame.bitmap.close) frame.bitmap.close();
        return;
      }
      if (frame.stats) this.device.stats = frame.stats;
      this.presenter.present(frame);
    }
    _kickWorker(ring, mode) {
      if (this.workerClosing) throw new Error('GPU stream render Worker is closing');
      if (!this.endpointReady) this._openWorker();
      this.workerRing = ring;
      // Steady state: the Worker listens on this ring's doorbell, so an
      // ASYNC kick is a notify. (SYNC cannot wait here: the page never
      // blocks; it stays a request the broker parks the guest on.)
      if (mode === KICK_ASYNC && this.endpoint) {
        const i32 = Doorbell.view(this._buffer(), ring);
        if (Doorbell.armed(i32, ring)) { Doorbell.ring(i32, ring); this.stats.doorbells++; return 1; }
      }
      const epoch = this.workerEpoch, ready = this.endpointReady;
      const done = this.workerTail.then(() => ready).then(endpoint => {
        if (epoch !== this.workerEpoch) throw new Error('Stale GPU stream worker kick');
        return endpoint.request({ t: 'gps-kick', ring, mode });
      }).then(reply => {
        if (reply.stats && this.device) this.device.stats = reply.stats;
        if (reply.glRenderer !== undefined && this.device) this.device.glRenderer = reply.glRenderer;
        if (this.workerAsyncError) throw this.workerAsyncError;
        return reply.result | 0;
      });
      this.workerTail = done.catch(error => {
        if (epoch !== this.workerEpoch) return;
        this.workerAsyncError ||= error; this._failCurrentDisplayCapture(error);
      });
      if (mode === KICK_ASYNC) return 1;
      if (mode === KICK_CLOSE) return done.then(result => this._retireWorker(ready, epoch).then(() => result));
      return done;
    }
    _retireWorker(ready = this.endpointReady, epoch = this.workerEpoch, drain) {
      if (epoch !== this.workerEpoch) return Promise.resolve();
      if (this.workerClosing) return this.workerClosing;
      if (!ready || ready !== this.endpointReady) return Promise.resolve();
      this._failCurrentDisplayCapture(new Error('GPU stream display producer retired'));
      this.endpointReady = null; this.endpoint = null; this.device = null;
      this.presenter.reset();
      // Claim this owner before awaiting queued work. Stop can close Glide
      // twice in the same task (synchronous agent retirement, then release).
      // Both callers must join the captured endpoint's one retirement.
      const closing = Promise.resolve(drain).then(() => ready).then(endpoint => endpoint.terminate(), () => {})
        .finally(() => {
          if (epoch === this.workerEpoch) ++this.workerEpoch;
          if (this.workerClosing === closing) this.workerClosing = null;
        });
      this.workerClosing = closing;
      return closing;
    }
    // Process teardown (not a guest call): drop the executor or the Worker.
    close() {
      this._failCurrentDisplayCapture(new Error('GPU stream display producer closing'));
      if (this.nodeOwner) {
        const owner = this.nodeOwner;
        this.nodeOwner = null;
        this._closeLocal();
        return owner.close();
      }
      if (this.workerClosing) return this.workerClosing;
      if (this.endpointReady) return this._retireWorker(this.endpointReady, this.workerEpoch, this.workerTail);
      this._closeLocal();
      if (this.dump) { this.dump.close(); this.dump = null; }
    }
  }
  function rendererName(gl) {
    try {
      const debug = gl.getExtension('WEBGL_debug_renderer_info');
      if (debug) {
        // Headless GL advertises the extension but rejects its enum with
        // INVALID_ENUM (and returns garbage); left set, that error is blamed
        // on the executor's first record. Fall back to RENDERER.
        const name = gl.getParameter(debug.UNMASKED_RENDERER_WEBGL);
        if (gl.getError() === gl.NO_ERROR && typeof name === 'string') return name;
      }
      return gl.getParameter(gl.RENDERER);
    } catch (_) { return null; }
  }
  return { Bridge, Presenter, rendererName };
});
