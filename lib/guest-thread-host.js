// Main-thread driver for guests running in Workers.
//
// Owns the workers' lifecycle, boots the PE inside the first one, services their
// host-import RPC (lib/guest-rpc.js), and drives slices. Kept out of host.js so
// the existing single-threaded path is untouched: this is an alternative driver,
// not a rewrite of the working one.
//
// SHAPE
//   slot 0            the guest's MAIN thread — boots the PE, owns the message
//                     pump, and is the one host.js's yield handling talks to
//   slot 1..N         one per guest CreateThread, spawned by ThreadManager's
//                     worker backend, each with its own instance over the same
//                     shared memory and its own RPC control block
//
// All of them execute at the same time. The main thread never runs guest code
// here; it serves host imports, composites, and hands out slices.

(function (root) {
  'use strict';

  const RPC = (typeof require === 'function' && typeof module !== 'undefined')
    ? require('./guest-rpc.js') : root.GuestRpc;
  const ProcessBoot = (typeof require === 'function' && typeof module !== 'undefined')
    ? require('./process-boot.js') : root.processBoot;
  const ThreadSendWaits = (typeof require === 'function' && typeof module !== 'undefined')
    ? require('./thread-send-waits.js') : root.ThreadSendWaits;
  let endpointSequence = 0;
  // Compare birth bindings without retaining another Memory/Module alias in
  // a retired link. These tokens describe identity, never writer coverage.
  const birthIdentities = new WeakMap();
  const birthIdentity = value => {
    if (value === null || (typeof value !== 'object' && typeof value !== 'function')) return value;
    if (!birthIdentities.has(value)) birthIdentities.set(value, Symbol('guest binding'));
    return birthIdentities.get(value);
  };

  // Under Node the workers are worker_threads, not Workers: same postMessage and
  // same structured clone (a shared WebAssembly.Memory and a compiled Module both
  // travel), but events arrive through .on('message') and the payload is the
  // message itself rather than an event wrapper. Everything else is identical, so
  // the difference is confined to start().
  const NODE_WT = (typeof require === 'function' && typeof process !== 'undefined'
    && process.versions && process.versions.node) ? require('worker_threads') : null;

  // `forwardGlLogs` was named when this channel carried only early OpenGL
  // diagnostics. It now carries the guest's complete API/trace hook triplet.
  // Keep the old spelling as an input alias for cached browser callers.
  const forwardGuestLogsFrom = opts => opts.forwardGuestLogs === undefined
    ? !!opts.forwardGlLogs : !!opts.forwardGuestLogs;
  const retirementError = errors => {
    const unique = [...new Set(errors)];
    return unique.length === 1 ? unique[0] : new AggregateError(unique, 'WorkerLink retirement failures');
  };

  // One Worker, one guest thread, one RPC slot. Everything that has to happen on
  // the thread that owns the instance goes through here as a message, because
  // that is the rule phase 1 established the hard way: anything that sets EIP or
  // ESP, or calls run(), is guest work and belongs to the instance's own thread.
  class WorkerLink {
    constructor(opts) {
      if (!Number.isSafeInteger(++endpointSequence)) throw new Error('Worker endpoint identity exhausted');
      this.endpointIdentity = endpointSequence;
      const timingOptions = opts.typedTiming === false ? null : opts.typedTiming || RPC.timingConfiguration();
      this.typedTiming = timingOptions ? {
        host: RPC.createTimingRecorder({ capacity: timingOptions.capacity }),
        worker: RPC.createTimingRecorder({ capacity: timingOptions.capacity }),
      } : null;
      this._loaderRetireTimeout = opts.loaderRetireTimeout || 5000;
      this.slot = opts.slot | 0;
      this.logicalWriterRegistry = !!opts.logicalWriterRegistry;
      this.memory = opts.memory;
      this.module = opts.module;
      this.cpuService = opts.cpuService || null;
      this.drakanModuleBytes = opts.drakanModuleBytes || null;
      // Keep the two Node-only observer opt-ins separate through the owning
      // init message. Main-thread samples cannot substitute for this binding.
      this.quake2LoadObservation = opts.quake2LoadObservation === true;
      this.heroes3WalkObservation = opts.heroes3WalkObservation === true;
      this.terminalTransferDiagnostics = opts.terminalTransferDiagnostics === true;
      this.quake2NativeWriteObservation = opts.quake2NativeWriteObservation === true;
      this.drakanController = null;
      this.sigs = opts.sigs;
      this.constantImports = opts.constantImports || null;
      this.broker = opts.broker;
      this.renderPublication = opts.renderPublication;
      this.workerUrl = opts.workerUrl || 'lib/guest-worker.js';
      this.log = opts.log || (() => {});
      this.findDll = opts.findDll || null;
      this._dllResourceRequests = new Map();
      this._dllResourceSequence = 0;
      this.onDllMapped = opts.onDllMapped || null;
      this.onDllRetired = opts.onDllRetired || null;
      this.onRpc = opts.onRpc || null;
      this.onNestedWait = opts.onNestedWait || null;
      this.onAdvanceGuestTime = opts.onAdvanceGuestTime || null;
      this.forwardGuestLogs = forwardGuestLogsFrom(opts);
      this.dxTraceLocal = !!opts.dxTraceLocal;
      this.rpcWaitByName = !!opts.rpcWaitByName;
      this.d3dRenderWorker = !!opts.d3dRenderWorker;
      this.sharedRenderWorker = !!opts.sharedRenderWorker;
      this.createRenderEndpoint = opts.createRenderEndpoint;
      this._renderLegacyChain = Promise.resolve();
      this._renderLegacyEndpoint = null;
      this._renderLegacyControl = null;
      // Build the D3DIM WebGL executor inside this Worker. Only the guest's
      // main thread (slot 0) is given it — a spawned guest thread does not
      // draw, and a second GL context per thread would cost a device each.
      this.d3dimGpu = !!opts.d3dimGpu;
      this.d3dimLazySync = opts.d3dimLazySync !== false;
      // {apiName: nargs}, for --esp-audit. Present means the worker measures
      // every handler's stdcall epilogue against it; absent means no cost.
      this.espExpect = opts.espExpect || null;
      this.onRpcEnd = opts.onRpcEnd || null;
      this.worker = null;
      this._stopPromise = null;
      this._stopped = false;
      this._retiringListeners = new Set();
      this._seq = 0;
      this._pending = new Map();
      this.writerObservation = opts.writerObservation || null;
      this.waveRegistrations = new Map();
      this.midiRegistrations = new Map();
      this.midiCallbacks = false;
      this._waveToken = 0;
      this._waveOffer = null;
      // roundTripMs: page post -> reply, so roundTripMs - guestMs is message
      // delivery both ways; gapMs: page time from one slice's reply to the
      // next slice's post (the step's own work and whatever else holds the
      // page's event loop). Both are idle time for the guest's main Worker.
      this.sliceStats = { slices: 0, guestMs: 0, roundTripMs: 0, gapMs: 0, rpcSync: 0, rpcAsync: 0, rpcLocal: 0, ends: {} };
      this._sliceReplyAt = 0;
    }

    start() {
      if (this._stopped) return Promise.reject(new Error(`worker ${this.slot} stopped`));
      if (this._stopping) return Promise.reject(new Error(`worker ${this.slot} retiring`));
      if (this._startPromise) return this._startPromise;
      // Cache before observation hooks, transport construction or broker
      // registration: any of them may synchronously reenter start(). A link
      // has exactly one birth, including a failed constructor or failed init.
      let resolve, reject;
      this._startPromise = new Promise((yes, no) => { resolve = yes; reject = no; });
      this._workerLifecycle = { endpoint: this.endpointIdentity, slot: this.slot,
        created: false, threadId: null, error: null, exitCode: null, joined: false, events: ['birth'] };
      try { Promise.resolve(this._startWorker()).then(resolve, reject); }
      catch (error) {
        this._workerLifecycle.events.push('birth-failed');
        try { this.writerObservation?.invalidate(); }
        catch (failure) { error = retirementError([error, failure]); }
        reject(error);
      }
      return this._startPromise;
    }

    workerLifecycle() {
      const state = this._workerLifecycle;
      return state ? { ...state, events: state.events.slice() } : null;
    }

    birthIdentityChanged() {
      return !!this._workerLifecycle?.created &&
        (birthIdentity(this.memory) !== this._birthMemory || birthIdentity(this.module) !== this._birthModule ||
          birthIdentity(this.worker || this._retiringWorker) !== this._birthWorker);
    }

    _startWorker() {
      const memory = this.memory, module = this.module;
      this._birthMemory = birthIdentity(memory); this._birthModule = birthIdentity(module);
      const observation = this.writerObservation;
      const ticket = observation?.begin();
      observation?.invalidateVersions();
      if (this._stopping || this._stopped) throw new Error(`worker ${this.slot} stopped during birth`);
      if (NODE_WT) {
        this.worker = new NODE_WT.Worker(this.workerUrl);
        this._retiringWorker = this.worker;
        this._birthWorker = birthIdentity(this.worker);
        const state = this._workerLifecycle;
        state.created = true; state.threadId = this.worker.threadId;
        state.events.push('created');
        // Register the physical exit before the first broker/native callback
        // or init post. An error is not an exit, and an exit is not a join.
        // Inert transports used by unit tests have no Node thread identity.
        if (Number.isSafeInteger(state.threadId) && state.threadId > 0) {
          this._workerExitPromise = new Promise(resolve => this.worker.on('exit', code => {
            state.exitCode = code; state.events.push('exit'); resolve(code);
          }));
        }
        this.worker.on('message', m => this._onMessage(m || {}));
        this.worker.on('error', e => {
          state.error = String((e && e.message) || e); state.events.push('error');
          this.log(`[guest-worker ${this.slot}] worker error: ${(e && e.message) || e}`);
          this._transportFailed(e instanceof Error ? e : new Error(String(e)));
        });
        this.worker.on('exit', code => {
          if (!this._stopped) this._transportFailed(new Error(`worker ${this.slot} exited (${code})`));
        });
      } else {
        this.worker = new Worker(this.workerUrl);
        this._retiringWorker = this.worker;
        this._birthWorker = birthIdentity(this.worker);
        this._workerLifecycle.created = true;
        this._workerLifecycle.events.push('created');
        this.worker.onmessage = e => this._onMessage(e.data || {});
        this.worker.onerror = e => {
          this._workerLifecycle.error = String(e.message || e);
          this._workerLifecycle.events.push('error');
          this.log(`[guest-worker ${this.slot}] worker error: ${e.message || e}`);
          this._transportFailed(new Error(e.message || 'worker failed'));
        };
      }
      this.broker?.watchWriter?.(this.worker, this.slot, this.endpointIdentity);
      if (this._stopping || this._stopped) throw new Error(`worker ${this.slot} stopped during registration`);
      if (this.birthIdentityChanged())
        throw new Error(`worker ${this.slot} memory/module changed during birth`);
      this._heapImportContext = (typeof require === 'function' && NODE_WT
        ? require('./worker-imports') : root.workerImports).nativeHeapContext(this);
      const ready = new Promise((resolve, reject) => {
        // Cleared once the answer arrives: under Node a live timer keeps the
        // process alive, so a run that finished in 200ms would sit for 20s.
        const t = setTimeout(() => {
          observation?.invalidate();
          reject(new Error(`worker ${this.slot} did not become ready in 20s`));
        }, 20000);
        this._readyPromise = {
          resolve: v => { clearTimeout(t); observation?.end(ticket); resolve(v); },
          reject: e => {
            clearTimeout(t);
            try { observation?.invalidate(); } finally { reject(e); }
          },
        };
      });
      // A synchronous postMessage failure leaves readiness for stop() to reject.
      // Observe that branch too; the start caller still receives the throw.
      ready.catch(() => {});
      this.worker.postMessage({
        cpuService: this.cpuService,
        t: 'init', endpointIdentity: this.endpointIdentity,
        logicalWriterRegistry: this.logicalWriterRegistry,
        heapImportContext: this._heapImportContext.buffer,
        typedTiming: this.typedTiming ? { buffer: this.typedTiming.worker.buffer, capacity: this.typedTiming.worker.capacity } : null,
        module: this.module, memory: this.memory, sigs: this.sigs, slot: this.slot,
        perfProbe: root.WinePerf?.probeOptions,
        constantImports: this.constantImports,
        drakanModuleBytes: this.drakanModuleBytes,
        quake2LoadObservation: this.quake2LoadObservation,
        heroes3WalkObservation: this.heroes3WalkObservation,
        terminalTransferDiagnostics: this.terminalTransferDiagnostics,
        quake2NativeWriteObservation: this.quake2NativeWriteObservation,
        espExpect: this.espExpect, forwardGuestLogs: this.forwardGuestLogs,
        forwardGlLogs: this.forwardGuestLogs, // cached guest-worker compatibility
        dxTraceLocal: this.dxTraceLocal, rpcWaitByName: this.rpcWaitByName,
        d3dRenderWorker: this.d3dRenderWorker,
        sharedRenderWorker: this.sharedRenderWorker,
        renderPublication: this.renderPublication,
        d3dimGpu: this.d3dimGpu,
        d3dimLazySync: this.d3dimLazySync,
      });
      return ready;
    }

    async _joinWorkerExit() {
      if (!this._workerExitPromise) return;
      await this._workerExitPromise;
      const state = this._workerLifecycle;
      if (!state.joined) { state.joined = true; state.events.push('awaited-join'); }
    }

    async observeDrakanActor(options) {
      // Explicit caller opt-in only, after its ordinary input controller has
      // issued down. This method never injects down or retries an action.
      let controller;
      let released = false;
      let releaseResult, releaseError;
      const releaseT = () => {
        if (!released) {
          released = true;
          try { releaseResult = Promise.resolve(options.releaseT()); }
          catch (error) { releaseResult = Promise.reject(error); }
          // Setup's independent timer may run before a Controller exists.
          // Observe rejection immediately, while retaining the original result
          // for Controller.stop (and every duplicate call) to join and report.
          releaseResult.catch(error => { releaseError = String(error); });
        }
        return releaseResult;
      };
      // Includes dependency loading/setup in the same original action cap.
      const now = performance.timeOrigin + performance.now();
      const deadline = options.actionStartedAt + (options.maxMs || 1900);
      const setupRelease = setTimeout(releaseT, Math.max(0, Math.min(2000, deadline - now)));
      try {
        if (!Number.isFinite(options.actionStartedAt) || !Number.isFinite(deadline) || deadline <= now)
          throw new Error('fresh original action start required');
        if (!this.drakanModuleBytes || this.drakanController || this._stopping || !this.worker)
          throw new Error('Drakan observation unavailable or already used');
        let api, map;
        if (NODE_WT) {
          api = require('./drakan-observer-worker'); map = require('./region-map.generated');
        } else {
          const base = new URL(this.workerUrl, document.baseURI);
          for (const file of ['drakan-passive-actor-observer.js', 'drakan-observer-worker.js']) {
            const url = new URL(file, base); url.search = base.search;
            await import(url.href);
          }
          api = root.DrakanObserverWorker; map = root.RegionMap;
        }
        const moduleSha256 = await api.verifiedModuleSha256(this.drakanModuleBytes);
        if (released || this._stopping || this._stopped)
          throw new Error('original action released or WorkerLink retiring during setup');
        const owner = { worker: String(this.endpointIdentity), endpoint: this.endpointIdentity, slot: this.slot,
          process: Atomics.load(new Int32Array(this.memory.buffer), map.BASE.SHARED_PROCESS_ID >>> 2) >>> 0,
          epoch: Number(Atomics.load(new BigUint64Array(this.memory.buffer), (map.BASE.CALLBACK_OWNERSHIP + 8) >>> 3)),
          moduleSha256 };
        controller = this.drakanController = new api.Controller({ ...options, releaseT, owner, worker: this.worker });
        clearTimeout(setupRelease);
        const result = await controller.observe(message => this._ask(message), options);
        return { controller, result: result.result };
      } catch (error) {
        const releasePromise = controller ? controller.stop('observation setup failed') : releaseT().catch(() => {});
        // Preserve the setup failure, including when release throws. Callers
        // can join physical settlement and inspect its error without extending
        // the action deadline or making Worker/retirement wait for input I/O.
        const failure = error instanceof Error ? error : new Error(String(error));
        Object.defineProperties(failure, {
          releasePromise: { value: releasePromise },
          releaseError: { get: () => controller?.releaseError || releaseError || null },
        });
        throw failure;
      } finally {
        clearTimeout(setupRelease);
      }
    }

    onRetiring(listener) {
      if (this._stopping || this._stopped) { listener(); return () => {}; }
      this._retiringListeners.add(listener);
      return () => this._retiringListeners.delete(listener);
    }

    isRetirementCancellation(error) {
      // Only our intentional cancellation is a scheduler unwind. A transport
      // or guest fault with the same text must retain its original meaning.
      return !!this._retirementCancellation && error === this._retirementCancellation;
    }

    _beginRetiring(reason) {
      const errors = this._retiringErrors || (this._retiringErrors = []);
      if (this._retiringBegun) return errors;
      this._retiringBegun = true;
      this._stopping = true;
      if (!reason) reason = this._retirementCancellation = new Error('Callback owner retired');
      const attempt = fn => { try { fn(); } catch (error) { errors.push(error); } };
      // Remove owned entries before external code can reenter. Each subscriber
      // gets its notification even when an earlier subscriber fails.
      const resources = [...this._dllResourceRequests.values()];
      this._dllResourceRequests.clear();
      const listeners = [...this._retiringListeners];
      this._retiringListeners.clear();
      attempt(() => this.drakanController?.stop('WorkerLink retiring'));
      // Retirement can race an unanswered command. Never certify that its
      // writes stopped merely because the page has stopped awaiting a reply.
      attempt(() => this.writerObservation?.invalidate());
      for (const request of resources) attempt(() => request.controller.abort());
      for (const [seq, pending] of this._pending) {
        if (pending.command === 'retireScopedLoaders') continue;
        this._pending.delete(seq);
        attempt(() => pending.reject(reason));
      }
      for (const listener of listeners) attempt(listener);
      return errors;
    }

    _transportFailed(error) {
      // A dead transport cannot admit work. Keep loader pins, scheduler
      // inventory and active frames owned until their existing cleanup paths
      // run; a crash is not a scoped-loader retirement acknowledgement.
      if (this._transportFailure) return;
      this._transportFailure = error;
      const errors = this._retiringErrors || (this._retiringErrors = []);
      const attempt = fn => { try { fn(); } catch (failure) { errors.push(failure); } };
      // Fence admission before the broker or subscribers can reenter stop().
      this._stopping = true;
      attempt(() => this.broker?.failPublications?.());
      this._beginRetiring(error);
      const readiness = this._readyPromise;
      this._readyPromise = null;
      if (readiness) attempt(() => readiness.reject(error));
      const pending = [...this._pending.values()];
      this._pending.clear();
      for (const request of pending) attempt(() => request.reject(error));
      if (errors.length) throw retirementError([error, ...errors]);
    }

    stop() {
      if (this._stopPromise) return this._stopPromise;
      let resolve, reject;
      const stopping = new Promise((yes, no) => { resolve = yes; reject = no; });
      this._stopPromise = stopping;
      const errors = this._beginRetiring(this._transportFailure);
      // Cache before any callback, and defer the protocol until notification
      // fanout (including reentrant transport failure) has finished.
      Promise.resolve().then(async () => {
        if ((this._scopedLoaderUsed || this._notificationUsed || this._dllLifecycleUsed) && this.worker && !this._loaderRetirementReceipt) {
          let receipt, failure;
          // Lost replies retry the same endpoint retirement identity. A
          // timeout never falls through to killing an owner with retained pins.
          for (let attempt = 0; attempt < 2 && !this._loaderPinsVoided; attempt++) {
            try {
              receipt = await this._ask({ t: 'retireScopedLoaders', endpointIdentity: this.endpointIdentity }, this._loaderRetireTimeout);
              failure = null; break;
            } catch (error) { failure = error; }
          }
          // forceTerminate() (process stop only) voided the pins: no receipt.
          if (this._loaderPinsVoided) return this._terminateAfterLoaderRetirement();
          if (failure) throw failure;
          if (!receipt?.retired || receipt.endpointIdentity !== this.endpointIdentity)
            throw new Error('Scoped loader retirement identity mismatch');
          if ((this._notificationUsed || this._dllLifecycleUsed) && receipt.dllCallbacksRetired !== true)
            throw new Error('DLL notification retirement was not acknowledged');
          this._loaderRetirementReceipt = receipt;
        }
        return this._terminateAfterLoaderRetirement();
      }).catch(error => { errors.push(error); }).then(() => {
        if (this._retiringErrors === errors) this._retiringErrors = [];
        if (!errors.length) { resolve(); return; }
        const error = retirementError(errors);
        this._loaderRetirementFault = error;
        // Logging is also external code. Its failure must not orphan stop().
        try { this.log(`[guest-worker ${this.slot}] retirement failed: ${error.message || error}`); }
        catch (failure) { errors.push(failure); }
        this._stopPromise = null; // explicit retry, without replaying subscribers
        reject(retirementError(errors));
      });
      stopping.catch(() => {});
      return stopping;
    }

    // Process-stop escalation (docs/lifecycle.md "Ownership rule at stop").
    // Only GuestThreadHost.forceRetire calls this, and only the host's stop of
    // the WHOLE process calls that: the pins this Worker holds live in this
    // process's Memory, which is about to be released, so terminating the one
    // agent that could still act on them voids them. A single thread's
    // retirement inside a live process never comes here.
    forceTerminate(reason = new Error('process stopped')) {
      if (this._retirementComplete) return Promise.resolve();
      this._loaderPinsVoided = reason;
      const errors = this._beginRetiring(reason).slice();
      for (const [seq, pending] of this._pending) {
        if (pending.command !== 'retireScopedLoaders') continue;
        this._pending.delete(seq);
        try { pending.reject(reason); } catch (error) { errors.push(error); }
      }
      return this._terminateAfterLoaderRetirement().then(() => {
        if (errors.length) this.log(`[guest-worker ${this.slot}] forced retirement notes: ${retirementError(errors).message}`);
      });
    }

    // pagehide (GuestThreadHost.terminateNow): forceTerminate's rule, but the
    // CPU Worker must be gone before this returns, because a page entering
    // the back/forward cache may never run another task. Browser terminate()
    // is synchronous; a Node Worker's returns a promise, and then this
    // reports false and the caller keeps the asynchronous release.
    terminateNow(reason = new Error('page hidden')) {
      if (this._retirementComplete) return true;
      const worker = this._retiringWorker || this.worker;
      let termination;
      try { termination = worker && worker.terminate(); } catch (_) { return false; }
      this._loaderPinsVoided = reason;
      try { this._beginRetiring(reason); } catch (_) {}
      for (const [seq, pending] of this._pending) {
        if (pending.command !== 'retireScopedLoaders') continue;
        this._pending.delete(seq);
        try { pending.reject(reason); } catch (_) {}
      }
      this._retiringWorker = worker;
      const synchronous = !(termination && typeof termination.then === 'function');
      this._cpuRetirement = Promise.resolve(termination).then(() => this._joinWorkerExit()).then(() => {
        if (this.worker === worker) this.worker = null;
      });
      if (synchronous && this.worker === worker) this.worker = null;
      // The bookkeeping before its first await (writer detach, pending
      // rejections) runs now; the completion flag follows a microtask later.
      this._terminateAfterLoaderRetirement().catch(error =>
        this.log(`[guest-worker ${this.slot}] page-hide retirement notes: ${error && error.message}`));
      return synchronous;
    }

    async _terminateAfterLoaderRetirement() {
      if (this._retirementComplete) return;
      const errors = [];
      const attempt = fn => { try { fn(); } catch (error) { errors.push(error); } };
      const worker = this._retiringWorker || this.worker;
      this._stopped = true;
      attempt(() => this.broker?.detachWriter?.(this.slot, worker));
      attempt(() => this._threadSendWaitRetire?.());
      const readiness = this._readyPromise;
      this._readyPromise = null;
      if (readiness) attempt(() => readiness.reject(new Error(`worker ${this.slot} stopped`)));
      this.waveRegistrations.clear();
      this.midiRegistrations.clear();
      this.midiCallbacks = false;
      this._waveOffer = null;
      if (!this._cpuRetirement) {
        this._retiringWorker = worker;
        this._cpuRetirement = Promise.resolve().then(() => worker && worker.terminate())
          .then(() => this._joinWorkerExit()).then(() => {
          if (this.worker === worker) this.worker = null;
        });
      }
      const termination = this._cpuRetirement;
      if (!this._renderLegacyRetirement) {
        this._renderLegacyRetirement = this._renderLegacyChain.catch(() => {}).then(() =>
          this._renderLegacyEndpoint?.terminate());
      }
      const rendererRetirement = this._renderLegacyRetirement;
      const pending = [...this._pending.values()];
      this._pending.clear();
      for (const p of pending) attempt(() => p.reject(new Error(`worker ${this.slot} stopped`)));
      // Browser terminate() is synchronous; Node returns a promise for the
      // worker's exit. Both must finish before the shared memory is released.
      const results = await Promise.allSettled([termination, rendererRetirement]);
      if (results[0].status === 'rejected') this._cpuRetirement = null;
      if (results[1].status === 'rejected') this._renderLegacyRetirement = null;
      for (const result of results) if (result.status === 'rejected') errors.push(result.reason);
      // A renderer may also write shared memory. Never certify writer
      // quiescence until both physical owners have confirmed termination.
      if (results.every(result => result.status === 'fulfilled'))
        attempt(() => this.broker?.detachWriter?.(this.slot, this._retiringWorker, true));
      if (errors.length) throw retirementError(errors);
      this._retirementComplete = true;
    }

    _onMessage(msg) {
      if (msg.t === 'drakanObserverComplete' || msg.t === 'drakanObserverUnknown') return;
      if (this._stopped) return;
      if (msg.t === 'sliceDone' && msg.perfDelta) root.WinePerf?.addGuestSample(msg.perfDelta);
      if (this.typedTiming && ['rpc', 'glBatch', 'advanceGuestTime', 'sliceDone'].includes(msg.t))
        this.typedTiming.host.record(msg.t === 'sliceDone' ? 'slice-reply' : 'message-receive',
          msg.t, msg.timingId || msg.seq || 0, msg.t === 'sliceDone' ? msg.eip : this.slot, msg.blocks || 0);
      switch (msg.t) {
        case 'dllResources': {
          if (msg.endpointIdentity !== this.endpointIdentity || this._stopping) break;
          const request = this._dllResourceRequests.get(msg.resourceId);
          if (!request || request.started) break;
          request.started = true;
          Promise.resolve().then(() => {
            if (request.controller.signal.aborted) throw new Error('Callback owner retired');
            return request.callback(request.configs, msg.results, { signal: request.controller.signal });
          }).then(() => reply(), error => reply(String(error && error.message || error)));
          const reply = error => {
            if (this._stopping || !this.worker || this._dllResourceRequests.get(msg.resourceId) !== request) return;
            this.worker.postMessage({ t: 'dllResourcesResult', endpointIdentity: this.endpointIdentity,
              lookup: msg.lookup, error });
          };
          break;
        }
        case 'dllLookup': {
          if (msg.endpointIdentity !== undefined && msg.endpointIdentity !== this.endpointIdentity) break;
          Promise.resolve().then(() => {
            if (this._stopping) throw new Error('Callback owner retired');
            if (!this.findDll) throw new Error('Worker DLL resolver is unavailable');
            return this.findDll(msg.fileName, msg.fullName);
          }).then(bytes => {
            if (!this._stopping && this.worker) this.worker.postMessage({
              t: 'dllLookupResult', endpointIdentity: this.endpointIdentity, lookup: msg.lookup, bytes: bytes || null,
            });
          }, error => {
            if (!this._stopped && this.worker) this.worker.postMessage({
              t: 'dllLookupResult', endpointIdentity: this.endpointIdentity, lookup: msg.lookup, error: String(error && error.message || error),
            });
          });
          break;
        }
        case 'threadStackAllocated':
          if (msg.endpointIdentity !== this.endpointIdentity) break;
          this.stackMapped = msg.stackMapped >>> 0;
          this.stackBase = msg.stackBase >>> 0;
          this.stackTop = msg.stackTop >>> 0;
          break;
        case 'dllMapped':
          if (this.onDllMapped) this.onDllMapped(msg.record);
          break;
        case 'dllRetired':
          if (this.onDllRetired) this.onDllRetired(msg.record);
          break;
        case 'renderLegacy':
          this._forwardRenderLegacy(msg.message);
          break;
        case 'dllLoaderLog':
          this.log(`[guest-worker ${this.slot}] ${msg.message}`);
          break;
        case 'ready':
          this.midiCallbacks = msg.midiCallbacks === true;
          this.log(`[guest-worker ${this.slot}] instantiated: ${msg.exports} exports, ${msg.imports} brokered imports`);
          if (this._readyPromise) this._readyPromise.resolve(msg);
          this._readyPromise = null;
          break;
        case 'rpc':
          // A blocking host call. The worker is parked in Atomics.wait until
          // this returns, so it must not be deferred. The slot names which
          // control block to read — with N threads there are N of them.
          //
          // The hooks tell the scheduler WHICH guest thread is inside the host
          // right now, which is the only way an import like ExitThread can know
          // who called it: it takes no handle, and in this mode the caller is not
          // on this thread at all. Serving is synchronous, so the answer cannot
          // go stale mid-call.
          if (this.onRpc) this.onRpc(this.slot);
          try {
            this.broker.serveRpc(msg.slot === undefined ? this.slot : msg.slot, msg.waitEntry, msg.inputWitness, this.endpointIdentity,
              this.typedTiming ? { recorder: this.typedTiming.host,
                // This is reported metadata, not an authenticated request join.
                // Endpoint identity comes from this transport, never its echo.
                reportedWaitId: Number.isInteger(msg.timingId) && msg.timingId > 0 && msg.timingId <= 0x7ffffffe ? msg.timingId : 0,
              } : undefined);
          } finally {
            if (this.onRpcEnd) this.onRpcEnd(this.slot);
          }
          break;
        case 'glBatch':
          if (this.onRpc) this.onRpc(this.slot);
          try {
            this.broker.serveGlBatch(msg);
          } finally {
            if (this.onRpcEnd) this.onRpcEnd(this.slot);
          }
          break;
        // stop() closes the shared publication queue before it retires the
        // links, so a publication that lands during teardown finds it closed.
        // That is the shutdown itself, not a transport fault: failing the
        // transport here rejected the pending loader retirement, the guest
        // runtime was never retired, and the closed app's 512MB stayed pinned.
        case 'renderPublished':
          Promise.resolve(this.broker.drainPublications()).catch(error=>{
            if(this._stopping)return;
            this.log(`[render publication] ${error.stack||error}`);
            this._transportFailed(error);
          });
          break;
        case 'call':
          this.broker.serveCall(msg);
          break;
        case 'calls':
          this.broker.serveCalls(msg);
          break;
        case 'advanceGuestTime': {
          // The Worker is synchronously parked on its RPC control slot. Update
          // the host's authoritative clock first, then publish that exact value
          // and wake it so DllMain's next GetTickCount observes the Sleep.
          const delta = Math.floor(Math.min(
            0x7FFFFFFF, Math.max(0, Number(msg.ms) || 0)));
          let tick;
          if (this.onAdvanceGuestTime) {
            try { tick = this.onAdvanceGuestTime(delta); }
            catch (error) {
              this.log(`[guest-worker ${this.slot}] clock advance failed: ${error.message || error}`);
            }
          }
          if (!Number.isFinite(tick)) {
            const pub = RPC.views(this.memory, 0).pub;
            tick = (Atomics.load(pub, RPC.SLOT.TICK) + delta) & 0x7FFFFFFF;
          }
          this.broker.serveClockAdvance(
            msg.slot === undefined ? this.slot : msg.slot, tick, this.endpointIdentity);
          break;
        }
        case 'midiRegistered':
        case 'waveRegistered': {
          const r = msg.registration;
          if (r && Number.isSafeInteger(r.generation) && r.generation > 0)
            (msg.t === 'midiRegistered' ? this.midiRegistrations : this.waveRegistrations)
              .set(r.handle >>> 0, Object.freeze({...r}));
          break;
        }
        case 'midiRetired':
        case 'waveRetired': {
          const registrations = msg.t === 'midiRetired' ? this.midiRegistrations : this.waveRegistrations;
          const r = msg.registration, live = r && registrations.get(r.handle >>> 0);
          if (live && live.generation === r.generation) registrations.delete(r.handle >>> 0);
          break;
        }
        case 'nestedWaitBegin':
        case 'nestedWaitEnd':
          if (this.onNestedWait) this.onNestedWait(msg.t === 'nestedWaitBegin', msg);
          break;
        case 'error': {
          const error = Object.assign(new Error(msg.message), msg.details || {});
          error.workerSlot = this.slot;
          error.stage = msg.stage;
          if (error.callbackReservation) {
            const pending = this._pending.get(msg.seq);
            error.exportRequest = {
              endpointIdentity: this.endpointIdentity, slot: this.slot, seq: msg.seq,
              command: pending?.command || msg.stage,
              exportName: pending?.exportName || error.callbackReservation.exportName,
              pending: !!pending, retiring: !!this._stopping, stopped: !!this._stopped,
              issuerStack: pending?.clearYieldIssuer?.stack || null,
            };
          }
          this.log(`[guest-worker ${this.slot}] ${msg.stage}: ${msg.message}`);
          // init has a separate readiness reply, without an _ask sequence.
          // Preserve its actual attachment/instantiate error instead of
          // leaving startup pending until the unrelated readiness deadline.
          if (msg.stage === 'init' && msg.seq === undefined && this._readyPromise) {
            this._readyPromise.reject(error);
            this._readyPromise = null;
          }
          if (msg.details) this.log(`[guest-worker ${this.slot}] error details: ${JSON.stringify({
            ...msg.details, ...(error.exportRequest ? { exportRequest: error.exportRequest } : {}),
          })}`);
          if (msg.seq !== undefined) {
            const pending = this._pending.get(msg.seq);
            this._pending.delete(msg.seq);
            if (pending) pending.reject(error);
            break;
          }
          for (const [, p] of this._pending) p.reject(error);
          this._pending.clear();
          break;
        }
        case 'writerRegistered':
          // Unsolicited, and not ours: the broker's watchWriter listener on
          // this Worker (attached above) validates the writer row. Logging it as an
          // "unexpected message" only read like a fault in the exit log.
          break;
        default: {
          // Every other reply is an answer to an _ask, matched by seq. Listing
          // the message names here as well was pure duplication — a new message
          // type meant editing two places and getting "unexpected message" if
          // you forgot.
          const p = msg.seq !== undefined ? this._pending.get(msg.seq) : null;
          if (p) { this._pending.delete(msg.seq); p.resolve(msg); }
          else this.log(`[guest-worker ${this.slot}] unexpected message ${msg.t}`);
        }
      }
    }

    _forwardRenderLegacy(message) {
      if (!this.worker) return;
      if (message?.t === 'init' && message.control)
        this._renderLegacyControl = new Int32Array(message.control);
      const fail = error => {
        // The guest may be parked inside Encoder._waitFor and cannot service
        // a message event. Publish its existing shared error flag as well.
        if (this._renderLegacyControl) {
          const stream = NODE_WT ? require('./d3d-command-stream') : root.D3DCommandStream;
          Atomics.store(this._renderLegacyControl, stream.CTRL.ERROR, 1);
          Atomics.notify(this._renderLegacyControl, stream.CTRL.READY);
          Atomics.notify(this._renderLegacyControl, stream.CTRL.COMPLETED);
        }
        this.log(`[render ${this.slot}] ${error.message || error}`);
        this.worker?.postMessage({ t: 'renderLegacyEvent',
          message: { t: 'error', error: error.message || String(error) } });
      };
      this._renderLegacyChain = this._renderLegacyChain.then(async () => {
        if (!this._renderLegacyEndpoint) {
          if (!this.createRenderEndpoint) throw new Error('Shared render endpoint factory unavailable');
          // Software-GL records only: D3DIM never reaches this endpoint (it is
          // the WAT GPU stream producer), so it has no GPU backend or frames.
          const endpoint = await this.createRenderEndpoint({ api: 'legacy' });
          this._renderLegacyEndpoint = endpoint;
          endpoint.addEventListener('message', event => {
            this.worker?.postMessage({ t: 'renderLegacyEvent', message: event.data });
          });
          endpoint.addEventListener('error', fail);
          await endpoint.ready;
        }
        // Completion belongs to the shared Encoder control block. Only port
        // initialization is awaited here, never a draw or batch fence.
        this._renderLegacyEndpoint.postMessage(message);
      });
      this._renderLegacyChain.catch(fail);
      return this._renderLegacyChain;
    }

    _ask(msg, timeoutMs) {
      if (this._transportFailure) return Promise.reject(this._transportFailure);
      if (this.birthIdentityChanged()) {
        this.writerObservation?.invalidate();
        return Promise.reject(new Error(`worker ${this.slot} binding changed after birth`));
      }
      if (this._stopping && msg.t !== 'retireScopedLoaders')
        return Promise.reject(this._retirementCancellation || new Error('Callback owner retired'));
      // These commands can now await NE source I/O inside the owning callback.
      // Stop must cancel and join that owner before terminating its Worker.
      if (['slice', 'serviceDllYield', 'loadLibrary', 'comLoadDll'].includes(msg.t)) this._dllLifecycleUsed = true;
      // Snapshot commands take their own (negative) sequence: the RPC seq is
      // saved state (a parked wait's reply carries it), so neither a save nor
      // an adopt may advance it.
      const seq = msg.t === 'snapshotSave' || msg.t === 'snapshotAdopt' || msg.t === 'xlatProbe' ? -(this._snapSeq = (this._snapSeq || 0) + 1) : ++this._seq;
      const observation = this.writerObservation;
      const writerTicket = observation?.begin();
      const handoff = observation ? (typeof require === 'function' && NODE_WT
        ? require('./render-worker') : root.RenderWorker).CommandWriterHandoff.create(
          observation, writerTicket, this.endpointIdentity, seq) : null;
      if (msg.t === 'callExport' && !/^(get_|guest_read|guest_write)/.test(msg.name || ''))
        observation?.invalidateVersions();
      if (['boot', 'initGuestThread', 'serviceDllYield', 'loadLibrary', 'comLoadDll',
        'scopedThreadSendLoader', 'retireScopedLoaders', 'loadDlls', 'loadWin16Dlls'].includes(msg.t)) observation?.invalidateVersions?.();
      // Retain the issuer across the transport gap only for the ambiguous
      // unscoped continuation. Format its stack only if the endpoint rejects.
      const clearYieldIssuer = msg.t === 'callExport' && msg.name === 'clear_yield'
        ? new Error('Host clear_yield issuer') : null;
      return new Promise((resolve, reject) => {
        let t;
        const expire = () => {
          // The Worker is parked on the rendering side: on an import this
          // page accepted and has not answered yet (typically a GL batch whose
          // first wglCreateContext is still compiling on the render Worker,
          // minutes on a software GPU), or in a GPU stream doorbell SYNC wait
          // on that Worker. The renderer is the late party, and both waits
          // fail on their own if it dies. Declaring the guest Worker dead here
          // turned a slow first frame into a permanent hang.
          if (this._pending.has(seq) && this.broker?.awaitingHost?.(this.slot)) {
            t = setTimeout(expire, timeoutMs || 30000);
            return;
          }
          if (this._pending.delete(seq)) {
            this._writerAmbiguous = true;
            observation?.invalidate();
            // The command may still be executing. Keep the ticket live;
            // a timeout is not worker completion, even after a late reply.
            reject(new Error(`worker ${this.slot} did not answer ${msg.t} in ${timeoutMs || 30000}ms`));
          }
        };
        t = setTimeout(expire, timeoutMs || 30000);
        this._pending.set(seq, {
          command: msg.t,
          exportName: msg.t === 'callExport' ? msg.name : undefined, clearYieldIssuer,
          resolve: v => {
            clearTimeout(t);
            try { handoff?.close(); observation?.end(writerTicket); resolve(v); }
            catch (error) { this._writerAmbiguous = true; observation?.invalidate(); reject(error); }
          },
          reject: e => {
            clearTimeout(t); this._writerAmbiguous = true;
            try { observation?.invalidate(); } finally { reject(e); }
          },
        });
        try {
          if (msg.t === 'slice') this.typedTiming?.host.record('slice-post', 'slice', seq, 0, msg.steps);
          this.worker.postMessage(Object.assign({}, msg, { seq,
            commandWriterHandoff: handoff?.descriptor() }));
          // A slice is only ever posted to an idle Worker; anything else may
          // find it parked in a local message wait (see guest-worker.js).
          // Snapshot commands only reach a parked Worker (snapshotQuiesce) and
          // must not change shared memory: MAIL is saved with it.
          if (msg.t !== 'slice' && msg.t !== 'snapshotSave' && msg.t !== 'snapshotAdopt' && msg.t !== 'xlatProbe' &&
              this.memory && RPC.bumpMail) RPC.bumpMail(this.memory, this.slot);
        } catch (error) {
          // postMessage throws synchronously when even one nested field cannot
          // be structured-cloned. Do not leave the request (and its long DLL
          // loader timer) pending after the browser has already rejected it.
          const pending = this._pending.get(seq);
          this._pending.delete(seq);
          const detail = error && error.message ? error.message : String(error);
          pending.reject(new Error(`worker ${this.slot} could not post ${msg.t}: ${detail}`));
        }
      });
    }

    timingSnapshot() {
      return this.typedTiming ? { enabled: true, endpointIdentity: this.endpointIdentity, slot: this.slot,
        names: this.broker.names.slice(), host: this.typedTiming.host.snapshot(), worker: this.typedTiming.worker.snapshot(),
        publications: this.broker.clockTimingSnapshot() }
        : { enabled: false, status: 'UNKNOWN', reason: 'not armed' };
    }

    async observeHeroes3Walk(action, options) {
      const endpoint = this.endpointIdentity, worker = this.worker;
      if (!this.heroes3WalkObservation) throw new Error('Heroes III walk observation was not enabled at Worker creation');
      const result = await this._ask({t: 'heroes3WalkObservation', endpointIdentity: endpoint, action, options});
      if (this.slot !== 0 || result.slot !== 0 || this.endpointIdentity !== endpoint || this.worker !== worker || result.endpointIdentity !== endpoint ||
          this._stopping || this._stopped)
        throw new Error('Heroes III walk observation endpoint replaced');
      return result;
    }

    setWriterObservation(observation) {
      if (this._pending.size || this._readyPromise || this._stopping || this._stopped || this._writerAmbiguous ||
          this.birthIdentityChanged())
        throw new Error('writer observation requires an idle live WorkerLink');
      if (observation && (observation.kind !== 'd3dim-writer-epoch-v1' ||
          typeof observation.begin !== 'function' || typeof observation.end !== 'function'))
        throw new TypeError('writer epoch required');
      if (this.writerObservation && this.writerObservation !== observation)
        this.writerObservation.invalidate();
      this.writerObservation = observation;
    }

    // Call one export on this worker's instance. Async by necessity: the main
    // thread cannot block on a worker (Atomics.wait is forbidden here), which is
    // why every main-side use of a guest export has to be restructured rather
    // than proxied. There are only a handful, and they are enumerated.
    async callExport(name, ...args) {
      const r = await this._ask({ t: 'callExport', name, args });
      if (r.missing) throw new Error(`guest instance has no export ${name}`);
      return r.value;
    }

    // Arm only the actual CPU instance, explicitly after loader initialization.
    // Returned synchronous accessor pins this endpoint, memory and Worker.
    async armQuake2Writer({limit = 0} = {}) {
      if (this.slot !== 0 || this._stopped || this._stopping || this._transportFailure || this._writerAmbiguous) throw Error('owning writer unavailable');
      if (!Number.isInteger(limit) || limit < 0 || limit > 2147483647) throw Error('bounded writer limit');
      const memory = this.memory, buffer = memory.buffer, worker = this.worker, module = this.module, endpoint = this.endpointIdentity;
      const receipt = await this._ask({t:'armQuake2Writer', endpointIdentity:this.endpointIdentity, limit});
      if (this.memory !== memory || memory.buffer !== buffer || this.worker !== worker || this.module !== module || this.endpointIdentity !== endpoint ||
          this._stopped || this._stopping || this._transportFailure || this._writerAmbiguous || receipt.endpointIdentity !== this.endpointIdentity)
        throw Error('owning writer replaced during arm');
      const words = new Int32Array(buffer, receipt.pointer, 22);
      let closed = false;
      const snapshot = () => {
        if (closed) throw Error('owning writer closed');
        if (this.memory !== memory || memory.buffer !== buffer || this.worker !== worker || this.module !== module || this.endpointIdentity !== endpoint ||
            this._stopped || this._stopping || this._transportFailure || this._writerAmbiguous) throw Error('owning writer retired/replaced');
        const sequence = Atomics.load(words, 0);
        if (sequence & 1 || sequence >= 2147483644) throw Error('owning writer busy/sequence exhausted');
        const raw = Array.from({length:21}, (_, i) => Atomics.load(words, i + 1) >>> 0);
        if (Atomics.load(words, 0) !== sequence) throw Error('owning writer torn snapshot');
        if (raw[2] !== receipt.generation) throw Error('owning writer rearmed');
        return raw;
      };
      return Object.freeze({receipt:Object.freeze({...receipt}), memory, buffer, worker, link:this, snapshot,
        close: () => {
          closed = true;
          return this._ask({t:'closeQuake2Writer', endpointIdentity:this.endpointIdentity, generation:receipt.generation});
        }});
    }

    releaseMainMessagePoint() {
      return this._ask({ t: 'releaseMainMessagePoint' }).then(({ t, seq, ...result }) => result);
    }

    // One logical offer per exact WorkerLink. Retrying ambiguity keeps its token.
    // The scheduler still owns all run()/slice execution after acceptance.
    async offerWaveCallback(registration, waveHdr, timeoutMs = 1000, cancelled = false, midiMessage) {
      if (!this.worker) return {status:'retired'};
      const pending=this._waveOffer;
      const midi = registration.kind === 'midi';
      const live=pending ? pending.registration : (midi ? this.midiRegistrations : this.waveRegistrations).get(registration.handle >>> 0);
      if (!live || live.generation!==registration.generation ||
          live.callback!==registration.callback || live.instance!==registration.instance ||
          live.kind!==registration.kind)
        return {status:'retired'};
      const signature=[midi?'midi':'wave',live.handle,live.generation,live.callback,live.instance,waveHdr>>>0,
        midi?midiMessage:0].join(':');
      if (this._waveOffer && this._waveOffer.signature!==signature) return {status:'busy'};
      if (!this._waveOffer) this._waveOffer={token:++this._waveToken,signature,worker:this.worker,registration:live};
      const offer=this._waveOffer;
      if (offer.pending) return {status:'busy'};
      offer.pending=true;
      try {
        const result=await this._ask({t:'waveCallback',token:offer.token,registration:live,waveHdr:waveHdr>>>0,
          ...(midi ? {midiMessage} : {}),cancelled:cancelled===true},timeoutMs);
        if (this.worker!==offer.worker) return {status:'retired'};
        if (['accepted','busy','retired','invalid','expired','stale-token','token-conflict'].includes(result.status)) this._waveOffer=null;
        return result;
      } catch(error) {
        // The owner may already have entered the callback. Same token only.
        return {status:this.worker===offer.worker?'ambiguous':'retired',error:String(error.message||error),token:offer.token};
      } finally {offer.pending=false;}
    }

    async readExports(names) {
      const r = await this._ask({ t: 'readExports', names });
      return r.values;
    }

    // Pull retained evidence from the owning Worker, including its retired
    // snapshot after reinit. Never reconstruct it from shared main memory.
    readQuake2LoadObservation() {
      return this._ask({ t: 'quake2LoadObservation' });
    }

    // Run one slice and report where the guest ended up.
    // `sync` carries process-wide state that lives in per-instance globals (the
    // thunk cursor, the DLL count). It rides along with the slice so keeping N
    // instances agreeing costs no extra round trips.
    async slice(steps, sync, localSleep, retryYield9 = false) {
      const message = localSleep ? { t: 'slice', steps, sync, localSleep }
        : { t: 'slice', steps, sync };
      if (retryYield9) message.retryYield9 = true;
      const postAt = performance.now();
      if (this._sliceReplyAt) this.sliceStats.gapMs += postAt - this._sliceReplyAt;
      const r = await this._ask(message, 60000);
      this._sliceReplyAt = performance.now();
      this.sliceStats.roundTripMs += this._sliceReplyAt - postAt;
      this.sliceStats.slices++;
      this.sliceStats.guestMs += r.ms || 0;
      // Why each slice ended (0 = budget or plain return, else $yield_reason;
      // 's' = a Sleep yield). Many near-empty slices a second is the cost to
      // look for in this mode — each is a full rendezvous — and this says
      // which wait is making them.
      const why = r.sleepYielded ? 's' : String(r.yield | 0);
      this.sliceStats.ends[why] = (this.sliceStats.ends[why] || 0) + 1;
      if (r.rpc) {
        this.sliceStats.rpcSync = r.rpc.sync;
        this.sliceStats.rpcAsync = r.rpc.async;
        this.sliceStats.rpcLocal = r.rpc.local;
        this.sliceStats.rpcWaitMs = r.rpc.waitMs || 0;
        // --rpc-census: { import: [blocking calls, ms waited] } since start.
        if (r.rpc.byName) this.sliceStats.rpcByName = r.rpc.byName;
        // GPU stream doorbell kicks this thread served without the page.
        if (r.rpc.gps) this.sliceStats.gps = r.rpc.gps;
      }
      if (r.d3d) this.d3dStats = r.d3d;
      return r;
    }

    // Set this instance up as guest thread `tid`: identity, PE metadata, stack,
    // TIB and entry point. Every value is computed on the main thread (the heap
    // and the shared cursors live in the shared memory both sides see) and every
    // export call happens over there, where the instance is.
    initGuestThread(spec) {
      this._notificationUsed = true;
      return this._ask(Object.assign({ t: 'initGuestThread', terminalTransferDiagnostics: this.terminalTransferDiagnostics }, spec));
    }

    // Snapshot S8: this Worker's SNAP ({reason} when it holds a resource a
    // SNAP does not carry), and the adopt that puts one into a fresh Worker.
    snapshotSave(probe = false) { return this._ask({ t: 'snapshotSave', probe }); }
    snapshotAdopt(snap, xlat = null, { replaceParked = false } = {}) {
      return this._ask({ t: 'snapshotAdopt', snap, endpointIdentity: this.endpointIdentity,
        replaceParked, ...(xlat ? { xlat } : {}) });
    }
    // A retranslating load: this fresh Worker's policy under this run's
    // inherited setters (guest-worker.js xlatProbe), before memory restore.
    async xlatProbe(wasmGlobals) { return (await this._ask({ t: 'xlatProbe', wasmGlobals })).policy; }

    // Satisfy a wait this instance is parked on: set EAX, drop the stdcall
    // frame, and resume at the return address. The return-address heuristic
    // needs both the exports and linear memory, so it runs worker-side.
    completeWait(result, waitStackBytes, waitToken, namedWaitSequence) {
      return this._ask({ t: 'completeWait', result, waitStackBytes, waitToken, namedWaitSequence });
    }
    reserveThreadSendWait(waitToken) { return this._ask({ t: 'reserveThreadSendWait', waitToken }); }
    cancelThreadSendWait(waitToken) {
      const record = this.threadSendWaitResults?.get(waitToken.frameToken + ':' + waitToken.waitEpoch);
      if (record && ['consumed', 'delivered', 'faulted'].includes(record.phase)) {
        return Promise.resolve({ cancelled: false, consumed: true });
      }
      return this._ask({ t: 'cancelThreadSendWait', waitToken });
    }

    scopedThreadSendYield(token, finish = false) {
      return this._ask({ t: 'scopedThreadSendYield', token, finish });
    }
    scopedThreadSendLoader(token, request) {
      this._scopedLoaderUsed = true;
      return this._ask({ t: 'scopedThreadSendLoader', endpointIdentity: this.endpointIdentity, token, request }, 120000);
    }

    completeThreadSend(result) {
      return this._ask({ t: 'completeThreadSend', result });
    }
    beginProcessSendWait() { return this._ask({ t: 'beginProcessSendWait' }); }
    async completeProcessSendWait(waitToken, result) {
      const message = { t: 'completeProcessSendWait', waitToken, result };
      try { return await this._ask(message); }
      catch (error) {
        if (this._stopped) throw error;
        return this._ask(message);
      }
    }

    dispatchThreadSend(args) {
      return this._ask(Object.assign({ t: 'dispatchThreadSend' }, args), 60000);
    }

    async resumeThreadSendDispatch(nestedResult, frameToken, waitEpoch, lastError) {
      const msg = { t: 'resumeThreadSendDispatch', frameToken, waitEpoch, lastError };
      if (nestedResult !== undefined) msg.nestedResult = nestedResult;
      let result;
      try { result = await this._ask(msg, 60000); }
      catch (error) {
        if (waitEpoch === undefined || this._stopped) throw error;
        result = await this._ask(msg, 60000); // same resume identity after ambiguous reply
      }
      if (!result.ownershipMismatch && !result.waitPending && this.threadSendWaitResults) {
        for (const [key, record] of this.threadSendWaitResults) {
          if (record.token.frameToken === frameToken && record.phase === 'delivered') this.threadSendWaitResults.delete(key);
        }
      }
      return result;
    }
    acknowledgeThreadSendResume(frameToken, waitEpoch) {
      return this._ask({ t: 'acknowledgeThreadSendResume', frameToken, waitEpoch });
    }

    resumeThreadSendMessageWait(hostInput, waitToken) {
      return this._ask({ t: 'resumeThreadSendMessageWait', hostInput: !!hostInput, waitToken }, 60000);
    }

    abortThreadSendDispatch(restore = true, frameToken) {
      return this._ask({ t: 'abortThreadSendDispatch', restore, frameToken }, 60000);
    }

    syncThunks(thunkEnd, numThunks) {
      return this._ask({ t: 'syncThunks', thunkEnd, numThunks });
    }
  }

  class GuestThreadHost {
    writerObservationState() {
      const retiring = [...(this._retirementLinks || [])];
      const participants = new Set([this.link, ...this.threadLinks.values(), ...this._startingLinks, ...retiring]);
      participants.delete(null); participants.delete(undefined);
      return { stopped: !!this._stopped, hostWrites: this._hostWritesInFlight || 0,
        starting: [...this._startingLinks].map(link => link.endpointIdentity),
        retiring: retiring.map(link => link.endpointIdentity),
        links: [...participants].map(link => ({ slot: link.slot, endpoint: link.endpointIdentity,
          lifecycle: link.workerLifecycle(),
          birthIdentityChanged: link.birthIdentityChanged(),
          pending: [...link._pending].map(([seq, p]) => ({ seq, command: p.command, exportName: p.exportName })),
          ready: !!link._readyPromise, stopping: !!link._stopping, stopped: !!link._stopped,
          ambiguous: !!link._writerAmbiguous, transportFailure: !!link._transportFailure })) };
    }

    async attachWriterObservationAtBoundary(observation, { threads, timeoutMs, validateOwner }) {
      // The caller holds MAIN and free-run scheduler continuations. Outstanding
      // RPC/callback/bootstrap work must still run normally to its own boundary.
      // Never attach an epoch to a command that has already been dispatched.
      const main = this.link, memory = this.memory, module = this.module;
      const original = new Set([main, ...this.threadLinks.values(), ...this._startingLinks].filter(Boolean));
      const identity = new Map([...original].map(link => [link,
        { worker: link.worker, memory: link.memory, module: link.module,
          endpoint: link.endpointIdentity, slot: link.slot }]));
      const sameParticipants = () => {
        const current = new Set([this.link, ...this.threadLinks.values(), ...this._startingLinks].filter(Boolean));
        return this.link === main && this.memory === memory && this.module === module &&
          current.size === original.size && [...this.threadLinks].every(([slot, link]) => slot === link.slot) &&
          [...current].every(link => {
            const old = identity.get(link);
            return old && old.worker === link.worker && old.memory === link.memory &&
              old.module === link.module && old.endpoint === link.endpointIdentity && old.slot === link.slot &&
              !link._stopping && !link._stopped && !link._writerAmbiguous && !link._transportFailure;
          });
      };
      const deadline = performance.now() + timeoutMs;
      for (;;) {
        const state = this.writerObservationState();
        const ownerChanged = !sameParticipants();
        if (ownerChanged || state.stopped || state.links.some(l => l.stopping || l.stopped || l.ambiguous || l.transportFailure || l.birthIdentityChanged)) {
          const error = new Error('writer participant retired/replaced during observation boundary');
          error.participants = state; throw error;
        }
        validateOwner();
        if (!state.hostWrites && !state.starting.length &&
            state.links.every(l => !l.pending.length && !l.ready) &&
            !threads._spawningWorkers && ![...threads.threads.values()].some(t =>
              t.inFlight || t.freeRunPending || t.importRetryPreparing)) {
          // Both setters execute synchronously: no command or callback can
          // enter between the last guard and installation on every participant.
          this.setWriterObservation(observation);
          threads.setWriterObservation(observation);
          return { state, sameParticipants };
        }
        if (performance.now() >= deadline) {
          const error = new Error('all-writer observation boundary timed out');
          error.participants = state; throw error;
        }
        await new Promise(resolve => setTimeout(resolve, 1));
      }
    }

    setWriterObservation(observation) {
      const links = [this.link, ...this.threadLinks.values()].filter(Boolean);
      if (this._stopped || this._hostWritesInFlight || this._startingLinks.size || this._retirementLinks?.size ||
          links.some(link => link._pending.size || link._readyPromise || link._stopping || link.birthIdentityChanged()))
        throw new Error('writer observation requires an idle live GuestThreadHost');
      for (const link of links) link.setWriterObservation(observation);
      if (this.writerObservation && this.writerObservation !== observation)
        this.writerObservation.invalidate();
      this.writerObservation = observation;
    }

    constructor(opts) {
      this.memory = opts.memory;
      this.writerObservation = null;
      this.module = opts.module;
      this.cpuService = opts.cpuService || null;
      this.drakanModuleBytes = opts.drakanModuleBytes || null;
      this.quake2LoadObservation = opts.quake2LoadObservation === true;
      this.heroes3WalkObservation = opts.heroes3WalkObservation === true;
      this.terminalTransferDiagnostics = opts.terminalTransferDiagnostics === true;
      this.quake2NativeWriteObservation = opts.quake2NativeWriteObservation === true;
      this.sigs = opts.sigs;
      this.hostImports = opts.hostImports;      // the real table, from createHostImports
      this.workerUrl = opts.workerUrl || 'lib/guest-worker.js';
      this.log = opts.log || (() => {});
      this.findDll = opts.findDll || null;
      this.onDllMapped = opts.onDllMapped || null;
      this.onDllRetired = opts.onDllRetired || null;
      this.tickMs = opts.tickMs || (() => Date.now());
      this.advanceGuestTime = opts.advanceGuestTime || null;
      this.threadSendYieldResolver = opts.threadSendYieldResolver || null;
      this.threadManager = null;
      // A function slot => import table, when each thread wants its own (the CLI
      // tags every log line with the thread's tid). Falls back to the one shared
      // table, which is what the browser has.
      this.hostImportsForSlot = opts.hostImportsForSlot || null;
      // Imports whose page implementation is a constant (marked
      // `constantResult`, e.g. host-window's unarmed check_input_token):
      // a Worker answers them itself. Only for one shared table; per-slot
      // tables could differ by thread.
      this.constantImports = {};
      if (!this.hostImportsForSlot && this.hostImports) {
        for (const [name, fn] of Object.entries(this.hostImports)) {
          if (typeof fn === 'function' && Number.isInteger(fn.constantResult)) this.constantImports[name] = fn.constantResult;
        }
      }
      // cs_released (LeaveCriticalSection's final release, 09a-handlers3-sync)
      // asks the page's ThreadManager whether a cooperative instance is parked
      // on the section. Every guest this host runs belongs to a ThreadManager
      // whose workerBackend is this host (host.js, test/run.js), and there
      // criticalSectionReleased answers 0 without looking: each waiter is a
      // real Worker on the section's atomics. So the Worker answers it.
      // Heroes III's Threads main made ~3,000 of these round trips a second,
      // all 0 (scratch/runs/20261214T2205Z-h3-pacing).
      if (this.hostImports && typeof this.hostImports.cs_released === 'function') this.constantImports.cs_released = 0;
      // CLI mode: the guest's MAIN thread stays in-process and only CreateThread
      // threads get Workers. Slot 0 has no worker then, so PE metadata is read
      // from the local instance instead — a getter, because run.js does not have
      // the instance yet when this is constructed.
      //
      // This is NOT the browser's shape and is not pretending to be: there the
      // main thread is a Worker too. What it does buy is real coverage of the
      // shared-memory locks, the per-thread RPC blocks and the worker scheduler
      // from a headless test, plus one thing the browser cannot check — that no
      // WAT lock is ever held across a host import, since here the main thread
      // both runs guest code and serves the workers' RPC.
      this.localMainExports = opts.localMainExports || null;
      // 0 disables the clock interval: the CLI's guest clock is derived from the
      // batch counter, not from the wall clock, so it publishes by hand.
      this.clockIntervalMs = opts.clockIntervalMs === undefined ? 4 : opts.clockIntervalMs;
      this.snapshotClock = !!opts.snapshotClock;
      this.logicalWriterRegistry = !!opts.logicalWriterRegistry;
      // Count brokered calls per thread, for --rpc-census. See the broker.
      this.countCalls = !!opts.countCalls;
      this.espExpect = opts.espExpect || null;
      this.forwardGuestLogs = forwardGuestLogsFrom(opts);
      this.dxTraceLocal = !!opts.dxTraceLocal;
      this.d3dRenderWorker = !!opts.d3dRenderWorker;
      this.sharedRenderWorker = !!opts.sharedRenderWorker;
      this.createRenderEndpoint = opts.createRenderEndpoint;
      this.d3dimGpu = !!opts.d3dimGpu;
      this.d3dimLazySync = opts.d3dimLazySync !== false;
      this.broker = null;
      this.renderPublication = this.sharedRenderWorker && !this.localMainExports
        ? new SharedArrayBuffer(64 + 4 * 1024 * 1024) : null;
      this.link = null;                         // slot 0 — the guest's main thread
      this.threadLinks = new Map();             // slot → WorkerLink, one per guest thread
      this._startingLinks = new Set();
      this._stopped = false;
      this._stopPromise = null;
      this.slotTid = new Map();                 // slot → guest tid, for per-slot tables
      this._nextSlot = 1;
      // RPC slots of fully retired threads, reused before _nextSlot grows
      // (issue #43). The broker generation-tags each reuse (retireSlot).
      this._freeSlots = [];
      // These counters/stacks and _localLink share this host's lifetime. Never
      // recreate just the link or reset its token counter with frames alive.
      this._localSendFrames = [];
      this._localSendWaits = new ThreadSendWaits(this._localSendFrames);
      this._nestedWaitActive = 0;
      this._nestedWaitPump = null;
      this._localLink = this.localMainExports ? {
        releaseMainMessagePoint: async () => {
          if (this._stopped) throw new Error('Local callback owner retired');
          return this._localSendWaits.releaseMainMessagePoint(this.localMainExports());
        },
        beginProcessSendWait: async () => this._localSendWaits.beginRootSend(this.localMainExports()),
        completeProcessSendWait: async (token, result) => this._localSendWaits.completeRootSend(token, result, this.localMainExports()),
        completeThreadSend: async result => {
          if (this._stopped) throw new Error('Local callback owner retired');
          if (this._localSendWaits.fenced()) throw new Error('Callback wait reservation fences completeThreadSend');
          const ex = this.localMainExports();
          ex.complete_thread_send(result | 0);
        },
        dispatchThreadSend: async args => this._dispatchLocalThreadSend(args),
        resumeThreadSendDispatch: async (value, token, epoch, lastError) => {
          try { return await this._resumeLocalThreadSend(value, token, epoch, lastError); }
          catch (error) {
            if (epoch === undefined || this._stopped) throw error;
            return this._resumeLocalThreadSend(value, token, epoch, lastError);
          }
        },
        acknowledgeThreadSendResume: async (token, epoch) => this._localSendWaits.acknowledgeResume(token, epoch),
        resumeThreadSendMessageWait: async (hostInput, token) => this._resumeLocalThreadSendMessageWait(hostInput, token),
        completeWait: async (result, bytes, token) => this._completeLocalThreadSendWait(result, bytes, token),
        reserveThreadSendWait: async token => this._localSendWaits.reserve(token),
        cancelThreadSendWait: async token => {
          const record = this._localLink.threadSendWaitResults?.get(token.frameToken + ':' + token.waitEpoch);
          if (record && ['consumed', 'delivered', 'faulted'].includes(record.phase)) return { cancelled: false, consumed: true };
          return this._localSendWaits.cancel(token);
        },
        scopedThreadSendYield: async (token, finish = false) => {
          if (this._stopped) throw new Error('Local callback owner retired');
          return this._localSendWaits.scopedYield(token, this.localMainExports(), finish);
        },
        scopedThreadSendLoader: async (token, request) => {
          if (this._stopped) throw new Error('Local callback owner retired');
          const ex = this.localMainExports();
          return this._localSendWaits.loader(token, ex, ex.memory.buffer, ProcessBoot, request, this.advanceGuestTime);
        },
        callExport: async (name, ...args) => {
          if (this._stopped) throw new Error('Local callback owner retired');
          this._localSendWaits.checkExport(name);
          const ex = this.localMainExports();
          if (!ex || typeof ex[name] !== 'function') throw new Error(`guest instance has no export ${name}`);
          return ex[name](...args);
        },
        abortThreadSendDispatch: async (restore, token) => this._abortLocalThreadSend(restore, token),
      } : null;
    }

    linkForWin32Tid(tid) {
      tid |= 0;
      if (tid === 1) return this.link || this._localLink;
      const guestTid = tid - 1;
      for (const [slot, link] of this.threadLinks) {
        if ((this.slotTid.get(slot) | 0) === guestTid) return link;
      }
      return null;
    }

    _snapshotLocalSend(ex) {
      const g = name => ex[name] ? ex[name]() | 0 : 0;
      return {
        eip: g('get_eip'), esp: g('get_esp'), ebp: g('get_ebp'), eax: g('get_eax'),
        ebx: g('get_ebx'), ecx: g('get_ecx'), edx: g('get_edx'),
        esi: g('get_esi'), edi: g('get_edi'),
        handlerSetEip: g('get_handler_set_eip'), steps: g('get_steps'),
        yieldReason: g('get_yield_reason'), yieldFlag: g('get_yield_flag'),
        segments: ex.win16_sreg ? [0, 1, 2, 3, 4, 5].map(i => ex.win16_sreg(i)) : null,
      };
    }

    _restoreLocalSend(ex, s) {
      if (s.segments && ex.restore_thread_send_segments) ex.restore_thread_send_segments(...s.segments);
      ex.set_esp(s.esp); ex.set_ebp(s.ebp); ex.set_eax(s.eax);
      ex.set_ebx(s.ebx); ex.set_ecx(s.ecx); ex.set_edx(s.edx);
      ex.set_esi(s.esi); ex.set_edi(s.edi);
      ex.set_handler_set_eip(s.handlerSetEip); ex.set_steps(s.steps);
      ex.set_yield_state(s.yieldReason, s.yieldFlag); ex.set_eip(s.eip);
    }

    _finishLocalThreadSend(ex, result) {
      const entry = this._localSendFrames.pop();
      if (entry && ex.thread_send_post) {
        const s = entry.send;
        result = ex.thread_send_post(
          s.hwnd, s.msg, s.wparam, s.lparam, s.postKind, result | 0) | 0;
      }
      if (entry) this._restoreLocalSend(ex, entry.snapshot);
      return result | 0;
    }

    _driveLocalThreadSend() {
      const ex = this.localMainExports();
      for (let round = 0; round < 64; round++) {
        let trapped = null;
        try {
          if (!this._localSendWaits.driveLoader(ex)) ex.run(1000000);
        } catch (err) { trapped = String(err && err.message || err); }
        const publication = this._localSendWaits.loaderPublication();
        if (!trapped && publication) return publication;
        const y = ex.get_yield_reason ? ex.get_yield_reason() | 0 : 0;
        if (trapped) return { trapped, yield: y };
        if (y === 10) return {
          ...this._localSendWaits.observe(y),
          nested: true, yield: y,
          targetTid: ex.get_send_target_tid() | 0,
          hwnd: ex.get_send_hwnd() | 0, msg: ex.get_send_msg() | 0,
          wparam: ex.get_send_wparam() | 0, lparam: ex.get_send_lparam() | 0,
          postKind: ex.get_send_post_kind ? ex.get_send_post_kind() | 0 : 0,
          win16Identity: ex.get_send_win16_identity ? [0, 1, 2, 3].map(i => ex.get_send_win16_identity(i)) : null,
        };
        if (y) return {
          ...this._localSendWaits.observe(y), blocked: true, yield: y,
          waitHandle: ex.get_wait_handle ? ex.get_wait_handle() >>> 0 : 0,
          waitHandlesPtr: ex.get_wait_handles_ptr ? ex.get_wait_handles_ptr() >>> 0 : 0,
          waitAll: ex.get_wait_all ? !!ex.get_wait_all() : false,
          waitTimeout: ex.get_wait_timeout ? ex.get_wait_timeout() >>> 0 : 0xFFFFFFFF,
          waitStackBytes: ex.get_wait_stack_bytes ? ex.get_wait_stack_bytes() | 0 : 12,
          waitMsgMask: ex.get_wait_msg_mask ? ex.get_wait_msg_mask() >>> 0 : 0,
        };
        if (!(ex.get_eip() >>> 0)) {
          const result = ex.thread_send_end() | 0;
          return { done: true, result: this._finishLocalThreadSend(ex, result) };
        }
      }
      return { blocked: true, yield: 0, budget: true };
    }

    async _dispatchLocalThreadSend(args) {
      if (this._stopped) return { unavailable: true };
      const ex = this.localMainExports();
      if (args.requireMessagePoint) {
        const y = ex.get_yield_reason() | 0;
        if (y === 10 && !this._localSendFrames.length && !this._localSendWaits.rootSend)
          return { deferred: true };
        if (y === 2 || !ex.get_eip()) return { unavailable: true };
        if (((this._localSendFrames.length || this._localSendWaits.rootSend) && !this._localSendWaits.admission(args.admission, y)) ||
            ![7, 10, 15, 17].includes(y)) return { deferred: true };
      }
      if (!Number.isSafeInteger(args.frameToken) || args.frameToken <= (this._lastLocalSendFrameToken || 0)) {
        return { ownershipMismatch: true };
      }
      this._lastLocalSendFrameToken = args.frameToken;
      const frame = this._snapshotLocalSend(ex);
      const send = {
        hwnd: args.hwnd | 0, msg: args.msg | 0,
        wparam: args.wparam | 0, lparam: args.lparam | 0,
        postKind: args.postKind | 0,
        win16Identity: args.win16Identity ? args.win16Identity.slice() : null,
      };
      this._localSendFrames.push({ snapshot: frame, send, frameToken: args.frameToken });
      if (send.postKind === 1 && (!send.wparam || !send.lparam)) {
        return { done: true, result: this._finishLocalThreadSend(ex, 0) };
      }
      if (!(ex.thread_send_begin(args.hwnd | 0, args.msg | 0,
        args.wparam | 0, args.lparam | 0, ...(args.win16Identity || [0, 0, 0, 0])) | 0)) {
        return { done: true, result: this._finishLocalThreadSend(ex, ex.get_eax() | 0) };
      }
      return this._driveLocalThreadSend();
    }

    _ownsLocalSendFrame(frameToken) {
      const top = this._localSendFrames[this._localSendFrames.length - 1];
      return !!top && top.frameToken === frameToken;
    }

    async _resumeLocalThreadSend(nestedResult, frameToken, waitEpoch, lastError) {
      if (this._stopped) throw new Error('Local callback owner retired');
      const receipt = this._localSendWaits.resumeReceipt(frameToken, waitEpoch);
      if (receipt) return receipt;
      if (!this._ownsLocalSendFrame(frameToken)) return {
        ownershipMismatch: true,
        waitPending: this._localSendFrames.some(f => f.frameToken === frameToken && (f.wait || f.sendWait || f.scope)),
      };
      if (!this._localSendWaits.beforeResume(frameToken, waitEpoch)) return { waitPending: true };
      for (const [key, record] of this._localLink.threadSendWaitResults || []) {
        if (record.token.frameToken === frameToken && record.phase === 'delivered') this._localLink.threadSendWaitResults.delete(key);
      }
      const ex = this.localMainExports();
      if (lastError !== undefined) ex.set_last_error(lastError | 0);
      if (nestedResult !== undefined) ex.complete_thread_send(nestedResult | 0);
      else if ((ex.get_yield_reason() | 0) === 9) ex.clear_yield();
      const result = this._driveLocalThreadSend();
      this._localSendWaits.saveResume(frameToken, waitEpoch, result);
      return result;
    }

    async _completeLocalThreadSendWait(result, waitStackBytes, token) {
      if (this._stopped) throw new Error('Local callback wait owner retired');
      if (this._localSendFrames.length) {
        return this._localSendWaits.complete(token, [result, waitStackBytes], kind => {
          if (kind !== 1) throw new Error('Wrong callback wait kind');
          return this._applyLocalThreadSendWait(result, waitStackBytes);
        }, 1);
      }
      if (token) return { ownershipMismatch: true };
      return this._applyLocalThreadSendWait(result, waitStackBytes);
    }
    _applyLocalThreadSendWait(result, waitStackBytes) {
      const ex = this.localMainExports();
      const retAddr = ex.guest_read32(ex.get_esp()) >>> 0;
      ex.clear_yield();
      ex.set_eax(result | 0);
      ex.set_esp(ex.get_esp() + (waitStackBytes | 0));
      ex.set_eip(retAddr);
      return { eip: retAddr };
    }

    async _resumeLocalThreadSendMessageWait(hostInput, token) {
      if (this._stopped) throw new Error('Local callback wait owner retired');
      if (this._localSendFrames.length) {
        const reserved = this._localSendWaits.reserve(token, 7);
        if (!reserved.reserved) return reserved;
        return this._localSendWaits.complete(token, ['message'], kind => {
          if (kind !== 7) throw new Error('Wrong callback wait kind');
          return this._applyLocalThreadSendMessageWait(hostInput);
        }, 7);
      }
      if (token) return { ownershipMismatch: true };
      return this._applyLocalThreadSendMessageWait(hostInput);
    }
    _applyLocalThreadSendMessageWait(hostInput) {
      const ex = this.localMainExports();
      if ((ex.get_yield_reason() | 0) !== 7) return { resumed: false };
      const hasLocal = ex.has_pending_message ? (ex.has_pending_message() | 0) : 0;
      if (!hasLocal && !hostInput) return { resumed: false };
      const retAddr = ex.guest_read32(ex.get_esp()) >>> 0;
      const parked = ex.get_eip();
      const resumed = !!(ex.resume_message_wait && (ex.resume_message_wait() | 0));
      // A message that entered a USER hook already owns EIP.
      if (resumed && ex.get_eip() === parked) ex.set_eip(retAddr);
      return { resumed };
    }

    async _abortLocalThreadSend(restore = true, frameToken) {
      if (!this._ownsLocalSendFrame(frameToken)) return { aborted: false, ownershipMismatch: true };
      if (!this._localSendWaits.canAbort(frameToken)) return { aborted: false, waitPending: true };
      const ex = this.localMainExports();
      const entry = this._localSendFrames.pop();
      if (!entry) return { aborted: false };
      ex.thread_send_end();
      if (restore !== false) this._restoreLocalSend(ex, entry.snapshot);
      return { aborted: true };
    }

    async _resolveThreadSendBlockedYield(link, r, state, activeLinks) {
      const resolver = this.threadSendYieldResolver
        || (this.threadManager && this.threadManager.resolveThreadSendYield
          ? this.threadManager.resolveThreadSendYield.bind(this.threadManager) : null);
      if (resolver) return resolver(link, r, state, activeLinks);
      if (r.yield === 9) {
        const result = await link.scopedThreadSendYield(r, true);
        if (result.ownershipMismatch) throw new Error('Callback yield ownership mismatch');
        return result.completed ? 'resume' : 'pending';
      }
      if (r.yield === 6) return 'resume';
      return 'abort';
    }

    async _abortThreadSendLink(link, restore, frameToken) {
      if (!link || !link.abortThreadSendDispatch) return;
      let result;
      try { result = await link.abortThreadSendDispatch(restore, frameToken); } catch (_) { return; }
      if (result && result.waitPending) throw new Error('Cannot abort a reserved callback wait; result remains owned');
    }

    // Windows delivers a cross-thread SendMessage only while the receiving
    // thread is inside a message call (GetMessage, PeekMessage, SendMessage,
    // a wait that pumps). Dispatching into the main thread at whatever point
    // its last slice stopped re-entered its window procedure mid-code: WinBoard
    // draws the board from that procedure, and a reply delivered in the middle
    // of its own redraw left e2 drawn and the old highlights up while its
    // last-drawn bookkeeping moved on. The cooperative scheduler already has
    // the rule (ThreadManager._sendTargetAtMessagePoint / incoming_send_pending);
    // ThreadManager applies it to Worker senders through these three calls,
    // without ever waiting on main (the scheduler that runs main is the one
    // that would be waiting).
    _mainLink() { return this.link || this._localLink; }

    async mainAtMessagePoint() {
      const link = this._mainLink();
      if (!link) return true;
      let y = 0;
      try { y = (await link.callExport('get_yield_reason')) | 0; } catch (_) { return true; }
      return y === 7 || y === 10 || y === 15 || y === 17;
    }

    async armMainIncomingSend() {
      const link = this._mainLink();
      if (link) { try { await link.callExport('set_incoming_send_pending', 1); } catch (_) {} }
    }

    // Main stopped at yield 17 for sends that have now been delivered: its
    // message call runs again.
    async releaseMainMessagePoint() {
      const link = this._mainLink();
      if (!link) return { released: false, reason: 'no-endpoint' };
      return link.releaseMainMessagePoint();
    }

    // A cross-thread send in progress on a receiver is one plain record per
    // frame, kept on that receiver link's sendDrivers stack (top = innermost):
    //   { slot, frameToken, depth, args, phase, r, polls, yieldState,
    //     nested, child }
    // phase 'dispatch' posts the send; 'response' acts on r, the Worker's
    // last reply; 'nested' runs the nested send r asked for (child names its
    // frame, once begun) and resumes with its LRESULT; 'resume' resumes a
    // frame that blocked or yielded. _threadSendStep is the one step
    // function: it returns { value } when the frame is finished, else null.
    // The records are the whole driver state between steps, which is where a
    // snapshot settle parks every drive loop (snapshotSettle) and where a
    // restore re-enters them (snapshotResumeSends). The promise a nested
    // frame's unwinding is ordered by lives beside its record, not in it.
    async _dispatchThreadSendToLink(link, args, depth, activeLinks, processContext, parent) {
      if (!link || depth > 64) {
        if (processContext) throw new Error('Process send target missing or nesting limit exceeded');
        return 0;
      }
      // Allocate before posting: a lost dispatch reply must never authorize
      // cleanup of some newer frame. Tokens belong to this link, not a PID/TID.
      const frameToken = (link.nextThreadSendFrameToken || 0) + 1;
      if (!Number.isSafeInteger(frameToken)) throw new Error('Thread send frame token exhausted');
      link.nextThreadSendFrameToken = frameToken;
      const rec = { slot: this._sendSlotOf(link), frameToken, depth, args: { ...args, frameToken },
        phase: 'dispatch', r: null, polls: 0, yieldState: { waitPolls: 0, waitStartedAt: 0 },
        nested: null, child: null };
      if (parent) parent.child = { slot: rec.slot, frameToken };
      const frames = link.sendDrivers || (link.sendDrivers = []);
      frames.push(rec);
      if (processContext?.request) processContext.request.delivery = { slot: rec.slot, frameToken };
      link.threadSendDepth = (link.threadSendDepth || 0) + 1;
      return this._runThreadSendFrame(link, rec, activeLinks, processContext);
    }

    // Drive one frame's record to its end, then unwind it from its link.
    async _runThreadSendFrame(link, rec, activeLinks, processContext) {
      const wiring = this._sendFrameWiring(rec);
      try {
        return await this._driveThreadSendToLink(link, rec.args, rec.depth, activeLinks, processContext, rec);
      } catch (error) {
        await this._waitForSendDriver(link, rec.frameToken);
        // A nested foreign failure must unwind this receiver frame too.
        if (processContext) await this._abortThreadSendLink(link, false, rec.frameToken);
        throw error;
      } finally {
        await this._waitForSendDriver(link, rec.frameToken);
        link.sendDrivers.pop();
        wiring.unwound();
        link.threadSendDepth--;
      }
    }

    _sendSlotOf(link) {
      if (link === this._localLink) return 'main';
      return link.slot;
    }
    _sendLinkOfSlot(slot) {
      if (slot === 'main') return this._localLink;
      if (slot === 0) return this.link;
      return this.threadLinks.get(slot) || null;
    }

    // The completion promise of a frame record (host wiring, never saved).
    _sendFrameWiring(rec) {
      const map = this._sendWiring || (this._sendWiring = new WeakMap());
      let w = map.get(rec);
      if (!w) {
        w = {};
        w.done = new Promise(resolve => { w.unwound = resolve; });
        map.set(rec, w);
      }
      return w;
    }

    async _waitForSendDriver(link, frameToken) {
      while (link.sendDrivers?.length && link.sendDrivers.at(-1).frameToken !== frameToken)
        await this._sendFrameWiring(link.sendDrivers.at(-1)).done;
    }

    // Optional observer only: no guest reads, extra commands, or scheduling.
    // At most 256 frames per host, 16 progress samples per frame. The sink is
    // synchronous and isolated from callback results and real exceptions.
    _beginThreadSendFrameTrace(link, args, depth, context) {
      const sink = this.threadSendFrameTrace;
      if (typeof sink !== 'function' || (this._sendTraceCount || 0) >= 256) return null;
      // Optional failure priority: retain 255 ordinary records and reserve the
      // last slot for a failed frame. Later successful frames are transient,
      // with the same fixed sample bounds and no extra guest operations.
      const reserved = this.threadSendFrameTraceFailureReserve === true &&
        (this._sendTraceCount || 0) >= 255;
      if (!reserved) this._sendTraceCount = (this._sendTraceCount || 0) + 1;
      const ids = this._sendTraceIds || (this._sendTraceIds = new WeakMap());
      const id = object => {
        if (!object || typeof object !== 'object') return null;
        if (!ids.has(object)) ids.set(object, this._sendTraceNextId = (this._sendTraceNextId || 0) + 1);
        return ids.get(object);
      };
      const scalar = value => Object.fromEntries(Object.entries(value || {}).filter(([, v]) =>
        v === null || ['string', 'boolean', 'number'].includes(typeof v)));
      const request = context?.request;
      const record = { sequence: reserved ? 256 : this._sendTraceCount, failureReserved: reserved,
        endpoint: link.endpointIdentity,
        slot: link.slot, tid: this.slotTid?.get(link.slot), frameToken: args.frameToken,
        depth, args: scalar(args), admission: scalar(args.admission),
        request: request ? { id: id(request), parent: id(request.parent), sender: request.sender?.pid,
          receiver: request.receiver?.pid, senderEndpoint: request.senderLink?.endpointIdentity,
          receiverEndpoint: request.lane?.link?.endpointIdentity,
          readyEpoch: request.lane?.readyEpoch, message: scalar(request.message),
          settled: request.settled, executing: request.executing } : null,
        counts: {}, yields: {}, first: [], last: [] };
      return (event, value) => {
        record.counts[event] = (record.counts[event] || 0) + 1;
        if (event === 'response') {
          const y = value?.yield;
          if (y !== undefined) record.yields[y] = (record.yields[y] || 0) + 1;
        }
        const sample = { event, ...scalar(value), topFrame: link.sendDrivers?.at(-1)?.frameToken };
        if (record.first.length < 8) record.first.push(sample);
        else { if (record.last.length === 8) record.last.shift(); record.last.push(sample); }
        if (event === 'finish') {
          if (reserved) {
            if (!['failed', 'threw'].includes(value?.outcome) || this._sendTraceCount >= 256) return;
            this._sendTraceCount = 256;
          }
          record.requestSettled = request?.settled;
          // Copy before external code sees it; never expose live ownership.
          try { sink(JSON.parse(JSON.stringify(record))); } catch (_) {}
        }
      };
    }

    async _driveThreadSendToLink(link, args, depth, activeLinks, processContext, rec) {
      if (!link || depth > 64) return 0;
      activeLinks = activeLinks || new Set();
      activeLinks.add(link);
      const trace = this._beginThreadSendFrameTrace(link, args, depth, processContext);
      let outcome = 'returned', traceError;
      const failed = error => {
        outcome = 'failed'; traceError = String(error?.message || error);
        if (processContext) throw error instanceof Error ? error : new Error(String(error));
        return 0;
      };
      const ctx = { link, activeLinks, processContext, trace, failed };
      const loops = this._sendLoops || (this._sendLoops = new Set());
      loops.add(rec);
      try {
        for (;;) {
          if (this._sendPark) await this._sendParkPoint(rec);
          if (rec.yieldState.callbackDisplay?.phase === 'parked') {
            await this._waitThreadSendDisplay(link, rec);
            continue;
          }
          const out = await this._threadSendStep(rec, ctx);
          if (out) return out.value;
        }
      } catch (error) {
        outcome = 'threw'; traceError = String(error?.message || error);
        throw error;
      } finally {
        loops.delete(rec);
        trace?.('finish', { outcome, error: traceError });
        rec.yieldState.callbackLoaders?.clear();
        rec.yieldState.callbackYield = null;
      }
    }

    // One transition of a frame record. See _dispatchThreadSendToLink.
    async _threadSendStep(rec, ctx) {
      const { link, activeLinks, processContext, trace, failed } = ctx;
      const args = rec.args;
      const finish = value => ({ value });
      const tick = () => new Promise(resolve => setTimeout(resolve, 0));
      if (rec.phase === 'dispatch') {
        let r;
        try { r = await link.dispatchThreadSend(args); }
        catch (error) {
          // The command may have reached the Worker before its reply channel
          // failed. Best-effort cleanup keeps a surviving instance from
          // retaining the nested interpreter frame indefinitely.
          if (!processContext) await this._abortThreadSendLink(link, false, args.frameToken);
          return finish(failed(error));
        }
        rec.r = r; rec.phase = 'response';
        return null;
      }
      if (rec.phase === 'response') {
        if (rec.polls >= 10000) {
          if (!processContext) await this._abortThreadSendLink(link, true, args.frameToken);
          return finish(failed(new Error('Process send callback exceeded drive limit')));
        }
        const r = rec.r;
        trace?.('response', r);
        if (r && r.ownershipMismatch) throw new Error('Thread send frame ownership mismatch');
        if (r && (r.deferred || r.unavailable)) return finish(r);
        if (r && r.done) return finish(r.result | 0);
        if (r && r.nested) {
          trace?.('nested', r);
          rec.nested = { targetTid: r.targetTid | 0, hwnd: r.hwnd | 0, msg: r.msg | 0,
            wparam: r.wparam | 0, lparam: r.lparam | 0, postKind: r.postKind | 0,
            win16Identity: r.win16Identity ? r.win16Identity.slice() : null };
          rec.phase = 'nested';
          return null;
        }
        if (r && (r.trapped || r.yield === 2)) {
          if (!processContext) await this._abortThreadSendLink(link, false, args.frameToken);
          return finish(failed(new Error(r.trapped || 'Process send receiver exited')));
        }
        if (r && r.blocked && r.yield !== 0) {
          let action = 'abort';
          const leaveWait = processContext && [7, 15, 17].includes(r.yield) &&
            this.processSendWait?.(processContext, link, r);
          try { action = await this._resolveThreadSendBlockedYield(link, r, rec.yieldState, activeLinks); }
          catch (error) {
            if (processContext) throw error;
            action = 'abort';
          } finally {
            if (leaveWait) await leaveWait();
            await this._waitForSendDriver(link, args.frameToken);
          }
          if (action === 'display') return null;
          if (action === 'pending') {
            trace?.('blockedPending', r);
            await tick();
            rec.polls++;
            return null;
          }
          if (action !== 'resume') {
            if (!processContext) await this._abortThreadSendLink(link, true, args.frameToken);
            return finish(failed(new Error('Process send callback cannot resume')));
          }
          trace?.('blockedResume', r);
        }
        rec.phase = 'resume';
        return null;
      }
      if (rec.phase === 'nested') {
        const r = rec.r, n = rec.nested;
        const nestedArgs = { hwnd: n.hwnd, msg: n.msg, wparam: n.wparam, lparam: n.lparam, postKind: n.postKind, win16Identity: n.win16Identity ? n.win16Identity.slice() : null };
        let nestedResult;
        const leaveWait = processContext && this.processSendWait?.(processContext, link, r);
        try {
          if (n.targetTid < 0 || (processContext && this.processLocalSend)) {
            // A nested cross-process send polls its send-table row keyed by
            // this frame (rec.frameToken) and parks this record between asks;
            // a restore re-enters 'nested' and asks the same row again.
            nestedResult = await this._resolveProcessSend(link,
              { ...nestedArgs, targetTid: n.targetTid }, processContext, r, rec);
          } else if (rec.child) {
            // Re-entered after a restore: the nested frame already exists.
            nestedResult = await this._resumeThreadSendChild(rec, activeLinks, processContext);
          } else {
            nestedResult = await this._dispatchThreadSendToLink(this.linkForWin32Tid(n.targetTid),
              nestedArgs, rec.depth + 1, activeLinks, processContext, rec);
          }
        } finally {
          if (leaveWait) await leaveWait();
          await this._waitForSendDriver(link, args.frameToken);
        }
        rec.child = null;
        trace?.('nestedComplete', { result: nestedResult?.result ?? nestedResult });
        try {
          const epoch = r.waitEpoch;
          const next = await link.resumeThreadSendDispatch(nestedResult?.result ?? nestedResult, args.frameToken, epoch,
            nestedResult?.lastError);
          if (next.waitPending || next.ownershipMismatch) throw new Error('Send wait ownership lost');
          await link.acknowledgeThreadSendResume(args.frameToken, epoch).catch(() => {});
          rec.r = next;
        }
        catch (error) {
          if (!processContext) await this._abortThreadSendLink(link, false, args.frameToken);
          return finish(failed(error));
        }
        rec.nested = null;
        rec.phase = 'response';
        rec.polls++;
        return null;
      }
      if (rec.phase === 'resume') {
        const r = rec.r;
        // A target WndProc can block on a critical section. Give the holder's
        // already-running slice and the host event loop a turn, then re-enter.
        await tick();
        try {
          const resumed = await link.resumeThreadSendDispatch(undefined, args.frameToken, r && r.waitEpoch);
          trace?.('resume', resumed);
          if (resumed.waitPending && r && r.waitEpoch !== undefined) {
            trace?.('resumeWaitPending', r);
            rec.phase = 'response';
            rec.polls++;
            return null;
          }
          if (r && r.waitEpoch !== undefined && !resumed.ownershipMismatch) {
            // A lost housekeeping ack leaves the endpoint receipt available;
            // it cannot invalidate the already-received continuation result.
            await link.acknowledgeThreadSendResume(args.frameToken, r.waitEpoch).catch(() => {});
          }
          rec.r = resumed;
        }
        catch (error) {
          if (!processContext) await this._abortThreadSendLink(link, false, args.frameToken);
          return finish(failed(error));
        }
        rec.phase = 'response';
        rec.polls++;
        return null;
      }
      throw new Error(`thread send: frame record in unknown phase ${rec.phase}`);
    }

    async _resumeThreadSendChild(rec, activeLinks, processContext) {
      const link = this._sendLinkOfSlot(rec.child.slot);
      const child = link && link.sendDrivers?.find(f => f.frameToken === rec.child.frameToken);
      if (!child) throw new Error(`thread send: restored nested frame ${rec.child.frameToken} is missing`);
      return this._runThreadSendFrame(link, child, activeLinks, processContext);
    }

    // --- snapshot: parking the drive loops --------------------------------
    // A snapshot settle sets _sendPark; every drive loop stops at its next
    // step boundary. Quiet means every loop is parked or is a parent waiting
    // in 'nested' on its (parked) child. Release lets them run on.
    // A drive loop delivering a cross-process send (processContext) parks
    // like any other: its record is data, and the request it serves is the
    // sender's send-table row (_pollProcessSend). A process-send poll parks
    // here too, between two asks (the poll item, or its drive-loop record).
    _sendParkPoint(rec) {
      const park = this._sendPark;
      if (!park) return;
      // Hermetic callback work (a DLL lookup, its DllMain and publication, a
      // read fill) is not record data: step on until it finishes, then park.
      if (this._sendCallbackBusy(rec)) return;
      park.parked.add(rec);
      return park.released.then(() => { park.parked.delete(rec); });
    }
    // What a frame's callback is still resolving: null when nothing, else
    // 'loader' (DLL lookup -> DllMain -> publication, or a read fill: VFS or
    // provider data, settled) or 'network' (yield 8: not hermetic).
    _sendCallbackBusy(rec) {
      const ys = rec.yieldState || {};
      const r = rec.r;
      if (r && r.blocked && r.yield === 8) return 'network';
      if (ys.callbackYield && ys.callbackYield.work && !ys.callbackYield.done) return 'loader';
      for (const load of ys.callbackLoaders ? ys.callbackLoaders.values() : []) if (!load.finished) return 'loader';
      if (r && r.blocked && (r.yield === 3 || r.yield === 5 || r.yield === 12)) return 'loader';
      return null;
    }
    _sendLoopsQuiet() {
      const park = this._sendPark;
      const displays = this.sendDisplayLeases();
      for (const rec of this._sendLoops || []) {
        if (park.parked.has(rec)) continue;
        if (rec.yieldState?.callbackDisplay?.phase === 'parked' && this._sendFrameWiring(rec).display) continue;
        if (rec.phase === 'nested' && rec.child) continue;
        if (rec.processSend && displays.length) continue;
        return false;
      }
      return true;
    }
    // A pending root poll is quiescent when every entered callback leaf is
    // display-blocked. The root must not continue offering unrelated slices
    // on wall timers while a frozen public step is parked at this boundary.
    sendDisplayLeases() {
      const leases = [];
      for (const rec of this._sendLoops || []) {
        if (rec.processSend || (rec.phase === 'nested' && rec.child)) continue;
        const lease = this._sendFrameWiring(rec).display;
        if (rec.yieldState?.callbackDisplay?.phase !== 'parked' || !lease) return [];
        leases.push(lease);
      }
      return leases;
    }
    async _waitThreadSendDisplay(link, rec) {
      const display = rec.yieldState.callbackDisplay;
      const wiring = this._sendFrameWiring(rec);
      if (!this.awaitThreadSendDisplay) throw new Error('No callback display scheduler');
      const lease = wiring.display || (wiring.display = this.awaitThreadSendDisplay(rec, link, display));
      this.onSendDisplayBoundary?.();
      try {
        const reply = await lease.promise;
        if (reply.retired || this._stopped || link._stopped || link._stopping ||
            !link.sendDrivers?.includes(rec) || rec.yieldState.callbackDisplay !== display)
          throw new Error('Callback display owner retired');
        if (reply.frameToken !== display.frameToken || reply.waitEpoch !== display.waitEpoch)
          throw new Error('Callback display wake ownership mismatch');
        display.phase = 'ready';
      } finally {
        lease.cancel();
        if (wiring.display === lease) wiring.display = null;
        this.onSendDisplayBoundary?.();
      }
    }
    snapshotReleaseSends() {
      const park = this._sendPark;
      this._sendPark = null;
      if (park) park.release();
    }

    // `root` (optional, ThreadManager's record of the sender's send) learns
    // its first frame as root.child, which is how a restore re-enters it.
    async resolveThreadSend(senderLink, request, root) {
      if ((request.targetTid | 0) < 0 || this.processLocalSend) {
        while (senderLink.sendDrivers?.length) await this._sendFrameWiring(senderLink.sendDrivers.at(-1)).done;
        // A resumed browser main step already owns this exact reservation in
        // its adopted Worker SNAP. Reopening it posts a new command/MAIL word
        // despite beginRootSend being idempotent. Keep the actual token on
        // the logical root, and let completion validate it in the Worker.
        let token = root?.waitToken || await senderLink.beginProcessSendWait();
        while (token.pending && senderLink.sendDrivers?.length) {
          while (senderLink.sendDrivers?.length) await this._sendFrameWiring(senderLink.sendDrivers.at(-1)).done;
          token = await senderLink.beginProcessSendWait();
        }
        if (token.pending || token.ownershipMismatch) throw new Error('Process send root ownership lost');
        if (root) root.waitToken = { ...token };
        const leaveWait = await this.processRootSendWait?.(senderLink, token);
        let result;
        try { result = await this._resolveProcessSend(senderLink,request,undefined,token); }
        finally {
          if (leaveWait) await leaveWait();
          while (senderLink.sendDrivers?.length) await this._sendFrameWiring(senderLink.sendDrivers.at(-1)).done;
        }
        const completed = await senderLink.completeProcessSendWait(token, result);
        if (!completed.completed) throw new Error('Process send root completion ownership lost');
        await senderLink.acknowledgeThreadSendResume(0, token.waitEpoch).catch(() => {});
        return result?.result ?? result;
      }
      const target = this.linkForWin32Tid(request.targetTid | 0);
      const activeLinks = new Set();
      if (senderLink) activeLinks.add(senderLink);
      const result = await this._dispatchThreadSendToLink(target, {
        hwnd: request.hwnd | 0, msg: request.msg | 0,
        wparam: request.wparam | 0, lparam: request.lparam | 0,
        postKind: request.postKind | 0,
        win16Identity: request.win16Identity ? request.win16Identity.slice() : null,
      }, 0, activeLinks, undefined, root);
      if (senderLink) {
        try { await senderLink.completeThreadSend(result); } catch (_) {}
      }
      return result | 0;
    }

    // After a restore: drive a sender's saved send from its frame records,
    // then complete it in the sender exactly as resolveThreadSend does.
    async resumeThreadSend(senderLink, root) {
      if (!root.child) return this.resolveThreadSend(senderLink, root.request, root);
      const activeLinks = new Set();
      if (senderLink) activeLinks.add(senderLink);
      const result = await this._resumeThreadSendChild(root, activeLinks);
      if (senderLink) {
        try { await senderLink.completeThreadSend(result); } catch (_) {}
      }
      return result | 0;
    }

    // A cross-process send is either a promise (processSendResolver /
    // processLocalSend: the browser's ProcessSendBroker) or STEPPED
    // (processSendStep(request, senderLink, key) -> { pending } | { done,
    // result, lastError }, idempotent per key = { slot, tid, frame }), the
    // CLI desktop authority's send-table design. A stepped send is polled
    // once per turn and parks at the snapshot park point between asks, so a
    // save point inside it is the sender's root wait token, the request (the
    // sender's sendRoot or drive-loop record, and the table row) and nothing
    // live. In a snapshot session a promise resolver is adapted into a step
    // through this host's ProcessSendTable, which the save carries.
    async _resolveProcessSend(senderLink, request, context, waitToken, rec) {
      senderLink.processSendPending = (senderLink.processSendPending || 0) + 1;
      const manager = this.threadManager;
      try {
        const resolver = (request.targetTid | 0) < 0 ? this.processSendResolver : this.processLocalSend;
        const key = this._processSendKey(senderLink, rec);
        const table = () => this._processSendTable || (this._processSendTable = new ThreadSendWaits.ProcessSendTable());
        const keyText = `${key.slot}:${key.frame}`;
        if (typeof this.processSendStep === 'function')
          return await this._pollProcessSend(senderLink, () => this.processSendStep(request, senderLink, key), waitToken, rec);
        if (!resolver) throw Object.assign(new Error('unsupported process send'),{code:50});
        if (this._snapshotSends)
          return await this._pollProcessSend(senderLink,
            () => table().step(keyText, request, req => resolver(req, context, senderLink, keyText)), waitToken, rec);
        const pending = resolver(request, context, senderLink, keyText);
        let done = false, switched = false, pumping = null;
        const completion = Promise.resolve(pending).finally(() => { done = true; });
        // A synchronous send may be awaited by the host's only scheduler
        // turn. Keep unrelated guest threads progressing to message points;
        // do not drive this sender or another pending send a second time.
        while (!done) {
          // A snapshot session began while this promise was in flight: it
          // becomes this sender's send-table row and the send polls it.
          if (this._snapshotSends) {
            switched = true;
            table().adopt(keyText, request, pending);
            if (pumping) await pumping.catch(() => {});
            completion.catch(() => {});
            return await this._pollProcessSend(senderLink,
              () => table().step(keyText, request, () => { throw new Error('process send table: adopted row lost its flight'); }),
              waitToken, rec);
          }
          // No scheduler to pump: wait for the reply a turn at a time, so a
          // session that begins meanwhile can switch this send (above).
          if (!manager) { await Promise.race([completion, new Promise(resolve => setTimeout(resolve, 0))]); continue; }
          if (!pumping) {
            pumping = manager._pumpWorkersForThreadSend(new Set([senderLink]), () => !done && !switched && !this._snapshotSends);
            pumping.finally(() => { pumping = null; }).catch(error => {
              // A sibling's send may outlive this caller. Preserve a later
              // scheduler failure instead of discarding a detached rejection.
              if (done && !manager._processSendPumpError) manager._processSendPumpError = error;
            });
          }
          await Promise.race([completion, pumping, new Promise(resolve => setTimeout(resolve, 0))]);
          if (!done) await new Promise(resolve => setTimeout(resolve, 0));
        }
        // Stop offering new work once the result arrives and drain ordinary
        // slice commands already posted. Do not await a sibling's entire send
        // continuation: that send may require this caller to resume first.
        if (manager) {
          await Promise.all([...manager.threads.values()]
            .filter(thread => thread.link !== senderLink && thread.slicePromise)
            .map(thread => thread.slicePromise));
          if (manager._processSendPumpError) {
            const error = manager._processSendPumpError;
            manager._processSendPumpError = null;
            throw error;
          }
        }
        return await completion;
      } catch (error) {
        // Zero is a valid LRESULT, so unexpected transport/guest failures must
        // reach the run loop rather than impersonate a successful callback.
        if (error.code !== 50 && error.code !== 'receiver-gone') throw error;
        if (waitToken) return { result: 0, lastError: error.code === 50 ? 50 : 1400 };
        await senderLink.callExport('set_last_error', error.code === 50 ? 50 : 1400);
        return 0;
      } finally {
        senderLink.processSendPending--;
      }
    }

    // The sender of a process send, stable across a restore: its slot, its
    // Win32 tid, and 0 for a thread's root send or the frame token of the
    // drive-loop record whose WndProc made a nested one.
    _processSendKey(senderLink, rec) {
      const slot = this._sendSlotOf(senderLink);
      const tid = slot === 'main' || slot === 0 ? 1 : ((this.slotTid.get(slot) | 0) + 1);
      return { slot, tid, frame: rec ? rec.frameToken : 0 };
    }

    // Poll a stepped process send to its reply. Between two asks it parks at
    // the snapshot park point: a nested send parks its drive-loop record, a
    // root send a poll item in _sendLoops (so settle parks it and quiesce
    // counts it). Unrelated guest threads are pumped as on the promise route.
    async _pollProcessSend(senderLink, step, waitToken, rec) {
      const manager = this.threadManager;
      const loops = this._sendLoops || (this._sendLoops = new Set());
      const item = rec || { processSend: this._processSendKey(senderLink), yieldState: null };
      if (!rec) loops.add(item);
      senderLink.processSendPolls = (senderLink.processSendPolls || 0) + 1;
      let done = false, pumping = null, pumpFailure = null, reply;
      try {
        for (;;) {
          if (this._sendPark) await this._sendParkPoint(item);
          if (pumpFailure) throw pumpFailure;
          reply = await step();
          if (reply && reply.done) break;
          const displays = this.sendDisplayLeases();
          if (displays.length) {
            await Promise.race(displays.map(lease => lease.promise));
            continue;
          }
          if (manager && !pumping && !this._sendPark) {
            pumping = manager._pumpWorkersForThreadSend(new Set([senderLink]), () => !done && !this._sendPark);
            pumping.then(() => {}, error => {
              if (!done) pumpFailure = error;
              else if (!manager._processSendPumpError) manager._processSendPumpError = error;
            }).finally(() => { pumping = null; });
          }
          await new Promise(resolve => setTimeout(resolve, 0));
        }
      } finally {
        done = true;
        senderLink.processSendPolls--;
        if (!rec) loops.delete(item);
      }
      if (manager) {
        await Promise.all([...manager.threads.values()]
          .filter(thread => thread.link !== senderLink && thread.slicePromise)
          .map(thread => thread.slicePromise));
        if (manager._processSendPumpError) {
          const error = manager._processSendPumpError;
          manager._processSendPumpError = null;
          throw error;
        }
      }
      const result = reply.result | 0, lastError = reply.lastError | 0;
      if (!lastError) return result;
      if (waitToken) return { result, lastError };
      await senderLink.callExport('set_last_error', lastError);
      return result;
    }

    // A snapshot session (the session wiring calls this; a settle or a
    // restore implies it): from here every promise-route process send runs
    // through the saved send table, and one already in flight switches to it.
    enableSnapshotSends() { this._snapshotSends = true; }

    // Kept for the callers that only know about slot 0.
    get worker() { return this.link ? this.link.worker : null; }
    get sliceStats() { return this.link ? this.link.sliceStats : null; }
    // D3DIM render-Worker encoder counters, refreshed with every guest slice.
    get d3dStats() { return this.link ? this.link.d3dStats || null : null; }

    _setNestedWaitActive(active) {
      this._nestedWaitActive = active ? 1 : 0;
      if (!active || this._nestedWaitPump || !this.threadManager) return;
      const pump = async () => {
        try {
          while (this._nestedWaitActive && this.threadManager) {
            const ran = await this.threadManager.runWorkerSlices(100000);
            // A thread may still be finishing the slice issued alongside the
            // blocked main Worker, or sleeping briefly in Storm's idle pump.
            // Yield to its reply/timer and try again without spinning the page.
            if (!ran) await new Promise(resolve => setTimeout(resolve, 1));
          }
        } catch (err) {
          this.log(`[guest-worker] nested wait pump failed: ${err.message}`);
        } finally {
          this._nestedWaitPump = null;
          // An end+new-begin pair can arrive while the old loop unwinds.
          if (this._nestedWaitActive) this._setNestedWaitActive(true);
        }
      };
      this._nestedWaitPump = pump();
    }

    start() {
      // Startup belongs to this host's lifetime. Callers construct a new host
      // after failure; retrying here could replace a still-retiring slot 0.
      if (this._startPromise && !(this._startSucceeded && this._stopped)) return this._startPromise;
      if (this._stopped) return Promise.reject(new Error('guest thread host stopped'));
      // Cache before broker/clock/transport callbacks can reenter start or stop.
      const starting = Promise.resolve().then(() => this._startMain()).then(ready => {
        if (this._stopped) throw new Error('guest thread host stopped');
        this._startSucceeded = true;
        return ready;
      }).catch(async error => {
        const metadata = { workerLink: { value: this._mainStartupLink || null,
          configurable: true, writable: true } };
        // Join all cleanup, including an overlapping stop. Its rejected owners
        // remain reachable through the existing explicit stop retry path.
        try { await this.stop(); }
        catch (retirementError) {
          metadata.retirementError = { value: retirementError, configurable: true, writable: true };
        }
        let failure = error;
        try { Object.defineProperties(error, metadata); }
        catch (_) {
          failure = new Error('Guest main startup failed', { cause: error });
          Object.defineProperties(failure, metadata);
        }
        throw failure;
      });
      this._startPromise = starting;
      starting.catch(() => {});
      return starting;
    }

    async _startMain() {
      if (this._stopped) throw new Error('guest thread host stopped');
      // Per-slot tables are resolved lazily by the broker, on the slot's first
      // request — which is always after spawnThread recorded its tid, so the
      // table can be built for the right thread.
      const table = this.hostImportsForSlot
        ? (slot => this.hostImportsForSlot(slot | 0, this.slotTid.get(slot | 0) || 0))
        : this.hostImports;
      this.broker = RPC.createMainBroker(
        this.memory, table, this.sigs, {
          // The stack is the only pointer to the bug: the worker that made
          // the call sees just the import name (guest-rpc.js STATUS_ERR).
          onError: (name, err) => this.log(
            `[guest-worker] host import ${name} threw: ${(err && err.stack) || err}`),
          // Off unless asked for: it is a Map write per brokered call.
          countCalls: !!this.countCalls,
          logicalWriterRegistry: this.logicalWriterRegistry,
          sharedHeapImport: (slot, endpoint, ...args) => {
            const runtime = this.threadManager?._heapSnapshotRuntime;
            if (!runtime?.nativeEnabled) return null;
            const link = slot === 0 ? this.link : this.threadLinks.get(slot) ||
              [...this._startingLinks].find(l => l.slot === slot);
            if (!link || link._stopped || link._stopping || this._stopped)
              throw new Error('ESHAREDHEAP_IDENTITY: issuing Worker is not owned');
            return { value: (typeof require === 'function' && NODE_WT
              ? require('./worker-imports') : root.workerImports).nativeHeapResult(
              (...values) => runtime.nativeOperation(link, endpoint, ...values), ...args) };
          },
          renderPublication: this.renderPublication,
          onRenderPublication: async group => {
            const link=group.owner===0?this.link:this.threadLinks.get(group.owner);
            if(!link||link._stopped)throw new Error('render publication owner retired');
            for(const packet of group.packets){
              if(packet.byteLength!==20)throw new Error('invalid D3D publication descriptor');
              const p=new Uint32Array(packet.buffer,packet.byteOffset,5);
              await link._forwardRenderLegacy({t:'batch',index:p[0],bytes:p[1],commands:p[2],seq:p[3],imageBase:p[4]});
            }
          },
        });

      // Publish the clock before anything runs: the guest reads it locally, and
      // a zero would make GetTickCount jump on the first real publish.
      this.broker.publish({ tickMs: this.tickMs() });
      if (this._stopped) throw new Error('guest thread host stopped');
      // Keep it moving even while the guest is mid-slice. 4ms is well inside
      // Win98's own 10-55ms GetTickCount resolution, so the guest sees a clock
      // no coarser than the one it was written for.
      if (this.clockIntervalMs > 0) {
        if (this.snapshotClock) {
          this._snapshotClockLast = performance.now();
          this._snapshotClockPublish = () => { if(this._snapshotClockHeld||this._stopped)return; this._snapshotClockLast=performance.now(); this.broker.publish({tickMs:this.tickMs()}); };
          this._clock = setInterval(this._snapshotClockPublish, this.clockIntervalMs);
        } else this._clock = setInterval(() => this.broker.publish({ tickMs: this.tickMs() }), this.clockIntervalMs);
        if (this._clock && this._clock.unref) this._clock.unref();
      }

      if (this.localMainExports) return null;   // no slot-0 worker in CLI mode

      this.link = new WorkerLink({
        logicalWriterRegistry: this.logicalWriterRegistry,
        writerObservation: this.writerObservation,
        drakanModuleBytes: this.drakanModuleBytes,
        // Only slot 0 owns this observation. Additional guest threads remain
        // uncovered writers; enabling here must not imply their coverage.
        quake2LoadObservation: this.quake2LoadObservation,
        heroes3WalkObservation: this.heroes3WalkObservation,
        terminalTransferDiagnostics: this.terminalTransferDiagnostics,
        quake2NativeWriteObservation: this.quake2NativeWriteObservation,
        slot: 0, memory: this.memory, module: this.module, sigs: this.sigs,
        cpuService: this.cpuService, constantImports: this.constantImports,
        broker: this.broker, workerUrl: this.workerUrl, log: this.log,
        renderPublication: this.renderPublication,
        espExpect: this.espExpect, forwardGuestLogs: this.forwardGuestLogs,
        dxTraceLocal: this.dxTraceLocal, rpcWaitByName: this.countCalls,
        d3dRenderWorker: this.d3dRenderWorker,
        sharedRenderWorker: this.sharedRenderWorker,
        createRenderEndpoint: this.createRenderEndpoint,
        d3dimGpu: this.d3dimGpu,
        d3dimLazySync: this.d3dimLazySync,
        onAdvanceGuestTime: this.advanceGuestTime,
        findDll: this.findDll, onDllMapped: this.onDllMapped, onDllRetired: this.onDllRetired,
        onRpc: s => { this.audioRpcSlot=s; if (this.onRpcSlot) this.onRpcSlot(s); },
        onRpcEnd: s => { this.audioRpcSlot=null; if (this.onRpcSlotEnd) this.onRpcSlotEnd(s); },
        onNestedWait: active => this._setNestedWaitActive(active),
      });
      const link = this._mainStartupLink = this.link;
      let rejectRetiring;
      const retiring = new Promise((_, reject) => { rejectRetiring = reject; });
      retiring.catch(() => {});
      const unsubscribe = link.onRetiring(() => rejectRetiring(new Error('guest thread host stopped')));
      try {
        // A rejected retirement receipt must not leave startup waiting for the
        // readiness timeout. The catch above still joins stop and retains it.
        return await Promise.race([link.start(), retiring]);
      } finally { unsubscribe(); }
    }

    // Process-stop escalation after stop() did not complete in time: terminate
    // every Worker this host still owns, voiding their loader pins (see
    // WorkerLink.forceTerminate). Resolves once each terminate() succeeded and
    // the cooperative stop() (which joins the same terminations) settled.
    forceRetire(reason = new Error('process stopped')) {
      const stopping = this.stop();
      const links = [...(this._retirementLinks || [])];
      const forced = links.map(link => {
        try { return Promise.resolve(link.forceTerminate(reason)); }
        catch (error) { return Promise.reject(error); }
      });
      // Join the cooperative stop too, so a retry never races its own
      // still-pending attempt; a stop that failed before the forced
      // terminations completed is retried once they have.
      return Promise.allSettled([...forced, stopping]).then(results => {
        const failedForce = results.slice(0, -1).find(result => result.status === 'rejected');
        if (failedForce) throw failedForce.reason;
        if (results[results.length - 1].status === 'rejected') return this.stop();
      });
    }

    // pagehide: fence like stop(), then terminate every Worker this host owns
    // before returning (WorkerLink.terminateNow). True when every terminate()
    // was synchronous, i.e. no agent of this host can touch the Memory any
    // more and the caller may drop it in the same task.
    terminateNow(reason = new Error('page hidden')) {
      Promise.resolve(this.stop()).catch(() => {});
      let synchronous = true;
      for (const link of [...(this._retirementLinks || [])]) {
        try { if (!link.terminateNow(reason)) synchronous = false; }
        catch (_) { synchronous = false; }
      }
      return synchronous;
    }

    stop() {
      if (this._stopPromise) return this._stopPromise;
      let resolve, reject;
      const stopping = new Promise((yes, no) => { resolve = yes; reject = no; });
      this._stopPromise = stopping;
      // Fence admission and retain every owner before any external callback can
      // throw or reenter. A rejected link retirement remains owned for retry.
      this._stopped = true;
      for (const rec of this._sendLoops || []) this._sendFrameWiring(rec).display?.cancel();
      if (this._localLink) this._localLink._stopped = true;
      this.broker?.retireClockTiming?.();
      const links = this._retirementLinks || new Set();
      for (const link of [...this.threadLinks.values(), ...this._startingLinks]) links.add(link);
      if (this.link) links.add(this.link);
      this._retirementLinks = links;
      const mainTid = this.slotTid.get(0) || 0;
      this.threadLinks.clear();
      this._startingLinks.clear();
      this.slotTid.clear();
      this.link = null;
      const errors = [];
      const attempt = fn => { try { fn(); } catch (error) { errors.push(error); } };
      if (!this._stopNotified) {
        this._stopNotified = true;
        // These are independent notifications. Failure of audio or local
        // callback teardown must not suppress the clock or Worker retirements.
        attempt(() => {
          const audioImports = this.hostImportsForSlot
            ? this.hostImportsForSlot(0, mainTid) : this.hostImports;
          if (audioImports && audioImports.beep_shutdown) audioImports.beep_shutdown();
        });
        attempt(() => this.broker?.failPublications?.());
        if (this._localLink) {
          attempt(() => this._localLink._threadSendWaitRetire?.());
        }
        this._nestedWaitActive = 0;
        attempt(() => { if (this._clock) clearInterval(this._clock); if(this._snapshotClockLead)clearTimeout(this._snapshotClockLead); });
      }
      if (this._localLink && !this._localSendCleared) {
        // Cancellation can throw while the captured lookup pin and callback
        // gate are still owned. Keep the entire graph and retry independently
        // of the one-time notifications above. A completed cancellation is
        // never replayed solely because clearing the resume receipts failed.
        attempt(() => {
          if (!this._localLoadersRetired) {
            this._localSendWaits.retireLoaders();
            this._localLoadersRetired = true;
          }
          this._localSendWaits.resumes.clear();
          this._localSendFrames.length = 0;
          this._localSendCleared = true;
        });
      }
      const retiring = [...links];
      const retirements = retiring.map(link => {
        try { return Promise.resolve(link.stop()); }
        catch (error) { return Promise.reject(error); }
      });
      Promise.allSettled(retirements).then(results => {
        results.forEach((result, i) => {
          if (result.status === 'rejected') errors.push(result.reason);
          else links.delete(retiring[i]);
        });
        if (!links.size) this._retirementLinks = null;
        if (!errors.length) { resolve(); return; }
        const combined = () => {
          const unique = [...new Set(errors)];
          return unique.length === 1 ? unique[0] : new AggregateError(unique, 'GuestThreadHost shutdown failures');
        };
        // Logging can reenter too: keep the current promise cached until the
        // rejection is ready, and include a logging failure in that rejection.
        const error = combined();
        attempt(() => this.log(`[guest-worker] shutdown failed: ${String(error?.message || error)}`));
        this._stopPromise = null;
        reject(combined());
      });
      stopping.catch(() => {});
      return stopping;
    }

    // --- guest threads (phase 2) ---------------------------------------------

    // Spawn a Worker for one guest thread and hand it its identity. Returns the
    // link, which ThreadManager's worker backend stores in the thread record in
    // place of the in-process instance the cooperative backend keeps there.
    // --- snapshot S8 (lib/snapshot/session.js, docs/snapshot.md) -------------
    // Each guest-thread Worker is one SNAP (its instance's globals and its
    // worker-local JS state) plus a descriptor (slot, tid and the bootstrap
    // facts the scheduler keeps on the link). A restore builds a fresh Worker
    // per descriptor before memory is written, then adopts each SNAP after.
    // After snapshotSettle every transient has finished: a break here is an
    // invariant (thrown). The one refusal is a send callback in a network
    // wait (not hermetic).
    snapshotQuiesce() {
      const { invariant, nonHermetic } = (typeof require === 'function' ? require('./snapshot/refusals') : globalThis.SnapshotRefusals);
      if (this._stopped) invariant('guest thread host stopped');
      if (this._startingLinks.size) invariant('a guest-thread Worker is still starting after settle');
      if (this._retirementLinks && this._retirementLinks.size) invariant('a guest-thread Worker is retiring after settle');
      if (this._nestedWaitActive) invariant('main is pumping guest threads inside a nested synchronous wait at a loop top');
      // Open cross-thread send frames are data once every drive loop is parked
      // at a step boundary (snapshotSettle), a process-send poll included;
      // a callback DLL loader is a fetch in flight.
      const loops = this._sendLoops || new Set();
      for (const rec of loops) {
        const busy = this._sendCallbackBusy(rec);
        if (busy === 'network') return nonHermetic('network-wait', 'a cross-thread send callback is in a network wait');
        if (busy) invariant('a DLL lookup/load or read fill inside a cross-thread send callback is still running after settle');
      }
      if (loops.size && !(this._sendPark && this._sendLoopsQuiet())) invariant('a cross-thread SendMessage step is still running after settle');
      // A cross-process send is data once it polls its send table (parked
      // above with the drive loops): the root wait token (main's
      // _localSendWaits.rootSend, saved with `local`; a Worker's in its SNAP),
      // the request (sendRoot / drive-loop record, table row). One still on
      // the promise route (settle switches it) would be a live promise.
      for (const link of [this.link, this._localLink, ...this.threadLinks.values()]) {
        if (link && (link.processSendPending | 0) !== (link.processSendPolls | 0))
          invariant(`slot ${this._sendSlotOf(link)}: a cross-process SendMessage is still on its promise route after settle`);
      }
      for (const [slot, link] of this.threadLinks) {
        if (link._pending.size) invariant(`Worker slot ${slot} has a command in flight after settle`);
        // An open wave offer whose reply came back (ambiguous after the reply
        // timeout, or faulted) is data: _waveOfferOut, re-offered with the
        // same token by the restored pump.
        if (link._waveOffer && link._waveOffer.pending) invariant(`Worker slot ${slot} wave callback offer still awaiting its reply after settle`);
        if (link._stopping || link._stopped || link._writerAmbiguous) invariant(`Worker slot ${slot} is retiring after settle`);
      }
      return null;
    }
    // At a save point (lib/snapshot/registry.js settle): let the transient
    // handshakes finish -- a Worker starting or retiring (Node's terminate is
    // a wall-clock promise), a command reply on its way, a wave callback
    // offer's reply -- so what a save sees is data. No bound: each finishes;
    // a hang is logged every 10 s. A cross-thread send in flight is parked
    // at its next step boundary (_sendParkPoint); until release, its records
    // are the state. A send callback in a network wait never parks: it is the
    // one refusal (snapshotQuiesce), so settle does not wait for it.
    snapshotHoldClock() {
      if(!this.snapshotClock||this._snapshotClockHeld||this.clockIntervalMs<=0)return;
      const due=this._snapshotClockLead?this._snapshotClockNext:this._snapshotClockLast+this.clockIntervalMs;
      this._snapshotClockHeld={intervalMs:this.clockIntervalMs,remainingMs:Math.round(Math.max(0,due-performance.now())*1e6)/1e6};
      this._snapshotClockEpoch=(this._snapshotClockEpoch||0)+1;
      clearInterval(this._clock);this._clock=null;
      if(this._snapshotClockLead)clearTimeout(this._snapshotClockLead);this._snapshotClockLead=null;
    }
    snapshotClockState() { return this._snapshotClockHeld ? {...this._snapshotClockHeld}:null; }
    snapshotAdoptClock(saved) {
      if(!saved)return;
      if(!this._snapshotClockHeld||saved.intervalMs!==this.clockIntervalMs||!Number.isFinite(saved.remainingMs)||saved.remainingMs<0||saved.remainingMs>this.clockIntervalMs)
        throw Error('snapshot browser Worker clock phase mismatch');
      this._snapshotClockHeld={...saved};
    }
    snapshotReleaseClock() {
      const held=this._snapshotClockHeld;if(!held)return;this._snapshotClockHeld=null;
      if(this._stopped)return;
      this._snapshotClockNext=performance.now()+held.remainingMs;
      const epoch=this._snapshotClockEpoch=(this._snapshotClockEpoch||0)+1;
      this._snapshotClockLead=setTimeout(()=>{
        if(this._snapshotClockEpoch!==epoch)return;
        this._snapshotClockLead=null;
        if(this._stopped||this._snapshotClockHeld)return;
        this._snapshotClockPublish();
        this._clock=setInterval(this._snapshotClockPublish,this.clockIntervalMs);
        this._clock.unref?.();
      },held.remainingMs);
      this._snapshotClockLead.unref?.();
    }
    async snapshotSettle() {
      const watch = (typeof require === 'function' ? require('./snapshot/refusals') : globalThis.SnapshotRefusals).settleWatch('guest-thread Workers');
      // A settle means a snapshot session: process sends use the send table.
      this.enableSnapshotSends();
      const promiseSends = () => [this.link, this._localLink, ...this.threadLinks.values()]
        .some(link => link && (link.processSendPending | 0) !== (link.processSendPolls | 0));
      if (((this._sendLoops && this._sendLoops.size) || promiseSends()) && !this._sendPark) {
        let release;
        const released = new Promise(resolve => { release = resolve; });
        this._sendPark = { parked: new Set(), released, release };
      }
      const network = () => [...(this._sendLoops || [])].some(rec => this._sendCallbackBusy(rec) === 'network');
      const transient = () => this._startingLinks.size ? 'a Worker starting'
        : this._retirementLinks && this._retirementLinks.size ? 'a Worker retiring'
        : [...this.threadLinks.values()].some(l => l._pending.size) ? 'a Worker command reply'
        : promiseSends() ? 'a cross-process send to switch to its send table'
        : this._sendPark && !this._sendLoopsQuiet() && !network() ? 'a cross-thread send to park'
        : null;
      for (let what; (what = transient());) { watch(what); await new Promise(resolve => setTimeout(resolve, 1)); }
    }
    // An open wave callback offer, by registration handle (the live
    // registration object is the restored Worker's).
    _waveOfferOut(link) {
      const o = link._waveOffer;
      return o ? { token: o.token, signature: o.signature, handle: o.registration.handle >>> 0,
        kind: o.registration.kind || 'wave' } : null;
    }
    _waveOfferIn(link, saved) {
      if (!saved) return;
      const map = saved.kind === 'midi' ? link.midiRegistrations : link.waveRegistrations;
      const registration = map && map.get(saved.handle);
      if (!registration) throw new Error(`snapshot: wave offer for unknown ${saved.kind} registration ${saved.handle}`);
      link._waveOffer = { token: saved.token, signature: saved.signature, worker: link.worker, registration };
    }
    _sendStateOut(link) {
      return {
        nextThreadSendFrameToken: link.nextThreadSendFrameToken || 0,
        threadSendDepth: link.threadSendDepth || 0,
        sendDrivers: (link.sendDrivers || []).map(rec => ({ ...rec,
          yieldState: { waitPolls: rec.yieldState.waitPolls, waitStartedAt: rec.yieldState.waitStartedAt,
            ...(rec.yieldState.callbackDisplay ? { callbackDisplay: { ...rec.yieldState.callbackDisplay } } : {}) } })),
        threadSendWaitResults: [...(link.threadSendWaitResults || [])].map(([key, r]) =>
          [key, { token: r.token, phase: r.phase, done: r.done, lastError: r.lastError }]),
      };
    }
    _sendStateIn(link, saved) {
      link.nextThreadSendFrameToken = saved.nextThreadSendFrameToken;
      link.threadSendDepth = saved.threadSendDepth;
      link.sendDrivers = saved.sendDrivers;
      link.threadSendWaitResults = new Map(saved.threadSendWaitResults);
    }
    // { probe: true } asks each Worker only for its refusal (census).
    async snapshotSave({ probe = false } = {}) {
      const workers = [];
      for (const slot of [...this.threadLinks.keys()].sort((a, b) => a - b)) {
        const link = this.threadLinks.get(slot);
        const r = await link.snapshotSave(probe);
        if (r.error) throw new Error(r.error);
        if (r.reason) return { reason: `Worker slot ${slot}: ${r.reason}` };
        if (probe) continue;
        workers.push({ desc: { slot, tid: this.slotTid.get(slot), link: {
          startEip: link.startEip, startEsp: link.startEsp, stackBase: link.stackBase,
          stackMapped: link.stackMapped, stackTop: link.stackTop,
          inheritedWasmSetters: link.inheritedWasmSetters, d3dimLazySync: link.d3dimLazySync, _seq: link._seq,
          // Wave callback offers are tokened per link; the Worker's adopted
          // accepted token must stay behind the next one.
          _waveToken: link._waveToken }, sends: this._sendStateOut(link), waveOffer: this._waveOfferOut(link) }, snap: r.snap,
          xlat: r.xlat || null });
      }
      // The in-process main adapter's send frames, wait state and tokens.
      const local = this._localLink ? { ...this._sendStateOut(this._localLink),
        frames: this._localSendFrames.map(f => ({ ...f })), lastFrameToken: this._lastLocalSendFrameToken || 0,
        epoch: this._localSendWaits.epoch, resumes: [...this._localSendWaits.resumes],
        // main's process-send root wait (beginRootSend re-finds it on re-entry)
        rootSend: this._localSendWaits.rootSend ? { ...this._localSendWaits.rootSend } : null } : null;
      // The adapted promise route's send table (rows only, no promises).
      const processSends = this._processSendTable && this._processSendTable.rows.size
        ? this._processSendTable.snapshotState() : null;
      // freeSlots only when there are any: older saves stay byte-identical.
      return { reason: null, nextSlot: this._nextSlot,
        ...(this._freeSlots.length ? { freeSlots: this._freeSlots.slice() } : {}), workers,
        local: processSends ? { ...(local || {}), processSends } : local };
    }
    // Transactional restore owns only links it creates. Join them before the
    // session rolls memory back: broker detach also writes the writer rows.
    snapshotRestoreCheckpoint() {
      if (this.threadLinks.size || this._startingLinks.size)
        throw new Error('snapshot: guest-thread Workers exist before restore');
      const fields = ['_nextSlot', '_freeSlots', '_restoreWaveOffers', '_snapshotSends', '_processSendTable'];
      const before = fields.map(k => [k, Object.getOwnPropertyDescriptor(this, k)]);
      const local = this._localLink && {
        sends: this._sendStateOut(this._localLink), frames: this._localSendFrames.slice(),
        last: this._lastLocalSendFrameToken, waits: { ...this._localSendWaits },
      };
      return async () => {
        const links = new Set([...this.threadLinks.values(), ...this._startingLinks]);
        const outcomes = await Promise.allSettled([...links].map(link => link.stop()));
        const failed = outcomes.filter(r => r.status === 'rejected');
        if (failed.length) throw new AggregateError(failed.map(r => r.reason), 'snapshot Worker rollback retirement failed');
        this.threadLinks.clear(); this._startingLinks.clear(); this.slotTid.clear();
        for (const [k, descriptor] of before) {
          if (descriptor) Object.defineProperty(this, k, descriptor); else delete this[k];
        }
        if (local) {
          this._sendStateIn(this._localLink, local.sends);
          this._localSendFrames.splice(0, this._localSendFrames.length, ...local.frames);
          this._lastLocalSendFrameToken = local.last;
          Object.assign(this._localSendWaits, local.waits);
        }
      };
    }
    // Before memory is restored: one started (instantiated, not initialized)
    // Worker per descriptor, in the saved slots. { xlatProbe: wasmGlobals }
    // (a retranslating load) also asks each fresh Worker for this run's
    // translation policy; it returns Map(slot -> policy) for snapshotAdopt.
    async snapshotCreate(saved, { xlatProbe = null } = {}) {
      const policy = new Map();
      if (this.threadLinks.size || this._startingLinks.size) throw new Error('snapshot: guest-thread Workers exist before restore');
      this._restoreWaveOffers = new Map();
      for (const { slot, tid, link: fields, sends, waveOffer } of saved.workers) {
        if (waveOffer) this._restoreWaveOffers.set(slot, waveOffer);
        const link = this._newLink(slot);
        this._startingLinks.add(link);
        await link.start();
        this._startingLinks.delete(link);
        if (xlatProbe) policy.set(slot, await link.xlatProbe(xlatProbe));
        Object.assign(link, fields);
        if (sends) this._sendStateIn(link, sends);
        this.slotTid.set(slot, tid);
        this.threadLinks.set(slot, link);
      }
      this._nextSlot = saved.nextSlot;
      this._freeSlots = Array.isArray(saved.freeSlots) ? saved.freeSlots.slice() : [];
      if (saved.local && saved.local.frames && this._localLink) {
        this._sendStateIn(this._localLink, saved.local);
        this._localSendFrames.length = 0;
        for (const frame of saved.local.frames) this._localSendFrames.push(frame);
        this._lastLocalSendFrameToken = saved.local.lastFrameToken;
        this._localSendWaits.epoch = saved.local.epoch;
        this._localSendWaits.resumes = new Map(saved.local.resumes);
        this._localSendWaits.rootSend = saved.local.rootSend ? { ...saved.local.rootSend } : null;
      }
      // A restored run is a snapshot session; its send table continues.
      this.enableSnapshotSends();
      if (saved.local && saved.local.processSends) {
        this._processSendTable = new ThreadSendWaits.ProcessSendTable();
        this._processSendTable.restoreState(saved.local.processSends);
      }
      return policy;
    }
    // After memory and the main instance's globals: each Worker takes its SNAP
    // (and, under a retranslating load, its policy from snapshotCreate).
    async snapshotAdopt(snaps, { xlat = null } = {}) {
      for (const [slot, snap] of snaps) {
        const link = this.threadLinks.get(slot);
        if (!link) throw new Error(`snapshot: no restored Worker in slot ${slot}`);
        if (xlat && !xlat.has(slot)) throw new Error(`snapshot: no translation policy for Worker slot ${slot}`);
        await link.snapshotAdopt(snap, xlat ? xlat.get(slot) : null);
        // The adopted Worker re-announced its registrations before replying.
        this._waveOfferIn(link, this._restoreWaveOffers && this._restoreWaveOffers.get(slot));
      }
      this._restoreWaveOffers = null;
    }

    _newLink(slot) {
      return new WorkerLink({
        logicalWriterRegistry: this.logicalWriterRegistry,
        writerObservation: this.writerObservation,
        slot, memory: this.memory, module: this.module, sigs: this.sigs,
        terminalTransferDiagnostics: this.terminalTransferDiagnostics,
        cpuService: this.cpuService, constantImports: this.constantImports,
        sharedRenderWorker: this.sharedRenderWorker, d3dimGpu: this.d3dimGpu,
        d3dimLazySync: this.d3dimLazySync,
        createRenderEndpoint: this.createRenderEndpoint,
        broker: this.broker, workerUrl: this.workerUrl, log: this.log,
        renderPublication: this.renderPublication,
        espExpect: this.espExpect, forwardGuestLogs: this.forwardGuestLogs,
        dxTraceLocal: this.dxTraceLocal, rpcWaitByName: this.countCalls,
        onAdvanceGuestTime: this.advanceGuestTime,
        findDll: this.findDll, onDllMapped: this.onDllMapped, onDllRetired: this.onDllRetired,
        onRpc: s => { this.audioRpcSlot=s; if (this.onRpcSlot) this.onRpcSlot(s); },
        onRpcEnd: s => { this.audioRpcSlot=null; if (this.onRpcSlotEnd) this.onRpcSlotEnd(s); },
      });
    }

    async spawnThread(spec) {
      if (this._stopped) throw new Error('guest thread host stopped');
      const slot = this._allocRpcSlot();
      this.slotTid.set(slot, spec.tid | 0);
      const link = this._newLink(slot);
      this._startingLinks.add(link);
      try {
        await link.start();
        if (this._stopped) throw new Error('guest thread host stopped');
        const r = await link.initGuestThread(spec);
        // Preserve allocation ownership even if shutdown wins bootstrap.
        link.stackMapped = r.stackMapped >>> 0;
        if (this._stopped) throw new Error('guest thread host stopped');
        // A toolbar change may have happened while this thread was starting.
        while (link.d3dimLazySync !== this.d3dimLazySync) {
          link.d3dimLazySync = this.d3dimLazySync;
          await link.callExport('d3dim_lazy_enable',
            this.sharedRenderWorker && this.d3dimLazySync ? 1 : 0);
          if (this._stopped) throw new Error('guest thread host stopped');
        }
        // Retain the initial registers and stack range for scheduler events
        // and overlap diagnostics after the worker has finished booting.
        link.startEip = r.eip >>> 0;
        link.startEsp = r.esp >>> 0;
        link.stackBase = r.stackBase >>> 0;
        link.stackMapped = r.stackMapped >>> 0;
        link.stackTop = r.stackTop >>> 0;
        link.inheritedWasmSetters = Array.isArray(r.inheritedWasmSetters)
          ? r.inheritedWasmSetters.slice() : [];
        this._startingLinks.delete(link);
        if (this._stopped) throw new Error('guest thread host stopped');
        this.threadLinks.set(slot, link);
        // Shared-heap stack allocation must never overlap another thread.
        for (const [otherSlot, other] of this.threadLinks) {
          if (otherSlot === slot || !other.stackTop) continue;
          if (link.stackBase < other.stackTop && other.stackBase < link.stackTop) {
            this.log(`[guest-worker] STACK OVERLAP: slot ${slot} `
              + `0x${link.stackBase.toString(16)}-0x${link.stackTop.toString(16)} overlaps slot `
              + `${otherSlot} 0x${other.stackBase.toString(16)}-0x${other.stackTop.toString(16)}`);
          }
        }
        this.log(`[guest-worker ${slot}] guest thread tid=${spec.tid} EIP=0x${(r.eip >>> 0).toString(16)} `
          + `ESP=0x${(r.esp >>> 0).toString(16)} `
          + `stack=0x${link.stackBase.toString(16)}-0x${link.stackTop.toString(16)}`);
        this.log(`[guest-worker ${slot}] inherited WASM globals: ${link.inheritedWasmSetters.join(',') || '(none)'}`);
        return link;
      } catch (error) {
        // A failed bootstrap can still own a Worker and its allocated stack.
        // Retire before annotating: arbitrary rejection values (including
        // frozen errors and throwing setters) must never bypass cleanup.
        const metadata = { workerLink: { value: link, configurable: true, writable: true } };
        try { await this.dropThread(link); }
        catch (retirementError) {
          metadata.retirementError = { value: retirementError, configurable: true, writable: true };
        }
        let failure = error;
        try { Object.defineProperties(error, metadata); }
        catch (_) {
          // Preserve mutable error identity when possible; otherwise expose
          // the exact original value as cause without coercing user objects.
          failure = new Error('Guest thread bootstrap failed', { cause: error });
          Object.defineProperties(failure, metadata);
        }
        throw failure;
      }
    }

    _allocRpcSlot() {
      if (this._freeSlots.length) return this._freeSlots.shift();
      if (this._nextSlot >= RPC.RPC_MAX_SLOTS)
        throw new Error(`out of RPC slots for guest threads (${RPC.RPC_MAX_SLOTS - 1} live Worker threads)`);
      return this._nextSlot++;
    }

    // A slot goes back to the free list only when its Worker is terminated
    // (link._retirementComplete: terminate() and the writer detach both
    // succeeded) and no other link -- live, starting or still retiring --
    // names it. retireSlot bumps the slot's generation first, so an import
    // answer still in flight for the terminated Worker is dropped.
    _releaseRpcSlot(link) {
      const slot = link.slot | 0;
      if (slot <= 0 || !link._retirementComplete || this._stopped) return false;
      if (this._freeSlots.includes(slot) || this.threadLinks.has(slot) || this.link?.slot === slot ||
          [...this._startingLinks, ...(this._retirementLinks || [])].some(other => other.slot === slot)) return false;
      // Reuse is only safe where the broker generation-tags the slot (a late
      // answer for the old owner is dropped); without that, keep it retired.
      if (!this.broker || typeof this.broker.retireSlot !== 'function') return false;
      this.broker.retireSlot(slot);
      if (this.audioRpcSlot === slot) this.audioRpcSlot = null;
      this._freeSlots.push(slot);
      return true;
    }

    dropThread(link) {
      if (!link) return Promise.resolve();
      for (const rec of link.sendDrivers || []) this._sendFrameWiring(rec).display?.cancel();
      const links = this._retirementLinks || (this._retirementLinks = new Set());
      links.add(link);
      let stopping;
      try { stopping = Promise.resolve(link.stop()); }
      catch (error) { stopping = Promise.reject(error); }
      const retirement = stopping.then(() => {
        links.delete(link);
        const wasStarting = this._startingLinks.delete(link);
        // An old completion must never erase a newer owner of this slot.
        if (this.threadLinks.get(link.slot) === link) {
          this.threadLinks.delete(link.slot);
          this.slotTid.delete(link.slot);
        } else if (wasStarting && !this.threadLinks.has(link.slot)
            && ![...this._startingLinks].some(other => other.slot === link.slot)) {
          this.slotTid.delete(link.slot);
        }
        this._releaseRpcSlot(link);
      }).catch(error => {
        try { this.log(`[guest-worker ${link.slot}] retirement retained: ${error?.message || error}`); }
        catch (loggingError) {
          throw new AggregateError([error, loggingError], 'Guest thread retirement and logging failed');
        }
        throw error;
      });
      // Scheduler exits are synchronous. Keep failures observable to callers
      // and retain the owner for explicit shutdown/retry without an unhandled rejection.
      retirement.catch(() => {});
      return retirement;
    }

    // --- slot 0 delegation ----------------------------------------------------

    callExport(name, ...args) { return this.link.callExport(name, ...args); }

    async observeHeroes3Walk(action, options) {
      const link = this.link;
      if (!link || link.slot !== 0) throw new Error('Heroes III walk observation requires the main owning Worker');
      const result = await link.observeHeroes3Walk(action, options);
      if (this.link !== link) throw new Error('Heroes III walk observation main Worker replaced');
      return result;
    }

    readQuake2LoadObservation() { return this.link.readQuake2LoadObservation(); }
    // Ordinary main waits have no callback reservation token. The existing
    // command refuses to borrow a frame currently owned by a nested send.
    resumeMainMessageWait(hostInput) {
      return this.link.resumeThreadSendMessageWait(!!hostInput).then(({t,seq,...result})=>result);
    }

    async setLazySync(on) {
      this.d3dimLazySync = !!on;
      const enabled = this.sharedRenderWorker && this.d3dimLazySync ? 1 : 0;
      await Promise.all([this.link, ...this.threadLinks.values()].filter(Boolean).map(link => {
        link.d3dimLazySync = this.d3dimLazySync;
        return link.callExport('d3dim_lazy_enable', enabled);
      }));
    }

    // ThreadManager reads the PE's metadata through here, because in the browser
    // the only instance that has ever seen the image is slot 0's. When the main
    // thread is local it is the same read, without the round trip.
    async readExports(names) {
      if (this.localMainExports) {
        const ex = this.localMainExports();
        const out = {};
        for (const name of names || []) {
          out[name] = typeof ex[name] === 'function' ? (ex[name]() >>> 0) : null;
        }
        return out;
      }
      return this.link.readExports(names);
    }

    slice(steps, sync) { return this.link.slice(steps, sync); }
    observeDrakanActor(options) { return this.link.observeDrakanActor(options); }

    // Boot a PE inside the worker. Mirrors host.js's own sequence; the bytes go
    // into shared memory from here, and only the export calls are marshalled.
    async loadPe(exeBytes, exeName, processId, opts = {}) {
      if (processId !== undefined) {
        try { await this.callExport('set_process_id', processId | 0); } catch (_) {}
      }
      const owner = {call: (name,...args) => this.callExport(name,...args),
        read: names => this.readExports(names)};
      await ProcessBoot.configureExeOwned(owner, this.memory.buffer, {
        name: exeName, drive: opts?.exeDrive || undefined, args: opts?.extraArgs,
      });
      const {entry} = await ProcessBoot.stageAndLoadPeOwned(owner, this.memory.buffer, exeBytes);
      try { await this.callExport('init_dx_com_thunks'); } catch (_) {}
      return entry >>> 0;
    }

    // Load DLLs inside the worker. The bytes are copied over rather than left
    // in shared memory because the loader wants plain arrays, and a few MB once
    // per launch is not worth a second protocol.
    async loadDlls(configs, exeBytes, opts) {
      // This is a Worker protocol boundary, not a pass-through JS call. Host
      // loader options also contain callbacks (resource registration and guest
      // clock advancement), which WebKit correctly refuses to structured-clone.
      // Marshal only the data the worker-side loader can consume. Doing this
      // here keeps stale/mixed host.js versions from making every Win16 launch
      // fail before the otherwise empty PE-DLL phase.
      const workerConfigs = (configs || []).map(config => {
        const copy = { name: config.name, bytes: config.bytes };
        if (config.path !== undefined) copy.path = config.path;
        return copy;
      });
      const workerOpts = {};
      if (opts && typeof opts.exeName === 'string') workerOpts.exeName = opts.exeName;
      if (opts && typeof opts.extraArgs === 'string') workerOpts.extraArgs = opts.extraArgs;
      if (opts && typeof opts.maxBlocks === 'number') workerOpts.maxBlocks = opts.maxBlocks;
      const link = this.link;
      // Startup can now await host work. Stop must join its loader unwind,
      // just as it does for thread notifications and dynamic LoadLibrary.
      link._notificationUsed = true;
      let resourceId;
      if (typeof opts?.registerDllResources === 'function') {
        resourceId = (link._dllResourceSequence || 0) + 1;
        if (!Number.isSafeInteger(resourceId)) throw new Error('DLL resource request identity exhausted');
        link._dllResourceSequence = resourceId;
        if (!link._dllResourceRequests) link._dllResourceRequests = new Map();
        link._dllResourceRequests.set(resourceId, { configs: workerConfigs,
          callback: opts.registerDllResources, controller: new AbortController(), started: false });
        workerOpts.resourceId = resourceId;
      }
      let completed = false;
      try {
        const r = await link._ask({ t: 'loadDlls', configs: workerConfigs, exeBytes, opts: workerOpts }, 120000);
        completed = true;
        return r.results || [];
      } finally {
        const request = link._dllResourceRequests?.get(resourceId);
        if (!completed) request?.controller.abort();
        link._dllResourceRequests?.delete(resourceId);
      }
    }

    // NE modules continue the task's selector arena and patch its far-import
    // thunks, so they must be loaded by the same instance that loaded the NE
    // executable. In browser guest-main mode that instance lives here, not in
    // host.js's idle ownership-token instance.
    async loadWin16Dlls(exeBytes, files, extraNames) {
      const r = await this.link._ask({
        t: 'loadWin16Dlls', exeBytes, files, extraNames,
      }, 120000);
      return r;
    }

    // deps: [{ fileName, bytes }] -- the DLL's static imports, dependencies
    // before dependents, mapped first (host.js _handleLoadLibraryThreaded).
    async serviceDllYield(link) {
      return (link || this.link)._ask({ t: 'serviceDllYield' }, 120000);
    }

    async loadLibrary(bytes, fileName, link, deps = []) {
      return (link || this.link)._ask({ t: 'loadLibrary', bytes, fileName, deps }, 120000);
    }

    // Load a COM server DLL for a guest parked on yield reason 3. exeBytes is
    // passed so the worker can re-patch the EXE's import table, which is what
    // makes a late-loaded DLL's exports reachable from the already-loaded image.
    async comLoadDll(bytes, fileName, exeBytes, link) {
      return (link || this.link)._ask({ t: 'comLoadDll', bytes, fileName, exeBytes }, 120000);
    }
  }

  // PE staging writes happen on the host between awaited export requests.
  // Cover that whole operation, including calls begun before observation arm.
  const loadPe = GuestThreadHost.prototype.loadPe;
  GuestThreadHost.prototype.loadPe = function(...args) {
    this._hostWritesInFlight = (this._hostWritesInFlight || 0) + 1;
    const epoch = this.writerObservation;
    try {
      const observationApi = typeof require === 'function' ? require('./render-worker') : root.RenderWorker;
      const result = epoch ? observationApi.observeHostWrite(epoch, loadPe, this, args) : loadPe.apply(this, args);
      return result.finally(() => { this._hostWritesInFlight--; });
    } catch (error) { this._hostWritesInFlight--; throw error; }
  };

  const api = { GuestThreadHost, WorkerLink };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else { root.GuestThreadHost = GuestThreadHost; root.GuestWorkerLink = WorkerLink; }
})(typeof self !== 'undefined' ? self : this);
