// Ordered software-OpenGL command transport for the render Worker
// (lib/d3d-render-worker.js). The producer is the guest's instance; the
// consumer owns a second Wasm instance over the same shared WebAssembly.Memory.
// The file keeps its D3D name from the retired D3DIM draw/flip records
// (0x20000/0x20002/0x20003): D3DIM is the WAT GPU stream producer
// (src/09abg-d3dim-gps.wat) and never reaches this transport.
(function (root, factory) {
  const api = factory(root);
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (root) root.D3DCommandStream = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function (root) {
  'use strict';

  // Waits for every record queued before it (and, with explicitFence, asks
  // the consumer to materialize [address, address+length)).
  const FENCE_OPCODE = 0x20001;
  // A software-OpenGL draw (src/09a8g-gl-raster.wat): the descriptor names a
  // state snapshot and a packed draw record, both as wasm addresses. The
  // record (kind 2 at +28) carries the snapshot's and the draw's byte counts
  // at +4 and +8, then both payloads back to back.
  const GL_DRAW_OPCODE = 0x20005;
  const RECORD_GL = 2;
  // A glTexSubImage2D issued while draws are in flight, already converted to
  // ARGB: kind 3, the surface entry and x, y, w, h at +4..+20, the texel byte
  // count at +24, then the texels. The Worker copies them into the texture
  // after the draws queued ahead of it, which still sample the old ones.
  const GL_TEX_OPCODE = 0x20006;
  const RECORD_GL_TEX = 3;
  // The only opcodes this transport carries. Anything else -- the retired
  // D3DIM records or D3DIM's GPU-stream opcodes -- is a producer bug.
  const OPCODES = Object.freeze([FENCE_OPCODE, GL_DRAW_OPCODE, GL_TEX_OPCODE]);
  const HEADER_BYTES = 32;
  const MIN_BYTES = 4096 + HEADER_BYTES + 32;
  const DEFAULT_BYTES = 2 * 1024 * 1024;
  const DEFAULT_BUFFERS = 3;
  const CTRL = {
    READY: 0, COMPLETED: 1, ERROR: 2, SUBMITTED: 3,
    BATCHES: 4, COMMANDS: 5, REPLAY_US: 6,
    GL_TRIANGLES: 8, GL_CLIPPED: 9, GL_CULLED: 10, RESULT: 11,
  };
  const align4 = value => (value + 3) & ~3;
  const nowMs = () => (typeof performance !== 'undefined' && performance.now)
    ? performance.now() : Date.now();
  // Snapshot settle helpers: an async wait on a control word (a settle must
  // not block the thread whose event loop delivers the Worker's errors) and
  // the 10 s "still waiting" log (lib/snapshot/refusals.js settleWatch).
  const waitWord = (control, index, value) => {
    if (typeof Atomics.waitAsync === 'function') {
      const r = Atomics.waitAsync(control, index, value, 100);
      return r.async ? r.value : Promise.resolve();
    }
    return new Promise(resolve => setTimeout(resolve, 10));
  };
  const snapshotWatch = (what, log) => {
    if (typeof module !== 'undefined' && module.exports && typeof require === 'function')
      return require('./snapshot/refusals').settleWatch(what, log);
    const t0 = nowMs();
    let next = t0 + 10000;
    return detail => {
      const now = nowMs();
      if (now < next) return;
      next = now + 10000;
      (log || (m => console.error(m)))(`[snapshot] settle still waiting on ${detail || what} after ${Math.round((now - t0) / 1000)}s`);
    };
  };
  const versionedWorkerUrl = (source, version) => {
    const separator = source.includes('?') ? '&' : '?';
    return source + separator + 'v=' + encodeURIComponent(version || 'dev');
  };

  class Encoder {
    constructor(options) {
      options = options || {};
      this.memory = options.memory;
      this.getCommandWriterHandoff = options.getCommandWriterHandoff;
      this.module = options.module;
      this.sigs = options.sigs || {};
      this.explicitFence = !!options.explicitFence;
      this.strictReady = !!options.strictReady;
      this.readyTimeoutMs = options.readyTimeoutMs || 30000;
      this.getImageBase = options.getImageBase;
      this.capacity = Math.max(MIN_BYTES, options.capacity || DEFAULT_BYTES);
      this.controlBuffer = new SharedArrayBuffer(64);
      this.control = new Int32Array(this.controlBuffer);
      this.buffers = Array.from({ length: options.bufferCount || DEFAULT_BUFFERS }, () => {
        const buffer = new SharedArrayBuffer(this.capacity);
        return {
          buffer, view: new DataView(buffer), bytes: new Uint8Array(buffer),
          used: 0, commands: 0, seq: 0,
        };
      });
      // Resolve at construction: the page loads RenderWorker after this module,
      // while guest Workers import it before creating an encoder.
      const packetApi = typeof module !== 'undefined' && module.exports
        ? require('./render-worker') : root && root.RenderWorker;
      if (!packetApi || !packetApi.SharedPacketPool) throw new Error('SharedPacketPool unavailable');
      this._packetPool = new packetApi.SharedPacketPool();
      this._submissions = new packetApi.SubmissionQueue(this.buffers.length);
      for (const item of this.buffers) {
        this._packetPool.register(item, item.buffer, [0], this.capacity);
        item.lease = null;
      }
      this._memoryBuffer = null;
      this._memoryView = null;
      this._memoryBytes = null;
      this.current = 0;
      this.lastSubmitted = 0;
      this.stats = {
        queued: 0, submissions: 0, fences: 0, waits: 0, fallbacks: 0,
        bytes: 0, waitMs: 0, maxBatchBytes: 0,
        submitIdle: 0, submitThreshold: 0, submitCapacity: 0,
        submitFence: 0, submitPublication: 0, submitCall: 0, submitOther: 0,
        singleCommandBatches: 0,
      };
      this.worker = options.workerFactory
        ? options.workerFactory()
        : new Worker(options.workerUrl || versionedWorkerUrl(
          'd3d-render-worker.js', options.sourceVersion || (root && root.WINE_SOURCE_VERSION)));
      this.worker.onerror = () => {
        Atomics.store(this.control, CTRL.ERROR, 1);
        Atomics.notify(this.control, CTRL.READY);
        Atomics.notify(this.control, CTRL.COMPLETED);
      };
      this._asks = new Map();
      this._askId = 0;
      this.worker.onmessage = event => {
        const message = event && event.data ? event.data : event;
        if (message && message.t === 'snapshot-reply') {
          const ask = this._asks.get(message.id);
          this._asks.delete(message.id);
          if (ask) ask.resolve(message.snap);
          return;
        }
        if (message && message.t === 'error') {
          for (const ask of this._asks.values()) ask.reject(new Error(message.error));
          this._asks.clear();
          Atomics.store(this.control, CTRL.ERROR, 1);
          Atomics.notify(this.control, CTRL.READY);
          Atomics.notify(this.control, CTRL.COMPLETED);
        }
      };
      this.worker.postMessage({
        t: 'init', module: this.module, memory: this.memory, sigs: this.sigs,
        control: this.controlBuffer, buffers: this.buffers.map(item => item.buffer),
      });
    }

    ready() {
      if (this.strictReady) {
        const deadline = nowMs() + this.readyTimeoutMs;
        while (Atomics.load(this.control, CTRL.READY) !== 1) {
          this._failed();
          const remaining = deadline - nowMs();
          if (remaining <= 0) throw new Error('Shared render worker readiness timed out');
          Atomics.wait(this.control, CTRL.READY, 0, Math.min(remaining, 100));
        }
      }
      // READY is never cleared, so only ERROR can change under us: read it once.
      return Atomics.load(this.control, CTRL.READY) === 1 && !this._failed();
    }

    // One read of ERROR per decision. The render Worker's main thread stores it
    // concurrently, so a strict check followed by a second load can see 0 then
    // 1 and return a silent failure (a local fallback) instead of throwing.
    _failed() {
      if (!Atomics.load(this.control, CTRL.ERROR)) return false;
      if (this.strictReady) throw new Error('Shared render worker failed');
      return true;
    }

    _refreshMemoryViews() {
      const buffer = this.memory.buffer;
      if (buffer !== this._memoryBuffer) {
        this._memoryBuffer = buffer;
        this._memoryView = new DataView(buffer);
        this._memoryBytes = new Uint8Array(buffer);
      }
      return buffer;
    }

    _waitFor(seq) {
      seq >>>= 0;
      const started = nowMs();
      let waited = false;
      // This stack is quiescent: only transport control is accessed until the
      // finally restores the command's writer, before returning to native code.
      // Do not park generic RPC waits or a ticket belonging to another command.
      const handoff = this.getCommandWriterHandoff?.();
      let parked = false;
      try {
      while ((Atomics.load(this.control, CTRL.COMPLETED) >>> 0) < seq) {
        if (this._failed()) return false;
        if (handoff && !parked) { handoff.park(); parked = true; }
        const seen = Atomics.load(this.control, CTRL.COMPLETED);
        this.stats.waits++;
        waited = true;
        Atomics.wait(this.control, CTRL.COMPLETED, seen, 1000);
      }
      if (waited) this.stats.waitMs += nowMs() - started;
      return !this._failed();
      } finally {
        if (parked) handoff.resume();
      }
    }

    _acquire() {
      const item = this.buffers[this.current];
      if (item.seq && (Atomics.load(this.control, CTRL.COMPLETED) >>> 0) < item.seq) {
        if (!this._waitFor(item.seq)) return null;
      }
      // COMPLETED here acknowledges replay consumption, not GPU completion.
      // Failure without that acknowledgement must retain the reader's lease.
      if (item.lease) {
        this._packetPool.release(item.lease);
        this._submissions.complete(item.ticket);
        item.ticket = null;
        item.lease = null;
      }
      item.seq = 0;
      item.used = 0;
      item.commands = 0;
      return item;
    }

    _drawSubmitReason(item) {
      if (item.used >= this.capacity * 3 / 4) return 'Threshold';
      if ((Atomics.load(this.control, CTRL.COMPLETED) >>> 0) >= this.lastSubmitted) return 'Idle';
      return null;
    }

    _submit(reason = 'Other') {
      const item = this.buffers[this.current];
      // A rotated-to slot keeps its old bytes until _acquire resets it. Its
      // non-zero sequence means those bytes were already published; an idle
      // fence must wait for lastSubmitted, never replay this stale batch.
      if (item.seq) return this.lastSubmitted;
      if (!item.used) return this.lastSubmitted;
      item.ticket = this._submissions.reserve();
      try { item.lease = this._packetPool.claim(item, 0, item.used); }
      catch (error) { this._submissions.complete(item.ticket); item.ticket = null; throw error; }
      const seq = (Atomics.add(this.control, CTRL.SUBMITTED, 1) + 1) >>> 0;
      item.seq = seq;
      this.lastSubmitted = seq;
      this.stats.submissions++;
      const key = 'submit' + reason;
      this.stats[key] = (this.stats[key] || 0) + 1;
      if (item.commands === 1) this.stats.singleCommandBatches = (this.stats.singleCommandBatches || 0) + 1;
      if (item.used > this.stats.maxBatchBytes) this.stats.maxBatchBytes = item.used;
      try { this.worker.postMessage({
        t: 'batch', index: this.current, bytes: item.used,
        commands: item.commands, seq,
        imageBase: this.getImageBase() >>> 0,
      }); } catch (error) { this._submissions.fail(error); throw error; }
      this.current = (this.current + 1) % this.buffers.length;
      return seq;
    }

    enqueueGl(descriptorWa) {
      if (!this.ready()) { this.stats.fallbacks++; return 0; }
      const memory = this._refreshMemoryViews();
      descriptorWa >>>= 0;
      if (descriptorWa + 16 > memory.byteLength) { this.stats.fallbacks++; return 0; }
      const d = this._memoryView;
      const snapWa = d.getUint32(descriptorWa, true);
      const snapBytes = d.getUint32(descriptorWa + 4, true);
      const drawWa = d.getUint32(descriptorWa + 8, true);
      const drawBytes = d.getUint32(descriptorWa + 12, true);
      const recordBytes = align4(HEADER_BYTES + snapBytes + drawBytes);
      if (!snapWa || !drawWa || (snapBytes & 3) || (drawBytes & 3)
          || snapWa + snapBytes > memory.byteLength
          || drawWa + drawBytes > memory.byteLength || recordBytes > this.capacity) {
        this.stats.fallbacks++;
        return 0;
      }
      let item = this.buffers[this.current];
      if (item.used + recordBytes > this.capacity) {
        this._submit('Capacity');
        item = this._acquire();
        if (!item) { this.stats.fallbacks++; return 0; }
      } else if (item.seq) {
        item = this._acquire();
        if (!item) { this.stats.fallbacks++; return 0; }
      }
      const start = item.used;
      const view = item.view;
      view.setUint32(start, recordBytes, true);
      view.setUint32(start + 4, snapBytes, true);
      view.setUint32(start + 8, drawBytes, true);
      for (let o = 12; o < 28; o += 4) view.setUint32(start + o, 0, true);
      view.setUint32(start + 28, RECORD_GL, true);
      item.bytes.set(this._memoryBytes.subarray(snapWa, snapWa + snapBytes), start + HEADER_BYTES);
      item.bytes.set(this._memoryBytes.subarray(drawWa, drawWa + drawBytes),
        start + HEADER_BYTES + snapBytes);
      item.used += recordBytes;
      item.commands++;
      this.stats.queued++;
      this.stats.glQueued = (this.stats.glQueued || 0) + 1;
      this.stats.bytes += snapBytes + drawBytes;
      // Start the consumer before the frame fence rather than accumulating a
      // whole frame: hand over at a fill threshold, or the moment the
      // consumer has caught up. Draws arriving while it works accumulate into
      // the next batch, which bounds messages by the consumer's own pace.
      const reason = this._drawSubmitReason(item);
      if (reason) this._submit(reason);
      return 1;
    }

    enqueueGlTex(descriptorWa) {
      if (!this.ready()) { this.stats.fallbacks++; return 0; }
      const memory = this._refreshMemoryViews();
      descriptorWa >>>= 0;
      if (descriptorWa + 28 > memory.byteLength) { this.stats.fallbacks++; return 0; }
      const d = this._memoryView;
      const stageWa = d.getUint32(descriptorWa, true);
      const texBytes = d.getUint32(descriptorWa + 4, true);
      const recordBytes = align4(HEADER_BYTES + texBytes);
      if (!stageWa || (texBytes & 3) || stageWa + texBytes > memory.byteLength
          || recordBytes > this.capacity) {
        this.stats.fallbacks++;
        return 0;
      }
      let item = this.buffers[this.current];
      if (item.used + recordBytes > this.capacity) {
        this._submit('Capacity');
        item = this._acquire();
        if (!item) { this.stats.fallbacks++; return 0; }
      } else if (item.seq) {
        item = this._acquire();
        if (!item) { this.stats.fallbacks++; return 0; }
      }
      const start = item.used;
      const view = item.view;
      view.setUint32(start, recordBytes, true);
      for (let o = 4; o < 24; o += 4)
        view.setUint32(start + o, d.getUint32(descriptorWa + 4 + o, true), true);
      view.setUint32(start + 24, texBytes, true);
      view.setUint32(start + 28, RECORD_GL_TEX, true);
      item.bytes.set(this._memoryBytes.subarray(stageWa, stageWa + texBytes), start + HEADER_BYTES);
      item.used += recordBytes;
      item.commands++;
      this.stats.glTexQueued = (this.stats.glTexQueued || 0) + 1;
      this.stats.bytes += texBytes;
      return 1;
    }

    publish() { return this._submit('Publication'); }

    fence(address = 0, length = 0) {
      if (!this.ready()) return 0;
      this.stats.fences++;
      const target = this._submit('Fence');
      if (this.explicitFence) {
        const seq = (Atomics.add(this.control, CTRL.SUBMITTED, 1) + 1) >>> 0;
        this.lastSubmitted = seq;
        this.worker.postMessage({t:'legacy-fence',seq,address:address>>>0,length:length>>>0});
        return this._waitFor(seq) ? Atomics.load(this.control, CTRL.RESULT) : 0;
      }
      return target ? (this._waitFor(target) ? 1 : 0) : 1;
    }

    call(opcode, descriptorWa, length = 0) {
      opcode |= 0;
      if (opcode === FENCE_OPCODE) return this.fence(descriptorWa, length);
      if (opcode === GL_DRAW_OPCODE) return this.enqueueGl(descriptorWa);
      if (opcode === GL_TEX_OPCODE) return this.enqueueGlTex(descriptorWa);
      throw new RangeError('render command stream: retired or unknown opcode 0x'
        + (opcode >>> 0).toString(16));
    }

    snapshot() {
      return Object.assign({}, this.stats, {
        // GPU backend stats also contain `fences`; preserve the producer's
        // explicit request count when the guest merges both snapshots.
        transportFences: this.stats.fences,
        replayBatches: Atomics.load(this.control, CTRL.BATCHES) >>> 0,
        replayCommands: Atomics.load(this.control, CTRL.COMMANDS) >>> 0,
        replayMs: (Atomics.load(this.control, CTRL.REPLAY_US) >>> 0) / 1000,
        glTriangles: Atomics.load(this.control, CTRL.GL_TRIANGLES) >>> 0,
        glClipped: Atomics.load(this.control, CTRL.GL_CLIPPED) >>> 0,
        glCulled: Atomics.load(this.control, CTRL.GL_CULLED) >>> 0,
        ready: Atomics.load(this.control, CTRL.READY) === 1
          && Atomics.load(this.control, CTRL.ERROR) === 0,
      });
    }

    // CLI snapshot (lib/snapshot/d3d-worker-part.js). Only after fence(): the
    // Worker answers in message order, so every posted batch has replayed.
    _ask(message) {
      return new Promise((resolve, reject) => {
        const id = ++this._askId;
        this._asks.set(id, { resolve, reject });
        this.worker.postMessage(Object.assign({ id }, message));
      });
    }

    // The producer's position and the counters: buffer contents are not
    // state at a fence (every slot's batch has replayed).
    snapshotState() {
      const c = this.control;
      return {
        current: this.current, lastSubmitted: this.lastSubmitted,
        seqs: this.buffers.map(item => item.seq),
        control: [CTRL.COMPLETED, CTRL.SUBMITTED, CTRL.BATCHES, CTRL.COMMANDS, CTRL.REPLAY_US,
          CTRL.GL_TRIANGLES, CTRL.GL_CLIPPED, CTRL.GL_CULLED, CTRL.RESULT].map(i => [i, Atomics.load(c, i)]),
        stats: Object.assign({}, this.stats),
      };
    }

    // True when the Worker is ready and every record has replayed: the
    // state snapshotSettle() reaches.
    snapshotIdle() {
      const c = this.control;
      return Atomics.load(c, CTRL.READY) === 1 && !Atomics.load(c, CTRL.ERROR) &&
        !(this.buffers[this.current].used && !this.buffers[this.current].seq) &&
        (Atomics.load(c, CTRL.COMPLETED) >>> 0) >= (this.lastSubmitted >>> 0);
    }

    // The fence a save needs, without counting one (a guest fence counts; a
    // save must not change what it saves, or a load-then-save differs).
    // Synchronous: blocks this thread (Atomics.wait). Both shapes: batches
    // complete on replay, so an explicit-fence encoder needs no legacy-fence
    // either (its RESULT word is only a guest fence's answer).
    snapshotDrain() {
      if (!this.ready()) return false;
      const item = this.buffers[this.current];
      if (item.used && !item.seq) this._submit('Fence');
      return this.lastSubmitted ? this._waitFor(this.lastSubmitted) : true;
    }

    // Asynchronous drain for a snapshot settle (a snapshot part, a guest
    // Worker's save): waits for readiness, submits queued records and waits
    // until every submitted batch has replayed, with no time bound -- one log
    // line per 10 s makes a real hang visible. A failed Worker is a fault.
    async snapshotSettle(log) {
      const c = this.control;
      const watch = snapshotWatch('the render Worker', log);
      const failed = () => {
        if (Atomics.load(c, CTRL.ERROR)) throw new Error('snapshot invariant: the render Worker failed');
      };
      while (Atomics.load(c, CTRL.READY) !== 1) {
        failed();
        watch('render Worker readiness');
        await waitWord(c, CTRL.READY, Atomics.load(c, CTRL.READY));
      }
      failed();
      const item = this.buffers[this.current];
      if (item.used && !item.seq) this._submit('Fence');
      for (;;) {
        failed();
        const done = Atomics.load(c, CTRL.COMPLETED);
        if ((done >>> 0) >= (this.lastSubmitted >>> 0)) break;
        watch(`render Worker batch ${this.lastSubmitted >>> 0} (replayed ${done >>> 0})`);
        await waitWord(c, CTRL.COMPLETED, done);
      }
    }

    // The Worker's globals (its arena, GL scratch, counters). Works for a
    // Worker of its own and for a workerFactory port (the shared render
    // Worker's legacy endpoint answers it the same way). After a settle.
    snapshotWorker() { return this._ask({ t: 'snapshotSave' }); }

    // A fresh Encoder (and Worker) becomes the saved one. Slots restart
    // empty and unleased; their sequence numbers (all completed) are kept.
    async snapshotAdopt(state, worker) {
      while (Atomics.load(this.control, CTRL.READY) !== 1) {
        if (Atomics.load(this.control, CTRL.ERROR)) throw new Error('snapshot adopt: the render Worker failed');
        await waitWord(this.control, CTRL.READY, Atomics.load(this.control, CTRL.READY));
      }
      this.current = state.current; this.lastSubmitted = state.lastSubmitted;
      this.buffers.forEach((item, i) => {
        if (item.lease) throw new Error('snapshot adopt: render Worker slot leased');
        item.seq = state.seqs[i]; item.used = 0; item.commands = 0;
      });
      for (const [i, v] of state.control) Atomics.store(this.control, i, v);
      this.stats = Object.assign({}, state.stats);
      await this._ask({ t: 'snapshotAdopt', snap: worker });
    }

    stop() {
      try { this.fence(); } catch (_) {}
      if (this.worker) this.worker.terminate();
      this.worker = null;
    }
  }

  return { FENCE_OPCODE, GL_DRAW_OPCODE, GL_TEX_OPCODE, OPCODES, HEADER_BYTES, CTRL, Encoder };
});
