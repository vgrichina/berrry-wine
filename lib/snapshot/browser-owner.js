'use strict';
// Experimental integration WIP: full browser restore and transactional rollback
// are not yet qualified. Broker receiver ownership is an explicit host part.
// This is not a supported session/capture entry point.
// Explicitly armed by WineAssembly before init; the normal
// module cache, browser clock and scheduling policies are left on their path.
(function(root) {
  const codec = root.SnapshotCodec, wasm = root.SnapshotWasmState;
  const encode = value => new TextEncoder().encode(JSON.stringify(value));
  const decode = bytes => JSON.parse(new TextDecoder().decode(bytes));
  const hex = bytes => Array.from(bytes, b => b.toString(16).padStart(2, '0')).join('');
  const sha = async bytes => hex(new Uint8Array(await crypto.subtle.digest('SHA-256', bytes)));
  const INPUT = ['handleKeyDown', 'handleKeyUp', 'handleMouseDown', 'handleMouseUp', 'handleMouseMove', 'handleWheel'];
  // State used by the actual browser loop, rather than CLI batch-loop locals.
  const LOOP = ['_lastInputEvent', '_workerMainSelfSuspend', '_workerMainSleepUntil',
    '_workerMainIoWait', '_workerMainParkedWait', '_workerMsgParkUntil', '_workerVblankDue',
    '_workerAdaptiveCeiling', '_workerAdaptiveSteps', '_workerFocusHwnd',
    '_workerMsgParkSignalWakes', '_workerParkSignalWakes', '_waveMainWaitSaved',
    '_workerInputWakeEpoch', '_workerInputBurstSlices', '_workerPendingFocusHwnd', '_workerIdleMs',
    '_vlanArrivalEpoch', '_vlanWakePending', '_stepTicks', 'stepsPerSlice',
    '_frozen', '_frozenSteps', '_frozenTickMs', '_frozenBudget', '_workerMainSend'];
  class BrowserSnapshotOwner {
    constructor(wine, options) {
      for (const k of ['maxOutputBytes', 'maxChunkBytes', 'maxChunks'])
        if (!Number.isSafeInteger(options?.[k]) || options[k] <= 0) throw Error('browser snapshot needs explicit ' + k);
      this.wine = wine;
      this.limits = { ...options };
      this.registry = root.SnapshotRegistry.createSnapshotRegistry();
      this.instances = [];
      this.activeSteps = 0;
      this.waiters = [];
      this.awaitingSends = new Set();
      this.sendResumeWaiters = [];
      this.sendStepWaiters = [];
      this.heldStep = null;
      this.pendingInput = [];
      this.holding = false;
      this.busy = false;
      this.clockHeldAt = null;
      this.booted = false;
      this.loopInstalled = false;
      this.identities = new WeakMap();
      this.presentationBindings = [];
      (wine._importMemoryReleases || (wine._importMemoryReleases = [])).push(() => this.retire());
    }
    async prepareBytes(input) {
      if (this.moduleSha) throw Error('browser snapshot module already prepared');
      const bytes = new Uint8Array(input instanceof ArrayBuffer ? input : input.buffer,
        input.byteOffset || 0, input.byteLength).slice();
      this.moduleSha = await sha(bytes);
      this.globals = wasm.mutableGlobals(bytes);
      return wasm.prepareModuleBytes(bytes);
    }
    addInstance(instance, kind, tid) {
      if (this.instances.some(n => n.instance === instance)) throw Error('browser snapshot duplicate instance');
      this.instances.push({ instance, kind, tid });
    }
    prepareHost(ctx) {
      ctx.snapshot = this.registry;
      ctx.snapshotBrowserClock = true;
      ctx.snapshotRepaintAfterRelease = () => { this.repaintPending = true; };
      // Set before createHostImports opens any consumer: real GPU bridges opt
      // into their existing local/Worker journals from their first record.
      root.SnapshotGpsPart.registerGpsPart(this.registry, ctx, { journal: true });
    }
    bindHost(ctx, base) { this.ctx = ctx; this.base = base; }
    finishInit() {
      const w = this.wine, ctx = this.ctx, reg = this.registry;
      ctx.snapshotInstances = () => this.instances.map(n => n.instance);

      root.SnapshotHostParts.registerHostParts({ registry: reg, ctx, host: this.base.host, gdi: this.base.gdi, renderer: w.renderer });
      root.StorageImports.registerSnapshot(reg, ctx);
      root.SnapshotAudioPart.registerAudioPart(reg, ctx, { session: true });
      root.SnapshotD3dWorkerPart.registerD3dWorkerPart(reg, ctx);
      w.threadManager?.registerSnapshot(reg);
      const tickOut = () => {
        const tick = { ...w._guestTickState(ctx.sharedAudio) };
        for (const key of ['wallStartMs', 'bootHoldAt']) if (Number.isFinite(tick[key]))
          tick[key] = Math.round((tick[key] - (w._frozen ? w._frozenClockAt : (this.clockHeldAt ?? w._audioSchedulerNow()))) * 1e6) / 1e6;
        return tick;
      };
      reg.state('browser-clock', () => ({ frozen:!!w._frozen, tick: tickOut(), workerClock:w.guestWorker?.snapshotClockState()||null,
        startup: w._startupClock?.state || null, pit: ctx.pitTimer?.state || null,
        cmos: ctx.cmosRtc?.state || null, calendar: ctx.calendarClock ? { offsetMs: ctx.calendarClock.offsetMs } : null }), {
        owner: 'host.js', apply: (saved, live) => {
          w.guestWorker?.snapshotAdoptClock(saved.workerClock);
          if (saved.frozen && !Number.isFinite(w._frozenClockAt)) w._frozenClockAt = this.clockHeldAt ?? w._audioSchedulerNow();
          if (saved.tick) {
            const tick = { ...saved.tick };
            for (const key of ['wallStartMs', 'bootHoldAt']) if (Number.isFinite(tick[key]))
              tick[key] += saved.frozen ? (w._frozenClockAt ?? this.clockHeldAt) : (this.clockHeldAt ?? w._audioSchedulerNow());
            codec.assignInPlace(w._guestTickState(ctx.sharedAudio), tick);
          }
          for (const k of ['startup', 'pit', 'cmos', 'calendar']) if (live[k] && saved[k]) codec.assignInPlace(live[k], saved[k]);
          if (saved.calendar && ctx.calendarClock) ctx.calendarClock.offsetMs = saved.calendar.offsetMs;
        },
      });
      const inputCodec = { replace: v => v === w.instance ? { browserInstance: 'main' } :
        v === ctx.windowLookupLifetime ? { browserProcess: 'main' } : undefined,
        revive: t => {
          if (t.browserInstance === 'main') return w.instance;
          if (t.browserProcess === 'main') return ctx.windowLookupLifetime;
          throw Error('browser snapshot unknown input owner');
        } };
      reg.state('browser-loop', () => Object.fromEntries(LOOP.filter(k => k in w).map(k => [k, w[k]])), {
        owner: 'host.js', ...inputCodec,
        apply: saved => { for (const k of LOOP) { if (k in saved) w[k] = saved[k]; else delete w[k]; } },
        quiesce: () => this.refusal(),
      });
      // The armed renderer follows the same guest clock as frozen stepping.
      // Its throttling timestamp remains state, produced in that clock domain.
      this.installClockBoundary();
      this.installPresentationBoundary();
    }
    // Called after the launcher mounts files and applies its normal settings,
    // before the first guest slice. A late VFS is registered here, never first
    // observed at a save point after guest writes have changed its baseline.
    async boot() {
      if (this.booted) {
        if (this.ctx.vfs !== this.bootVfs) throw Error('browser snapshot VFS changed after boot');
        return;
      }
      // loadDlls marks the host running when its initializers are ready,
      // before run() installs either scheduler. Only that owned loop makes
      // this boundary late; run() itself requires an already booted owner.
      if (this.loopInstalled) throw Error('browser snapshot boot must precede run');
      await this.settleIdentities();
      this.bootVfs = this.ctx.vfs;
      if (this.bootVfs) root.SnapshotVfsPart.registerVfsPart(this.registry, this.bootVfs, { identify: bytes => {
        const identity = this.identities.get(bytes);
        if (!identity) throw Error('browser snapshot VFS bytes not settled');
        return identity;
      } });
      const w = this.wine;
      if (w.guestWorker) {
        w.guestWorker.awaitThreadSendDisplay = (rec, link, token) => w._parkThreadSendDisplay(rec, link, token);
        w.guestWorker.onSendDisplayBoundary = () => this.notifySendStepBoundary();
      }
      this.bootIdentity = { exe: w._exeBytes ? await sha(w._exeBytes) : null, name: w._exeName || null,
        args: w._extraArgs || '', pid: w.processId, workers: !!w.guestWorker,
        logicalWriterRegistry: !!w.guestWorker?.logicalWriterRegistry };
      this.registry.boot();
      this.booted = true;
    }
    refusal() {
      const w = this.wine;
      if (w._browserNativeInput?.snapshot().bound || w.renderer?.inputQueue?.some(e => e.guardedTicket))
        return root.SnapshotRefusals.nonHermetic('control-lease', 'browser guarded input owner has an external lease and wall deadline');
      if (w.vlanWire && !w.vlanWire.treeInternal)
        return root.SnapshotRefusals.nonHermetic('vlan-room', 'browser virtual LAN peers are outside the snapshot');
      return null;
    }
    installClockBoundary() {
      const owner = this, renderer = this.wine.renderer;
      if (!renderer) return;
      for (const name of ['_workerCompositeNow', '_inputNowMs']) {
        const original = renderer[name];
        // This method's scope never captures finishInit's context. A newer
        // owner may retain this function as its previous clock after release.
        const wrapped = function(...args) {
          if (owner.retired) return original?.apply(this, args);
          return owner.wine._guestContinuousMs(owner.ctx.sharedAudio);
        };
        this.presentationBindings.push({ renderer, name, original, wrapped });
        renderer[name] = wrapped;
      }
    }
    retire() {
      if (this.busy) { this.retirePending = true; return; }
      if (this.retired) return;
      this.retired = true;
      this.retirePending = false;
      for (const {renderer, name, original, wrapped} of this.presentationBindings)
        if (renderer[name] === wrapped) renderer[name] = original;
      this.presentationBindings.length = 0;
      this.instances.length = 0;
      this.pendingInput.length = 0;
      this.heldStep = null;
      this.ctx = this.base = this.bootVfs = this.registry = null;
      this.identities = new WeakMap();
      if (this.wine._browserSnapshotOwner === this) this.wine._browserSnapshotOwner = null;
    }
    installPresentationBoundary() {
      const r = this.wine.renderer;
      if (!r) return;
      for (const name of INPUT) {
        const original = r[name];
        if (typeof original !== 'function') continue;
        const owner = this;
        const wrapped = function(...args) {
          if (owner.holding) { owner.pendingInput.push({ name, args }); return; }
          return original.apply(this, args);
        };
        this.presentationBindings.push({ renderer: r, name, original, wrapped });
        r[name] = wrapped;
      }
      for (const name of ['repaint', '_repaintOnce']) {
        const original = r[name];
        if (typeof original !== 'function') continue;
        const owner = this;
        const wrapped = function(...args) { if (owner.holding) { owner.repaintPending = true; return; } return original.apply(this, args); };
        this.presentationBindings.push({ renderer: r, name, original, wrapped });
        r[name] = wrapped;
      }
    }
    wrapStep(step) {
      this.loopInstalled = true;
      const owner = this;
      const wrapped = async () => {
        if (owner.holding) { owner.heldStep = wrapped; return; }
        owner.activeSteps++;
        try { return await step(); }
        finally {
          owner.activeSteps--;
          owner.notifyStepBoundary();
        }
      };
      return wrapped;
    }
    notifyStepBoundary() {
      if (this.activeSteps === this.awaitingSends.size)
        for (const done of this.waiters.splice(0)) done();
      this.notifySendStepBoundary();
    }
    notifySendStepBoundary() {
      if (!this.activeSteps || this.wine.guestWorker?.sendDisplayLeases?.().length)
        for (const done of this.sendStepWaiters.splice(0)) done();
      if (this.wine._frozen) this.wine._frozenPump();
    }
    waitSendStepBoundary() {
      if (!this.activeSteps || this.wine.guestWorker?.sendDisplayLeases?.().length) return Promise.resolve();
      return new Promise(resolve => this.sendStepWaiters.push(resolve));
    }
    // A suspended send owns no executing main slice. Its driver is settled
    // separately, preserving the sender token and already entered callbacks.
    async awaitMainSend(action) {
      const token = {};
      this.awaitingSends.add(token);
      this.notifyStepBoundary();
      try { return await action(); }
      finally {
        if (this.holding) await new Promise(resolve => this.sendResumeWaiters.push(resolve));
        this.awaitingSends.delete(token);
      }
    }
    async settleIdentities() {
      for (const entry of this.ctx.vfs?.files.values() || []) {
        const d = Object.getOwnPropertyDescriptor(entry, 'data');
        if (d?.get && entry._provider) continue;
        const bytes = entry.data;
        // Re-hash before admission; mutable backing cannot inherit a cached
        // identity just because an ArrayBuffer kept the same identity.
        this.identities.set(bytes, { kind: 'eager', size: bytes.byteLength, sha256: await sha(bytes) });
      }
    }
    check(signal) {
      if (signal?.aborted) throw signal.reason || new DOMException('browser snapshot cancelled', 'AbortError');
      if (this.wine._stopped) throw new DOMException('browser snapshot host stopped', 'AbortError');
    }
    async boundary(action, { signal } = {}) {
      if (this.busy) throw Error('browser snapshot operation already in flight');
      const first = this.refusal();
      if (first) throw Error(first);
      this.busy = true;
      this.holding = true;
      const errors = [];
      let value, ac, resumeAudio = false;
      try {
        this.check(signal);
        if (!this.booted || this.ctx.vfs !== this.bootVfs) throw Error('browser snapshot boot boundary is not established');
        this.wine.renderer?._processSendBroker?.snapshotHold();
        this.ctx._audioGraphSnapshot?.holdTimers();
        this.wine.guestWorker?.snapshotHoldClock();
        if (this.activeSteps !== this.awaitingSends.size) await new Promise(resolve => this.waiters.push(resolve));
        this.check(signal);
        this.clockHeldAt = this.wine._audioSchedulerNow();
        // Real free-run child slices park before waiting for command replies.
        await this.wine.threadManager?.snapshotSettle();
        await this.wine.guestWorker?.snapshotSettle();
        this.check(signal);
        await this.ctx._audioGraphSnapshot?.settleDecodes();
        this.check(signal);
        ac = this.ctx._voices?._ac || this.ctx._audioCtx || this.wine._audioCtx;
        resumeAudio = ac?.state === 'running';
        this.ctx._audioGraphSnapshot?.holdContext(resumeAudio);
        if (resumeAudio) await ac.suspend();
        await this.settleIdentities();
        await this.registry.settle();
        const refusal = this.registry.quiesce();
        if (refusal) throw Error(refusal);
        this.check(signal);
        value = await action();
        this.check(signal);
      } catch (error) { errors.push(error); }
      finally {
        try { await this.registry.release(); } catch (error) { errors.push(error); }
        try { this.wine.guestWorker?.snapshotReleaseSends(); } catch (error) { errors.push(error); }
        if (this.clockHeldAt != null) {
          const st = this.wine._guestTickState(this.ctx.sharedAudio), pause = this.wine._audioSchedulerNow() - this.clockHeldAt;
          if (!this.wine._frozen && Number.isFinite(st.wallStartMs)) st.wallStartMs += Math.max(0, pause);
          this.clockHeldAt = null;
        }
        try {
          if (this.ctx._audioGraphSnapshot?.releaseContext) await this.ctx._audioGraphSnapshot.releaseContext(!this.wine._stopped);
          else if (resumeAudio && ac?.state === 'suspended' && !this.wine._stopped) await ac.resume();
        } catch (error) { errors.push(error); }
        try { this.ctx._audioGraphSnapshot?.releaseTimers(); } catch (error) { errors.push(error); }
        try { if (!this.wine._frozen) this.wine.guestWorker?.snapshotReleaseClock(); } catch (error) { errors.push(error); }
        this.holding = false;
        this.busy = false;
        this.notifySendStepBoundary();
        for (const resume of this.sendResumeWaiters.splice(0)) resume();
        const input = this.pendingInput.splice(0);
        for (const event of input) try { if (!this.wine._stopped) this.wine.renderer[event.name](...event.args); } catch (error) { errors.push(error); }
        const step = this.heldStep; this.heldStep = null;
        if (step && this.wine.running) this.wine._postStep(step);
        if (this.repaintPending) { this.repaintPending = false; this.wine.renderer?.repaint(); }
        if (this.retirePending) this.retire();
      }
      if (errors.length === 1) throw errors[0];
      if (errors.length) throw new AggregateError(errors, 'browser snapshot operation/release failed');
      return value;
    }
    async capture() {
      for (const n of this.instances) n.instance.exports.fpu_sync_images?.();
      const backend = this.wine.guestWorker;
      const workers = backend ? await backend.snapshotSave() : null;
      if (workers?.reason) throw Error(workers.reason);
      const main = backend ? await backend.link.snapshotSave() : null;
      if (main?.error || main?.reason) throw Error(main.error || main.reason);
      return { memory: wasm.saveMemory(this.wine.memory).data,
        globals: wasm.saveGlobals(this.instances.map(n => n.instance.exports), this.globals),
        instances: this.instances.map(({ kind, tid }) => ({ kind, tid })),
        workers, main: main ? { snap: main.snap, sends: backend._sendStateOut(backend.link),
          waveOffer: backend._waveOfferOut(backend.link), seq: backend.link._seq, waveToken: backend.link._waveToken } : null,
        host: this.registry.save(), digests: this.registry.digests() };
    }
    async save(sink, options = {}) {
      return this.boundary(async () => {
        const state = await this.capture();
        const chunks = [
          { tag: 'META', data: encode({ browser: 1, moduleSha: this.moduleSha, schema: this.registry.schemaHash(),
            boot: this.bootIdentity, instances: state.instances }) },
          { tag: 'MEMM', data: state.memory, compress: true },
          { tag: 'GLOB', data: encode(state.globals), compress: true },
          { tag: 'WRKR', id: 'browser', data: encode({ workers: state.workers, main: state.main }), compress: true },
          ...state.host.map(p => ({ tag: 'HOST', id: p.id, data: root.SnapshotBytes.concat([
            encode({ v: p.version }), new Uint8Array([0]), encodeHost(p.json, p.blobs)]), compress: true })),
          { tag: 'DIGS', data: encode(state.digests) },
        ];
        return root.WineSnapshotBrowserWriter.writeSnapshot(chunks, {
          write: bytes => sink.write(bytes), abort: error => sink.abort(error),
          close: () => { this.check(options.signal); const reason = this.refusal(); if (reason) throw Error(reason); return sink.close(); },
        }, { ...this.limits, signal: options.signal });
      }, options);
    }

    async readSnapshot(input, { signal } = {}) {
      this.check(signal);
      if (!(input instanceof Uint8Array) || input.length > this.limits.maxOutputBytes) throw Error('browser snapshot input byte limit');
      const bytes = root.SnapshotBytes.from(input), view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
      let p = 0, total = 0;
      const take = n => {
        if (!Number.isSafeInteger(n) || n < 0 || n > bytes.length - p) throw Error('browser snapshot truncated framing');
        const out = bytes.subarray(p, p + n); p += n; return out;
      };
      const uint = () => { const at = p; take(4); return view.getUint32(at, true); };
      if (new TextDecoder().decode(take(4)) !== 'WSNP' || uint() !== 1) throw Error('browser snapshot format mismatch');
      const chunks = [], digests = [], ids = new Set();
      for (;;) {
        this.check(signal);
        const tag = new TextDecoder().decode(take(4));
        if (tag === 'WEND') {
          const digest = take(32);
          if (p !== bytes.length || hex(digest) !== await sha(root.SnapshotBytes.concat(digests))) throw Error('browser snapshot trailer mismatch');
          return chunks;
        }
        if (chunks.length >= this.limits.maxChunks) throw Error('browser snapshot chunk count limit');
        const id = new TextDecoder('utf-8', { fatal: true }).decode(take(uint()));
        const header = take(20), h = new DataView(header.buffer, header.byteOffset, header.byteLength);
        if (header[1] || header[2] || header[3]) throw Error('browser snapshot reserved chunk flags');
        const rawLength = h.getUint32(4, true) + h.getUint32(8, true) * 2 ** 32;
        const storedLength = h.getUint32(12, true) + h.getUint32(16, true) * 2 ** 32;
        if (!Number.isSafeInteger(rawLength) || rawLength > this.limits.maxChunkBytes || rawLength > this.limits.maxOutputBytes - total)
          throw Error('browser snapshot raw byte limit');
        total += rawLength;
        const digest = take(32), stored = take(storedLength);
        let data;
        if (header[0] === 0) data = stored;
        else if (header[0] === 2) {
          const reader = new Blob([stored]).stream().pipeThrough(new DecompressionStream('deflate')).getReader();
          const parts = []; let length = 0, done = false;
          try {
            for (;;) {
              this.check(signal);
              const next = await reader.read();
              if (next.done) { done = true; break; }
              if (next.value.length > rawLength - length) throw Error('browser snapshot inflated length mismatch');
              length += next.value.length; parts.push(next.value);
            }
          } finally { try { if (!done) await reader.cancel(); } finally { reader.releaseLock(); } }
          data = root.SnapshotBytes.concat(parts);
        } else throw Error('browser snapshot unsupported chunk codec');
        this.check(signal);
        if (data.length !== rawLength || hex(digest) !== await sha(data)) throw Error('browser snapshot chunk digest/length mismatch');
        const key = tag + '/' + id;
        if (ids.has(key)) throw Error('browser snapshot duplicate chunk ' + key);
        ids.add(key); digests.push(digest); chunks.push({tag, id, data});
      }
    }

    admit(chunks) {
      const known = new Set(['META', 'MEMM', 'GLOB', 'WRKR', 'HOST', 'DIGS']);
      for (const c of chunks) if (!known.has(c.tag)) throw Error('browser snapshot unknown chunk ' + c.tag);
      const one = (tag, id = '') => {
        const c = chunks.find(c => c.tag === tag && c.id === id);
        if (!c || chunks.some(c => c.tag === tag && c.id !== id)) throw Error('browser snapshot missing/unexpected ' + tag);
        return c.data;
      };
      const meta = decode(one('META'));
      if (meta.browser !== 1 || meta.moduleSha !== this.moduleSha || meta.schema !== this.registry.schemaHash() ||
          JSON.stringify(meta.boot) !== JSON.stringify(this.bootIdentity)) throw Error('browser snapshot boot/module/schema mismatch');
      const globals = decode(one('GLOB')), memory = one('MEMM');
      if (!Array.isArray(meta.instances) || meta.instances[0]?.kind !== 'main' || meta.instances[0]?.tid !== 0 ||
          meta.instances.slice(1).some(n => n.kind !== 'coop') || !Array.isArray(globals) ||
          globals.length !== meta.instances.length || globals.some(g => !Array.isArray(g) || g.length !== this.globals.length))
        throw Error('browser snapshot instance/global order mismatch');
      if (memory.length < 8) throw Error('browser snapshot memory framing');
      const pages = memory.readUInt32LE(0), count = memory.readUInt32LE(4), bitmapLength = Math.ceil(pages / 8);
      if (pages * 4096 !== this.wine.memory.buffer.byteLength || count > pages || memory.length !== 8 + bitmapLength + count * 4096)
        throw Error('browser snapshot memory length mismatch');
      let actual = 0;
      for (let i = 0; i < pages; i++) actual += (memory[8 + (i >> 3)] >> (i & 7)) & 1;
      if (actual !== count) throw Error('browser snapshot memory bitmap mismatch');
      const workerState = decode(one('WRKR', 'browser'));
      if (!!workerState.main !== !!this.wine.guestWorker || !!workerState.workers !== !!this.wine.guestWorker)
        throw Error('browser snapshot Worker mode mismatch');
      const host = chunks.filter(c => c.tag === 'HOST').map(c => {
        const nul = c.data.indexOf(0);
        if (nul < 0) throw Error('browser snapshot HOST framing');
        return {id: c.id, version: decode(c.data.subarray(0, nul)).v, ...decodeHost(c.data.subarray(nul + 1))};
      });
      const digests = decode(one('DIGS'));
      if (Object.keys(digests).sort().join() !== this.registry.ids().sort().join()) throw Error('browser snapshot digest part set mismatch');
      this.registry.admit(host);
      return {meta, globals, memory, workerState, host, digests};
    }

    async restore(input, options = {}) {
      // Input and identity admission precede Worker creation or any guest write.
      const saved = this.admit(await this.readSnapshot(input, options));
      if (this.loopInstalled || this.activeSteps || this.instances.length !== 1 || this.wine.guestWorker?.threadLinks.size)
        throw Error('browser snapshot restore requires a fresh boot before run');
      return this.boundary(async () => {
        const w = this.wine, backend = w.guestWorker, before = await this.capture();
        const undoHost = this.registry.checkpoint(), undoWorkers = backend?.snapshotRestoreCheckpoint();
        const instanceCount = this.instances.length, instancesBefore = w.threadManager?._snapshotInstances;
        const transaction = await this.registry.prepareRestore(saved.host);
        try {
          w.threadManager?.snapshotCreateInstances(saved.meta.instances);
          if (JSON.stringify(this.instances.map(({kind, tid}) => ({kind, tid}))) !== JSON.stringify(saved.meta.instances))
            throw Error('browser snapshot reconstructed instance order mismatch');
          if (backend) await backend.snapshotCreate({...saved.workerState.workers, workers:saved.workerState.workers.workers.map(n=>n.desc)});
          this.check(options.signal);
          // Bind fresh physical input publishers before restoring their shared
          // publication words; subscription setup must not publish after adoption.
          if (backend) w._bindThreadedRenderer();
          wasm.restoreMemory(w.memory, saved.memory);
          wasm.restoreGlobals(this.instances.map(n => n.instance.exports), this.globals, saved.globals);
          if (backend) {
            await backend.link.snapshotAdopt(saved.workerState.main.snap);
            backend._sendStateIn(backend.link, saved.workerState.main.sends);
            backend.link._seq = saved.workerState.main.seq;
            backend.link._waveToken = saved.workerState.main.waveToken;
            backend._waveOfferIn(backend.link, saved.workerState.main.waveOffer);
            await backend.snapshotAdopt(saved.workerState.workers.workers.map(n => [n.desc.slot, n.snap]));
          }
          await this.registry.restore(saved.host);
          this.check(options.signal);
          const now = this.registry.digests(), bad = Object.keys(saved.digests).filter(id => now[id] !== saved.digests[id]);
          if (bad.length) {
            const changes=[];
            const walk=(a,b,path)=>{if(JSON.stringify(a)===JSON.stringify(b))return;
              if(a&&b&&typeof a==='object'&&typeof b==='object')for(const k of new Set([...Object.keys(a),...Object.keys(b)]))walk(a[k],b[k],path+'.'+k);
              else changes.push({path,before:a,after:b});};
            for(const id of bad)walk(saved.host.find(p=>p.id===id).json,this.registry.get(id).save().json,id);
            throw Error('browser snapshot restored host digest mismatch: '+JSON.stringify({parts:bad,changes}));
          }
          const restoredGlobals = wasm.saveGlobals(this.instances.map(n => n.instance.exports), this.globals);
          const memoryMismatch = await sha(wasm.saveMemory(w.memory).data) !== await sha(saved.memory);
          const globalsMismatch = JSON.stringify(restoredGlobals) !== JSON.stringify(saved.globals);
          if (memoryMismatch || globalsMismatch) {
            const memoryChanges = [], globalChanges = [];
            const old = saved.memory, pages = old.readUInt32LE(0), live = new DataView(w.memory.buffer);
            let off = 8 + Math.ceil(pages / 8);
            if (memoryMismatch) for (let pg = 0; pg < pages; pg++) {
              const present = (old[8 + (pg >> 3)] >> (pg & 7)) & 1;
              for (let j = 0; j < 4096; j += 4) {
                const expected = present ? old.readUInt32LE(off + j) : 0;
                const actual = live.getUint32(pg * 4096 + j, true);
                if (expected !== actual) memoryChanges.push({address: pg * 4096 + j, expected, actual});
              }
              if (present) off += 4096;
            }
            for (let i = 0; i < saved.globals.length; i++) for (let j = 0; j < saved.globals[i].length; j++)
              if (JSON.stringify(saved.globals[i][j]) !== JSON.stringify(restoredGlobals[i][j]))
                globalChanges.push({instance: saved.meta.instances[i], global: this.globals[j], expected: saved.globals[i][j], actual: restoredGlobals[i][j]});
            this.lastRestoreMismatch = {memoryMismatch, globalsMismatch, memoryChanges, globalChanges};
            throw Error('browser snapshot restored memory/global mismatch: ' + JSON.stringify(this.lastRestoreMismatch));
          }
          const adoptedMain = backend && await backend.link.snapshotSave();
          if (backend && JSON.stringify(adoptedMain.snap) !== JSON.stringify(saved.workerState.main.snap))
            throw Error('browser snapshot restored main Worker mismatch');
          if (backend) for (const worker of saved.workerState.workers.workers) {
            const adopted = await backend.threadLinks.get(worker.desc.slot).snapshotSave();
            if (JSON.stringify(adopted.snap) !== JSON.stringify(worker.snap)) throw Error('browser snapshot restored child Worker mismatch');
          }
          this.check(options.signal);
          await transaction.commit(); await transaction.finish();
          this.restored = true;
          return {instances: this.instances.length, workers: saved.workerState.workers?.workers.length || 0, parts: Object.keys(now).length};
        } catch (error) {
          const errors = [error];
          // Retire created writers before rolling shared memory back.
          try { await undoWorkers?.(); } catch (undo) { errors.push(undo); }
          try { await transaction.rollback(); } catch (undo) { errors.push(undo); }
          this.instances.splice(instanceCount);
          if (w.threadManager) w.threadManager._snapshotInstances = instancesBefore;
          try {
            wasm.restoreMemory(w.memory, before.memory);
            wasm.restoreGlobals(this.instances.map(n => n.instance.exports), this.globals, before.globals);
            if (backend) {
              await backend.link.snapshotAdopt(before.main.snap, null, { replaceParked: true });
              backend._sendStateIn(backend.link, before.main.sends);
              backend.link._seq = before.main.seq; backend.link._waveToken = before.main.waveToken;
            }
            await undoHost();
            const rollback = await this.capture();
            const bad = Object.keys(before.digests).filter(id=>rollback.digests[id]!==before.digests[id]);
            const different=[];
            if(await sha(rollback.memory)!==await sha(before.memory))different.push('memory');
            if(JSON.stringify(rollback.globals)!==JSON.stringify(before.globals))different.push('globals');
            if(JSON.stringify(rollback.main?.snap)!==JSON.stringify(before.main?.snap))different.push('main-worker');
            if(JSON.stringify(rollback.main?.sends)!==JSON.stringify(before.main?.sends))different.push('main-sends');
            if(JSON.stringify(rollback.workers?.workers.map(n=>[n.desc.slot,n.snap]))!==JSON.stringify(before.workers?.workers.map(n=>[n.desc.slot,n.snap])))different.push('child-workers');
            if(different.length||bad.length) {
              const changes=[];
              const walk=(a,b,path)=>{if(JSON.stringify(a)===JSON.stringify(b))return;
                if(a&&b&&typeof a==='object'&&typeof b==='object')for(const k of new Set([...Object.keys(a),...Object.keys(b)]))walk(a[k],b[k],path+'.'+k);
                else changes.push({path,before:a,after:b});};
              walk(before.main?.snap,rollback.main?.snap,'main');
              walk(before.globals,rollback.globals,'globals');
              for (const id of bad) walk(before.host.find(p=>p.id===id).json,rollback.host.find(p=>p.id===id).json,id);
              const memoryChanges=[];
              if(different.includes('memory')) {
                const old=before.memory, pages=old.readUInt32LE(0), bitmapLength=Math.ceil(pages/8), live=new DataView(w.memory.buffer);let off=8+bitmapLength;
                for(let pg=0;pg<pages;pg++) {
                  const present=(old[8+(pg>>3)]>>(pg&7))&1;
                  for(let j=0;j<4096;j+=4) {
                    const expected=present?old.readUInt32LE(off+j):0,actual=live.getUint32(pg*4096+j,true);
                    if(expected!==actual)memoryChanges.push({address:pg*4096+j,before:expected,after:actual});
                  }
                  if(present)off+=4096;
                }
              }
              this.lastRollbackMismatch={different,parts:bad,changes,memoryChanges};
              throw Error('browser snapshot rollback verification mismatch: '+JSON.stringify(this.lastRollbackMismatch));
            }
            this.lastRollback={verified:true,parts:Object.keys(before.digests).length,workers:rollback.workers?.workers.length||0};
          } catch (undo) { errors.push(undo); }
          if (errors.length > 1) throw new AggregateError(errors, 'browser snapshot restore/rollback failed');
          throw error;
        }
      }, options);
    }
  }
  function decodeHost(data) {
    let p = 0;
    const uint = () => { if (data.length - p < 4) throw Error('browser snapshot truncated HOST'); const n = data.readUInt32LE(p); p += 4; return n; };
    const take = n => { if (n > data.length - p) throw Error('browser snapshot truncated HOST'); const b = data.subarray(p, p + n); p += n; return b; };
    const json = decode(take(uint())), count = uint(), blobs = [];
    if (count > (data.length - p) / 4) throw Error('browser snapshot HOST blob count');
    for (let i = 0; i < count; i++) blobs.push(take(uint()).slice());
    if (p !== data.length) throw Error('browser snapshot trailing HOST data');
    return {json, blobs};
  }
  // Same HOST framing as format.encodeHost, without Node Buffer.
  function encodeHost(json, blobs) {
    const body = encode(json), head = root.SnapshotBytes.alloc(8);
    head.writeUInt32LE(body.length, 0); head.writeUInt32LE(blobs.length, 4);
    const parts = [head.subarray(0, 4), body, head.subarray(4)];
    for (const blob of blobs) { const size = root.SnapshotBytes.alloc(4); size.writeUInt32LE(blob.length, 0); parts.push(size, blob); }
    return root.SnapshotBytes.concat(parts);
  }
  root.BrowserSnapshotOwner = BrowserSnapshotOwner;
})(globalThis);
