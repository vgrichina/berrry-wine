// ThreadManager: multi-instance threading for wine-assembly
// Each WASM instance = one thread, sharing the same linear memory.

// 4 was 'help_load' and is not in this map because no WAT or JS path ever sets
// it — the help engine fetches through host imports instead of parking the
// guest. Leaving it listed made worker mode look like it had two async yields
// left to port when it had one.
const YIELD_NAMES = { 1: 'wait', 2: 'exit', 3: 'com_load_dll', 5: 'load_library', 6: 'modal_dialog', 7: 'message_wait', 8: 'net_wait', 9: 'critical_section', 10: 'send_message', 11: 'self_suspend', 12: 'io_wait', 13: 'vblank_wait', 14: 'clock_spin', 15: 'peek_spin', 18: 'ne_lifecycle' };
// Win32 has no small ceiling on kernel synchronization objects and real
// programs rely on that: Warcraft III's startup pre-creates 2048 events in
// one loop before it does anything else. A table that runs out returns NULL
// from CreateEvent/CreateMutex, which callers spin on rather than report.
// Must stay in step with $SYNC_TABLE's declared size and lib/guest-rpc.js.
const MAX_SYNC_OBJECTS = 4096;
// How far the global deadline clock (`deadlineClock`) may trail real time.
const DEADLINE_CLOCK_MAX_LAG_MS = 100;
// Upper bound on how long a cooperative thread's clock spin park sleeps it.
// The park names the next millisecond, so this only guards a bogus deadline.
const CLOCK_PARK_MAX_MS = 50;
// Free-run worker threads re-dispatch themselves only while host steps keep
// coming; a paused or finished run stops handing out slices after this long.
const FREE_RUN_STEP_STALE_MS = 250;
// CLI only. A child inherits the endpoint, never ownership of the server.
let cliEventNamespace;
let cliSharedHeapClient;
let cliSharedProcessKey;
let cliEventRetirement;
const cliEventClients = new Set();
// "pid:birth" for the shared-heap authority (which requires /^[0-9]+:[0-9]+$/).
// The birth token is the kernel's process start time: shared by every Worker
// thread of this process, different after PID reuse, and not inherited by a
// child. Linux reads it from /proc/self/stat (start time in clock ticks).
// macOS/BSD have no /proc -- every Win98 shared-heap call, first reached at a
// DLL thread detach, threw ENOENT there -- so read ps's lstart, the same
// kernel start time, as whole epoch seconds. performance.timeOrigin would not
// do: it is per-thread. Anything else fails explicitly.
function cliProcessBirthKey() {
  const fs = require('node:fs');
  if (fs.existsSync('/proc/self/stat')) {
    const stat = fs.readFileSync('/proc/self/stat', 'utf8');
    const birth = stat.slice(stat.lastIndexOf(')') + 2).split(/\s+/)[19];
    return process.pid + ':' + birth;
  }
  const lstart = require('node:child_process').execFileSync('ps',
    ['-o', 'lstart=', '-p', String(process.pid)], { encoding: 'utf8', env: { ...process.env, LC_ALL: 'C' } }).trim();
  const birth = Date.parse(lstart);
  if (!Number.isFinite(birth)) throw new Error(`shared heap: no process start time for pid ${process.pid} (${lstart})`);
  return process.pid + ':' + Math.floor(birth / 1000);
}
function cliEventEndpoint() {
  if (cliEventRetirement) throw Object.assign(new Error('Named event namespace retiring'), { code: 'ECLOSED' });
  if (!cliEventNamespace) {
    const { NamedEventAuthority } = require('./named-event-authority');
    const inherited = process.env.WINE_NAMED_EVENT_ENDPOINT;
    const owner = inherited ? null : new NamedEventAuthority();
    const endpoint = inherited ? JSON.parse(inherited) : owner.endpoint;
    cliEventNamespace = { owner, endpoint };
    process.env.WINE_NAMED_EVENT_ENDPOINT = JSON.stringify(endpoint);
    process.once('exit', () => {
      for (const client of cliEventClients) {
        try { client.shutdown(); } catch (_) { /* unknown outcome; never replay */ }
      }
      // Exit kills this process's Workers. Only the owner removes its socket.
      if (owner) require('node:fs').rmSync(owner.directory, { recursive: true, force: true });
    });
  }
  return cliEventNamespace.endpoint;
}
const _workerGlobals = typeof require !== 'undefined'
  ? require('./worker-imports') : globalThis.workerImports;
const _threadDllLoader = typeof require !== 'undefined' ? require('./dll-loader') : globalThis.DllLoader;
const _threadMemUtils = typeof require !== 'undefined'
  ? require('./mem-utils') : globalThis.memUtils;
const _threadRenderObservation = typeof require !== 'undefined'
  ? require('./render-worker') : globalThis.RenderWorker;
// Resolved at use: in the page guest-rpc.js loads after this file.
const _threadGuestRpc = () => typeof require !== 'undefined'
  ? require('./guest-rpc.js') : globalThis.GuestRpc;
const {
  createInheritedWasmGlobals: _createInheritedWasmGlobals,
  recordInheritedWasmGlobal: _recordInheritedWasmGlobal,
  mergeInheritedWasmGlobals: _mergeInheritedWasmGlobals,
  captureInheritedWasmGlobals: _captureInheritedWasmGlobals,
  applyInheritedWasmGlobals: _applyInheritedWasmGlobals,
} = _workerGlobals;

class ThreadManager {
  constructor(wasmModule, memory, mainInstance, makeImports, opts) {
    opts = opts || {};
    this.module = wasmModule;
    this.memory = memory;
    this.mainInstance = mainInstance;
    // This scheduler resolves a parked finite MsgWaitForMultipleObjects (yield
    // 1 + get_wait_msg_mask) for the instances it drives: the in-process main
    // here, and each cooperative thread at spawn. A guest Worker parks its own
    // by re-entry instead (lib/guest-worker.js).
    mainInstance?.exports?.set_msgwait_park?.(1);
    this.makeImports = makeImports; // (threadId) => imports object
    this._callbackLifecycleTrace = opts.callbackLifecycleTrace || null;
    this.writerObservation = null;

    this.threads = new Map(); // handle → { instance, state, startAddr, param, stackSize }
    this._nextHandle = 0xE1000;
    // DuplicateHandle(GetCurrentThread()) must turn the contextual -2 pseudo
    // handle into a durable process handle. Aliases point at the same thread
    // object so suspend counts and exit state stay shared across every handle.
    this._threadHandleAliases = new Map();
    // Per-reference scalars, captured by the existing threads snapshot graph.
    this._threadReferenceFlags = new Map();
    this._syncReferenceFlags = new Map();
    this._mainThreadState = {
      tid: 0, win32Tid: 1, state: 'active', suspendCount: 0,
      priority: 0, locale: 0x0409,
      comApartment: 0, comInitCount: 0, isMain: true,
    };
    this._pendingThreads = []; // threads awaiting spawn
    this._spawningWorkers = null; // the in-flight worker spawn pass, if any
    this._backgroundSpawnFlight = null; // pass already observed by the scheduler
    this._workerSpawnError = null; // background error delivered at the next boundary
    this.lastWorkerSliceBlocks = 0;
    // Set when a worker parks on net_wait; the caller clears it after
    // yielding to the host event loop so inbound frames can land.
    this._strictServiceTime = opts.strictServiceTime === true;
    this.netWaitPending = false;
    this._idleWaitWakes = new Set();
    this._netArrivals = 0;
    this._spawnedCount = 0; // total threads ever spawned
    // Worker slots 1..N, one decoded-cache partition each, alongside the main
    // thread's slot 0. src/00-regions.wat carves $THREAD_CACHE_BASE into ten,
    // so fifteen workers: at seven, Warcraft III's burst of thread creations
    // hit the wall and _beginthreadex returned 0 to a caller that treated it
    // as fatal (it keeps five threads alive and then asks for five more at
    // once). Raising this past the number of partitions $init_thread carves
    // silently overlaps two threads' caches, so the two numbers move together.
    this._maxWorkerThreads = 15;
    this._log = (typeof console !== 'undefined') ? console.log.bind(console) : () => {};
    this._quietTM = (typeof process !== 'undefined' && process.env && process.env.QUIET_TM) ? true : false;
    this._threadSnapshotSystemComplete = opts.threadSnapshotSystemComplete || (() => true);
    this._instantiateCooperative = typeof opts.instantiateCooperative === 'function'
      ? opts.instantiateCooperative
      : (module, imports) => new WebAssembly.Instance(module, imports);
    // Where this app's hwnd range starts. Read through a function rather than
    // captured: the browser shell assigns _hwndBase after init(), which is
    // when this manager is constructed, so a value snapshotted here would be
    // the default for every app but the first.
    this._appHwndBase = typeof opts.hwndBase === 'function'
      ? () => (opts.hwndBase() | 0) || 0x10001
      : () => 0x10001;
    this._traceThread = !!opts.traceThread;
    this._traceYield = !!opts.traceYield;
    this._onThreadEvent = typeof opts.onThreadEvent === 'function' ? opts.onThreadEvent : null;
    this._recordThreadEvents = !!(opts.recordThreadEvents || this._traceThread || this._onThreadEvent);
    this._threadEventSequence = 0;
    this._threadEvents = [];
    this._onThreadExit = typeof opts.onThreadExit === 'function' ? opts.onThreadExit : null;
    this._breakThreadFilter = (opts.breakThreadFilter == null) ? null : opts.breakThreadFilter|0;
    this._traceCallstack = !!opts.traceCallstack;
    this._traceCallstackDepth = opts.traceCallstackDepth || 16;
    this._traceEipRange = opts.traceEipRange || null;
    // --fault-null mode. Mutable globals are per-instance, so a worker sees
    // the setting only if we hand it over at spawn.
    this._faultUnmapped = opts.faultUnmapped || 0;
    // --count= addresses. Hit counters live in per-instance globals, so a
    // worker thread counts nothing unless its own instance is armed too.
    // Held by reference, not sliced: a `module+0xVA` spec is NaN until its DLL
    // loads and the caller resolves the list in place. A snapshot taken here
    // froze those slots at NaN, and (NaN >>> 0) is 0 -- so every worker spawn
    // re-armed the shared slot with address 0 and threw away the main
    // instance's arming.
    this._countAddrs = Array.isArray(opts.countAddrs) ? opts.countAddrs : [];
    // Feature/debug switches are process configuration stored in per-instance
    // WASM globals. Keep the explicit half here; getter-backed state (MMX,
    // breakpoint and watchpoint) is captured from main at each spawn so later
    // changes are inherited too.
    this._inheritedWasmGlobals = _createInheritedWasmGlobals();
    _mergeInheritedWasmGlobals(this._inheritedWasmGlobals, opts.inheritedWasmGlobals);
    if (opts.csStealAfter) {
      _recordInheritedWasmGlobal(this._inheritedWasmGlobals,
        'set_cs_steal_after', [opts.csStealAfter | 0]);
    }
    if (this._faultUnmapped) {
      _recordInheritedWasmGlobal(this._inheritedWasmGlobals,
        'set_fault_unmapped', [this._faultUnmapped | 0]);
    }
    if (this._traceCallstack) {
      _recordInheritedWasmGlobal(this._inheritedWasmGlobals,
        'set_callstack_enabled', [1]);
    }
    if (this._traceEipRange) {
      _recordInheritedWasmGlobal(this._inheritedWasmGlobals, 'set_trace_eip_range',
        [1, this._traceEipRange.lo >>> 0, this._traceEipRange.hi >>> 0]);
    }
    this._hasMessage = typeof opts.hasMessage === 'function' ? opts.hasMessage : null;
    // The process VFS, for servicing a spawned thread's io_wait (yield 12): a
    // provider-backed ReadFile parks until someone runs the async chunk fill.
    // A function, not a snapshot — the browser shell attaches the VFS to the
    // context after this manager is constructed.
    this._getVfs = typeof opts.getVfs === 'function' ? opts.getVfs : () => null;
    // How a spawned thread's parked lazy read gets its bytes. The page passes
    // one that shows the in-game wait window and offers Retry on a failed
    // fetch (host.js _fillParkedRead); the default is the bare VFS fill.
    this._fillIoReadHook = typeof opts.fillIoRead === 'function' ? opts.fillIoRead : null;
    this._renderSendTargets = new Set();
    this._renderSendContinuations = new Map();
    // Sender exports -> scheduler rounds spent waiting for its receiver to
    // reach a message call (see _sendTargetAtMessagePoint).
    this._sendParkRounds = new WeakMap();
    this._now = typeof opts.now === 'function' ? opts.now : Date.now;
    // Guest deadlines may advance by frozen steps; execution budgets must
    // still measure real elapsed time. Existing callers keep their clock.
    this._waitNow = typeof opts.waitNow === 'function' ? opts.waitNow : () => this._now();
    // Where a main-thread Sleep(n) starts counting. The headless clock's
    // batch base can sit up to one batch behind the tick the guest last read,
    // so a deadline taken from it lands a batch short or long; run.js passes
    // the last tick handed out instead. Default: the wait clock.
    this._sleepNow = typeof opts.sleepNow === 'function' ? opts.sleepNow : () => this._waitNow();
    // Global deadline clock (`?sched-arm=g`). The host runs guest threads in
    // bursts tens of milliseconds apart, so a Sleep(5) mixer's overdue wakes
    // run back to back and all see one instant. With this on, every clock
    // read -- any thread, main included -- returns one shared time that
    // stands at the earliest overdue timed-sleep deadline until that thread
    // has run: wakes see the time they asked for, in deadline order, and the
    // clock never goes backwards for anyone. Trails the real clock by at
    // most DEADLINE_CLOCK_MAX_LAG_MS; past that it jumps, as before.
    this.deadlineClock = false;
    // Cooperative clock spin parks sleep the thread to the park's deadline
    // (see postYield 14 in runSlice). `clockParkSleep: false` is the A/B arm
    // that restores "give up one turn, then run again".
    this._clockParkSleep = opts.clockParkSleep !== false;
    this._realWaitNow = this._waitNow;
    this._dcNow = 0;
    this._waitNow = () => (this.deadlineClock ? this.deadlineNow(this._realWaitNow()) : this._realWaitNow());
    this._profileThreadRun = typeof opts.profileThreadRun === 'function' ? opts.profileThreadRun : null;
    this._resolveThreadSendExternalYield = typeof opts.resolveThreadSendExternalYield === 'function'
      ? opts.resolveThreadSendExternalYield : null;
    this._audioThreadHotUntil = new Map();
    this._audioPriorityNextHotFirst = true;
    this._loadedDlls = [];
    this._callDllMain = _threadDllLoader.callDllMain;
    this._serviceDllYield = null;

    // Which scheduler is actually in charge, and it is a readout rather than a
    // promise: a UI switch that says "threads on" while this reads 'cooperative'
    // would be reporting a lie.
    //
    //   'cooperative'  guest threads are separate WASM instances round-robined
    //                  on this JS thread. Permanent — it is the CLI default and
    //                  the fallback wherever isolation is unavailable (§3.6).
    //   'worker'       one Worker per guest thread, all running at once. Needs
    //                  a GuestThreadHost, which needs cross-origin isolation.
    this.workerBackend = opts.workerBackend || null;
    this.terminalTransferDiagnostics = opts.terminalTransferDiagnostics === true;
    this.serialSlices = !!opts.serialSlices;   // debug: never run two guest threads at once
    this.csStealAfter = opts.csStealAfter | 0;  // 0 = keep the WAT's own default
    this.backend = this.workerBackend ? 'worker' : 'cooperative';
    // RPC slot → thread handle. ExitThread takes no arguments: the cooperative
    // backend knows who called it because it called run() on that instance a
    // moment ago, and the worker backend has to be told, because the caller is
    // not on this thread at all.
    this._slotToHandle = new Map();
    if (this.workerBackend) {
      this.workerBackend.threadManager = this;
      this.workerBackend.onRpcSlot = slot => {
        this._runningThreadHandle = this._slotToHandle.get(slot | 0) || 0;
      };
      this.workerBackend.onRpcSlotEnd = () => { this._runningThreadHandle = 0; };
    }
    this.threadsRequested = !!opts.threadsRequested;
    // addr => "0x… (module+0x…)". A trapped worker reports a raw EIP, and in a
    // DLL that number depends on load order, so it differs run to run and lines
    // up with no disassembly. Falls back to plain hex when the host has no map.
    this._describeAddr = opts.describeAddr || (addr => `0x${(addr >>> 0).toString(16)}`);
    if (this.threadsRequested && !this.workerBackend) {
      this._log('[ThreadManager] real threads requested but no worker backend was supplied; '
        + 'running the cooperative scheduler.');
    }
    // Last metadata snapshot read from the guest's main Worker. Some fields
    // advance at runtime, so _workerPeMeta refreshes it for every new thread.
    this._peMeta = null;

    // Synchronization table (SharedArrayBuffer backed)
    this.syncTableAddr = mainInstance.exports.get_sync_table();
    this.syncView = new Int32Array(
      memory.buffer, this.syncTableAddr, MAX_SYNC_OBJECTS * 4); // 4 ints per object
    // Names and reference counts are process metadata rather than guest-visible
    // synchronization state. Every cooperative WASM instance shares this one
    // manager, matching Win32's process-local named-object namespace.
    this._syncRefs = new Uint32Array(MAX_SYNC_OBJECTS);
    this._syncNames = new Array(MAX_SYNC_OBJECTS).fill(null);
    // Recycled slots need a new identity. Otherwise a delayed SetEvent or
    // CloseHandle for the old object mutates the replacement in that slot
    // (an ABA collision). New references reserve their low two bits for
    // OVERLAPPED flags; high-pool identities cover recycled slots and aliases.
    this._syncCurrentHandles = new Uint32Array(MAX_SYNC_OBJECTS);
    this._syncEverUsed = new Uint8Array(MAX_SYNC_OBJECTS);
    this._syncHandleToIdx = new Map();
    this._nextSyncHandle = 0x0E000000;
    // Events, mutexes and semaphores share one case-sensitive kernel-object
    // namespace. The entry retains the type so a cross-type Create can return
    // ERROR_INVALID_HANDLE instead of quietly allocating a second object.
    this._namedSyncObjects = new Map();
    this._authorityEvents = new Map();
    this._eventTreeNamespace = null;
    this._treeEvents = new Map();
    this._treeMutexes = new Map();
    this._issuedTreeMutexes = new Set();
    this._treeSemaphores = new Map();
    this._issuedTreeSemaphores = new Set();
    this._issuedTreeEvents = new Set();
    this._issuedAuthorityEvents = new Set();
  }

  // --- snapshot (lib/snapshot, docs/snapshot.md) ---------------------------
  // The cooperative scheduler is one plain-data part: every own field of this
  // manager except construction-time wiring (functions, module/memory/main
  // instance, host hooks) and each thread record's `instance`, which restore
  // re-attaches by tid from the instances snapshotCreateInstances built.
  // Worker-backed threads (--threads, S8): each record's `link` is skipped the
  // same way and re-attached by slot to the Worker the backend rebuilt
  // (GuestThreadHost.snapshotCreate/snapshotAdopt, driven by the session).
  registerSnapshot(registry) {
    const heapRuntime = typeof process !== 'undefined' && process.versions?.node
      ? require('./snapshot/shared-heap-part').createHeapParticipant(this, {
        client: () => ThreadManager._ownedHeapClient(),
        owner: () => cliEventNamespace?.owner,
        processKey: cliProcessBirthKey,
      }) : null;
    if (heapRuntime) heapRuntime.register(registry);
    this._heapSnapshotRuntime = heapRuntime;
    const WIRING = new Set(['module', 'memory', 'mainInstance', 'syncView', 'workerBackend',
      'writerObservation', 'nativeFaultLatch', '_inheritedWasmGlobals', '_countAddrs',
      '_callbackLifecycleTrace', '_snapshotInstances', '_loadedDlls', '_peMeta',
      '_namedEventClient', '_writerObservationBoundary', '_authorityEvents', '_authorityWaits', 'snapshotTree',
      // Keyed by instance exports; carried by the 'thread-sends' part below.
      '_renderSendContinuations', '_renderSendTargets',
      // Which saved send roots this process is driving (a restore drives none).
      '_liveSendRoots',
      // The free-run slice hold of a save point (released after it).
      '_snapshotSliceHold', '_heapSnapshotRuntime']);
    registry.state('threads', this, {
      // v1 could issue odd event references, ambiguous with OVERLAPPED flags.
      // Refuse that schema rather than silently reinterpret saved guest handles.
      version: 2,
      owner: 'lib/thread-manager.js',
      after: ['clock'],
      classes: { ThreadManager },
      skip: (k, v, path) => (path === '$' && (WIRING.has(k) || typeof v === 'function')) ||
        (k === 'instance' && v && typeof v === 'object' && 'exports' in v) ||
        (k === 'link' && v && typeof v === 'object' && typeof v._ask === 'function') || k === '_sendParkRounds' ||
        k === 'workerSliceMs' ||  // wall-clock tally of a Worker's slices, not state
        // A Worker's cumulative µop tier counters (uop_stats in each slice
        // reply, kept on the record and on a parked reply for the exit
        // report): translation, not guest state. A load under other
        // translation flags would otherwise keep the saving run's.
        (k === 'uop' && path !== '$') ||
        // A parked reply's slice wall time and the Worker's cumulative RPC
        // tallies (read only into sliceStats diagnostics) are not state.
        ((k === 'ms' || k === 'rpc') && /\.parkedWait$/.test(path)),
      quiesce: () => this.snapshotQuiesce(),
      settle: () => this.snapshotSettle(),
      release: () => {
        if (this.workerBackend && this.workerBackend.snapshotReleaseSends) this.workerBackend.snapshotReleaseSends();
        const hold = this._snapshotSliceHold;
        this._snapshotSliceHold = null;
        if (hold) hold();
      },
      afterRestore: () => {
        const byTid = this._snapshotInstances || new Map();
        const attach = t => {
          if (!t || t.isMain || t.instance || !Number.isInteger(t.tid) || t.state === 'pending') return;
          const inst = byTid.get(t.tid);
          if (inst) t.instance = inst;
        };
        for (const t of this.threads.values()) attach(t);
        for (const t of this._threadHandleAliases.values()) attach(t);
        for (const t of new Set([...this.threads.values(), ...this._threadHandleAliases.values()])) {
          if (!t._dllAttachOperation) continue;
          if (t.state !== 'active' || !t.instance || t.link)
            throw new Error('snapshot DLL notification requires its live cooperative instance');
          _threadDllLoader.restoreDllThreadNotification({ exports: t.instance.exports,
            memoryBuffer: this.memory.buffer, log: this._quietTM ? null : this._log }, t._dllAttachOperation);
        }
        if (this.workerBackend && this.workerBackend.threadLinks) {
          for (const [slot, handle] of this._slotToHandle) {
            const t = this.threads.get(handle), link = this.workerBackend.threadLinks.get(slot);
            if (t && link && t.state !== 'exited') t.link = link;
          }
        }
        this._sendParkRounds = new WeakMap();
      },
    });
    // Cooperative cross-thread sends in progress: each parked send is a record
    // (see _dispatchCooperativeSend), keyed here by the sender's win32 tid; the
    // receivers parked inside one are kept by tid as well.
    registry.state('thread-sends', () => ({
      continuations: [...this._renderSendContinuations].map(([sender, rec]) => [this._cooperativeTidOf(sender), rec]),
      targets: [...this._renderSendTargets].map(target => this._cooperativeTidOf(target)),
    }), {
      owner: 'lib/thread-manager.js', after: ['threads'],
      apply: saved => {
        const exportsOf = tid => {
          const e = this._cooperativeTargetExports(tid);
          if (!e) throw new Error(`snapshot thread-sends: no instance for tid ${tid}`);
          return e;
        };
        this._renderSendContinuations = new Map(saved.continuations.map(([tid, rec]) => [exportsOf(tid), rec]));
        this._renderSendTargets = new Set(saved.targets.map(exportsOf));
      },
    });
    // Cross-process named events live in the authority; this process's view
    // is [handle, name, manual, signaled, refs held here]. Restore recreates
    // those references (the event is private to this process, see quiesce).
    const nameOf = handle => {
      const idx = this._getSyncIdx(handle);
      if (idx >= 0 && this._authorityEvents.has(handle) && this._syncNames[idx]) return this._syncNames[idx];
      throw new Error(`snapshot named-events: authority handle 0x${handle.toString(16)} has no name`);
    };
    // A guest-clock wait (snapshot session, private event) is saved as
    // [thread id, handle, timeout, deadline, result, entry sequence].
    registry.state('named-events', () => ({
      events: [...this._authorityEvents].map(([h, p]) => {
        const s = this._eventClient().peek(p.refs[0]);
        return [h, nameOf(h), s.manual, s.signaled, p.refs.length];
      }),
      waits: [...(this._authorityWaits || [])].map(([id, w]) =>
        [id, w.handle, w.timeout, w.deadline, w.result === undefined ? null : w.result, w.entry && w.entry.sequence || 0]),
    }), {
      owner: 'lib/thread-manager.js', after: ['threads'],
      live: () => {
        const n = [...(this._authorityWaits || new Map()).values()].filter(w => w.local && w.result === undefined).length;
        return n ? `${n} guest-clock named-event wait(s)` : null;
      },
      quiesce: () => {
        for (const w of (this._authorityWaits || new Map()).values()) {
          // In a session a wait is local unless its event is shared with a
          // process outside the saved tree (waitSingle).
          if (!w.local) return (typeof require === 'function' ? require('./snapshot/refusals') : globalThis.SnapshotRefusals).nonHermetic('named-event-peer', 'a named-event wait is registered in the authority');
        }
        // In a snapshot process tree every process of the namespace is saved
        // (lib/snapshot/process-tree.js): another holder is a tree member.
        if (this._snapshotTreeMember()) return null;
        const localRefs = new Map();
        for (const [h, p] of this._authorityEvents) {
          const name = nameOf(h);
          localRefs.set(name, (localRefs.get(name) || 0) + p.refs.length);
        }
        for (const [h, p] of this._authorityEvents) {
          if (this._eventClient().peek(p.refs[0]).refs !== localRefs.get(nameOf(h)))
            return (typeof require === 'function' ? require('./snapshot/refusals') : globalThis.SnapshotRefusals).nonHermetic('named-event-peer', `named event ${nameOf(h)} is also held by another process`);
        }
        return null;
      },
      apply: ({ events: saved, waits }) => {
        // A tree child restores after its parent (and older siblings) have
        // recreated a shared event: it opens what they made.
        const shared = !!(this.snapshotTree && this.snapshotTree.isChild);
        // The threads part has already restored the reference indices/flags.
        // Release only old provider leases here; closing guest handles would
        // delete that freshly restored state.
        for (const p of this._authorityEvents.values()) for (const ref of p.refs) this._eventClient().close(ref);
        this._authorityEvents.clear();
        this._authorityWaits?.clear();
        const client = saved.length ? this._eventClient() : null;
        const recreated = new Set();
        for (const [h, name, manual, signaled, n] of saved) {
          const refs = [];
          const first = client.create(name, manual, signaled);
          if (first.existed && !shared && !recreated.has(name)) throw new Error(`snapshot named-events: ${name} already exists in the authority`);
          recreated.add(name);
          refs.push(first.handle);
          for (let i = 1; i < n; i++) refs.push(client.open(name).handle);
          this._authorityEvents.set(h, { generation: first.generation, refs });
          this._issuedAuthorityEvents.add(h);
        }
        for (const [id, h, timeout, deadline, result, sequence] of waits) {
          const proxy = this._authorityEvents.get(h);
          if (!proxy) throw new Error(`snapshot named-events: wait on 0x${h.toString(16)}, no such event`);
          this._authorityWaits ||= new Map();
          this._authorityWaits.set(id, { handle: h, proxy, reference: proxy.refs[0], timeout,
            entry: { version: 1, sequence, reserved: true }, waitId: null, local: true, deadline,
            result: result === null ? undefined : result });
        }
      },
    });
  }

  // At a save point, before quiesce: a created thread's Worker spawn (a boot
  // by wall clock, while the page holds the guest clock) completes here, and
  // the backend's own starting/retiring Workers settle. Both happen anyway a
  // few batches later; at the save they happen first, in this run's own
  // timeline, so the saved state has the Worker or none.
  //
  // A cooperative thread parked on a provider-backed read (yield 12) holds an
  // async fill in t.ioFill. The fill lands the bytes in the VFS cache and
  // sets t.ioFillDone, which the thread's next slice consumes; both are plain
  // state once it has landed, so the save waits for it rather than refusing.
  //
  // No bound: each of these is hermetic and finishes; a hang is logged every
  // 10 s (refusals.settleWatch), never turned into a refusal.
  async snapshotSettle() {
    for (const t of this.threads ? this.threads.values() : []) if (t && t.ioFill) await t.ioFill;
    if (!this.workerBackend) return;
    const watch = (typeof require === 'function' ? require('./snapshot/refusals') : globalThis.SnapshotRefusals).settleWatch('guest threads');
    // Free-run: Worker slices are dispatched and not awaited, so one is in
    // flight at almost any host loop top. Hold new slices at the slice
    // boundary (what a writer observation does; a held thread is dispatched
    // by the release hook) and let the in-flight ones end, including one
    // whose slice is servicing a DLL or read yield. A thread inside its own
    // SendMessage ends at the send's park point instead (sendRoot).
    if (this.workerFreeRun && !this.serialSlices && !this._snapshotSliceHold && !this._writerObservationBoundary)
      this._snapshotSliceHold = this.holdWriterObservationBoundary();
    const sliceBusy = () => [...this.threads.values()].some(t => t &&
      (t.inFlight || t.freeRunPending || t.importRetryPreparing) && !t.sendRoot);
    for (;;) {
      if (this._pendingThreads.length) this.startPendingWorkers();
      const flight = this._backgroundSpawnFlight || this._spawningWorkers;
      if (flight) await flight.catch(() => {});   // a failure is kept in _workerSpawnError
      if (this.workerBackend.snapshotSettle) await this.workerBackend.snapshotSettle();
      while (sliceBusy()) {
        watch(`thread slice(s) ${[...this.threads.values()].filter(t => t && (t.inFlight || t.freeRunPending || t.importRetryPreparing) && !t.sendRoot).map(t => t.tid).join(',')}`);
        await new Promise(resolve => setTimeout(resolve, 1));
      }
      // A slice that ended in a SendMessage started a drive loop after the
      // backend's settle looked: go round once more so it parks too.
      const wb = this.workerBackend;
      const unparkedSend = wb._sendLoops && wb._sendLoops.size && !wb._sendPark;
      if (!(this._pendingThreads.length || this._spawningWorkers || this._backgroundSpawnFlight || sliceBusy() || unparkedSend)) return;
      watch(this._pendingThreads.length || this._spawningWorkers || this._backgroundSpawnFlight ? 'a thread spawn' : 'a cross-thread send to park');
      await new Promise(resolve => setTimeout(resolve, 1));
    }
  }

  // After snapshotSettle every transient here has finished, so each check is
  // an invariant: a break throws (fail fast), it is never a refusal. The
  // backend's own quiesce returns only allowlisted non-hermetic reasons.
  snapshotQuiesce() {
    const { invariant } = (typeof require === 'function' ? require('./snapshot/refusals') : globalThis.SnapshotRefusals);
    if (this.workerBackend) {
      // S8: live guest-thread Workers are adopted (one SNAP each) when the
      // backend says they are parked; a backend without that is refused.
      const wb = this.workerBackend;
      const live = (wb.threadLinks && wb.threadLinks.size) || (wb._startingLinks && wb._startingLinks.size);
      if (live && typeof wb.snapshotQuiesce !== 'function') invariant('a guest thread runs in a Worker this backend cannot adopt');
      const reason = live ? wb.snapshotQuiesce() : null;
      if (reason) return reason;
    }
    if (this._pendingThreads.length) invariant('thread spawn pending after settle');
    if (this._spawningWorkers || this._backgroundSpawnFlight) invariant('worker spawn in flight after settle');
    for (const t of this.threads.values()) {
      // A thread inside its own SendMessage is in flight for exactly that
      // send: its record (sendRoot) and the receiver's parked frames are the
      // state, and a restore re-enters them (_resumeSendRoot).
      if (t.sendRoot && !t.slicePromise) continue;
      if (t.slicePromise || t.inFlight || t.freeRunPending) invariant(`thread ${t.tid} slice still running after settle`);
      if (t.ioFill) invariant(`thread ${t.tid} read fill still in flight after settle`);
    }
    return null;
  }

  // Restore: build one cooperative instance per saved instance, in creation
  // order, before memory is written (so instantiation's own writes are
  // overwritten). Instances of threads that have since exited are built too:
  // they keep the instance list aligned and are otherwise unused.
  snapshotCreateInstances(saved) {
    this._snapshotInstances = new Map();
    for (const rec of saved) {
      if (rec.kind !== 'coop') continue;
      const imports = this.makeImports(rec.tid);
      const instance = this._instantiateCooperative(this.module, imports);
      if (imports && typeof imports.__setInstance === 'function') imports.__setInstance(instance);
      // Match normal spawn: initialization observes inherited process policy.
      // Restore overwrites setter memory and non-translation globals next.
      _applyInheritedWasmGlobals(instance.exports, this._workerWasmGlobals(this.mainInstance.exports));
      if (typeof imports.__initializeCooperative === 'function') imports.__initializeCooperative();
      this._snapshotInstances.set(rec.tid, instance);
    }
  }

  // Called by the CLI import adapter only; browser/local managers stay local.
  enableNamedEventAuthority() { this._useNamedEventAuthority = true; }

  captureNamedWaitEntry() { return require('./guest-rpc').captureWaitEntry(); }
  // The entry waitSingle needs for this wait, or undefined. Only a nonzero
  // wait on an authority-issued (named) event consumes one; every other wait
  // ignores it, and sampling it anyway cost a procfs read and readlink per
  // CLI wait_single (~4% of a threaded app's CLI CPU on Linux, re-notes/gta3).
  // Same predicate waitSingle applies to a direct caller's missing entry.
  namedWaitEntryFor(handle, timeout) {
    return timeout && this._issuedAuthorityEvents.has(handle >>> 0) ? this.captureNamedWaitEntry() : undefined;
  }

  // Explicit owner teardown as well as process-exit socket cleanup. A lost
  // reply poisons the provider client; never reconnect or replay a mutation.
  closeNamedEventAuthority() {
    try {
      for (const id of this._authorityWaits?.keys() || []) this._cancelAuthorityWait(id);
    } finally {
      this._authorityWaits?.clear();
      this._namedEventClientFailure = new Error('Owner closed');
      if (this._namedEventClient) {
        cliEventClients.delete(this._namedEventClient);
        this._namedEventClient.shutdown();
      }
    }
    return this._namedEventClient?.closing;
  }

  // How long a Worker thread parked in a blocking socket call (yield 8) waits
  // before re-entering it when no frame has arrived to end the wait sooner.
  static NET_WAIT_RETRY_MS = 4;

  static namedEventEnvironment() {
    return { ...process.env, WINE_NAMED_EVENT_ENDPOINT: JSON.stringify(cliEventEndpoint()) };
  }

  // Process-level CLI barrier, after guest Stop and native child EOF. A
  // manager closes only its own client; the shared-heap client and private
  // namespace outlive individual managers. Inherited servers are never ours.
  static retireNamedEventInfrastructure() {
    if (cliEventRetirement) return cliEventRetirement;
    let resolve, reject;
    cliEventRetirement = new Promise((yes, no) => { resolve = yes; reject = no; });
    const retirement = cliEventRetirement, namespace = cliEventNamespace;
    const errors = [];
    for (const client of cliEventClients) {
      try { client.shutdown(); } catch (error) { errors.push(error); }
    }
    (async () => {
      const { settleRetirements } = require('./named-event-authority');
      try { await settleRetirements(); } catch (error) { errors.push(error); }
      // Clients have synchronously released their refs and their Workers have
      // joined. Drain other active processes rather than terminating them.
      try { await namespace?.owner?.retire(); } catch (error) { errors.push(error); }
      if (errors.length) throw new AggregateError(errors, 'CLI named event retirement failed');
      cliEventClients.clear();
      cliSharedHeapClient = null; cliSharedProcessKey = null; cliEventNamespace = null;
      if (namespace?.owner && process.env.WINE_NAMED_EVENT_ENDPOINT === JSON.stringify(namespace.endpoint)) {
        delete process.env.WINE_NAMED_EVENT_ENDPOINT;
      }
      cliEventRetirement = null;
    })().then(resolve, reject);
    retirement.catch(() => {});
    return retirement;
  }

  static sharedHeapOperation(action, a, b, c, d) {
    if (cliEventRetirement) throw Object.assign(new Error('Named event namespace retiring'), { code: 'ECLOSED' });
    if (!cliSharedHeapClient) {
      const { NamedEventClient } = require('./named-event-authority');
      cliSharedHeapClient = new NamedEventClient(cliEventEndpoint());
      cliEventClients.add(cliSharedHeapClient);
    }
    if (action >= 20 && action <= 27 && !cliSharedProcessKey) cliSharedProcessKey = cliProcessBirthKey();
    return cliSharedHeapClient._call({ op: 'sharedHeap', action: action >>> 0, processKey: cliSharedProcessKey,
      a: a >>> 0, b: b >>> 0, c: c >>> 0, d: d >>> 0 });
  }

  static _ownedHeapClient() {
    if (cliEventRetirement) throw Object.assign(new Error('Named event namespace retiring'), { code: 'ECLOSED' });
    if (!cliSharedHeapClient) {
      const { NamedEventClient } = require('./named-event-authority');
      cliSharedHeapClient = new NamedEventClient(cliEventEndpoint());
      cliEventClients.add(cliSharedHeapClient);
    }
    return cliSharedHeapClient;
  }

  // In a snapshot process tree (lib/snapshot/process-tree.js) with another
  // process in it, every holder of a named event is a tree member.
  _snapshotTreeMember() {
    const tree = this.snapshotTree;
    return !!(tree && (tree.isChild || tree.hasChildren()));
  }

  _eventClient() {
    if (this._namedEventClientFailure) {
      throw Object.assign(new Error('Named event client initialization failed; no reconnect'), { code: 'ECLOSED' });
    }
    if (!this._namedEventClient) {
      const { NamedEventClient } = require('./named-event-authority');
      try { this._namedEventClient = new NamedEventClient(cliEventEndpoint()); }
      catch (error) { this._namedEventClientFailure = error; throw error; }
      cliEventClients.add(this._namedEventClient);
    }
    return this._namedEventClient;
  }

  _authorityEventReference(name, create, manualReset, initialState) {
    const existing = this._findNamedSyncObject(name);
    if (existing && existing.type !== 4) return 0x80000000;
    let idx = -1; // Each public reference owns an independent provider lease.
    if (idx < 0) {
      for (let i = 0; i < MAX_SYNC_OBJECTS; i++) {
        if (Atomics.load(this.syncView, i * 4 + 1) === 0) { idx = i; break; }
      }
    }
    if (idx < 0) return 0; // same allocation failure contract as local events
    let ref;
    try {
      const client = this._eventClient();
      ref = create ? client.create(name, !!manualReset, !!initialState) : client.open(name);
    } catch (error) {
      if (error.code === 'ENOENT' && !create) return 0;
      if (error.code === 'ENOSPC' && create) return 0;
      // The guest ABI only encodes missing/open and capacity/create failures.
      // Transport/validation failures must trap, not masquerade as those errors.
      throw error;
    }
    const handle = this._allocateSyncHandle(idx);
    let proxy = this._authorityEvents.get(handle);
    if (!proxy) {
      proxy = { generation: ref.generation, refs: [] };
      this._authorityEvents.set(handle, proxy);
      this._issuedAuthorityEvents.add(handle);
      this._syncNames[idx] = name;
      this._namedSyncObjects.set(name, { handle, type: 4 });
      Atomics.store(this.syncView, idx * 4, handle);
      Atomics.store(this.syncView, idx * 4 + 2, 0);
      Atomics.store(this.syncView, idx * 4 + 3, 0);
      // Type 4 is an authority proxy, NEVER a consumable local event word.
      Atomics.store(this.syncView, idx * 4 + 1, 4);
    }
    if (proxy.generation !== ref.generation) throw new Error('Named event generation changed with live references');
    proxy.refs.push(ref.handle);
    this._syncRefs[idx]++;
    return create && ref.existed ? (handle | 0x80000000) >>> 0 : handle;
  }

  // Browser launch configuration can arrive after construction (for example
  // an app manifest's copySuperops flag). Record it once and every subsequently
  // created cooperative or real Worker instance inherits it through the same
  // table. Returns false for a setter that is intentionally not inheritable.
  recordInheritedWasmGlobal(setter, ...args) {
    return _recordInheritedWasmGlobal(this._inheritedWasmGlobals, setter, args);
  }

  // The same, for state that changes while threads are already running: record
  // it for future threads AND push it into every live one. A mutable global is
  // per instance, so process-wide state set after a spawn -- the virtual LAN
  // room address, joined when the guest first asks for a room -- otherwise
  // reaches only the thread that happened to be running at the time.
  //
  // Worker-backed threads take it over their own link and the call is not
  // awaited: it lands before that worker's next slice, which is the ordering
  // that matters, and the caller is a host import that cannot await anything.
  setWasmGlobalAll(setter, ...args) {
    this.recordInheritedWasmGlobal(setter, ...args);
    for (const [, thread] of this.threads) {
      if (!thread || thread.state === 'exited') continue;
      const link = thread.link;
      if (link && typeof link.callExport === 'function') {
        Promise.resolve(link.callExport(setter, ...args)).catch(() => {});
        continue;
      }
      const fn = thread.instance && thread.instance.exports
        && thread.instance.exports[setter];
      if (typeof fn === 'function') fn(...args);
    }
  }

  // The read side of setWasmGlobalAll: call a getter on every guest thread's
  // instance and return [{ handle, value }]. A per-instance counter armed
  // process-wide counts on each thread separately -- NFS II enters its game
  // step on a worker thread, so main's own count stays at 0. An exited thread
  // keeps reporting the last value read from it, so a sum never goes backwards.
  async readWasmExportAll(getter, ...args) {
    const key = getter + '(' + args.join(',') + ')';
    const out = [];
    for (const [handle, thread] of this.threads) {
      if (!thread) continue;
      // Main is the caller's to read; never count it twice.
      const backend = this.workerBackend;
      if (backend && thread.link && (thread.link === backend.link || thread.link === backend._localLink)) continue;
      const last = thread._lastExportReads || (thread._lastExportReads = new Map());
      if (thread.state !== 'exited') {
        try {
          let value;
          if (thread.link && typeof thread.link.callExport === 'function') {
            value = await thread.link.callExport(getter, ...args);
          } else {
            const fn = thread.instance && thread.instance.exports
              && thread.instance.exports[getter];
            if (typeof fn === 'function') value = fn(...args);
          }
          if (typeof value === 'number') last.set(key, value >>> 0);
        } catch (_) {}
      }
      if (last.has(key)) out.push({ handle, value: last.get(key) });
    }
    return out;
  }

  _workerWasmGlobals(mainExports) {
    const state = _captureInheritedWasmGlobals(mainExports);
    _mergeInheritedWasmGlobals(state, this._inheritedWasmGlobals);
    // Count addresses may resolve from module+offset specs after construction,
    // so snapshot the live array for each spawn rather than recording it once.
    for (let i = 0; i < this._countAddrs.length; i++) {
      if (!Number.isFinite(this._countAddrs[i])) continue;
      _recordInheritedWasmGlobal(state, 'set_count', [i, this._countAddrs[i] >>> 0]);
    }
    return state;
  }

  // Windows calls every loaded DLL's entry point with DLL_THREAD_ATTACH before
  // the new thread procedure starts. Stock Win98 OLE32 relies on that loader
  // notification to establish per-thread COM state used by Explorer's tray.
  setLoadedDlls(results, callDllMain) {
    this._loadedDlls = Array.isArray(results)
      ? results.filter(item => item && item.dllMain).map(item => Object.assign({}, item))
      : [];
    this._callDllMain = typeof callDllMain === 'function' ? callDllMain : null;
  }

  _dllWantsThreadNotifications(exports, dll) {
    const query = exports && exports.dll_thread_notifications_enabled;
    // Older/external WASM modules have no query and retain the historical
    // behavior: notify every loaded DLL rather than silently dropping calls.
    return typeof query !== 'function' || !!query(dll.loadAddr | 0);
  }

  _notifyThreadDetach(thread) {
    if (!thread || thread._dllDetachNotified || !thread.instance) return true;
    const exports = thread.instance.exports;
    if (exports.get_exe_tls_recipe?.() || exports.get_dll_tls_owned_blocks?.()) {
      // Capture the real ThreadProc/ExitThread DWORD before a callback changes
      // the CPU. Keep the thread unsignaled while the serializable operation
      // sleeps or waits. The scheduler completes it after the actual RET.
      thread._normalCompletion ??= { code: thread._returnedDWORD ?? thread.exitCode,
        reason: thread._returnedDWORD === undefined ? 'ExitThread' : 'ThreadProc return' };
      if (!thread._dllAttachOperation) thread._dllAttachOperation = _threadDllLoader.beginDllThreadNotification({
        exports, memoryBuffer: this.memory.buffer, log: this._quietTM ? null : this._log,
      }, 3, this._loadedDlls);
      return false;
    }
    if (!this._callDllMain) return true;
    const gate = _threadDllLoader.tryDllCallbackGate(exports);
    if (!gate) return false;
    const priorHandle = this._runningThreadHandle;
    this._runningThreadHandle = [...this.threads].find(([, item]) => item === thread)?.[0] || priorHandle;
    try {
    // The loader unwinds thread teardown in reverse load order. Run this only
    // after guest execution returns to the scheduler: ExitThread reaches us
    // through a synchronous host import, where recursively running the same
    // WASM instance would be invalid. TerminateThread bypasses this helper,
    // matching Windows' no-cleanup contract for forced death.
    _threadDllLoader.notifyDllThread({ exports, memoryBuffer: this.memory.buffer,
      callDllMain: this._callDllMain, log: this._quietTM ? null : this._log,
      onLoadLibraryYield: this._serviceDllYield,
    }, 3, this._loadedDlls);
    thread._dllDetachNotified = true;
    return true;
    } finally { this._runningThreadHandle = priorHandle; gate.release(); }
  }

  _notifyThreadAttach(thread, handle) {
    if (thread._dllAttachNotified || (!this._callDllMain && !thread.instance.exports.get_exe_tls_recipe?.())) return true;
    const exports = thread.instance.exports;
    if (!thread._dllAttachOperation) {
      thread._dllAttachOperation = _threadDllLoader.beginDllThreadNotification({
        exports, memoryBuffer: this.memory.buffer,
        log: this._quietTM ? null : this._log,
      }, 2, this._loadedDlls);
    }
    return !!thread._dllAttachOperation;
  }

  _emitThreadEvent(type, details) {
    const event = Object.assign({
      sequence: ++this._threadEventSequence,
      type: String(type || ''),
    }, details || {});
    if (this._recordThreadEvents) this._threadEvents.push(event);
    if (this._traceThread) this._log(`[thread-event] ${JSON.stringify(event)}`);
    // A thread that just became runnable needs a host step to get its first
    // slice; a host parked on freeRunParkBound would otherwise sit it out.
    if (this.onRunnable && (type === 'create' || type === 'spawn' || type === 'resume')) {
      try { this.onRunnable(); } catch (_) {}
    }
    if (this._onThreadEvent) {
      try {
        this._onThreadEvent(Object.assign({}, event));
      } catch (err) {
        this._log(`[ThreadManager] onThreadEvent failed: ${err && err.message ? err.message : err}`);
      }
    }
    return event;
  }

  getThreadEvents() {
    return this._threadEvents.map(event => Object.assign({}, event));
  }

  markAudioThread(tid, hotMs) {
    tid = tid | 0;
    if (tid <= 0) return;
    const ms = Math.max(250, (hotMs | 0) || 1000);
    this._audioThreadHotUntil.set(tid, this._now() + ms);
  }

  _threadEntries(options) {
    const entries = Array.from(this.threads.entries());
    const preferTarget = ordered => {
      const preferred = options && (options.preferredThreadHandle >>> 0);
      if (!preferred) return ordered;
      const index = ordered.findIndex(([handle]) => (handle >>> 0) === preferred);
      if (index > 0) ordered.unshift(ordered.splice(index, 1)[0]);
      return ordered;
    };
    const byPriority = (a, b) => ((b[1] && b[1].priority) | 0) -
      ((a[1] && a[1].priority) | 0);
    if (!options || !options.prioritizeAudioThreads || !this._audioThreadHotUntil.size) {
      return preferTarget(entries.sort(byPriority));
    }
    const now = this._now();
    for (const [tid, until] of Array.from(this._audioThreadHotUntil.entries())) {
      if (until <= now) this._audioThreadHotUntil.delete(tid);
    }
    if (!this._audioThreadHotUntil.size) return preferTarget(entries.sort(byPriority));
    return preferTarget(entries.sort((a, b) => {
      const priorityOrder = byPriority(a, b);
      if (priorityOrder) return priorityOrder;
      const aHot = this._audioThreadHotUntil.has((a[1] && a[1].tid) | 0) ? 1 : 0;
      const bHot = this._audioThreadHotUntil.has((b[1] && b[1].tid) | 0) ? 1 : 0;
      return bHot - aHot;
    }));
  }

  _hasHotAudioThreads() {
    if (!this._audioThreadHotUntil.size) return false;
    const now = this._now();
    for (const [tid, until] of Array.from(this._audioThreadHotUntil.entries())) {
      if (until <= now) this._audioThreadHotUntil.delete(tid);
    }
    return this._audioThreadHotUntil.size > 0;
  }

  _hasPendingMessage(exports) {
    if (exports && exports.has_pending_message) {
      try {
        if (exports.has_pending_message() | 0) return true;
      } catch (_) {}
    }
    if (this._hasMessage) {
      try {
        if (this._hasMessage()) return true;
      } catch (_) {}
    }
    return false;
  }

  // A parked finite MsgWaitForMultipleObjects(Ex): yield 1 whose
  // get_wait_msg_mask has bit 31 (src/01-header.wat $wait_msg_mask). The
  // 24-byte frame alone cannot say so; WaitForMultipleObjectsEx shares it.
  _waitMsgMask(e) {
    const mask = e && e.get_wait_msg_mask ? e.get_wait_msg_mask() >>> 0 : 0;
    return (mask & 0x80000000) ? mask : 0;
  }

  // One poll of a parked MsgWait, the scheduler's half of $msgwait_run (09a5b):
  // a signaled handle first (WAIT_OBJECT_0+i; consumes like any wait), then a
  // queued message the QS_* mask accepts (WAIT_OBJECT_0+nCount), else 0xFFFF
  // and the caller's deadline logic decides. `e` is the waiting instance (its
  // own queue); hostInput says whether host-level input not yet in that queue
  // counts too (the main thread's). With bWaitAll the objects only count once
  // input is also there.
  _pollMsgWait(e, nCount, handlesPtr, waitAll, msgMask, threadId, hostInput) {
    const count = nCount | 0;
    const qs = msgMask & 0xFFFF;
    let ready = !!(e && e.msgwait_ready && (e.msgwait_ready(qs) | 0));
    if (!ready && hostInput && (qs & 0x4FF) && this._hasMessage) {
      try { ready = !!this._hasMessage(); } catch (_) {}
    }
    if (count > 0 && handlesPtr && (!waitAll || ready)) {
      const result = this.waitMultiple(count, handlesPtr, waitAll, 0, threadId);
      if (result !== 0xFFFF && result !== 0x102) return result;
    }
    return ready && (!waitAll || count === 0) ? count : 0xFFFF;
  }

  _readWaitReturnAddress(exports) {
    let retAddr = exports.guest_read32(exports.get_esp()) >>> 0;
    const codeStart = exports.get_code_start ? (exports.get_code_start() >>> 0) : 0;
    const codeEnd = exports.get_code_end ? (exports.get_code_end() >>> 0) : 0;
    if (codeStart && codeEnd && (retAddr < codeStart || retAddr >= codeEnd) && exports.get_dbg_prev_eip) {
      const prev = exports.get_dbg_prev_eip() >>> 0;
      const imageBase = exports.get_image_base ? (exports.get_image_base() >>> 0) : 0;
      if (prev >= codeStart && prev < codeEnd && imageBase) {
        const mem8 = new Uint8Array(this.memory.buffer);
        const start = _threadMemUtils.guestToWasm(
          prev, exports, this.memory, imageBase);
        for (let off = 0; off < 16 && start + off + 5 < mem8.length; off++) {
          if (mem8[start + off] === 0xFF && mem8[start + off + 1] === 0x15) {
            retAddr = (prev + off + 6) >>> 0;
            break;
          }
          if (mem8[start + off] === 0xE8) {
            retAddr = (prev + off + 5) >>> 0;
            break;
          }
        }
      }
    }
    return retAddr;
  }

  _completeWait(exports, result, waitStackBytes) {
    const retAddr = this._readWaitReturnAddress(exports);
    exports.clear_yield();
    exports.set_eax(result);
    exports.set_esp(exports.get_esp() + waitStackBytes);
    exports.set_eip(retAddr);
    return retAddr;
  }

  _allocateSyncReference() {
    // Round an inherited cursor upward; never mask an already issued identity.
    // No wrap: reissuing a closed handle would resurrect a stale reference.
    let handle;
    do {
      handle = Math.ceil(this._nextSyncHandle / 4) * 4;
      if (handle >= 0x0F000000) throw new Error('Synchronization handle namespace exhausted');
      this._nextSyncHandle = handle + 4;
    } while (this._syncHandleToIdx.has(handle) || this._resolveThreadHandle(handle));
    return handle;
  }

  _allocateSyncHandle(idx) {
    // Only 1024 aligned handles fit below the thread namespace at 0xE1000.
    // The table still has 4096 slots; excess slots use the existing high pool.
    const handle = !this._syncEverUsed[idx] && idx < 1024
      ? 0xE0000 + idx * 4 : this._allocateSyncReference();
    this._syncEverUsed[idx] = 1;
    this._syncCurrentHandles[idx] = handle;
    this._syncHandleToIdx.set(handle, idx);
    return handle;
  }

  // Get an index only while this exact issued handle still names the slot.
  _getSyncIdx(handle) {
    handle = handle >>> 0;
    const idx = this._syncHandleToIdx.get(handle);
    return idx === undefined ? -1 : idx;
  }

  _aliasSyncReference(handle) {
    const idx = this._getSyncIdx(handle);
    if (idx < 0) return 0;
    const alias = this._allocateSyncReference();
    this._syncHandleToIdx.set(alias, idx);
    this._syncRefs[idx]++;
    return alias;
  }

  handleInformation(op, handle, packed) {
    handle >>>= 0;
    // Internal CloseHandle classification, including retired/closed sync aliases.
    // The thread allocator is monotonic. Any skipped number in this interval
    // was already owned by the kernel synchronization table, never by VFS.
    // Use the existing snapshot-captured high-water mark, not a live lookup.
    if (op === 22) {
      const first = handle - 0xE0000;
      const sync = !(handle & 3) && ((first >= 0 && first < 0x1000 &&
        !!this._syncEverUsed[first / 4]) ||
        (handle >= 0x0E000000 && handle < this._nextSyncHandle));
      return +(sync || (handle >= 0xE1000 && handle < this._nextHandle));
    }
    const thread = this._resolveThreadHandle(handle);
    const map = thread && (this._threadHandleAliases.has(handle) || !thread.handleClosed) ? this._threadReferenceFlags
      : this._getSyncIdx(handle) >= 0 ? this._syncReferenceFlags : null;
    if (!map) return -6;
    let flags = map.get(handle) || 0;
    if (op === 21) {
      const mask = packed >>> 2 & 3;
      flags = (flags & ~mask) | (packed & mask);
      map.set(handle, flags);
    }
    return flags;
  }

  duplicateKernelReference(handle, inherit, options, sameProcess) {
    handle >>>= 0;
    let result = this.duplicateTreeEvent(handle, options, sameProcess);
    if (result) {
      if (result > 0) this.handleInformation(21, result, 12 | +!!inherit);
      return result;
    }
    const thread = this._resolveThreadHandle(handle);
    const idx = this._getSyncIdx(handle);
    if (!thread && idx < 0) return 0;
    if (thread?.handleClosed && !this._threadHandleAliases.has(handle)) return -6;
    if (!sameProcess) result = -50;
    else if (options & ~3) result = -87;
    else if (!(options & 2)) result = -50;
    else if (thread) {
      result = this._allocateThreadHandle();
      this._threadHandleAliases.set(result, thread);
    } else if (this._authorityEvents.has(handle)) {
      result = this._authorityEventReference(this._syncNames[idx], false);
    } else result = this._aliasSyncReference(handle);
    if (result > 0) this.handleInformation(21, result, 12 | +!!inherit);
    if (options & 1) this.closeSyncHandle(handle);
    return result || -4;
  }

  // Called from WASM host import
  _allocateThreadHandle() {
    let handle;
    do {
      handle = this._nextHandle++ >>> 0;
    } while (this.threads.has(handle) || this._threadHandleAliases.has(handle) ||
             this._syncHandleToIdx.has(handle));
    return handle;
  }

  _resolveThreadHandle(handle) {
    handle = handle >>> 0;
    return this.threads.get(handle) ||
      this._pendingThreads.find(pending => (pending.handle >>> 0) === handle) ||
      this._threadHandleAliases.get(handle) || null;
  }

  _resolveCurrentThread(win32Tid) {
    win32Tid = win32Tid >>> 0;
    if (win32Tid === 1) return this._mainThreadState;
    for (const candidate of this.threads.values()) {
      if ((((candidate.tid | 0) + 1) >>> 0) === win32Tid) return candidate;
    }
    return this._pendingThreads.find(candidate =>
      ((((candidate.tid | 0) + 1) >>> 0) === win32Tid)) || null;
  }

  _resolvePriorityThread(handle, win32Tid) {
    return (handle >>> 0) === 0xfffffffe
      ? this._resolveCurrentThread(win32Tid)
      : this._resolveThreadHandle(handle);
  }

  getThreadPriority(handle, win32Tid) {
    const thread = this._resolvePriorityThread(handle, win32Tid);
    return thread ? ((thread.priority || 0) | 0) : 0x7fffffff;
  }

  // One broker turn captures the registry, including CreateThread records
  // still booting. Aliases are handles, not additional threads. The caller
  // owns the destination until it publishes the immutable snapshot.
  snapshotThreads(out, capacity, processId, priorityClass) {
    // A per-process registry is not a system snapshot after a host creates
    // additional processes. Hosts must reject that scope until they have a
    // shared authority; check before touching the caller's staging buffer.
    if (!this._threadSnapshotSystemComplete()) return -50;
    out >>>= 0;
    capacity >>>= 0;
    const records = new Map();
    for (const thread of [this._mainThreadState, ...this._pendingThreads,
      ...this.threads.values()]) {
      if (!thread || thread.state === 'exited') continue;
      records.set(((thread.tid | 0) + 1) >>> 0, thread);
    }
    if (records.size > capacity) return -8; // Never publish a truncated list.
    if (!out || out + records.size * 12 > this.memory.buffer.byteLength) return -87;
    const base = new Map([[0x40, 4], [0x20, 8], [0x80, 13], [0x100, 24]])
      .get(priorityClass >>> 0);
    if (base === undefined) return -87;
    const view = new DataView(this.memory.buffer);
    let index = 0;
    for (const [tid, thread] of records) {
      const relative = thread.priority | 0;
      const realtime = priorityClass === 0x100;
      const priority = relative === -15 ? (realtime ? 16 : 1)
        : relative === 15 ? (realtime ? 31 : 15)
          : Math.max(realtime ? 16 : 1, Math.min(realtime ? 31 : 15, base + relative));
      view.setUint32(out + index * 12, tid, true);
      view.setUint32(out + index * 12 + 4, processId >>> 0, true);
      view.setInt32(out + index * 12 + 8, priority, true);
      index++;
    }
    return records.size;
  }

  setThreadPriority(handle, priority, win32Tid) {
    const thread = this._resolvePriorityThread(handle, win32Tid);
    if (!thread) return 0;
    thread.priority = priority | 0;
    this._emitThreadEvent('priority', {
      handle: handle >>> 0,
      tid: (thread.tid || 0) | 0,
      priority: thread.priority,
    });
    return 1;
  }

  getThreadLocale(win32Tid) {
    const thread = this._resolveCurrentThread(win32Tid);
    return thread ? ((thread.locale || 0x0409) >>> 0) : 0;
  }

  setThreadLocale(locale, win32Tid) {
    const thread = this._resolveCurrentThread(win32Tid);
    if (!thread) return 0;
    locale = locale >>> 0;
    if (!locale) return 0;
    // Win98's system and user default pseudo-LCIDs both resolve to this
    // emulated machine's en-US default. Concrete LCIDs retain their sort id.
    if (locale === 0x0400 || locale === 0x0800) locale = 0x0409;
    thread.locale = locale;
    this._emitThreadEvent('locale', {
      tid: (thread.tid || 0) | 0,
      locale: thread.locale >>> 0,
    });
    return 1;
  }

  // COM apartments belong to threads, not WASM instances. Keep the model and
  // nesting count on the same durable record as suspend/priority state so the
  // cooperative and real Worker backends observe identical Win32 behavior.
  initializeComApartment(reserved, flags, win32Tid) {
    const thread = this._resolveCurrentThread(win32Tid);
    if (!thread) return 0x8000FFFF; // E_UNEXPECTED
    reserved = reserved >>> 0;
    flags = flags >>> 0;
    // COINIT_MULTITHREADED is zero; the original Win32 flags occupy bits 1-3.
    if (reserved || (flags & ~0x0000000E)) return 0x80070057; // E_INVALIDARG
    const apartment = (flags & 0x00000002) ? 1 : 2; // 1=STA, 2=MTA
    const count = thread.comInitCount >>> 0;
    if (count) {
      if ((thread.comApartment | 0) !== apartment) return 0x80010106; // RPC_E_CHANGED_MODE
      if (count !== 0xFFFFFFFF) thread.comInitCount = (count + 1) >>> 0;
      return 1; // S_FALSE
    }
    thread.comApartment = apartment;
    thread.comInitCount = 1;
    return 0; // S_OK
  }

  isComApartmentInitialized(win32Tid) {
    return (this._resolveCurrentThread(win32Tid)?.comInitCount >>> 0) > 0 ? 1 : 0;
  }

  uninitializeComApartment(win32Tid) {
    const thread = this._resolveCurrentThread(win32Tid);
    if (!thread) return 0;
    const count = thread.comInitCount >>> 0;
    if (!count) return 0;
    thread.comInitCount = count - 1;
    if (!thread.comInitCount) thread.comApartment = 0;
    return 1;
  }

  duplicateCurrentThread(win32Tid) {
    const thread = this._resolveCurrentThread(win32Tid);
    if (!thread) return 0;
    const handle = this._allocateThreadHandle();
    this._threadHandleAliases.set(handle, thread);
    return handle;
  }

  // QueueUserAPC: the Win32 thread id a thread HANDLE names (main is 1), or 0
  // when the handle is unknown or its thread has exited. GetCurrentThread's
  // pseudo-handle is resolved in WAT and never reaches here, but a
  // DuplicateHandle copy of it does.
  threadApcTarget(handle, callerTid) {
    handle = handle >>> 0;
    if (handle === 0xfffffffe) return callerTid >>> 0;
    const thread = this._resolveThreadHandle(handle);
    if (!thread || thread.state === 'exited') return 0;
    if (thread === this._mainThreadState) return 1;
    return (((thread.tid | 0) + 1) >>> 0);
  }

  // QueueUserAPC published an APC for `win32Tid`. If that thread is parked in
  // an alertable SleepEx, end the sleep now: its next run() delivers the APC
  // and the sleep returns WAIT_IO_COMPLETION. A thread parked in an alertable
  // WaitFor*Ex needs no nudge -- its wait is re-polled every scheduler turn,
  // and the poll asks apc_wake_wait first. A native Worker's private sleep
  // mark must be read through its owning link, at the next slice boundary.
  alertThread(win32Tid) {
    win32Tid = win32Tid >>> 0;
    if (win32Tid === 1) {
      const e = this.mainInstance && this.mainInstance.exports;
      if (!e || !e.apc_alertable_sleeping) return;
      this.noteMainSleep();
      if (e.apc_alertable_sleeping() | 0) this._mainSleepUntil = 0;
      return;
    }
    const thread = this._resolveCurrentThread(win32Tid);
    if (thread?.link && thread.state === 'active') {
      thread.userApcAlertPending = true;
      return;
    }
    const e = thread && thread.instance && thread.instance.exports;
    if (!e || !e.apc_alertable_sleeping) return;
    if (e.apc_alertable_sleeping() | 0) {
      thread.sleepUntil = 0;
      thread.sleepCount = 0;
    }
  }

  isMainThreadSuspended() {
    return (this._mainThreadState.suspendCount | 0) > 0;
  }

  // True while the main thread is parked in a blocking wait that checkMainYield
  // is re-polling. The host's batch loop uses this to decide how much of the
  // batch belongs to the workers: a main thread waiting on a worker has nothing
  // to do until that worker signals, so the usual small per-batch worker slice
  // budget is throttling the only thread making progress.
  isMainWaitingOnThreads() {
    return (this._mainWaitPolls | 0) > 0 && this.hasActiveThreads();
  }

  // A Worker that serviced its own COM/LoadLibrary yield appended a row to the
  // shared DLL table and took thunks, but the count and the thunk cursor are
  // per-instance globals. The host's CoCreateInstance bridge looks the server
  // up through the MAIN instance, so unless main hears about the new row the
  // retried call asks for the same DLL again -- forever. Morrowind's music
  // thread reloaded l3codecx.ax 26 times, each copy 0x20000 lower, until the
  // mappings ran into live memory and the thread jumped into the main stack.
  async _publishLinkLoaderState(link, captured = null) {
    const main = this.mainInstance && this.mainInstance.exports;
    if (!main || !link || typeof link.callExport !== 'function') return;
    if (this.workerBackend && link === this.workerBackend._localLink) return;
    try {
      const dllCount = captured ? captured.dllCount | 0 : (await link.callExport('get_dll_count')) | 0;
      if (!main.has_shared_dll_registry?.() && main.get_dll_count && dllCount > (main.get_dll_count() | 0)) {
        if (main.set_dll_count) main.set_dll_count(dllCount);
        else if (main.test_set_dll_count) main.test_set_dll_count(dllCount);
      }
      this.publishWorkerThunkState({
        thunkEnd: captured ? captured.thunkEnd : (await link.callExport('get_thunk_end')) >>> 0,
        numThunks: captured ? captured.numThunks : (await link.callExport('get_num_thunks')) >>> 0,
      });
    } catch (error) { if (captured) throw error; }
  }

  // The call path of a trapped worker, read out of its own stack: the EBP
  // chain (each frame's return address) while it stays inside the thread's
  // stack, then the raw dwords at ESP. A wild EIP is almost always a bad
  // return or a call through a bad pointer, and only the frames name the
  // function that did it.
  _trapFrameWalk(thread, g) {
    try {
      const main = this.mainInstance && this.mainInstance.exports;
      const lo = thread.link.stackBase >>> 0, hi = thread.link.stackTop >>> 0;
      if (!main || !main.guest_read32 || !lo) return '';
      const rd = a => main.guest_read32(a) >>> 0;
      const inStack = a => a >= lo && a + 8 <= hi;
      const hex = v => `0x${(v >>> 0).toString(16)}`;
      // A pointer argument is shown with the dwords it points at, since the
      // bad value a frame calls through usually lives one load away.
      const arg = a => {
        const v = rd(a);
        if (v < 0x10000 || v >= 0x80000000) return hex(v);
        return `${hex(v)}{${[0, 4, 8].map(o => hex(rd(v + o))).join(',')}}`;
      };
      const frames = [];
      for (let bp = g.ebp >>> 0, n = 0; n < 16 && inStack(bp); n++) {
        frames.push(`${this._describeAddr(rd(bp + 4))}@0x${bp.toString(16)}`
          + `(${[8, 12, 16, 20].map(o => arg(bp + o)).join(' ')})`);
        const next = rd(bp);
        if (next <= bp) break;
        bp = next;
      }
      const words = [];
      for (let a = g.esp >>> 0, n = 0; n < 12 && inStack(a); n++, a += 4) {
        words.push(`0x${rd(a).toString(16)}`);
      }
      return (frames.length ? `\n  frames: ${frames.join(' <- ')}` : '\n  frames: (ebp outside stack)')
        + (words.length ? `\n  [esp]: ${words.join(' ')}` : '');
    } catch (_) {
      return '';
    }
  }

  createThread(startAddr, param, stackSize, creationFlags, threadIdWa, creatorWin32Tid) {
    creationFlags = creationFlags >>> 0;
    const tid = this._allocWorkerSlot();
    if (!tid) {
      this._log(`[ThreadManager] CreateThread failed: no decoded-cache slot for start=0x${startAddr.toString(16)}`);
      return 0;
    }
    const handle = this._allocateThreadHandle();
    this._dropExitedSlotHandles(tid);
    // The new thread's Win32 message queue is live from this call on: the
    // creator can PostThreadMessage to the id it gets back before the thread
    // has run an instruction. Clear any predecessor state HERE, synchronously,
    // and not when the thread's instance starts (init_thread): with the
    // Worker backend that start is asynchronous, and resetting the queue then
    // dropped a message already posted to it. Unreal Tournament's splash
    // thread lost its WM_QUIT that way, so the splash stayed above the
    // first-run wizard and took every click (issue #30).
    const queueOwner = this.mainInstance && this.mainInstance.exports;
    if (queueOwner && queueOwner.reset_thread_message_queue) {
      queueOwner.reset_thread_message_queue((tid + 1) | 0);
    }
    const suspendCount = (creationFlags & 0x4) ? 1 : 0;
    const resolvedStackSize = this._threadStackReserve(stackSize, creationFlags);
    const creator = this._resolveCurrentThread((creatorWin32Tid || 1) >>> 0) ||
      this._mainThreadState;
    this._pendingThreads.push({
      handle, tid, startAddr, param, stackSize: resolvedStackSize,
      creationFlags, suspendCount, priority: 0,
      locale: (creator.locale || 0x0409) >>> 0,
      comApartment: 0, comInitCount: 0,
    });
    // CreateThread returns a kernel HANDLE but lpThreadId receives a numeric
    // thread id. Worker cache slot N is initialized with current_thread_id
    // N+1, so publish that same value before the guest can use the output.
    if (threadIdWa) {
      const out = threadIdWa >>> 0;
      if (out + 4 <= this.memory.buffer.byteLength) {
        new DataView(this.memory.buffer).setUint32(out, (tid + 1) >>> 0, true);
      }
    }
    this._log(`[ThreadManager] CreateThread handle=0x${handle.toString(16)} start=0x${startAddr.toString(16)} param=0x${param.toString(16)} flags=0x${creationFlags.toString(16)} suspendCount=${suspendCount}`);
    this._emitThreadEvent('create', {
      handle: handle >>> 0,
      tid: tid | 0,
      startAddr: startAddr >>> 0,
      param: param >>> 0,
      stackSize: resolvedStackSize >>> 0,
      creationFlags,
      suspendCount,
    });
    return handle;
  }

  suspendThread(handle) {
    handle = handle >>> 0;
    // GetCurrentThread's pseudo-handle names the calling secondary thread.
    // Native RPC dispatch (or the cooperative slice) already owns this caller
    // identity; use its canonical handle so the existing self-yield tag applies.
    if (handle === 0xfffffffe && this._runningThreadHandle) {
      handle = this._runningThreadHandle >>> 0;
    }
    const thread = this._resolveThreadHandle(handle);
    if (!thread || thread.state === 'exited') return 0xFFFFFFFF;
    const previous = (thread.suspendCount || 0) >>> 0;
    // Win32 exposes MAXIMUM_SUSPEND_COUNT as 0x7f. Refuse the increment at
    // the limit instead of wrapping and accidentally making the thread run.
    if (previous >= 0x7f) return 0xFFFFFFFF;
    thread.suspendCount = previous + 1;
    if (this._traceThread) {
      this._log(`[ThreadManager] SuspendThread handle=0x${handle.toString(16)} previous=${previous} current=${thread.suspendCount}`);
    }
    this._emitThreadEvent('suspend', {
      handle,
      tid: (thread.tid || 0) | 0,
      previousSuspendCount: previous,
      suspendCount: thread.suspendCount >>> 0,
    });
    // The private high bit tells the WAT handler that the caller suspended
    // itself. Windows stops that thread before SuspendThread can return to its
    // next guest instruction; without an immediate dispatcher yield, old
    // Infinity Engine decoder threads execute their self-suspend loop again
    // and accumulate MAXIMUM_SUSPEND_COUNT before another thread can resume
    // them. The handler masks the tag before publishing the Win32 return value.
    return this._runningThreadHandle === handle
      ? ((previous | 0x80000000) >>> 0)
      : previous;
  }

  // Worker backend: a created thread that may run (not CREATE_SUSPENDED, or
  // resumed since) whose Worker has not finished booting. Records stay in
  // _pendingThreads until their spawn settles. The page holds the guest clock
  // while this is true (host.js _guestClockNow).
  hasBootingRunnableThread() {
    if (!this.workerBackend) return false;
    for (const pending of this._pendingThreads) {
      if (!((pending.suspendCount | 0) > 0)) return true;
    }
    return false;
  }

  resumeThread(handle) {
    handle = handle >>> 0;
    // The broker already owns the calling secondary's canonical handle.
    // Without one, GetCurrentThread names the existing main-thread record.
    const thread = handle === 0xfffffffe
      ? (this._runningThreadHandle
        ? this._resolveThreadHandle(this._runningThreadHandle)
        : this._resolveCurrentThread(1))
      : this._resolveThreadHandle(handle);
    if (!thread || thread.state === 'exited') return 0xFFFFFFFF;
    const previous = (thread.suspendCount || 0) >>> 0;
    if (previous > 0) thread.suspendCount = previous - 1;
    // A child startup parks before guest initialization. Only the transition
    // to zero admits that single continuation; nested resumes leave it parked.
    if (previous === 1) thread._wakeStartup?.();
    if (this._traceThread) {
      this._log(`[ThreadManager] ResumeThread handle=0x${handle.toString(16)} previous=${previous} current=${thread.suspendCount || 0}`);
    }
    this._emitThreadEvent('resume', {
      handle,
      tid: (thread.tid || 0) | 0,
      previousSuspendCount: previous,
      suspendCount: (thread.suspendCount || 0) >>> 0,
    });
    return previous;
  }

  // Where worker `tid` starts handing out hwnds. Every window an app makes,
  // from whichever thread, has to land inside that app's own
  // [base, base+0x10000) slice -- that range is what the shell prunes when the
  // app stops and what decides whose queued input an instance may take. Main
  // keeps the bottom half; the fifteen workers divide the top half into
  // 0x800 each. See the spawn site for why the split is uneven.
  workerHwndBase(tid) {
    return this._appHwndBase() + 0x8000 + ((tid - 1) * 0x800);
  }

  // How much stack Windows gives a new thread. dwStackSize 0 means the EXE's
  // SizeOfStackReserve, not a fixed default: compilers size frames against
  // it, and Zuma's resource loader probes a frame larger than 64KB with
  // _alloca_probe, which walked off our old 64KB stack and returned to 0.
  // A nonzero size is a commit size that only grows the reserve when it is
  // larger (rounded up to 1MB), unless STACK_SIZE_PARAM_IS_A_RESERVATION
  // (0x10000) says it is the reserve itself. Our stacks are committed up
  // front, so an implausibly large header default is capped at 8MB.
  _threadStackReserve(stackSize, creationFlags) {
    const requested = stackSize >>> 0;
    if (requested && (creationFlags & 0x10000)) return requested;
    const main = this.mainInstance && this.mainInstance.exports;
    const header = main && main.get_exe_stack_reserve
      ? (main.get_exe_stack_reserve() >>> 0) : 0;
    const reserve = Math.min(Math.max(header || 0x100000, 0x10000), 0x800000);
    if (requested > reserve) return ((requested + 0xFFFFF) & ~0xFFFFF) >>> 0;
    return reserve;
  }

  // Windows zero-fills a new stack. A committed range need not be one run of
  // WASM bytes (a commit can be split across backing extents), so translate
  // each page rather than filling from the base translation.
  _zeroGuestRange(base, size) {
    const main = this.mainInstance.exports;
    const bytes = new Uint8Array(this.memory.buffer);
    let off = 0;
    while (off < size) {
      const ga = (base + off) >>> 0;
      const len = Math.min(0x1000 - (ga & 0xFFF), size - off);
      const wa = main.guest_to_wasm(ga) >>> 0;
      bytes.fill(0, wa, wa + len);
      off += len;
    }
  }

  _allocWorkerSlot() {
    const used = new Set();
    for (const [, thread] of this.threads) {
      // Incomplete notification/hook retirement still owns this native slot.
      if (thread._exitCleanup && !thread._exitCleanup.complete) {
        used.add(thread.tid);
        continue;
      }
      if (thread.state === 'exited' && this.workerBackend && thread.link
          && !thread.link._retirementComplete) this.workerBackend.dropThread(thread.link);
      if (thread.state === 'exited' && (!this.workerBackend || !thread.link
          || thread.link._retirementComplete)) this._dropExitedSlotHandles(thread.tid);
      if (thread.state !== 'exited' || thread.stackAlloc || (this.workerBackend && thread.link
          && !thread.link._retirementComplete)) used.add(thread.tid);
    }
    for (const pending of this._pendingThreads) {
      if (pending.tid) used.add(pending.tid);
    }
    for (let tid = 1; tid <= this._maxWorkerThreads; tid++) {
      if (!used.has(tid)) return tid;
    }
    return 0;
  }

  _dropExitedSlotHandles(tid) {
    // Worker cache slots are reusable only after retirement and termination.
    // Cooperative threads need only exit. Keep an open Win32 handle separate
    // from slot ownership: its completed DWORD outlives the reusable Worker.
    for (const [handle, thread] of this.threads) {
      if (thread.tid === tid && thread.state === 'exited') {
        if (thread._exitCleanup && !thread._exitCleanup.complete) continue;
        if (this.workerBackend && thread.link && !thread.link._retirementComplete)
          throw new Error(`Worker slot ${tid} is still retiring`);
        // The old thread can no longer run, so its stack goes back to the
        // virtual pool; without this every thread a game spawns leaks one.
        const stack = thread.stackAlloc >>> 0;
        const main = this.mainInstance && this.mainInstance.exports;
        // A suspended bridge may still lease this backing. Keep both the
        // handle and slot ownership until a later allocation can retry it.
        if (stack && (!main || !main.guest_map_free || !main.guest_map_free(stack))) continue;
        thread.stackAlloc = 0;
        // Cooperative continuations and detach have finished. Publish only free
        // storage to the surviving instance; guest allocations may outlive TID.
        const owner = thread.instance && thread.instance.exports;
        if (!this.workerBackend && owner?.thread_retire_storage && main?.thread_adopt_heap_free) {
          if (!thread._heapStorageRetired) {
            owner.thread_retire_storage(thread.fsBase >>> 0);
            thread._heapStorageRetired = true;
          }
          this._moveCooperativeHeapFree(owner, main);
        }
        if (!thread.handleClosed) this._threadHandleAliases.set(handle, thread);
        this.threads.delete(handle);
      }
    }
  }

  _moveCooperativeHeapFree(from, to) {
    if (!from.thread_take_heap_free || !to.thread_adopt_heap_free) return;
    for (const large of [0, 1]) {
      const head = from.thread_take_heap_free(large) >>> 0;
      if (!head) continue;
      const status = to.thread_adopt_heap_free(head, large);
      if (status < 0) {
        // -1 incoming chain invalid, -2 receiving list invalid, -3 chains
        // intersect (src/10i-thread-lifetime.wat).
        const why = {'-1':'incoming chain invalid', '-2':'receiving list invalid',
          '-3':'chains intersect'}[status] || 'refused';
        throw new Error(`Invalid cooperative thread heap handoff (${large ? 'large' : 'small'} list, head=0x${head.toString(16)}: ${why}, status ${status})`);
      }
    }
  }

  // `_clearWorkerCacheSlot(tid)` used to live here. It zeroed the per-thread
  // direct-mapped block-cache index at `0x07152000 + tid * 0x8000` so a reused
  // worker slot could not jump a fresh thread into the previous thread's
  // decoded blocks. Two things have since made it wrong rather than merely
  // redundant:
  //   - page compilation retired CACHE_INDEX outright
  //     (docs/page-compile-design.md §§4, 4.1), and `init_thread` in
  //     src/13-exports.wat now re-points $PAGE_DIR/$PAGE_INDEX at the slot's
  //     own partition and calls $page_dir_reset, so the invalidation is done
  //     on the WAT side, for both backends;
  //   - 0x07152000 was a HAND-COPIED literal of a base the region allocator
  //     now chooses, and it currently chooses that address for $PE_STAGING —
  //     so the clear had become 32KB of zeroes written into the PE staging
  //     arena on every worker spawn and teardown.
  // Do not reintroduce it. If a slot ever needs host-side invalidation again,
  // read the region from lib/region-map.generated.js; never write the address.

  // Async DLL/COM service awaits outside runSlice. Bind host imports to the
  // durable caller only while invoking one synchronous WASM export: no owner
  // may remain installed while unrelated JS runs during an await.
  cooperativeCallbackExports(thread) {
    const handle = [...this.threads].find(([, item]) => item === thread)?.[0];
    const instance = thread && thread.instance;
    if (!handle || !instance) throw new Error('Unregistered cooperative callback caller');
    const exports = instance.exports, wrappers = new Map();
    const live = () => {
      if (this.threads.get(handle) !== thread || thread.instance !== instance || thread.state !== 'active')
        throw new Error('Cooperative callback caller retired');
    };
    live();
    // A plain target avoids Proxy invariants on immutable WebAssembly exports.
    return new Proxy({}, { get: (_target, name) => {
      const value = exports[name];
      if (typeof value !== 'function') return value;
      if (!wrappers.has(name)) wrappers.set(name, (...args) => {
        live();
        const prior = this._runningThreadHandle;
        this._runningThreadHandle = handle;
        try { return value(...args); }
        finally { this._runningThreadHandle = prior; }
      });
      return wrappers.get(name);
    } });
  }

  exitThread(exitCode) {
    // ExitThread records intent inside the host import. The handle becomes
    // signaled only after the owning scheduler has run DLL_THREAD_DETACH;
    // otherwise another thread can join and free state still used by cleanup.
    const handle = this._runningThreadHandle;
    const t = handle ? this.threads.get(handle) : this._mainThreadState;
    if (t && t.state !== 'exited') {
      t.exitCode = exitCode >>> 0;
      t._exitRequested = true;
    }
  }

  completeMainThreadExit(link) {
    const thread = this._mainThreadState;
    if (!thread._exitRequested) throw new Error('Main thread exit has no ExitThread intent');
    // The owning Worker's yield-2 reply follows DLL_THREAD_DETACH and final
    // callback publication. Keep the Worker as the process metadata/service
    // owner (later sibling CreateThread still reads it), but never slice main
    // again. Process Stop retires this link with the existing acknowledgement.
    const priorLink = thread.link;
    thread.link = link;
    try { this._markThreadExited(0, thread, thread.exitCode, 'ExitThread'); }
    finally {
      // Parent hThread handles retain this record after child memory release.
      // They must not retain the service link, broker or process Memory.
      thread.link = priorLink;
    }
  }

  processThreadExitCode() {
    if (this._mainThreadState.state !== 'exited' || !this._mainThreadState._exitRequested)
      return null;
    // A created, suspended or booting thread is live too. Handles/aliases are
    // references to these records, not additional threads. Never select a code
    // by numeric TID or by the order of Promise.all's result array.
    if (this._pendingThreads.some(t => t.state !== 'exited') || this.hasLiveThreads()) return null;
    return this._lastThreadExitCode ?? null;
  }

  _markThreadExited(handle, thread, exitCode, reason) {
    if (!thread) return;
    // Fence admission before any callback can throw or reenter. A signaled
    // handle does not certify that its instance/stack slot is reusable.
    let cleanup = thread._exitCleanup;
    if (!cleanup) {
      cleanup = thread._exitCleanup = { done: new Set(), running: false, complete: false,
        reason: reason || 'exit', cancelFailed: false, cancelError: undefined };
      thread.state = 'exited';
      thread.exitCode = exitCode == null ? ((thread.exitCode || 0) >>> 0) : (exitCode >>> 0);
      this._lastThreadExitCode = thread.exitCode;
    }
    if (cleanup.running) return;
    cleanup.running = true;
    const errors = [];
    const tid = ((thread.tid | 0) + 1) | 0;
    // Resource hooks retry only after failure. Notifications are attempts,
    // not resource releases: replaying a partly delivered notification is unsafe.
    const attempt = (name, fn, once = false) => {
      if (cleanup.done.has(name)) return;
      if (once) cleanup.done.add(name);
      try { fn(); cleanup.done.add(name); }
      catch (error) { errors.push(error); }
    };
    try {
      attempt('wait', () => this._cancelAuthorityWait(tid));
      if (cleanup.cancelFailed) errors.push(cleanup.cancelError);
      else if (thread._dllAttachOperation) {
        const operation = thread._dllAttachOperation;
        try {
          const result = operation.cancel();
          // This is a notification operation, not a scoped void cancel. While
          // advance() runs it still owns its frame/gate and must remain rooted.
          if (result && ['cancelled', 'completed', 'exited', 'fault'].includes(result.status))
            thread._dllAttachOperation = null;
        } catch (error) {
          // Notification close can memoize a terminal result in finally even
          // when pin release failed. A later terminal status cannot prove that
          // release succeeded; preserve the exact fault and owner permanently.
          cleanup.cancelFailed = true;
          cleanup.cancelError = error;
          errors.push(error);
        }
      }
      attempt('audio', () => this._audioThreadHotUntil.delete((thread.tid || 0) | 0));
      attempt('beep', () => {
        const e = this.mainInstance && this.mainInstance.exports;
        if (e && e.beep_retire_thread) e.beep_retire_thread(tid);
      });
      attempt('vfs', () => {
        const vfs = this._getVfs();
        if (vfs && vfs.releaseIoState) vfs.releaseIoState(tid);
      });
      attempt('windows', () => {
        const e = (thread.instance && thread.instance.exports)
          || (this.mainInstance && this.mainInstance.exports);
        if (e && e.wnd_destroy_thread_windows) e.wnd_destroy_thread_windows(tid);
      });
      attempt('queue', () => {
        const e = (this.mainInstance && this.mainInstance.exports)
          || (thread.instance && thread.instance.exports);
        if (e && e.reset_thread_message_queue) e.reset_thread_message_queue(tid);
      });
      attempt('mutex', () => this._abandonMutexesOwnedBy(tid));
      attempt('send', () => {
        if (thread.link && thread.link._threadSendWaitRetire) thread.link._threadSendWaitRetire();
      });
      attempt('cs', () => {
        const e = this.mainInstance && this.mainInstance.exports;
        if (e && e.release_cs_owned_by) {
          const freed = e.release_cs_owned_by(tid) | 0;
          // The release succeeded even if its diagnostic sink fails.
          cleanup.done.add('cs');
          if (freed) this._log(`[ThreadManager] thread ${thread.tid} ended owning ${freed} `
            + `critical section(s) (${cleanup.reason}); released`);
        }
      });
      attempt('event', () => this._emitThreadEvent('exit', {
        handle: handle >>> 0, tid: thread.tid | 0, startAddr: (thread.startAddr || 0) >>> 0,
        exitCode: thread.exitCode >>> 0, reason: cleanup.reason,
      }), true);
      if (!thread._exitNotified && this._onThreadExit) {
        thread._exitNotified = true;
        attempt('notify', () => this._onThreadExit({
          handle: handle >>> 0, tid: thread.tid | 0, startAddr: thread.startAddr >>> 0,
          param: thread.param >>> 0, exitCode: thread.exitCode >>> 0, reason: cleanup.reason,
        }), true);
      }
      cleanup.complete = !thread._dllAttachOperation && !cleanup.cancelFailed
        && ['wait', 'audio', 'beep', 'vfs', 'windows', 'queue', 'mutex', 'send', 'cs']
          .every(name => cleanup.done.has(name));
    } finally { cleanup.running = false; }
    if (errors.length === 1) throw errors[0];
    if (errors.length > 1) throw new AggregateError(errors, 'Thread exit cleanup failed');
  }

  queryExitCodeThread(handle, win32Tid) {
    handle >>>= 0;
    const t = this._resolvePriorityThread(handle, win32Tid);
    // Closing a CreateThread handle does not remove its scheduler record or
    // close independent aliases. The contextual pseudo handle is independent.
    const closed = handle !== 0xfffffffe && !this._threadHandleAliases.has(handle) && t?.handleClosed;
    return t && !closed ? { status: 1, code: t.state === 'exited' ? t.exitCode >>> 0 : 259 }
      : { status: -6, code: 0 };
  }

  getExitCodeThread(handle, win32Tid) {
    const t = this._resolvePriorityThread(handle, win32Tid);
    if (!t) return 0;
    return t.state === 'exited' ? (t.exitCode >>> 0) : 0x103; // STILL_ACTIVE
  }

  terminateThread(handle, exitCode) {
    const thread = this._resolveThreadHandle(handle);
    if (this.workerBackend && thread && this._pendingThreads.includes(thread)) {
      // Bootstrap owns a private DLL callback until readiness. Do not publish
      // exit, release its locks, or let a later ready reply resurrect it. The
      // normal retirement path runs once that callback has unwound.
      thread._terminateAfterBootstrap = exitCode >>> 0;
      return 1;
    }
    if (thread) {
      this._markThreadExited(handle >>> 0, thread, exitCode >>> 0, 'TerminateThread');
    }
    // Several Win9x installers terminate helper handles after the helper has
    // already disappeared. Treat stale handles as a successful no-op so setup
    // cleanup does not take down the whole process.
    return 1;
  }

  // Browser process-tree namespace. All operations run on the owning page's
  // broker event loop; guest Workers never consume a mirrored signal word.
  // The namespace is passed only to descendants, never stored on window.
  bindEventTree(namespace = new Map()) {
    if (this._eventTreeNamespace || this._treeEventsRetired) throw new Error('Event tree already bound or retired');
    this._eventTreeNamespace = namespace;
  }

  _treeEventReference(name, create, manualReset, initialState) {
    if (this._treeEventsRetired) return 0;
    let object = this._eventTreeNamespace.get(name);
    if (object && object.type !== 5) return 0x80000000;
    if (!object && !create) return 0;
    let idx = -1;
    for (let i = 0; i < MAX_SYNC_OBJECTS; i++) {
      if (Atomics.load(this.syncView, i * 4 + 1) === 0) { idx = i; break; }
    }
    if (idx < 0) return 0;
    const existed = !!object;
    if (!object) {
      object = { type: 5, manualReset: !!manualReset, signaled: !!initialState, holders: new Map() };
      this._eventTreeNamespace.set(name, object);
    }
    const handle = this._allocateSyncHandle(idx);
    this._treeEvents.set(handle, { name, object });
    this._issuedTreeEvents.add(handle);
    let handles = object.holders.get(this);
    if (!handles) object.holders.set(this, handles = new Set());
    handles.add(handle);
    this._syncNames[idx] = name;
    this._syncRefs[idx] = 1;
    Atomics.store(this.syncView, idx * 4, handle);
    Atomics.store(this.syncView, idx * 4 + 2, 0);
    Atomics.store(this.syncView, idx * 4 + 3, 0);
    // Type 5 is a tree event reference, not a local event signal.
    Atomics.store(this.syncView, idx * 4 + 1, 5);
    return create && existed ? (handle | 0x80000000) >>> 0 : handle;
  }

  // Named semaphore counts and maxima belong to the descendant-tree broker.
  // Every local handle is an independent reference, with no thread ownership.
  _treeSemaphoreReference(name, create, initialCount = 0, maxCount = 0) {
    if (this._treeEventsRetired) return 0;
    let object = this._eventTreeNamespace.get(name);
    if (object && object.type !== 2) return 0x80000000;
    if (!object && !create) return 0;
    initialCount |= 0; maxCount |= 0;
    if (!object && (maxCount <= 0 || initialCount < 0 || initialCount > maxCount)) return 0;
    let idx = -1;
    for (let i = 0; i < MAX_SYNC_OBJECTS; i++) {
      if (Atomics.load(this.syncView, i * 4 + 1) === 0) { idx = i; break; }
    }
    if (idx < 0) return 0;
    const existed = !!object;
    if (!object) {
      object = { type: 2, count: initialCount, max: maxCount, holders: new Map() };
      this._eventTreeNamespace.set(name, object);
    }
    const handle = this._allocateSyncHandle(idx);
    this._treeSemaphores.set(handle, { name, object });
    this._issuedTreeSemaphores.add(handle);
    let handles = object.holders.get(this);
    if (!handles) object.holders.set(this, handles = new Set());
    handles.add(handle);
    this._syncNames[idx] = name;
    this._syncRefs[idx] = 1;
    Atomics.store(this.syncView, idx * 4, handle);
    // Local slots identify references; count/max live only on the tree broker.
    Atomics.store(this.syncView, idx * 4 + 2, 0);
    Atomics.store(this.syncView, idx * 4 + 3, 0);
    Atomics.store(this.syncView, idx * 4 + 1, 2);
    return create && existed ? (handle | 0x80000000) >>> 0 : handle;
  }

  _duplicateTreeSemaphore(handle, options, sameProcess) {
    const ref = this._treeSemaphores.get(handle);
    let result = -6;
    if (ref && sameProcess) result = options & ~3 ? -87 : !(options & 2) ? -50
      : this._treeSemaphoreReference(ref.name, false) || -4;
    if (ref && (options & 1)) this.closeSyncHandle(handle);
    return result;
  }

  // Named mutex state is broker-owned, separate from event signals. A local
  // handle selects an independent reference; ownership selects a process AND
  // the actual thread record, so equal numeric TIDs cannot reenter each other.
  _treeMutexThread(threadId) {
    if (threadId === 1) return this._mainThreadState;
    return [...this.threads.values()].find(t => (t.tid | 0) + 1 === threadId) || threadId;
  }

  _treeMutexReference(name, create, initialOwner = false, threadId = 1) {
    if (this._treeEventsRetired) return 0;
    let object = this._eventTreeNamespace.get(name);
    if (object && object.type !== 3) return 0x80000000;
    if (!object && !create) return 0;
    let idx = -1;
    for (let i = 0; i < MAX_SYNC_OBJECTS; i++) {
      if (Atomics.load(this.syncView, i * 4 + 1) === 0) { idx = i; break; }
    }
    if (idx < 0) return 0;
    const existed = !!object;
    if (!object) {
      object = { type: 3, ownerManager: initialOwner ? this : null,
        ownerThread: initialOwner ? this._treeMutexThread(threadId) : null,
        ownerTid: initialOwner ? threadId : 0, recursion: initialOwner ? 1 : 0,
        abandoned: false, holders: new Map() };
      this._eventTreeNamespace.set(name, object);
    }
    const handle = this._allocateSyncHandle(idx);
    this._treeMutexes.set(handle, { name, object });
    this._issuedTreeMutexes.add(handle);
    let handles = object.holders.get(this);
    if (!handles) object.holders.set(this, handles = new Set());
    handles.add(handle);
    this._syncNames[idx] = name;
    this._syncRefs[idx] = 1;
    Atomics.store(this.syncView, idx * 4, handle);
    // These words do not mirror ownership: every acquisition uses the broker.
    Atomics.store(this.syncView, idx * 4 + 2, 0);
    Atomics.store(this.syncView, idx * 4 + 3, 0);
    Atomics.store(this.syncView, idx * 4 + 1, 3);
    return create && existed ? (handle | 0x80000000) >>> 0 : handle;
  }

  _wakeTreeMutex(object) {
    for (const manager of object.holders.keys()) {
      if (!manager._treeEventsRetired && !manager.workerBackend?._stopped)
        manager._wakeWaitersSoon();
    }
  }

  _acquireTreeMutex(object, threadId) {
    const owner = this._treeMutexThread(threadId);
    if (object.ownerManager) {
      if (!(object.ownerManager === this && object.ownerThread === owner)) return 0x102;
      object.recursion++;
      return 0;
    }
    const abandoned = object.abandoned;
    object.ownerManager = this;
    object.ownerThread = owner;
    object.ownerTid = threadId;
    object.recursion = 1;
    object.abandoned = false;
    return abandoned ? 0x80 : 0;
  }

  _abandonTreeMutexes(threadId) {
    for (const object of this._eventTreeNamespace?.values() || []) {
      if (object.type !== 3 || object.ownerManager !== this || object.ownerTid !== threadId) continue;
      object.ownerManager = object.ownerThread = null;
      object.ownerTid = object.recursion = 0;
      object.abandoned = true;
      this._wakeTreeMutex(object);
    }
  }

  _duplicateTreeMutex(handle, options, sameProcess) {
    const ref = this._treeMutexes.get(handle);
    let result = -6;
    if (ref && sameProcess) result = options & ~3 ? -87 : !(options & 2) ? -50
      : this._treeMutexReference(ref.name, false) || -4;
    if (ref && (options & 1)) this.closeSyncHandle(handle);
    return result;
  }

  duplicateTreeEvent(handle, options, sameProcess) {
    handle >>>= 0;
    if (this._issuedTreeSemaphores?.has(handle)) return this._duplicateTreeSemaphore(handle, options, sameProcess);
    if (this._issuedTreeMutexes?.has(handle)) return this._duplicateTreeMutex(handle, options, sameProcess);
    if (!this._issuedTreeEvents?.has(handle)) return 0; // another handle family
    const ref = this._treeEvents?.get(handle);
    let result = -6;
    if (ref && sameProcess) result = options & ~3 ? -87
      : this._treeEventReference(ref.name, false) || -4;
    if (ref && (options & 1)) this.closeSyncHandle(handle);
    return result;
  }

  // Called only after the existing runtime/render retirement fences, immediately
  // before releasing process memory. Other processes retain independent refs.
  retireEventTree() {
    if (!this._eventTreeNamespace || this._treeEventsRetired) return;
    this._treeEventsRetired = true;
    // Ownership survives closing its last local handle. Scan the shared names,
    // including objects retained solely by another process, before disposal.
    for (const object of this._eventTreeNamespace.values()) {
      if (object.type === 3 && object.ownerManager === this) this._abandonTreeMutexes(object.ownerTid);
    }
    for (const handle of [...(this._treeSemaphores?.keys() || [])]) this.closeSyncHandle(handle);
    for (const handle of [...(this._treeMutexes?.keys() || [])]) this.closeSyncHandle(handle);
    for (const handle of [...this._treeEvents.keys()]) this.closeSyncHandle(handle);
    for (const [name, object] of this._eventTreeNamespace) {
      object.holders.delete(this);
      if (!object.holders.size) this._eventTreeNamespace.delete(name);
    }
    this._treeEventsRetired = true;
    this._eventTreeNamespace = null;
  }

  _treeEventWait(handle, handlesPtr = 0) {
    const issued = h => this._issuedTreeEvents?.has(h) || this._issuedTreeMutexes?.has(h) || this._issuedTreeSemaphores?.has(h);
    if (!handlesPtr) return issued(handle >>> 0);
    if (handle < 1 || handle > 64 || handlesPtr < 0 || handlesPtr + handle * 4 > this.memory.buffer.byteLength) return false;
    const view = new DataView(this.memory.buffer);
    for (let i = 0; i < handle; i++) if (issued(view.getUint32(handlesPtr + i * 4, true))) return true;
    return false;
  }

  _treeNameCollision(name, type) {
    const object = name && this._eventTreeNamespace?.get(name);
    return !!object && object.type !== type;
  }

  _registerTreeLocalName(name, type, handle) {
    if (!name || !this._eventTreeNamespace) return;
    let object = this._eventTreeNamespace.get(name);
    if (!object) this._eventTreeNamespace.set(name, object = { type, holders: new Map() });
    let handles = object.holders.get(this);
    if (!handles) object.holders.set(this, handles = new Set());
    handles.add(handle);
  }

  _findNamedSyncObject(name) {
    const entry = this._namedSyncObjects.get(name);
    if (!entry) return null;
    const idx = this._getSyncIdx(entry.handle);
    if (idx < 0 || Atomics.load(this.syncView, idx * 4 + 1) !== entry.type) {
      this._namedSyncObjects.delete(name);
      return null;
    }
    return { handle: entry.handle >>> 0, idx, type: entry.type | 0 };
  }

  _createNamedSyncReference(name, type) {
    if (!name) return 0;
    if (this._treeNameCollision(name, type)) return 0x80000000;
    const existing = this._findNamedSyncObject(name);
    if (!existing) return 0;
    // The private bit-31 result tag has no handle bits when a different kind
    // already owns the name. WAT maps that sentinel to ERROR_INVALID_HANDLE.
    if (existing.type !== type) return 0x80000000;
    return ((this._aliasSyncReference(existing.handle) | 0x80000000) >>> 0);
  }

  _openNamedSyncObject(name, type) {
    if (!name) return 0;
    if (this._treeNameCollision(name, type)) return 0x80000000;
    const existing = this._findNamedSyncObject(name);
    if (!existing) return 0;
    if (existing.type !== type) return 0x80000000;
    return this._aliasSyncReference(existing.handle);
  }

  createEvent(manualReset, initialState, name) {
    name = name ? String(name) : '';
    if (name && this._eventTreeNamespace) return this._treeEventReference(name, true, manualReset, initialState);
    if (name && this._useNamedEventAuthority) return this._authorityEventReference(name, true, manualReset, initialState);
    if (name) {
      const existing = this._createNamedSyncReference(name, 1);
      if (existing) return existing;
    }
    // Find free slot in sync table
    let idx = -1;
    for (let i = 0; i < MAX_SYNC_OBJECTS; i++) {
      if (this.syncView[i * 4 + 1] === 0) { // Type=0 (Free)
        idx = i;
        break;
      }
    }
    if (idx === -1) return 0;

    const handle = this._allocateSyncHandle(idx);
    Atomics.store(this.syncView, idx * 4 + 2, initialState ? 1 : 0); // State
    Atomics.store(this.syncView, idx * 4 + 3, manualReset ? 1 : 0); // ManualReset
    Atomics.store(this.syncView, idx * 4 + 0, handle | 0); // issued handle mirror
    // Publish the type last so a Worker never observes a half-created object.
    Atomics.store(this.syncView, idx * 4 + 1, 1); // Type=1 (Event)
    this._syncRefs[idx] = 1;
    this._syncNames[idx] = name || null;
    if (name) this._namedSyncObjects.set(name, { handle, type: 1 });

    if (this._traceThread) {
      this._log(`[ThreadManager] CreateEvent handle=0x${handle.toString(16)} idx=${idx} manual=${!!manualReset} initial=${!!initialState}${name ? ` name=${name}` : ''}`);
    }
    return handle;
  }

  openEvent(name) {
    name = name ? String(name) : '';
    if (name && this._eventTreeNamespace) return this._treeEventReference(name, false);
    if (name && this._useNamedEventAuthority) return this._authorityEventReference(name, false);
    return this._openNamedSyncObject(name, 1);
  }

  // Mutex: Type=3, slot[2]=owning Win32 thread id, slot[3]=recursion count.
  // Names share the process synchronization namespace, while owner/recursion
  // live in SharedArrayBuffer so real browser Workers observe one lock.
  createMutex(initialOwner, name, threadId = 1) {
    name = name ? String(name) : '';
    threadId = (threadId | 0) || 1;
    if (name && this._treeEventsRetired) return 0;
    if (name && this._eventTreeNamespace) return this._treeMutexReference(name, true, initialOwner, threadId);
    if (name) {
      const existing = this._createNamedSyncReference(name, 3);
      if (existing) return existing;
    }
    let idx = -1;
    for (let i = 0; i < MAX_SYNC_OBJECTS; i++) {
      if (Atomics.load(this.syncView, i * 4 + 1) === 0) { idx = i; break; }
    }
    if (idx < 0) return 0;
    const handle = this._allocateSyncHandle(idx);
    Atomics.store(this.syncView, idx * 4 + 2, initialOwner ? threadId : 0);
    Atomics.store(this.syncView, idx * 4 + 3, initialOwner ? 1 : 0);
    Atomics.store(this.syncView, idx * 4 + 0, handle | 0);
    Atomics.store(this.syncView, idx * 4 + 1, 3); // publish type last
    this._syncRefs[idx] = 1;
    this._syncNames[idx] = name || null;
    if (name) this._namedSyncObjects.set(name, { handle, type: 3 });
    this._registerTreeLocalName(name, 3, handle);
    return handle >>> 0;
  }

  openMutex(name) {
    name = name ? String(name) : '';
    if (name && this._treeEventsRetired) return 0;
    if (name && this._eventTreeNamespace) return this._treeMutexReference(name, false);
    return this._openNamedSyncObject(name, 3);
  }

  // The Win32 thread id of the guest thread whose code is calling into the
  // host right now: the thread a cooperative slice or a worker RPC is running
  // for, else the main thread (1). Mutex ownership must be charged to THIS id.
  // Every thread's import table shares the main thread's sync primitives, so a
  // closure over the host ctx always said 1 -- and a worker's
  // WaitForSingleObject(mutex, 0) then "re-entered" a mutex main held. Bink's
  // reader thread did exactly that and overfilled its IO ring while main was
  // consuming it, so Morrowind's intro videos decoded garbage and hung.
  currentWin32ThreadId() {
    const handle = this._runningThreadHandle;
    const thread = handle ? this.threads.get(handle) : null;
    return thread ? (((thread.tid | 0) + 1) | 0) : 1;
  }

  // 1=success, 0=ERROR_NOT_OWNER, -1=invalid handle/type.
  releaseMutex(handle, threadId = 1) {
    handle >>>= 0;
    if (this._issuedTreeMutexes?.has(handle)) {
      const ref = this._treeMutexes.get(handle);
      if (!ref) return -1;
      const object = ref.object, owner = this._treeMutexThread(threadId);
      if (!(object.ownerManager === this && object.ownerThread === owner)) return 0;
      if (--object.recursion === 0) {
        object.ownerManager = object.ownerThread = null;
        object.ownerTid = 0;
        this._wakeTreeMutex(object);
      }
      return 1;
    }
    const idx = this._getSyncIdx(handle);
    if (idx < 0 || Atomics.load(this.syncView, idx * 4 + 1) !== 3) return -1;
    threadId = (threadId | 0) || 1;
    if (Atomics.load(this.syncView, idx * 4 + 2) !== threadId) return 0;
    const recursion = Atomics.sub(this.syncView, idx * 4 + 3, 1) - 1;
    if (recursion <= 0) {
      Atomics.store(this.syncView, idx * 4 + 3, 0);
      Atomics.store(this.syncView, idx * 4 + 2, 0);
      Atomics.notify(this.syncView, idx * 4 + 2);
      this._wakeWaitersSoon();
    }
    return 1;
  }

  _abandonMutexesOwnedBy(threadId) {
    threadId = (threadId | 0) || 1;
    this._abandonTreeMutexes(threadId);
    for (let idx = 0; idx < MAX_SYNC_OBJECTS; idx++) {
      if (Atomics.load(this.syncView, idx * 4 + 1) !== 3 ||
          Atomics.load(this.syncView, idx * 4 + 2) !== threadId) continue;
      // -1 means the next successful waiter receives WAIT_ABANDONED_0.
      Atomics.store(this.syncView, idx * 4 + 3, -1);
      Atomics.store(this.syncView, idx * 4 + 2, 0);
      Atomics.notify(this.syncView, idx * 4 + 2);
    }
  }

  // CloseHandle releases duplicated thread handles and kernel synchronization
  // objects. Storm creates short-lived event triplets while streaming Diablo's
  // MPQ, so the final close must recycle the fixed table slot. Named opens can
  // add references; an intermediate close must leave their shared object live.
  closeSyncHandle(handle) {
    handle = handle >>> 0;
    const proxy = this._authorityEvents.get(handle);
    if (proxy) {
      // A reservation belongs to the exact provider reference used to create
      // it. Close resolves cancellation/status before forgetting its result.
      const closing = proxy.refs[proxy.refs.length - 1];
      for (const [id, wait] of this._authorityWaits || []) {
        if (wait.reference === closing) this._cancelAuthorityWait(id, true);
      }
      this._eventClient().close(proxy.refs[proxy.refs.length - 1]);
      proxy.refs.pop();
      if (!proxy.refs.length) this._authorityEvents.delete(handle);
    }
    this._threadReferenceFlags.delete(handle);
    this._syncReferenceFlags.delete(handle);
    if (this._threadHandleAliases.delete(handle)) return true;
    const thread = this.threads.get(handle) || this._pendingThreads.find(t => (t.handle >>> 0) === handle);
    if (thread) {
      if (thread.handleClosed) return false;
      thread.handleClosed = true;
      return true;
    }
    const idx = this._getSyncIdx(handle);
    if (idx < 0 || Atomics.load(this.syncView, idx * 4 + 1) === 0) return false;
    if (this._syncRefs[idx] > 1) {
      this._syncRefs[idx]--;
      this._syncHandleToIdx.delete(handle);
      const replacement = [...this._syncHandleToIdx].find(([, i]) => i === idx)?.[0];
      const name = this._syncNames[idx], named = name && this._namedSyncObjects.get(name);
      if (named?.handle === handle) named.handle = replacement;
      if (this._syncCurrentHandles[idx] === handle) {
        this._syncCurrentHandles[idx] = replacement;
        Atomics.store(this.syncView, idx * 4, replacement);
      }
      return true;
    }
    const name = this._syncNames[idx];
    const tree = name && this._eventTreeNamespace?.get(name);
    if (tree) {
      const handles = tree.holders.get(this);
      handles?.delete(handle);
      if (!handles?.size) tree.holders.delete(this);
      if (!tree.holders.size) this._eventTreeNamespace.delete(name);
    }
    this._treeEvents?.delete(handle);
    this._treeMutexes?.delete(handle);
    this._treeSemaphores?.delete(handle);
    const named = name ? this._namedSyncObjects.get(name) : null;
    if (named && (named.handle >>> 0) === handle) {
      const replacement = [...this._syncHandleToIdx].find(([h, i]) => h !== handle && this._syncNames[i] === name);
      if (replacement) named.handle = replacement[0];
      else this._namedSyncObjects.delete(name);
    }
    this._syncRefs[idx] = 0;
    this._syncNames[idx] = null;
    Atomics.store(this.syncView, idx * 4 + 0, 0); // issued handle mirror
    Atomics.store(this.syncView, idx * 4 + 2, 0); // event state / semaphore count
    Atomics.store(this.syncView, idx * 4 + 3, 0); // manual reset / maximum count
    // Publish Type=Free last so an allocator cannot observe a half-cleared slot.
    Atomics.store(this.syncView, idx * 4 + 1, 0);
    this._syncHandleToIdx.delete(handle);
    this._syncCurrentHandles[idx] = 0;
    return true;
  }

  isEventHandle(handle) {
    if (this._treeEvents?.has(handle >>> 0)) return true;
    if (this._authorityEvents.has(handle >>> 0)) return true;
    const idx = this._getSyncIdx(handle);
    return idx >= 0 && this.syncView[idx * 4 + 1] === 1;
  }

  closeEvent(handle) {
    if (this._treeEvents?.has(handle >>> 0)) return this.closeSyncHandle(handle) ? 1 : 0;
    if (this._authorityEvents.has(handle >>> 0)) return this.closeSyncHandle(handle) ? 1 : 0;
    const idx = this._getSyncIdx(handle);
    if (idx < 0 || this.syncView[idx * 4 + 1] !== 1) return 0;
    return this.closeSyncHandle(handle) ? 1 : 0;
  }

  setEvent(handle) {
    const tree = this._treeEvents?.get(handle >>> 0);
    if (tree) {
      tree.object.signaled = true;
      for (const manager of tree.object.holders.keys()) manager._wakeWaitersSoon();
      return 1;
    }
    const proxy = this._authorityEvents.get(handle >>> 0);
    if (proxy) { this._eventClient().set(proxy.refs[0]); return 1; }
    const idx = this._getSyncIdx(handle);
    if (idx < 0 || this.syncView[idx * 4 + 1] !== 1) return 0;
    if (idx >= 0 && this.syncView[idx * 4 + 1] === 1) {
      // Set state to signaled (1) and wake up any waiters
      Atomics.store(this.syncView, idx * 4 + 2, 1);
      Atomics.notify(this.syncView, idx * 4 + 2);
      // In the cooperative backend a main-thread SetEvent is the only point
      // at which an awakened guest worker can plausibly preempt its signaler.
      // Record only workers demonstrably parked on this exact event; the
      // browser drive loop will let each one finish its awakened turn.
      if (!this.workerBackend && !this._runningThreadHandle) {
        if (!this._cooperativeWakeTargets) this._cooperativeWakeTargets = new Map();
        for (const [threadHandle, thread] of this.threads) {
          const e = thread && thread.instance && thread.instance.exports;
          if (thread.state === 'active' && e && e.get_yield_reason &&
              (e.get_yield_reason() | 0) === 1 && e.get_wait_handle &&
              (e.get_wait_handle() >>> 0) === (handle >>> 0)) {
            this._cooperativeWakeTargets.set(threadHandle >>> 0, handle >>> 0);
          }
        }
      }
      if (this._traceThread) this._log(`[ThreadManager] SetEvent 0x${handle.toString(16)}`);
      this._wakeWaitersSoon();
    }
    return 1;
  }

  // Free-run: a signal (SetEvent, ReleaseSemaphore, ReleaseMutex) served for
  // one Worker can satisfy what another is parked on. Parked waits are polled
  // on this page, and only at slice ends and page steps, so a signal raised
  // mid-slice used to reach its waiter late: StarCraft's main thread queued a
  // Storm read and SetEvent'ed the read thread, which then sat parked ~25ms
  // (or its whole 250ms timeout), and main's WaitForMultipleObjects on the
  // finished reads ran out its 50ms timeout twice before noticing. Offer the
  // waiters their slice as soon as the serving call returns, and release a
  // parked page step so the main thread's own parked wait is re-polled too.
  _wakeWaitersSoon() {
    if (!this.workerBackend || !this.workerFreeRun || this._signalWakeQueued) return;
    this._signalWakeQueued = true;
    queueMicrotask(() => {
      this._signalWakeQueued = false;
      this.offerSatisfiedWaiters(null);
      const wake = this._sliceDoneWake;
      this._sliceDoneWake = null;
      if (wake) wake();
      // The host step may be parked on the main thread's behalf while that
      // thread polls for what a sibling just did (host.js _workerParkMain
      // decides which parks this ends).
      if (this.onSignal) { try { this.onSignal(); } catch (_) {} }
    });
  }

  async drainCooperativeWakes(options) {
    options = options || {};
    if (this.workerBackend || !this._cooperativeWakeTargets || !this._cooperativeWakeTargets.size) {
      return { steps: 0, blocks: 0, threadsRun: 0 };
    }
    const targets = [...this._cooperativeWakeTargets];
    this._cooperativeWakeTargets.clear();
    const total = { steps: 0, blocks: 0, threadsRun: 0 };
    // A wake should get a real preemption turn, including any provider fill it
    // encounters, but background media work must not monopolize the browser.
    // Input-triggered transitions are different: the signaler is about to tear
    // down/reuse screen resources, so let the awakened worker reach its idle
    // boundary (subject to the caller's still-finite cap).
    const STEP_BUDGET = Math.max(100000,
      (options.maxTotalSteps | 0) || (2 * 1024 * 1024));
    for (const [threadHandle, eventHandle] of targets) {
      let spent = 0;
      while (spent < STEP_BUDGET) {
        const thread = this.threads.get(threadHandle);
        if (!thread || thread.state !== 'active') break;
        const e = thread.instance && thread.instance.exports;
        // A woken worker may dynamically load its provider before it can
        // finish the job. Service that asynchronous host boundary inside the
        // same preemption turn; otherwise main resumes one slice too early.
        if (e && (e.get_yield_reason() | 0) === 5 &&
            typeof options.serviceLoadLibraries === 'function') {
          await options.serviceLoadLibraries();
          continue;
        }
        // Returning to the same wait proves the awakened job reached its idle
        // boundary; merely consuming the event does not.
        if (spent && e && (e.get_yield_reason() | 0) === 1 &&
            (e.get_wait_handle() >>> 0) === eventHandle) {
          break;
        }
        const stats = this.runSlice(100000, {
          quantumSteps: 50000,
          maxWallMs: 12,
          preferredThreadHandle: threadHandle,
          onlyThreadHandle: threadHandle,
        });
        const ran = stats.steps | 0;
        total.steps += ran;
        total.blocks += stats.blocks || 0;
        total.threadsRun += stats.threadsRun | 0;
        if (!ran) {
          // Provider-backed ISO reads complete on the browser event loop. Keep
          // the main thread behind this preemption boundary while the awakened
          // worker's exact read lands, then retry its parked ReadFile thunk.
          if (thread.ioFill) {
            await thread.ioFill;
            continue;
          }
          break;
        }
        spent += ran;
      }
    }
    return total;
  }

  resetEvent(handle) {
    const tree = this._treeEvents?.get(handle >>> 0);
    if (tree) { tree.object.signaled = false; return 1; }
    const proxy = this._authorityEvents.get(handle >>> 0);
    if (proxy) { this._eventClient().reset(proxy.refs[0]); return 1; }
    const idx = this._getSyncIdx(handle);
    if (idx < 0 || this.syncView[idx * 4 + 1] !== 1) return 0;
    if (idx >= 0 && this.syncView[idx * 4 + 1] === 1) {
      Atomics.store(this.syncView, idx * 4 + 2, 0);
    }
    return 1;
  }

  // Semaphore: Type=2, slot[2]=current count, slot[3]=max count.
  // Wait succeeds by atomically decrementing count when count > 0.
  createSemaphore(initialCount, maxCount, name) {
    name = name ? String(name) : '';
    if (name && this._treeEventsRetired) return 0;
    if (name && this._eventTreeNamespace) return this._treeSemaphoreReference(name, true, initialCount, maxCount);
    // Win32 opens an existing same-name semaphore before looking at the new
    // counts; lInitialCount and lMaximumCount are ignored in that case.
    if (name) {
      const existing = this._createNamedSyncReference(name, 2);
      if (existing) return existing;
    }
    // A genuinely new object rejects lMaximumCount <= 0 and any initial count
    // outside [0, max].
    initialCount |= 0; maxCount |= 0;
    if (maxCount <= 0 || initialCount < 0 || initialCount > maxCount) return 0;
    let idx = -1;
    for (let i = 0; i < MAX_SYNC_OBJECTS; i++) {
      if (this.syncView[i * 4 + 1] === 0) { idx = i; break; }
    }
    if (idx === -1) return 0;
    const handle = this._allocateSyncHandle(idx);
    Atomics.store(this.syncView, idx * 4 + 2, initialCount); // count
    Atomics.store(this.syncView, idx * 4 + 3, maxCount); // max
    Atomics.store(this.syncView, idx * 4 + 0, handle | 0); // issued handle mirror
    Atomics.store(this.syncView, idx * 4 + 1, 2); // Type=Semaphore, published last
    this._syncRefs[idx] = 1;
    this._syncNames[idx] = name || null;
    if (name) this._namedSyncObjects.set(name, { handle, type: 2 });
    this._registerTreeLocalName(name, 2, handle);
    if (this._traceThread) {
      this._log(`[ThreadManager] CreateSemaphore handle=0x${handle.toString(16)} init=${initialCount} max=${maxCount}${name ? ` name=${name}` : ''}`);
    }
    return handle;
  }

  openSemaphore(name) {
    name = name ? String(name) : '';
    if (name && this._treeEventsRetired) return 0;
    if (name && this._eventTreeNamespace) return this._treeSemaphoreReference(name, false);
    return this._openNamedSyncObject(name, 2);
  }

  releaseSemaphore(handle, releaseCount, lpPrevCountWA) {
    const trace = this._callbackLifecycleTrace;
    if (!trace) return this._releaseSemaphore(handle, releaseCount, lpPrevCountWA);
    const release = trace.nextRelease(), idx = this._getSyncIdx(handle);
    const count = () => this._treeSemaphores?.get(handle >>> 0)?.object.count ?? (idx >= 0 && this.syncView[idx * 4 + 1] === 2
      ? Atomics.load(this.syncView, idx * 4 + 2) : null);
    const before = count();
    const result = this._releaseSemaphore(handle, releaseCount, lpPrevCountWA, release);
    const e = this.workerBackend ? null : this._runningThreadHandle
      ? this.threads.get(this._runningThreadHandle)?.instance?.exports : this.mainInstance?.exports;
    trace.semaphore({ event: 'semaphore-release', release, handle: handle >>> 0,
      releaseCount: releaseCount | 0, result, before, after: count() }, e);
    return result;
  }

  _releaseSemaphore(handle, releaseCount, lpPrevCountWA, traceRelease = null) {
    if (this._issuedTreeSemaphores?.has(handle >>> 0)) {
      const ref = this._treeSemaphores.get(handle >>> 0);
      releaseCount |= 0;
      if (!ref || releaseCount <= 0) return 0;
      const object = ref.object, previous = object.count;
      if (previous + releaseCount > object.max) return 0;
      object.count += releaseCount;
      if (lpPrevCountWA) new DataView(this.memory.buffer).setInt32(lpPrevCountWA >>> 0, previous, true);
      for (const manager of object.holders.keys()) {
        if (!manager._treeEventsRetired && !manager.workerBackend?._stopped) manager._wakeWaitersSoon();
      }
      return 1;
    }
    const idx = this._getSyncIdx(handle);
    if (idx < 0 || this.syncView[idx * 4 + 1] !== 2) return 0;
    // Win32 rejects lReleaseCount <= 0; without this, a negative release was
    // added as an increment — success returned while the count went DOWN, and
    // a previously signaled semaphore started timing out.
    releaseCount |= 0;
    if (releaseCount <= 0) return 0;
    const max = this.syncView[idx * 4 + 3];
    let granted = -1;
    while (true) {
      const cur = Atomics.load(this.syncView, idx * 4 + 2);
      if (cur + releaseCount > max) return 0;                // would overflow → fail
      // Windows satisfies a parked wait AT the release: the count goes to the
      // waiter, so the releaser's next wait blocks. Cooperative waiters are
      // only re-polled later, by which time a releaser that waits again in the
      // same slice had always taken the count back -- Dungeon Keeper's render
      // thread does exactly that every frame, and its window thread's
      // 5 ms cursor-lock waits (0xE0003) all timed out, so the page cursor
      // never moved. Hand the released units straight to parked waiters.
      if (granted < 0) granted = this.workerBackend ? 0 : this._grantParkedWaiters(handle, releaseCount, traceRelease);
      const next = cur + releaseCount - granted;
      if (Atomics.compareExchange(this.syncView, idx * 4 + 2, cur, next) === cur) {
        if (lpPrevCountWA) {
          new Int32Array(this.memory.buffer)[lpPrevCountWA >>> 2] = cur;
        }
        Atomics.notify(this.syncView, idx * 4 + 2, releaseCount);
        this._wakeWaitersSoon();
        return 1;
      }
    }
  }

  // Give up to `count` released units of semaphore `handle` to guest workers
  // parked in a plain WaitForSingleObject on it (not a multiple-object or
  // message-aware wait). Each one completes with WAIT_OBJECT_0 at its next
  // poll (runSlice) without touching the count again. Returns units granted.
  _grantParkedWaiters(handle, count, traceRelease = null) {
    let granted = 0;
    for (const [, thread] of this.threads) {
      if (granted >= count) break;
      // Main polls its waits elsewhere (checkMainYield); a grant there would
      // never be consumed and the unit would be lost.
      if (!thread || thread.isMain || thread.state !== 'active' || thread.grantedWait) continue;
      const e = thread.instance && thread.instance.exports;
      if (!e || !e.get_yield_reason || (e.get_yield_reason() | 0) !== 1) continue;
      if (!e.get_wait_handle || (e.get_wait_handle() >>> 0) !== (handle >>> 0)) continue;
      if (e.get_wait_handles_ptr && e.get_wait_handles_ptr()) continue;
      if (e.get_wait_stack_bytes && (e.get_wait_stack_bytes() | 0) !== 12) continue;
      thread.grantedWait = handle >>> 0;
      if (this._callbackLifecycleTrace) {
        thread.grantedWaitTrace = traceRelease;
        this._callbackLifecycleTrace.semaphore({ event: 'semaphore-grant',
          release: traceRelease, handle: handle >>> 0 }, e);
      }
      granted++;
    }
    return granted;
  }

  isMainNamedEventWaiting() {
    const e = this.mainInstance && this.mainInstance.exports;
    const wait = this._authorityWaits && this._authorityWaits.get(1);
    return !!(wait && e && e.get_yield_reason && e.get_yield_reason() === 1 &&
      e.get_wait_handle && (e.get_wait_handle() >>> 0) === wait.handle &&
      !(e.get_wait_handles_ptr && e.get_wait_handles_ptr()));
  }

  // Native children finish on the host event loop, independently of runnable
  // guest siblings or the batch clock. A finite wait must leave them their
  // actual timeout, and must not take the "nothing can signal" shortcut.
  _nativeProcessWait(handle, handlesPtr = 0, stackBytes = 12) {
    const native = value => [0x00E40000, 0x00E60000].includes((value >>> 0) & 0xFFFF0000);
    if (!handlesPtr) return stackBytes !== 24 && native(handle);
    if (!Number.isInteger(handle) || handle < 1 || handle > 64 ||
        (handlesPtr >>> 0) !== handlesPtr || handlesPtr + handle * 4 > this.memory.buffer.byteLength) return false;
    const view = new DataView(this.memory.buffer);
    for (let i = 0; i < handle; i++) if (native(view.getUint32(handlesPtr + i * 4, true))) return true;
    return false;
  }

  _nativeProcessNow() { return typeof performance !== 'undefined' ? performance.now() : Date.now(); }

  isMainNativeProcessWaiting() {
    const e = this.mainInstance?.exports;
    return !!(e?.get_yield_reason?.() === 1 && this._nativeProcessWait(e.get_wait_handle(),
      e.get_wait_handles_ptr?.() || 0, e.get_wait_stack_bytes?.() || 12));
  }

  // Poll only from the ordinary scheduler, with the initiating thread's id.
  // null means parked. A missing continuation is a failure, never a fresh
  // deadline: callbacks and unsupported waits must not acquire by accident.
  _authorityResult(wait, status) {
    if (status.state === 'pending') return null;
    const result = status.state === 'signaled' ? 0 : status.state === 'timed-out' ? 0x102 :
      status.state === 'cancelled' ? 0xFFFFFFFF : undefined;
    if (result === undefined) throw Object.assign(new Error('Invalid wait status'), { code: 'EWAITPROTOCOL' });
    this._eventClient().forgetWait(wait.waitId);
    wait.waitId = null;
    wait.result = result;
    return result;
  }

  // A guest-clock wait (see waitSingle): signaled if acquire takes the
  // event, timed out once the guest wait clock reaches its deadline.
  _localNamedWaitResult(wait) {
    if (wait.result !== undefined) return wait.result;
    if (this._eventClient().acquire(wait.reference)) return (wait.result = 0);
    if (wait.deadline !== null && this._waitNow() >= wait.deadline) return (wait.result = 0x102);
    return null;
  }

  _cancelAuthorityWait(id, retainResult = false) {
    const wait = this._authorityWaits?.get(id);
    if (!wait) return;
    try {
      if (wait.local && wait.result === undefined) wait.result = 0xFFFFFFFF;
      if (wait.waitId) this._authorityResult(wait, this._eventClient().cancelWait(wait.waitId));
    } finally {
      if (!retainResult) this._authorityWaits.delete(id);
    }
  }

  _resolveAuthorityWait(handle, timeout, threadId, continuation) {
    const id = (threadId | 0) || 1;
    const wait = this._authorityWaits && this._authorityWaits.get(id);
    if (wait?.entry.sequence && continuation?.namedWaitSequence !== wait.entry.sequence) return 0xFFFFFFFF;
    if (continuation) {
      this._authorityContinuations ||= new WeakMap();
      if (this._authorityContinuations.has(continuation) &&
          this._authorityContinuations.get(continuation) !== wait) return 0xFFFFFFFF;
      this._authorityContinuations.set(continuation, wait);
    }
    if (!wait || wait.handle !== (handle >>> 0) ||
        wait.timeout !== (timeout >>> 0)) {
      return 0xFFFFFFFF;
    }
    try {
      let status = !wait.local && wait.waitId ? this._eventClient().waitStatus(wait.waitId) : null;
      if (status && status.state === 'timed-out' && wait.infinite) {
        // An INFINITE wait outlived the longest finite registration: renew it.
        const client = this._eventClient();
        client.forgetWait(wait.waitId);
        status = client.registerWait(wait.reference, 0xFFFFFFFE,
          client.validateWaitClock(this.captureNamedWaitEntry().clock));
        wait.waitId = status.waitId;
      }
      const result = wait.local ? this._localNamedWaitResult(wait) : status
        ? this._authorityResult(wait, status) : wait.result;
      if (result !== null) this._authorityWaits.delete(id);
      return result;
    } catch (error) {
      // Unknown transport outcomes are fatal, never converted to timeout or
      // success. Session disconnect releases unobserved authority reservations.
      throw error;
    }
  }

  // A releasing cooperative worker can lock again before the host reaches
  // checkMainYield. Prefer a thread already parked on this exact single wait;
  // otherwise an audio worker's release/write/lock loop can starve main forever.
  // Read live wait state instead of retaining reservations after timeouts,
  // cancellation, handle closure, or thread exit. Worker-backed waits have their
  // own wake/ownership protocol and must not use these in-process snapshots.
  _cooperativeMutexWaiter(handle) {
    if (this.workerBackend) return 0;
    const waiting = e => e && e.get_yield_reason &&
      (e.get_yield_reason() | 0) === 1 && e.get_wait_handle &&
      (e.get_wait_handle() >>> 0) === (handle >>> 0) &&
      (!e.get_wait_handles_ptr || !e.get_wait_handles_ptr()) &&
      (!e.get_wait_stack_bytes || (e.get_wait_stack_bytes() | 0) === 12) &&
      (!e.get_sync_msg_depth || !e.get_sync_msg_depth());
    if (!this.isMainThreadSuspended() && waiting(this.mainInstance && this.mainInstance.exports)) return 1;
    for (const thread of this.threads.values()) {
      if (thread.state === 'active' && !(thread.suspendCount | 0) &&
          waiting(thread.instance && thread.instance.exports)) return (thread.tid | 0) + 1;
    }
    return 0;
  }

  waitSingle(handle, timeout, threadId = 1, entry) {
    if ((handle >>> 0) > 0x7fffffff && this._issuedTreeSemaphores?.has((handle >>> 0) & 0x7fffffff)) return 0xFFFFFFFF;
    if (this._issuedTreeSemaphores?.has(handle >>> 0)) {
      const ref = this._treeSemaphores.get(handle >>> 0);
      if (!ref) return 0xFFFFFFFF;
      if (ref.object.count > 0) {
        const before = ref.object.count;
        ref.object.count--;
        if (this._callbackLifecycleTrace) this._callbackLifecycleTrace.semaphore({
          event: 'semaphore-acquire', handle: handle >>> 0, thread: threadId,
          before, after: ref.object.count, release: null }, null);
        return 0;
      }
      return (timeout >>> 0) === 0 ? 0x102 : 0xFFFF;
    }
    if ((handle >>> 0) > 0x7fffffff && this._issuedTreeMutexes?.has((handle >>> 0) & 0x7fffffff)) return 0xFFFFFFFF;
    if (this._issuedTreeMutexes?.has(handle >>> 0)) {
      const ref = this._treeMutexes.get(handle >>> 0);
      if (!ref) return 0xFFFFFFFF;
      const result = this._acquireTreeMutex(ref.object, (threadId | 0) || 1);
      return result === 0x102 && (timeout >>> 0) !== 0 ? 0xFFFF : result;
    }
    if ((handle >>> 0) > 0x7fffffff && this._issuedTreeEvents?.has((handle >>> 0) & 0x7fffffff)) return 0xFFFFFFFF;
    if (this._issuedTreeEvents?.has(handle >>> 0)) {
      const ref = this._treeEvents?.get(handle >>> 0);
      if (!ref) return 0xFFFFFFFF;
      if (ref.object.signaled) {
        if (!ref.object.manualReset) ref.object.signaled = false;
        return 0;
      }
      return (timeout >>> 0) === 0 ? 0x102 : 0xFFFF;
    }
    // Direct callers enter here. CLI/Worker imports supply their earlier sample.
    if (entry === undefined) entry = this.namedWaitEntryFor(handle, timeout);
    timeout = timeout >>> 0;
    if ((handle >>> 0) > 0x7fffffff &&
        this._issuedAuthorityEvents.has((handle >>> 0) & 0x7fffffff)) return 0xFFFFFFFF;
    if (this._issuedAuthorityEvents.has(handle >>> 0)) {
      const proxy = this._authorityEvents.get(handle >>> 0);
      if (!proxy) return 0xFFFFFFFF;
      if (!timeout) return this._eventClient().acquire(proxy.refs[0]) ? 0 : 0x102;
      // INFINITE parks like a finite wait. The authority only registers
      // finite budgets, so it takes the longest one and is re-registered if
      // that ever expires (_resolveAuthorityWait); a local guest-clock wait
      // simply has no deadline. msi.dll waits INFINITE on its named
      // "MsiFDIServer" event for the cabinet thread to start: WAIT_FAILED
      // there made it tear the handshake down before the thread ran.
      const infinite = timeout === 0xFFFFFFFF;
      const id = (threadId | 0) || 1;
      this._authorityWaits ||= new Map();
      if (this._authorityWaits.has(id)) return 0xFFFFFFFF; // never overwrite/reacquire
      // Snapshot session (lib/snapshot/run-wiring.js): an event no other
      // process holds is signaled only from here, so the wait needs no
      // registration in the authority and no hrtime sample. Poll it with
      // acquire and time it on the guest wait clock -- the clock a snapshot
      // saves -- instead of the authority's deadline; the wait is then data
      // (named-events). In a process tree the other holders are tree members
      // stepped in lockstep, between this process's batches, so polling sees
      // their SetEvent at the same batch in every run.
      if (this._guestClockNamedWaits) {
        const client = this._eventClient();
        if (client.peek(proxy.refs[0]).refs === proxy.refs.length || this._snapshotTreeMember()) {
          if (client.acquire(proxy.refs[0])) return 0;
          this._authorityWaits.set(id, { handle: handle >>> 0, proxy, reference: proxy.refs[0], timeout,
            entry: entry || {}, waitId: null, local: true, deadline: infinite ? null : this._waitNow() + timeout });
          if (entry) entry.reserved = true;
          return 0xFFFF;
        }
      }
      // The Worker wait-entry protocol carries a caller clock only for finite
      // waits (lib/guest-rpc.js), whose deadline it must not shorten. An
      // INFINITE registration's budget is weeks, so a clock sampled here is
      // exact enough and the wait needs no transported entry.
      if (infinite && (!entry || entry.error || !entry.clock)) entry = this.captureNamedWaitEntry();
      if (!entry || entry.version !== 1 || entry.error || !entry.clock) {
        throw Object.assign(new Error('Missing or unsupported named wait entry'), { code: entry?.error || 'EWAITPROTOCOL' });
      }
      this._authorityEntries ||= new WeakSet();
      if (this._authorityEntries.has(entry)) throw Object.assign(new Error('Reused wait invocation'), { code: 'EWAITPROTOCOL' });
      this._authorityEntries.add(entry);
      const client = this._eventClient();
      const clock = client.validateWaitClock(entry.clock);
      // Only registerWait atomically decides deadline eligibility. Neither a
      // broker clock nor validation can close the registration race.
      const reference = proxy.refs[0];
      const registered = client.registerWait(reference, infinite ? 0xFFFFFFFE : timeout, clock);
      const wait = { handle: handle >>> 0, proxy, reference, timeout, entry, waitId: registered.waitId, infinite };
      this._authorityWaits.set(id, wait);
      const result = this._authorityResult(wait, registered);
      if (result !== null) { this._authorityWaits.delete(id); return result; }
      entry.reserved = true;
      return 0xFFFF; // ordinary scheduler continuation, never an inline wait
    }
    threadId = (threadId | 0) || 1;
    // OpenProcess handles for this emulator's one live process. They remain
    // unsignaled until process teardown, unlike unknown handles (which retain
    // the historical immediate-success fallback for legacy callers).
    if (((handle >>> 0) & 0xFFFFF000) === 0x000E2000) {
      return timeout === 0 ? 0x102 : 0xFFFF;
    }
    // A child process CreateProcess started (src/09d7-pipes.wat): signaled
    // once it has exited. The host that started it sets processCtl.
    if (((handle >>> 0) & 0xFFFF0000) === 0x00E40000 ||
        ((handle >>> 0) & 0xFFFF0000) === 0x00E60000) {
      const result = this.processCtl ? this.processCtl(8, handle, 0) : -1;
      return result === 0x102 && timeout !== 0 ? 0xFFFF : result >>> 0;
    }
    const idx = this._getSyncIdx(handle);
    if (idx >= 0 && this.syncView[idx * 4 + 1] === 2) {
      // Semaphore: try to decrement count; CAS loop tolerates other waiters racing.
      while (true) {
        const cur = Atomics.load(this.syncView, idx * 4 + 2);
        if (cur > 0) {
          if (Atomics.compareExchange(this.syncView, idx * 4 + 2, cur, cur - 1) === cur) {
            if (this._callbackLifecycleTrace) this._callbackLifecycleTrace.semaphore({
              event: 'semaphore-acquire', handle: handle >>> 0, thread: threadId,
              before: cur, after: cur - 1, release: null }, null);
            return 0; // WAIT_OBJECT_0
          }
          continue;
        }
        if (timeout === 0) return 0x102;
        return 0xFFFF; // cooperative scheduler will poll after other threads run
      }
    }
    if (idx >= 0 && this.syncView[idx * 4 + 1] === 1) {
      const manualReset = Atomics.load(this.syncView, idx * 4 + 3) !== 0;
      if (Atomics.load(this.syncView, idx * 4 + 2) === 1 &&
          (manualReset || Atomics.compareExchange(this.syncView, idx * 4 + 2, 1, 0) === 1)) {
        // Auto-reset acquisition is one atomic operation: a Worker waiter may
        // consume the signal after our load. Manual-reset leaves it available.
        return 0; // WAIT_OBJECT_0
      }
      if (timeout === 0) return 0x102; // WAIT_TIMEOUT

      return 0xFFFF; // blocking wait: yield to cooperative scheduler
    }
    if (idx >= 0 && this.syncView[idx * 4 + 1] === 3) {
      while (true) {
        const owner = Atomics.load(this.syncView, idx * 4 + 2);
        if (owner === threadId) {
          Atomics.add(this.syncView, idx * 4 + 3, 1);
          return 0;
        }
        // Keep an available mutex for an already parked cooperative waiter
        // until its normal scheduler poll acquires it. Do not transfer ownership
        // or complete a guest call from inside the releasing thread's import.
        if (owner === 0) {
          const waiter = this._cooperativeMutexWaiter(handle);
          if (waiter && waiter !== threadId) return timeout === 0 ? 0x102 : 0xFFFF;
        }
        if (owner === 0 &&
            Atomics.compareExchange(this.syncView, idx * 4 + 2, 0, threadId) === 0) {
          const abandoned = Atomics.load(this.syncView, idx * 4 + 3) < 0;
          Atomics.store(this.syncView, idx * 4 + 3, 1);
          return abandoned ? 0x80 : 0; // WAIT_ABANDONED_0 / WAIT_OBJECT_0
        }
        if (timeout === 0) return 0x102;
        return 0xFFFF;
      }
    }
    // Handle might be a thread handle — wait for thread exit
    const thread = this._resolveThreadHandle(handle);
    if (thread && thread.state === 'exited') return 0;
    if (thread) return timeout === 0 ? 0x102 : 0xFFFF; // live thread: poll or wait
    // A CreateThread handle is valid before the asynchronous worker instance
    // has been spawned.  Treating that short pending interval as an unknown
    // (therefore signaled) handle makes WaitForMultipleObjects report a thread
    // exit before the thread has executed its first instruction.
    const pending = this._pendingThreads.find(item => (item.handle >>> 0) === (handle >>> 0));
    if (pending) return timeout === 0 ? 0x102 : 0xFFFF;
    return 0;
  }

  // A synchronous guest callback (for example WM_DESTROY sent from
  // DestroyWindow) cannot preserve its call frame if WaitForSingleObject
  // yields out of the recursive interpreter run. When the main instance is
  // waiting for a guest worker thread, give that worker a bounded chance to
  // observe its shutdown flag and exit before returning control to WAT.
  waitSingleCooperative(handle, timeout, threadId = 1) {
    // A recursive interpreter frame cannot park this remote wait. Reject
    // before probing, even if the authority already holds a signal.
    if ((timeout >>> 0) !== 0 &&
        this._issuedAuthorityEvents.has((handle >>> 0) & 0x7fffffff)) return 0xFFFFFFFF;
    let result = this.waitSingle(handle, timeout, threadId);
    if (result !== 0xFFFF || (timeout >>> 0) !== 0xFFFFFFFF) return result;
    // Worker backend: nothing to pump inline (see waitMultipleCooperative).
    if (this.workerBackend) return result;
    // Never recursively enter a worker instance that is already executing.
    // The nested callback cannot yield safely, so report a Win32 wait failure
    // and let its cleanup path continue instead of returning our internal
    // cooperative-scheduler sentinel (0xFFFF).
    if (this._runningThreadHandle) return 0xFFFFFFFF;
    const eventIdx = this._getSyncIdx(handle);
    if (eventIdx >= 0 && this.syncView[eventIdx * 4 + 1] === 1) {
      // The waited event is not a thread handle. Any runnable cooperative
      // sibling may be its producer; use normal scheduler eligibility, DLL
      // lifecycle and ownership gates without shortening sleeps or deadlines.
      // Like the nested multiple wait, this cannot wait for host event-loop
      // work. No progress (or exhausted guest budget) requires a continuation
      // architecture, not a fabricated signal or synchronous busy poll.
      const STEP_BUDGET = 64 * 1024 * 1024;
      let spent = 0;
      // Keep the original issued generation, not merely its reusable slot.
      // A final close during sibling dispatch must not reach waitSingle's
      // legacy unknown-handle success fallback or acquire a replacement event.
      // Partial reference closes leave this identity live. Close/allocation is
      // serialized on this host; this is not a concurrent close/wait protocol.
      const eventStillLive = () => this._getSyncIdx(handle) === eventIdx &&
        (Atomics.load(this.syncView, eventIdx * 4) >>> 0) === (handle >>> 0) &&
        Atomics.load(this.syncView, eventIdx * 4 + 1) === 1;
      while (spent < STEP_BUDGET && this.hasActiveThreads()) {
        if (!eventStillLive()) return 0xFFFFFFFF;
        const stats = this.runSlice(100000, { quantumSteps: 50000, maxWallMs: 12 });
        if (!eventStillLive()) return 0xFFFFFFFF;
        result = this.waitSingle(handle, 0, threadId);
        if (result !== 0x102 && result !== 0xFFFF) return result;
        if (!(stats.steps | 0)) break;
        spent += stats.steps | 0;
      }
      this._noteNestedIoPark('WaitForSingleObject');
      return 0xFFFFFFFF;
    }
    let target = this._resolveThreadHandle(handle);
    if (target && this._pendingThreads.includes(target) && !this.workerBackend) {
      // WebAssembly.Module is already compiled. Instantiate it synchronously
      // so a CreateThread followed immediately by a nested infinite wait can
      // actually run the new thread without unwinding the guest callback.
      this.spawnPending();
      target = this._resolveThreadHandle(handle);
    }
    if (!target || target.isMain || target.state !== 'active') return 0xFFFFFFFF;
    const canonicalHandle = Array.from(this.threads.entries())
      .find(([, thread]) => thread === target)?.[0] || (handle >>> 0);

    const STEP_BUDGET = 64 * 1024 * 1024;
    let spent = 0;
    while (spent < STEP_BUDGET && target.state === 'active') {
      // Stop flags are commonly set while the target is in Sleep. The
      // blocking waiter should not have to wait for browser wall time before
      // the worker can observe that flag.
      target.sleepUntil = 0;
      const stats = this.runSlice(100000, {
        quantumSteps: 50000,
        maxWallMs: 12,
        preferredThreadHandle: canonicalHandle,
        onlyThreadHandle: canonicalHandle,
      });
      result = this.waitSingle(handle, 0, threadId);
      if (result === 0) return 0;
      if (!(stats.steps | 0)) break;
      spent += stats.steps | 0;
    }
    return 0xFFFFFFFF;
  }

  // One bounded inline turn for the worker threads, for a main instance that
  // cannot yield. A critical section contended from inside a synchronous
  // wndproc is the third face of the problem waitSingleCooperative and
  // waitMultipleCooperative already solve: the yield returns to the recursive
  // interpreter loop in $wnd_send_message rather than to the host, so the
  // thread holding the section never gets scheduled and the wndproc is
  // abandoned once that loop runs out of rounds. WAT calls this in a loop and
  // re-checks the section's owner itself; 0 means there is nobody we may run
  // (no active worker, or we are already executing inside one).
  pumpThreadsOnce() {
    // Worker-backed threads are already executing on their own host threads.
    // There is no cooperative instance to enter here, and runSlice() rejects
    // this backend deliberately. Returning zero is the contract cs_pump's WAT
    // caller already uses for "no inline cooperative turn available"; its
    // bounded atomic retry observes the real owner directly.
    if (this.workerBackend) return 0;
    if (this._runningThreadHandle) return 0;
    const stats = this.runSlice(100000, { quantumSteps: 50000, maxWallMs: 12 });
    return stats.threadsRun | 0;
  }

  // A cooperative owner can release and reacquire a section throughout every
  // slice, leaving its waiter permanently parked at the slice boundaries.
  // Finish the releasing API normally, but end that slice when a live waiter
  // names this section. Acquisition still belongs to EnterCriticalSection;
  // this neither transfers ownership nor changes any wait or clock deadline.
  criticalSectionReleased(cs) {
    if (this.workerBackend) return 0;
    cs >>>= 0;
    const waiting = e => !!e?.get_cs_wait_addr &&
      (e.get_cs_wait_addr() >>> 0) === cs;
    if (waiting(this.mainInstance?.exports)) return 1;
    for (const thread of this.threads.values()) {
      if (thread.state === 'active' && !thread.suspendCount &&
          waiting(thread.instance?.exports)) return 1;
    }
    return 0;
  }

  // The multi-object form of the same problem waitSingleCooperative solves.
  // Storm's sound loader hands an event to WaitForMultipleObjects from inside
  // Diablo's WM_INITDIALOG, which arrives through a synchronous SendMessage:
  // the yield path cannot preserve that recursive interpreter frame, so
  // $wnd_send_message abandons the dialog procedure halfway and the dialog is
  // never initialised. Give the worker that signals the event a bounded
  // chance to run inline instead of yielding.
  waitMultipleCooperative(nCount, lpHandlesWA, bWaitAll, timeout, threadId = 1) {
    let result = this.waitMultiple(nCount, lpHandlesWA, bWaitAll, timeout, threadId);
    if (result !== 0xFFFF || (timeout >>> 0) !== 0xFFFFFFFF) return result;
    // Worker-backed threads already run on their own host threads; there is
    // nothing to pump inline, and runSlice() rejects this backend. Answer as
    // the ordinary wait does (host.js never calls in here then; run.js did,
    // and Diablo's Storm wait inside WM_INITDIALOG threw under --threads).
    if (this.workerBackend) return result;
    // Never recursively enter a worker instance that is already executing.
    if (this._runningThreadHandle) return 0xFFFFFFFF;
    // INFINITE has to mean it. This loop used to stop after eight slices and
    // report WAIT_FAILED, which is a lie about a wait the guest asked to be
    // unbounded -- and a caller that ignores the return value (Storm's MPQ
    // reader does) then carries on with whatever the worker had managed so
    // far. Eight slices is 800k steps; Storm's PKWARE explode runs about
    // twelve steps a byte, so a 128KB chunk got cut off almost exactly
    // halfway and Diablo decoded 16 of a file's 32 sectors, leaving the rest
    // of the image zero. Zero bytes are opaque black once the PCX RLE loop
    // paints them, which is the blacked-out menu art.
    //
    // So keep pumping while the wait can still be satisfied, and stop only on
    // a reason: nothing active is left to signal the object, or a whole slice
    // executed no instructions at all. The step budget below is the backstop
    // for a worker that spins instead of progressing -- it is sized well
    // above a full chunk (128KB at even 100 steps a byte is 13M) so that a
    // slow decode finishes and only a genuine livelock hits it.
    const STEP_BUDGET = 64 * 1024 * 1024;
    let spent = 0;
    while (spent < STEP_BUDGET) {
      if (!this.hasActiveThreads()) break;
      const stats = this.runSlice(100000, { quantumSteps: 50000, maxWallMs: 12 });
      result = this.waitMultiple(nCount, lpHandlesWA, bWaitAll, 0, threadId);
      if (result !== 0x102 && result !== 0xFFFF) return result;
      if (!(stats.steps | 0)) break;
      spent += stats.steps | 0;
    }
    this._noteNestedIoPark('WaitForMultipleObjects');
    return 0xFFFFFFFF; // WAIT_FAILED — the caller's cleanup path can proceed
  }

  // A guest thread run inline from a nested synchronous wait parked on a lazy
  // byte range. runSlice is synchronous, so that fill cannot land until the
  // wait gives up, and the waiter gets WAIT_FAILED instead of its data (Storm
  // then decodes an empty buffer: Diablo's black menu art). Say so once per
  // range: the remedy is to preload it (lib/apps.js `preloadRanges`, measured
  // with tools/io-range-census.js), not anything in the guest.
  _noteNestedIoPark(api) {
    for (const thread of this.threads.values()) {
      const read = thread && thread.ioFill && thread.ioFillRead;
      if (!read) continue;
      const key = `${read.path}@${read.offset}+${read.length}`;
      if (!this._nestedIoParks) this._nestedIoParks = new Set();
      if (this._nestedIoParks.has(key)) continue;
      this._nestedIoParks.add(key);
      this._log(`[io] needs-preload: T${thread.tid} parked on ${read.path} ` +
        `@${read.offset}+${read.length} inside a nested synchronous ${api}; ` +
        `the wait fails instead of waiting for the fetch`);
    }
  }

  waitMultiple(nCount, lpHandlesWA, bWaitAll, timeout, threadId = 1) {
    threadId = (threadId | 0) || 1;
    const mem = new DataView(this.memory.buffer);
    // Validate the complete wait set before acquiring anything. In particular,
    // waitSingle's legacy unknown-handle fallback must not consume an earlier
    // ready event and hide a later invalid/closed handle in a wait-any call.
    if (!Number.isInteger(nCount) || nCount < 1 || nCount > 64 ||
        (lpHandlesWA >>> 0) !== lpHandlesWA ||
        lpHandlesWA + nCount * 4 > this.memory.buffer.byteLength) return 0xFFFFFFFF;
    const handles = [];
    for (let i = 0; i < nCount; i++) {
      handles.push(mem.getInt32(lpHandlesWA + i * 4, true));
    }

    let hasAuthorityEvent = false;
    for (const handle of handles) {
      if ((handle >>> 0) > 0x7fffffff &&
          this._issuedAuthorityEvents.has((handle >>> 0) & 0x7fffffff)) return 0xFFFFFFFF;
      if (this._issuedAuthorityEvents.has(handle >>> 0)) {
        if (!this._authorityEvents.has(handle >>> 0) || bWaitAll) return 0xFFFFFFFF;
        hasAuthorityEvent = true;
      }
      if (this._issuedTreeEvents?.has(handle >>> 0) && !this._treeEvents?.has(handle >>> 0)) return 0xFFFFFFFF;
      if ((handle >>> 0) > 0x7fffffff && this._issuedTreeSemaphores?.has((handle >>> 0) & 0x7fffffff)) return 0xFFFFFFFF;
      if (this._issuedTreeSemaphores?.has(handle >>> 0) && !this._treeSemaphores?.has(handle >>> 0)) return 0xFFFFFFFF;
      if ((handle >>> 0) > 0x7fffffff && this._issuedTreeMutexes?.has((handle >>> 0) & 0x7fffffff)) return 0xFFFFFFFF;
      if (this._issuedTreeMutexes?.has(handle >>> 0) && !this._treeMutexes?.has(handle >>> 0)) return 0xFFFFFFFF;
      if (!bWaitAll) {
        const idx = this._getSyncIdx(handle);
        const type = idx < 0 ? 0 : Atomics.load(this.syncView, idx * 4 + 1);
        const kind = handle & 0xFFFF0000;
        const getPid = this.mainInstance.exports.get_process_id;
        const localProcess = getPid && (handle >>> 0) === (0x000E2000 | (getPid() & 0xFFF));
        const process = kind === 0x00E40000 || kind === 0x00E60000 || localProcess;
        if (!(type >= 1 && type <= 5) && !process &&
            !this._resolveThreadHandle(handle)) return 0xFFFFFFFF;
      }
    }

    // Validate process handles before consuming any ready event/semaphore.
    for (const handle of handles) {
      const kind = handle & 0xFFFF0000;
      if ((kind === 0x00E40000 || kind === 0x00E60000) &&
          (!this.processCtl || (this.processCtl(8, handle, 0) >>> 0) === 0xFFFFFFFF)) return 0xFFFFFFFF;
    }
    if (bWaitAll) {
      // Observe every object before consuming any auto-reset event or
      // semaphore count. Calling waitSingle while probing used to reset the
      // first ready event even when a later object was not ready, making a
      // wait-all impossible to satisfy on a later scheduler poll.
      let allReady = true;
      let abandonedIndex = -1;
      for (let i = 0; i < nCount; i++) {
        const handle = handles[i] >>> 0;
        const idx = this._getSyncIdx(handle);
        let ready;
        if ((handle & 0xFFFF0000) === 0x00E40000 || (handle & 0xFFFF0000) === 0x00E60000) {
          ready = this.processCtl(8, handle, 0) === 0;
        } else if (this._treeEvents?.has(handle)) {
          ready = this._treeEvents?.get(handle).object.signaled;
        } else if (idx >= 0 && this.syncView[idx * 4 + 1] === 1) {
          ready = Atomics.load(this.syncView, idx * 4 + 2) === 1;
        } else if (this._treeSemaphores?.has(handle)) {
          ready = this._treeSemaphores.get(handle).object.count > 0;
        } else if (idx >= 0 && this.syncView[idx * 4 + 1] === 2) {
          ready = Atomics.load(this.syncView, idx * 4 + 2) > 0;
        } else if (this._treeMutexes?.has(handle)) {
          const object = this._treeMutexes.get(handle).object;
          ready = !object.ownerManager || (object.ownerManager === this && object.ownerThread === this._treeMutexThread(threadId));
          if (ready && object.abandoned && abandonedIndex < 0) abandonedIndex = i;
        } else if (idx >= 0 && this.syncView[idx * 4 + 1] === 3) {
          const owner = Atomics.load(this.syncView, idx * 4 + 2);
          ready = owner === 0 || owner === threadId;
          if (ready && owner === 0 && Atomics.load(this.syncView, idx * 4 + 3) < 0 && abandonedIndex < 0) {
            abandonedIndex = i;
          }
        } else {
          const thread = this._resolveThreadHandle(handle);
          const pending = this._pendingThreads.find(item => (item.handle >>> 0) === handle);
          ready = thread ? thread.state === 'exited' : !pending;
        }
        if (!ready) {
          allReady = false;
          break;
        }
      }
      if (allReady) {
        // The current backend is cooperative, so no guest thread can change
        // these objects between the readiness pass and this consume pass.
        for (let i = 0; i < nCount; i++) {
          const idx = this._getSyncIdx(handles[i] >>> 0);
          if (idx < 0) continue;
          const type = this.syncView[idx * 4 + 1];
          if (type === 5) {
            const object = this._treeEvents?.get(handles[i] >>> 0).object;
            if (!object.manualReset) object.signaled = false;
          } else if (type === 1 && this.syncView[idx * 4 + 3] === 0) {
            Atomics.store(this.syncView, idx * 4 + 2, 0); // auto-reset event
          } else if (this._treeSemaphores?.has(handles[i] >>> 0)) {
            this._treeSemaphores.get(handles[i] >>> 0).object.count--;
          } else if (type === 2) {
            Atomics.sub(this.syncView, idx * 4 + 2, 1); // semaphore
          } else if (this._treeMutexes?.has(handles[i] >>> 0)) {
            this._acquireTreeMutex(this._treeMutexes.get(handles[i] >>> 0).object, threadId);
          } else if (type === 3) {
            const owner = Atomics.load(this.syncView, idx * 4 + 2);
            if (owner === threadId) Atomics.add(this.syncView, idx * 4 + 3, 1);
            else if (Atomics.compareExchange(this.syncView, idx * 4 + 2, 0, threadId) === 0) {
              Atomics.store(this.syncView, idx * 4 + 3, 1);
            }
          }
        }
        return abandonedIndex < 0 ? 0 : 0x80 + abandonedIndex;
      }
    } else {
      for (let i = 0; i < nCount; i++) {
        const result = this.waitSingle(handles[i], 0, threadId);
        if (result === 0) return i; // WAIT_OBJECT_0 + i
        if (result === 0x80) return 0x80 + i; // WAIT_ABANDONED_0 + i
        if (result === 0xFFFFFFFF) return result;
      }
    }

    // Ready-now wait-any uses ordinary zero-time acquisitions in index order.
    // A nonzero timeout with no ready object still needs an unsupported remote
    // multiple-wait continuation; do not yield or invent a registration for it.
    if (hasAuthorityEvent && (timeout >>> 0) !== 0) return 0xFFFFFFFF;
    if (timeout === 0) return 0x102; // WAIT_TIMEOUT
    return 0xFFFF; // must wait — yield
  }

  // Instantiate pending threads (async)
  // ---- worker backend (docs/design-real-threads.md phase 2) -----------------
  //
  // The cooperative backend below and this one share everything that is
  // bookkeeping — handles, the sync table, exit codes, suspend counts — because
  // all of it lives in JS or in shared memory. What differs is where the guest's
  // instructions execute: there, in an instance on this thread; here, in a
  // Worker that runs while this thread is doing something else.
  //
  // waitSingle/waitMultiple therefore need no changes at all: they read the sync
  // table out of shared memory and consult `this.threads`, and a worker-backed
  // thread is a record in exactly the same map.

  // PE metadata comes from the guest's MAIN thread, not from this.mainInstance,
  // and must be read for every spawn rather than cached at the first thread:
  // in worker mode the main-thread instance never loaded the image, so its
  // $image_base, $code_start and thunk globals are all zero. Meanwhile the real
  // guest Worker can advance dll_count, the thunk cursor and TLS index between
  // CreateThread calls. Reusing T1's snapshot initialized Diablo's later Storm
  // worker with pre-game state and made every async MPQ read report EOF.
  async _workerPeMeta() {
    const v = await this.workerBackend.readExports([
      'get_image_base', 'get_code_start', 'get_code_end',
      'get_thunk_base', 'get_thunk_end', 'get_num_thunks',
      'get_dll_count', 'get_vlan_local_ip', 'get_tls_next_index', 'get_vlan_nagle_ms',
      'get_ansi_code_page',
      'get_exe_tls_recipe',
    ]);
    this._peMeta = {
      imageBase: v.get_image_base | 0,
      codeStart: v.get_code_start | 0,
      codeEnd: v.get_code_end | 0,
      thunkBase: v.get_thunk_base | 0,
      thunkEnd: v.get_thunk_end | 0,
      numThunks: v.get_num_thunks | 0,
      dllCount: v.get_dll_count | 0,
      vlanIp: v.get_vlan_local_ip | 0,
      vlanNagleMs: v.get_vlan_nagle_ms | 0,
      tlsNextIndex: v.get_tls_next_index | 0,
      exeTlsRecipe: v.get_exe_tls_recipe | 0,
      ansiCodePage: v.get_ansi_code_page | 0,
    };
    return this._peMeta;
  }

  // Single flight. Every spawn awaits a Worker boot, and runWorkerSlices calls
  // here whenever the pending list is non-empty, so a second pass could start
  // while the first was still booting a thread and walk the same list from the
  // top, starting that thread in a second Worker on the same tid and stack.
  // Callers that arrive mid-pass share it; the pass itself picks up threads
  // created while it awaits.
  _spawnPendingWorkers() {
    if (!this._spawningWorkers) {
      // Publish the flight before invoking backend code: metadata reads may
      // reenter the scheduler synchronously.
      this._spawningWorkers = Promise.resolve().then(() => this._spawnPendingWorkersPass())
        .finally(() => { this._spawningWorkers = null; });
    }
    return this._spawningWorkers;
  }

  // Bootstrap may be awaiting a DLL callback that needs a lock held by the
  // creator or another live guest thread. Scheduling must start that work
  // without joining it. Explicit readiness callers still use spawnPending().
  startPendingWorkers() {
    if (!this.workerBackend) return;
    if (this._workerSpawnError) {
      const error = this._workerSpawnError;
      this._workerSpawnError = null;
      throw error;
    }
    if (!this._pendingThreads.length) return;
    const flight = this._spawnPendingWorkers();
    if (this._backgroundSpawnFlight === flight) return;
    this._backgroundSpawnFlight = flight;
    // One observer per pass, including failures before spawnThread can return
    // a link. Surface those at the next scheduler boundary, never unhandled.
    flight.then(() => {
      if (this._backgroundSpawnFlight === flight) this._backgroundSpawnFlight = null;
    }, error => {
      this._workerSpawnError = error;
      if (this._backgroundSpawnFlight === flight) this._backgroundSpawnFlight = null;
    });
  }

  async _spawnPendingWorkersPass() {
    const main = this.mainInstance.exports;
    // A record stays in _pendingThreads while it boots, so ResumeThread and
    // handle lookups still find it, and leaves the list once its spawn has
    // settled either way: a failed spawn is dropped, as it always was.
    let pending;
    while ((pending = this._pendingThreads[0])) {
      try {
        await this._spawnOnePendingWorker(main, pending);
      } finally {
        const at = this._pendingThreads.indexOf(pending);
        if (at >= 0) this._pendingThreads.splice(at, 1);
      }
    }
  }

  async _spawnOnePendingWorker(main, pending) {
    {
      const meta = await this._workerPeMeta();
      let link = null;
      try {
        link = await this.workerBackend.spawnThread({
          tid: pending.tid,
          imageBase: meta.imageBase,
          codeStart: meta.codeStart,
          codeEnd: meta.codeEnd,
          thunkBase: meta.thunkBase,
          thunkEnd: meta.thunkEnd,
          numThunks: meta.numThunks,
          dllCount: meta.dllCount,
          vlanIp: meta.vlanIp,
          vlanNagleMs: meta.vlanNagleMs,
          ansiCodePage: meta.ansiCodePage,
          tlsNextIndex: meta.tlsNextIndex,
          exeTlsRecipe: meta.exeTlsRecipe,
          loadedDlls: this._loadedDlls.map(dll => ({
            loadAddr: dll.loadAddr >>> 0,
            dllMain: dll.dllMain >>> 0,
          })),
          stackSize: pending.stackSize,
          param: pending.param,
          startAddr: pending.startAddr,
          // Same per-thread hwnd partition the cooperative backend uses: without
          // it a worker's stub dialog hwnd collides with the main window and the
          // renderer entry gets clobbered.
          hwndBase: this.workerHwndBase(pending.tid),
          wasmGlobals: this._workerWasmGlobals(main),
        });
      } catch (err) {
        this._log(`[ThreadManager] worker spawn for tid ${pending.tid} failed: ${err.message}`);
        if (err.workerLink) this.threads.set(pending.handle, {
          ...pending, link: err.workerLink, state: 'exited', exitCode: 1,
          stackAlloc: err.workerLink.stackMapped >>> 0,
        });
        return;
      }
      const activeThread = {
        link,
        handleClosed: !!pending.handleClosed,
        stackAlloc: (link && link.stackMapped) >>> 0,  // released when the slot is reused
        state: 'active',
        tid: pending.tid,
        startAddr: pending.startAddr >>> 0,
        param: pending.param >>> 0,
        creationFlags: pending.creationFlags >>> 0,
        suspendCount: pending.suspendCount || 0,
        priority: pending.priority | 0,
        locale: (pending.locale || 0x0409) >>> 0,
        comApartment: pending.comApartment | 0,
        comInitCount: pending.comInitCount >>> 0,
        sleepCount: 0,
        sleepUntil: 0,
        waitPolls: 0,
        waitStartedAt: 0,
        inFlight: false,
      };
      this.threads.set(pending.handle, activeThread);
      // A duplicate can be created while the worker is still pending. Retarget
      // it to the live record so suspend counts and priority stay shared after
      // the pending object is released below, just as in cooperative mode.
      for (const [alias, target] of this._threadHandleAliases) {
        if (target === pending) this._threadHandleAliases.set(alias, activeThread);
      }
      this._slotToHandle.set(link.slot | 0, pending.handle);
      if (pending._terminateAfterBootstrap !== undefined) {
        this._markThreadExited(pending.handle, activeThread,
          pending._terminateAfterBootstrap, 'TerminateThread during bootstrap');
        await this.workerBackend.dropThread(link);
        return;
      }
      this._spawnedCount++;
      this._log(`[ThreadManager] spawned WORKER thread ${pending.tid} handle=0x${pending.handle.toString(16)} `
        + `slot=${link.slot} EIP=0x${pending.startAddr.toString(16)}`);
      this._emitThreadEvent('spawn', {
        handle: pending.handle >>> 0,
        tid: pending.tid | 0,
        startAddr: pending.startAddr >>> 0,
        creationFlags: pending.creationFlags >>> 0,
        suspendCount: (pending.suspendCount || 0) >>> 0,
        eip: link.startEip >>> 0,
        esp: link.startEsp >>> 0,
        backend: 'worker',
      });
    }
  }

  // Run one slice on every runnable worker-backed thread, all at once. There is
  // no quantum, no wall-clock budget and no round-robin here on purpose: those
  // exist in the cooperative backend because one JS thread has to be shared, and
  // that is the constraint this backend removes.
  //
  // Returns how many threads were given a slice, so a caller can tell "nothing
  // to run" from "everything is parked".
  // `workerLocalSleep` ({ epoch, maxMs } or null), set by the host for the
  // current step: each thread's Worker waits out a short Sleep itself and keeps
  // its slice until the host ends the step epoch (lib/guest-worker.js).
  async runWorkerSlices(sliceSize) {
    if (this._processSendPumpError) {
      const error = this._processSendPumpError;
      this._processSendPumpError = null;
      throw error;
    }
    this.lastWorkerSliceBlocks = 0;
    if (!this.workerBackend) return 0;
    this._resumeRestoredSendRoots();
    this.startPendingWorkers();
    const now = this._waitNow();
    const runnable = [];
    const skipped = [];
    for (const [handle, thread] of this._threadEntries()) {
      // "Why did this thread not get a slice?" is the first question in worker
      // mode and the hardest to answer from the outside, so the filter reports
      // its own decision rather than leaving a silent thread to be inferred from
      // a slice count at the end of the run.
      const reason = this._workerSkipReason(thread, now, !!this.workerLocalSleep);
      if (reason) { skipped.push(`T${thread.tid}:${reason}`); continue; }
      runnable.push([handle, thread]);
    }
    if (this._traceThread && skipped.length) {
      const sig = skipped.join(' ');
      if (sig !== this._lastSkipSig) {
        this._lastSkipSig = sig;
        this._log(`[ThreadManager] no slice this batch: ${sig}`);
      }
    }
    if (!runnable.length) return 0;
    const sync = this.workerSyncState();
    const localSleep = this.workerLocalSleep;
    if (this.workerFreeRun && !this.serialSlices) {
      // Free-running (host arm f): dispatch and do not wait. Each thread's
      // result is handled when it arrives, and a thread still inside its slice
      // is skipped above as 'inflight' -- so a thread that sleeps through its
      // slice keeps running while the page presents, lays out or stalls,
      // instead of standing still until the next host step hands it a turn.
      this._freeRunLocalSleep = localSleep;
      this._freeRunStepAt = now;
      this._freeRunSliceSize = sliceSize;
      for (const [handle, thread] of runnable) this._freeRunDispatch(handle, thread, sliceSize, sync);
      this.lastWorkerSliceBlocks = this._freeRunBlocks || 0;
      this._freeRunBlocks = 0;
      return runnable.length;
    }
    if (this.serialSlices) {
      // One thread at a time — the same switch the browser has as
      // `?threads-serial`. It exists to answer one question and answer it fast:
      // a symptom that survives serialisation is per-thread state (an instance
      // global that was never propagated), and one that disappears is a race
      // (usually the guest's own, since EnterCriticalSection excludes nothing).
      for (const [handle, thread] of runnable) {
        await this._runWorkerThread(handle, thread, sliceSize, sync, localSleep);
      }
    } else {
      await Promise.all(runnable.map(([handle, thread]) =>
        this._runWorkerThread(handle, thread, sliceSize, sync, localSleep)));
    }
    this.lastWorkerSliceBlocks = runnable.reduce((sum, [, thread]) => sum + (thread.lastRunBlocks || 0), 0);
    return runnable.length;
  }

  // Why a worker-backed thread gets no slice now (null: it may run). With
  // `localSleepOk` its Worker may wait out the rest of a local Sleep itself.
  _workerSkipReason(thread, now, localSleepOk) {
    return (thread.state !== 'active' || !thread.link) ? thread.state
      : this._writerObservationBoundary?.held.has(thread) ? 'observation-boundary'
      : (thread.inFlight || thread.freeRunPending || thread.importRetryPreparing) ? 'inflight'
      : thread.link._waveOffer ? 'wave-callback-offer'
      : thread.link.threadSendDepth > 0 ? 'send-callback'
      : thread.suspendCount > 0 ? 'suspended'
      : (thread.importRetryAt && this._now() < thread.importRetryAt) ? 'import-retry'
      : (thread.netWaitUntil && this._now() < thread.netWaitUntil) ? 'net-wait'
      : (thread.sleepUntil && now < thread.sleepUntil && !thread.userApcAlertPending)
        ? `sleep(${thread.sleepUntil - now}ms)`
        // The rest of a Sleep a Worker was waiting out locally: only a Worker
        // that may wait it out again (arm w on this step) gets the slice.
        : (!localSleepOk && thread.localSleepUntil && now < thread.localSleepUntil && !thread.userApcAlertPending)
          ? `sleep(${thread.localSleepUntil - now}ms)`
          : (thread.parkedCriticalSection && this._criticalSectionBlocked(thread)) ? 'critical-section'
          : (thread.parkedWait && !thread.userApcAlertPending && !this._pollParkedWait(thread)) ? 'wait'
          : null;
  }

  // csWaitAddr is a mapped WASM address reported by the parked instance.
  // Only use aligned, in-bounds owner words as a scheduling hint. Packed or
  // unavailable records retain the old retry path. Acquisition stays in WAT:
  // another thread may take the lock between this observation and the retry.
  _criticalSectionBlocked(thread) {
    const wait = thread.parkedCriticalSection;
    if (!wait) return false;
    const addr = wait.addr >>> 0;
    const buffer = this.memory.buffer;
    if (addr <= 0xFF || (addr & 3) || addr > buffer.byteLength - 16) return false;
    const owner = Atomics.load(new Int32Array(buffer, addr + 12, 1), 0) >>> 0;
    return owner !== 0 && owner !== ((thread.tid | 0) + 1) && owner === wait.owner;
  }

  // A worker parked on an unsatisfied WaitFor* (yield 1) has nothing to run: its
  // next slice would return at once with the same yield, and the only work in
  // that round trip is resolveWait, which runs here on the page anyway. So the
  // wait stays with the page and is polled here, and the thread is handed a
  // slice only once it is satisfied. Free-running, that round trip used to
  // repeat as fast as postMessage allowed -- ~10k empty slices a second per
  // waiting thread (StarCraft: three of them). Returns true once satisfied; the
  // result is held for _runWorkerThread to complete, because resolveWait has
  // already consumed the signal (an auto-reset event, a semaphore count).
  _pollParkedWait(thread) {
    if (!thread.parkedWaitDone) {
      thread.parkedWaitDone = this.resolveWait(thread.parkedWait, thread,
        { threadId: ((thread.tid || 0) | 0) + 1 });
    }
    return !!thread.parkedWaitDone;
  }

  // Free-run (host arm f): one slice, not awaited. When it returns, the thread
  // is handed its next slice at once if it may run -- not at the next host
  // step, which is the point: a thread sleeping through its slices keeps its
  // own cadence while the page presents, lays out or stalls. A page whose steps
  // stopped (paused or ended) ends the chain after FREE_RUN_STEP_STALE_MS; the
  // next step starts it again.
  beginWorkerHostStep(isLive) {
    if (typeof isLive !== 'function' || this._workerHostStep) throw new Error('worker host step already active or invalid');
    const step = { backend: this.workerBackend, isLive };
    this._workerHostStep = step;
    return () => { if (this._workerHostStep === step) this._workerHostStep = null; };
  }

  _freeRunHostStepLive(now) {
    const step = this._workerHostStep;
    // A long main-Worker slice can be waiting on a real render Worker while
    // the page remains responsive. Its siblings still own normal slices.
    // This token is scoped to the awaited host rendezvous, not a clock lease.
    if (step) return !!step.backend && step.backend === this.workerBackend &&
      !step.backend._stopped && !step.backend._stopping && !!step.isLive();
    return now - (this._freeRunStepAt || 0) < FREE_RUN_STEP_STALE_MS;
  }

  _freeRunDispatch(handle, thread, sliceSize, sync) {
    const boundary = this._writerObservationBoundary;
    if (boundary) {
      if (!boundary.held.has(thread)) boundary.held.set(thread,
        { handle, thread, link: thread.link, sliceSize, sync });
      return;
    }
    // Set before the first await inside _runWorkerThread, so a step cannot hand
    // the same thread a second slice.
    thread.freeRunPending = true;
    this._runWorkerThread(handle, thread, sliceSize, sync, this._freeRunLocalSleep)
      .catch(err => this._log(`[ThreadManager] worker thread ${thread.tid} slice: ${err && err.message}`))
      .finally(() => this._freeRunSliceDone(handle, thread, sliceSize));
  }

  _freeRunSliceDone(handle, thread, sliceSize) {
    thread.freeRunPending = false;
    this._freeRunBlocks = (this._freeRunBlocks || 0) + (thread.lastRunBlocks || 0);
    const wake = this._sliceDoneWake;
    this._sliceDoneWake = null;
    if (wake) wake();
    // stop/releaseNow can retire the entire process in the task which rejects
    // its pending slice. Its promise finalizer runs later: no clock, native
    // wait polling or sibling admission belongs to this retired owner.
    if (this.workerBackend?._stopped || thread.link?._stopping || thread.link?._stopped) return;
    const now = this._waitNow();
    if (this.workerFreeRun && !this.serialSlices && this.threads.get(handle) === thread
        && this._freeRunHostStepLive(now)
        && !this._workerSkipReason(thread, now, true)) {
      this._freeRunDispatch(handle, thread, sliceSize, this.workerSyncState());
    }
    // This slice may have signalled what another thread is parked on
    // (SetEvent, ReleaseSemaphore, its own exit). Waiters are not re-sliced
    // to find out, so offer them their slice now rather than at the next
    // page step.
    this.offerSatisfiedWaiters(thread);
  }

  // Free-run: hand a slice to every thread parked on a wait that is now
  // satisfied. Called when any slice returns -- a sibling's here, the main
  // thread's from host.js -- since that slice may have signalled the wait.
  // Without the main-thread call, a thread the main thread just woke (Storm's
  // read thread, handed a job by SFileReadFile) sat parked until the next page
  // step scanned it, and the main thread waited that step out on every read.
  offerSatisfiedWaiters(except) {
    if (!this.workerFreeRun || this.serialSlices || !this._freeRunSliceSize) return 0;
    const now = this._waitNow();
    if (!this._freeRunHostStepLive(now)) return 0;
    let n = 0;
    for (const [h, t] of this.threads) {
      if (t !== except && (t.parkedWait || t.parkedCriticalSection)
          && !this._workerSkipReason(t, now, true)) {
        this._freeRunDispatch(h, t, this._freeRunSliceSize, this.workerSyncState());
        n++;
      }
    }
    return n;
  }

  // Free-run mode: resolve when any in-flight thread slice completes, or after
  // `ms`. The host parks on this when a step found nothing to run, rather than
  // spinning steps against threads that are all mid-slice.
  waitForWorkerSlice(ms) {
    let inflight = false;
    for (const [, thread] of this.threads) if (thread.freeRunPending) { inflight = true; break; }
    if (!(ms > 0)) return Promise.resolve(false);
    // A frame landing ends the wait too (netArrived). The timer alone is a
    // second, not `ms`, in a hidden tab, and nothing else would cut it short.
    return new Promise(resolve => {
      let settled = false;
      const timer = setTimeout(() => finish(false), ms);
      const finish = woke => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        this._idleWaitWakes.delete(onArrival);
        if (inflight && this._sliceDoneWake === done) this._sliceDoneWake = null;
        resolve(woke);
      };
      const onArrival = () => finish(true);
      this._idleWaitWakes.add(onArrival);
      if (!inflight) return;
      const prev = this._sliceDoneWake;
      const done = () => { if (prev) prev(); finish(true); };
      this._sliceDoneWake = done;
    });
  }

  // A virtual LAN frame reached this page's wire (WineAssembly.joinVlan's
  // arrival listener). Threads parked in a blocking socket call retry now,
  // and a step idling in waitForWorkerSlice stops waiting.
  netArrived() {
    this._netArrivals++;
    const parked = [];
    for (const [h, t] of this.threads) {
      if (t.netWaitUntil) parked.push([h, t]);
      t.netWaitUntil = 0;
    }
    for (const wake of [...this._idleWaitWakes]) wake();
    // Free-run: hand the parked callers their retry now, as offerSatisfiedWaiters
    // does for a signalled wait, rather than at the next page step.
    if (!parked.length || !this.workerFreeRun || this.serialSlices || !this._freeRunSliceSize) return;
    const now = this._waitNow();
    if (!this._freeRunHostStepLive(now)) return;
    for (const [h, t] of parked) {
      if (this.threads.get(h) === t && !this._workerSkipReason(t, now, true)) {
        this._freeRunDispatch(h, t, this._freeRunSliceSize, this.workerSyncState());
      }
    }
  }

  // Process-wide state that the WAT keeps in per-instance globals. The main
  // instance is the rendezvous point in both backends: everyone publishes their
  // high-water mark to it after a slice and reads it back before the next one.
  //
  // This is a slice-boundary rendezvous, not a lock, so two instances that both
  // allocate a thunk inside the SAME slice can still collide. The real fix is a
  // process cursor in shared memory, the way the heap got one — it needs the ~30
  // `global.set $num_thunks (+1)` sites reworked to reserve an index first, which
  // is a mechanical change worth doing on its own. Recorded in
  // docs/design-real-threads.md rather than left as a surprise.
  workerSyncState() {
    const main = this.mainInstance.exports;
    return {
      // Per-instance like everything else here, so a threshold set on main means
      // nothing to the threads that actually park unless it rides along.
      csStealAfter: this.csStealAfter || 0,
      dllCount: main.get_dll_count ? main.get_dll_count() | 0 : 0,
      thunkEnd: main.get_thunk_end ? main.get_thunk_end() >>> 0 : 0,
      numThunks: main.get_num_thunks ? main.get_num_thunks() >>> 0 : 0,
    };
  }

  // Fold a slice result's thunk high-water mark back into the main instance, so
  // the next slice hands it to everyone else.
  publishWorkerThunkState(r) {
    if (!r || !r.numThunks) return;
    const main = this.mainInstance.exports;
    if (!main.sync_thunk_state || !main.get_num_thunks) return;
    if ((r.numThunks >>> 0) > (main.get_num_thunks() >>> 0)) {
      main.sync_thunk_state(r.thunkEnd >>> 0, r.numThunks >>> 0);
    }
  }

  holdWriterObservationBoundary() {
    if (this._writerObservationBoundary) throw new Error('writer boundary already held');
    const boundary = { held: new Map() };
    this._writerObservationBoundary = boundary;
    let released = false;
    return () => {
      if (released) return;
      released = true;
      if (this._writerObservationBoundary !== boundary) return;
      this._writerObservationBoundary = null;
      // Keep the originally admitted arguments and insertion order. An exited
      // or replaced thread/link no longer owns this continuation.
      for (const next of boundary.held.values()) {
        if (this.threads.get(next.handle) === next.thread &&
            next.thread.link === next.link && next.thread.state === 'active')
          this._freeRunDispatch(next.handle, next.thread, next.sliceSize, next.sync);
      }
      boundary.held.clear();
    };
  }

  setWriterObservation(observation) {
    // Installing in the middle of an execution cannot retroactively witness
    // its first write. Refuse the observer operation, without stopping work.
    if ([...this.threads.values()].some(t => t.inFlight || t.freeRunPending || t.importRetryPreparing))
      throw new Error('writer observation requires an idle thread-manager boundary');
    if (observation && !this.workerBackend && [...this.threads.values()].some(t =>
      t.state !== 'exited' && !t.instance?.nativeInstance))
      throw new Error('uncovered cooperative instance cannot arm writer observation');
    if (observation && (observation.kind !== 'd3dim-writer-epoch-v1' ||
        typeof observation.begin !== 'function' || typeof observation.end !== 'function'))
      throw new TypeError('writer epoch required');
    if (this.writerObservation && this.writerObservation !== observation) this.writerObservation.invalidate();
    this.writerObservation = observation;
  }

  async _runWorkerThread(handle, thread, sliceSize, sync, localSleepArg) {
    // A nested send pump can enter directly while another scheduler invocation
    // is awaiting a slice or its wait-completion acknowledgement. Own the whole
    // operation: two replies for one parked frame would otherwise each pop its
    // stdcall arguments, and the second completion can resume through NULL.
    if (thread.inFlight) return;
    const link = thread.link;
    const retiring = () => link._stopping || link._stopped;
    if (retiring()) return;
    thread.inFlight = true;
    const writerObservation = this.writerObservation;
    let writerTicket;
    try {
    writerTicket = writerObservation?.begin();
    thread.lastRunBlocks = 0;
    if (thread.link.processSendPending) return;
    if (thread.link.threadSendDepth > 0) return;
    if (thread.link._waveOffer) return;
    if (thread.importRetryPreparing) return;
    if (thread.userApcAlertPending) {
      // Consume only this record's notification. A notification arriving while
      // the owner answers remains pending for the next boundary. Never resume
      // a non-alertable sleep just because an APC was queued to the thread.
      thread.userApcAlertPending = false;
      if (thread.parkedWait && !thread.parkedWaitDone) {
        // The native instance owns the alertable mark and saved stdcall frame.
        // Ask it before polling the object: an interrupted wait must neither
        // consume an object signal nor complete the old frame a second time.
        const interrupted = await link.callExport('apc_wake_wait');
        if (retiring() || thread.link !== link || this.threads.get(handle) !== thread || thread.state !== 'active') return;
        if (interrupted) {
          thread.parkedWait = null;
          thread.waitPolls = 0;
          thread.waitStartedAt = 0;
        }
      }
      if (thread.sleepUntil || thread.localSleepUntil) {
        const alertable = await link.callExport('apc_alertable_sleeping');
        if (retiring() || thread.link !== link || this.threads.get(handle) !== thread || thread.state !== 'active') return;
        if (alertable) {
          thread.sleepUntil = 0;
          thread.localSleepUntil = 0;
          thread.sleepCount = 0;
        } else if (Math.max(thread.sleepUntil || 0, thread.localSleepUntil || 0) > this._waitNow()) return;
      }
    }
    // A blocking socket call parked (yield 8): retry when a frame lands
    // (netArrived) or the retry interval is up, not on every step.
    if (thread.netWaitUntil && this._now() < thread.netWaitUntil) return;
    thread.netWaitUntil = 0;
    let retryYield9 = false;
    if (thread.importRetryAt || thread.parkedCriticalSection) {
      // Nested send pumps also enter here without the normal skip filter.
      if (thread.importRetryAt && this._now() < thread.importRetryAt) return;
      if (this._criticalSectionBlocked(thread)) return;
      // Clear this exact retry yield inside the next admitted Worker slice.
      // Keep the parking record until its reply: an incoming send may cause
      // the Worker to skip the slice without touching the parked frame.
      retryYield9 = true;
    }
    if (thread.parkedWait) {
      // Reached without the skip filter (a nested cross-thread send pumps
      // workers directly), so poll here too; unsatisfied means no slice.
      if (!this._pollParkedWait(thread)) return;
      const r = thread.parkedWait, done = thread.parkedWaitDone;
      thread.parkedWait = thread.parkedWaitDone = null;
      await this._completeWorkerWait(thread, r, done);
    }
    // Same event the cooperative backend emits, for the same reason: it is what
    // proves a CREATE_SUSPENDED thread did not execute before its ResumeThread.
    // Emitting it in only one backend would mean the test that checks that can
    // only be run against one of them.
    if (!thread._firstRunEmitted) {
      thread._firstRunEmitted = true;
      this._emitThreadEvent('first_run', {
        handle: handle >>> 0,
        tid: thread.tid | 0,
        startAddr: thread.startAddr >>> 0,
        creationFlags: (thread.creationFlags || 0) >>> 0,
        suspendCount: (thread.suspendCount || 0) >>> 0,
        eip: (thread.lastEip !== undefined ? thread.lastEip : (thread.link.startEip || 0)) >>> 0,
      });
    }
    thread.importRetryPreparing = retryYield9;
    const arrivalsAtSlice = this._netArrivals;
    let r = null;
    try {
      let localSleep = localSleepArg === undefined ? this.workerLocalSleep : localSleepArg;
      if (localSleep && thread.localSleepUntil) {
        localSleep = Object.assign({}, localSleep,
          { preWaitMs: Math.max(0, thread.localSleepUntil - this._waitNow()) });
      }
      thread.localSleepUntil = 0;
      thread.slicePromise = thread.link.slice(sliceSize, sync || this.workerSyncState(), localSleep, retryYield9);
      r = await thread.slicePromise;
    } catch (err) {
      if (link.isRetirementCancellation?.(err)) return;
      this._log(`[ThreadManager] worker thread ${thread.tid} slice failed: ${err.message}`);
      // A real fault remains visible when Stop won the continuation race,
      // but retirement already owns cleanup. Do not enter native exit code
      // through an instance whose host memory may have been released.
      if (this.workerBackend?._stopped) return;
      this._markThreadExited(handle, thread, 1, 'worker-error');
      this.workerBackend.dropThread(thread.link);
      return;
    } finally {
      thread.importRetryPreparing = false;
      thread.slicePromise = null;
    }
    // A reply may resolve immediately before Stop, with this continuation
    // still queued. Never interpret a normal yield on the retired owner.
    // Keep a trap visible without walking its native stack after retirement.
    if (retiring()) {
      if (r?.trapped) this._log(`[ThreadManager] worker thread ${thread.tid} trapped at EIP=0x${(r.eip >>> 0).toString(16)}: ${r.trapped} (owner retired before native diagnostics)`);
      return;
    }
    // Worker-side guard covers a send admitted after this slice was selected.
    // This is a skipped turn, not a guest yield or thread exit.
    if (r && r.threadSendPending) return;
    if (retryYield9) {
      thread.importRetryAt = 0;
      thread.parkedCriticalSection = null;
    }
    if (r && [7, 15, 17].includes(r.yield)) {
      this.workerBackend.notifyProcessSendReady?.(thread.link);
      if (this.workerBackend.hasIncomingProcessSends?.(thread.link)) return;
    }
    // Where this thread got to, kept on the record so --trace-sched can describe
    // a worker-backed thread without a round trip into another OS thread. Without
    // it the scheduler trace shows only the main thread, which on a hang report is
    // worse than showing nothing — it reads as "no threads are running".
    if (r) {
      thread.lastRunBlocks = !r.trapped && Number.isFinite(r.blocks) ? Math.max(0, r.blocks) : 0;
      thread.lastEip = r.eip >>> 0;
      thread.lastYield = r.yield | 0;
      if (this._strictServiceTime && r.yield === 7) thread.serviceMessageDeadline =
        (Number.isFinite(r.serviceReplyMs) ? r.serviceReplyMs : this._waitNow()) + (r.timerDue >= 0 ? r.timerDue : 1);
      // Sleeps the Worker waited out inside its slice (host arm w), cumulative.
      thread.localSleeps = r.localSleeps | 0;
      thread.workerSlices = (thread.workerSlices | 0) + 1;
      thread.workerSliceMs = (thread.workerSliceMs || 0) + (Number(r.ms) || 0);
      thread.csWaits = r.csWaits | 0;
      thread.csSteals = r.csSteals | 0;
      thread.csWaitAddr = r.csWaitAddr | 0;
      thread.csWaitOwner = r.csWaitOwner | 0;
      thread.csBadLeaves = r.csBadLeaves | 0;
      thread.csBarges = r.csBarges | 0;
      if (r.uop) thread.uop = r.uop;
      // --esp-audit: a handler that left ESP somewhere other than 4*(nargs+1)
      // above where it found it. Reported the first time each API offends,
      // because one bad handler is called thousands of times and the name is
      // the whole finding.
      if (r.espAudit) thread.espAudit = r.espAudit;
      if (r.espAudit && r.espAudit.bad && r.espAudit.bad.length) {
        for (const b of r.espAudit.bad) {
          const key = `${thread.tid}:${b.name}`;
          if (!this._espAuditSeen) this._espAuditSeen = new Set();
          if (this._espAuditSeen.has(key)) continue;
          this._espAuditSeen.add(key);
          this._log(`[esp-audit] T${thread.tid} ${b.name} moved ESP by ${b.delta}, `
            + `expected ${b.expected} (esp=0x${(b.esp >>> 0).toString(16)} `
            + `eip=0x${(b.eip >>> 0).toString(16)})`);
        }
      }
      thread.csBadLeaveAddr = r.csBadLeaveAddr | 0;
      thread.csBadLeaveOwner = r.csBadLeaveOwner | 0;
    }

    if (!r || thread.state !== 'active') {  // exited under us (ExitThread)
      // ExitThread marks the record during the slice, so the exit branches
      // below never see it: retire its Worker here. Left in threadLinks, the
      // dead worker kept its stack range registered, and the next thread given
      // the same tid and freed stack logged "STACK OVERLAP" against it.
      if (thread.state === 'exited' && thread.link) this.workerBackend.dropThread(thread.link);
      return;
    }

    if (r.trapped) {
      // The slice reply already carries the registers on a trap; printing only
      // EIP throws away the one thing that matters when EIP is the symptom.
      // Where it jumped FROM is prev_eip, and the section counters say whether
      // the thread had been fighting for a lock on its way here.
      const g = r.regs || {};
      const h = v => `0x${(v >>> 0).toString(16)}`;
      this._log(`[ThreadManager] worker thread ${thread.tid} trapped at EIP=${this._describeAddr(r.eip)}: ${r.trapped}`
        + (r.regs ? `\n  prev_eip=${this._describeAddr(g.prevEip)} prev2_eip=${this._describeAddr(g.prev2Eip)} esp=${h(g.esp)} ebp=${h(g.ebp)} eax=${h(g.eax)} `
          + `ebx=${h(g.ebx)} ecx=${h(g.ecx)} edx=${h(g.edx)} esi=${h(g.esi)} edi=${h(g.edi)}` : '')
        + `\n  csPark=${r.csWaits | 0} csSteal=${r.csSteals | 0}`
        // Where the thread was born. A thread executing blank memory either
        // started at a bad address or called through a bad pointer, and this is
        // the one line that tells the two apart.
        + `\n  startEip=${this._describeAddr(thread.link.startEip || 0)}`
        // Where ESP sits relative to the stack this thread was given. Below it
        // is an overflow: the thread has been writing over whatever is under its
        // stack, and its own return addresses are the first casualties. That
        // reads as a corrupted return with no bad pointer anywhere near the
        // crash, so it is worth one comparison here.
        + (thread.link.stackBase
          ? `\n  stack=0x${(thread.link.stackBase >>> 0).toString(16)}-`
            + `0x${(thread.link.stackTop >>> 0).toString(16)} `
            + `esp is ${(g.esp >>> 0) < (thread.link.stackBase >>> 0) ? 'BELOW IT (overflow)'
              : (g.esp >>> 0) > (thread.link.stackTop >>> 0) ? 'above it'
              : `inside, ${((g.esp >>> 0) - (thread.link.stackBase >>> 0))} bytes of headroom left`}`
          : '')
        + this._trapFrameWalk(thread, g));
      this._markThreadExited(handle, thread, 1, 'trap');
      this.workerBackend.dropThread(thread.link);
      return;
    }

    // A thread that allocated thunks moved the end of a zone every instance
    // shares. Publish it so the next slice hands the new mark to everyone.
    this.publishWorkerThunkState(r);

    if (r.yield === 2 || !r.eip) {
      if (r.terminalTransfer) thread.terminalTransfer = {...r.terminalTransfer};
      const returned = r.yield !== 2 && r.threadReturned === true;
      const reason = r.yield === 2 ? 'yield=2' : returned ? 'ThreadProc return' : 'unexpected-eip=0';
      this._markThreadExited(handle, thread,
        r.yield === 2 ? thread.exitCode : returned ? r.returnedDWORD : 1, reason);
      this._log(`[ThreadManager] worker thread ${thread.tid} exited (${reason})`
        + (returned ? ` DWORD=0x${(r.returnedDWORD >>> 0).toString(16)} (host return sentinel)` : ''));
      // EIP 0 without ExitThread is a return into the thread's zero return
      // address or a call through NULL; say where from, as the cooperative
      // backend does (Thread N EIP=0 ... prev_eip=).
      const g = r.regs;
      if (r.yield !== 2 && !returned && g) {
        const h = v => '0x' + ((v >>> 0).toString(16));
        this._log(`[ThreadManager]   EIP=0 prev_eip=${this._describeAddr ? this._describeAddr(g.prevEip) : h(g.prevEip)} `
          + `prev2_eip=${h(g.prev2Eip)} esp=${h(g.esp)} eax=${h(g.eax)} ebx=${h(g.ebx)} ecx=${h(g.ecx)} `
          + `edx=${h(g.edx)} esi=${h(g.esi)} edi=${h(g.edi)} ebp=${h(g.ebp)}`);
      }
      this.workerBackend.dropThread(thread.link);
      return;
    }

    if(thread.waveWaitSaved && !r.waveCallbackActive) {
      Object.assign(thread,thread.waveWaitSaved);thread.waveWaitSaved=null;
    }
    if (r.yield === 1) {
      const done = this.resolveWait(r, thread, { threadId: ((thread.tid || 0) | 0) + 1 });
      if (done) await this._completeWorkerWait(thread, r, done);
      else thread.parkedWait = r;  // polled on the page; see _pollParkedWait
      return;
    }
    if (r.yield === 7) {
      // Keep the live WaitMessage/GetMessage frame parked. At the top of the
      // next Worker slice resumeMessageWait checks both the instance's USER
      // queue and the process-shared browser-input marker, and completes the
      // frame only when one is ready. Clearing here used to re-enter the API on
      // every scheduler turn, turning an idle Win32 message wait into a poll.
      return;
    }
    if (r.yield === 9) {
      // Leave the import frame parked while its owner is unchanged. Clearing
      // and immediately free-running used to send two RPCs per lock retry,
      // even when the holder could not make progress yet.
      // Console/IOCP waits also use yield 9. CS diagnostics can outlive an
      // abandoned frame, so only park the exact CS import recorded by WAT.
      if (r.csParkEip && (r.eip >>> 0) === (r.csParkEip >>> 0)) {
        thread.parkedCriticalSection = { addr: r.csWaitAddr >>> 0, owner: r.csWaitOwner >>> 0 };
      } else {
        // Yield 9 means retry on a later scheduler turn, not an immediate
        // free-run message chain. IOCP/console waits have no CS owner to poll;
        // bound the retry delay while leaving their timeout/signal checks in
        // the guest handler. The retry clear travels on its next slice.
        thread.importRetryAt = this._now() + 1;
      }
      return;
    }
    if (r.yield === 8) {
      // net_wait: EIP is still on the thunk, so clearing the yield re-enters the
      // same call once the wire has moved. Frames arrive on the host event loop,
      // so the caller has to give it a turn — that is what netWaitPending says.
      await thread.link.callExport('clear_yield');
      try { await thread.link.callExport('vlan_pump'); } catch (_) {}
      this.netWaitPending = true;
      // A frame that landed during the slice or these calls already answered.
      if (arrivalsAtSlice !== this._netArrivals) return;
      // Re-entering the call before anything could have changed is a spin:
      // every retry is a slice round trip to the Worker, and the step chain
      // that drives it never parks while a thread is runnable. What the call
      // waits for is a frame (netArrived ends this early), its own timeout on
      // the guest clock, or a pipe/menu/DDE peer; the interval bounds those.
      thread.netWaitUntil = this._now() + ThreadManager.NET_WAIT_RETRY_MS;
      return;
    }
    if (r.yield === 10) {
      const toMain = (r.sendTargetTid | 0) === 1 && this.workerBackend.mainAtMessagePoint;
      // A send to the main thread waits until main is inside a message call
      // (guest-thread-host mainAtMessagePoint). Leave this thread parked and
      // ask main's next message call to stop; a later round delivers it. Never
      // wait here: this round is what keeps main from running.
      if (toMain && !(await this.workerBackend.mainAtMessagePoint())) {
        thread.mainSendDeferred = true;
        await this.workerBackend.armMainIncomingSend();
        return;
      }
      thread.mainSendDeferred = false;
      // Plain data for a save point inside this send (see _resumeSendRoot).
      const root = thread.sendRoot = { request: {
        targetTid: r.sendTargetTid | 0,
        hwnd: r.sendHwnd | 0, msg: r.sendMsg | 0,
        wparam: r.sendWparam | 0, lparam: r.sendLparam | 0,
        postKind: r.sendPostKind | 0,
        win16Identity: r.sendWin16Identity ? r.sendWin16Identity.slice() : null,
      }, toMain: !!toMain, sliceSize, child: null };
      (this._liveSendRoots || (this._liveSendRoots = new WeakSet())).add(thread);
      try {
        await this.workerBackend.resolveThreadSend(thread.link, root.request, root);
      } finally {
        thread.sendRoot = null;
        this._liveSendRoots.delete(thread);
      }
      if (toMain && !this.hasDeferredMainSends()) await this.workerBackend.releaseMainMessagePoint();
      return;
    }
    if (r.yield === 11) {
      // See the cooperative branch: once another thread has resumed this
      // worker, clear the private self-suspend yield before its next slice.
      await thread.link.callExport('clear_yield');
      return;
    }
    if ((r.yield === 3 || r.yield === 5) && this._resolveThreadSendExternalYield) {
      // A normal worker slice can request the same asynchronous COM/LoadLibrary
      // host work as a nested cross-thread SendMessage frame. The nested path
      // already used this callback; omitting it here left installer extraction
      // workers permanently parked at the first plug-in DLL they loaded.
      await this._resolveThreadSendExternalYield(thread.link, r);
      await this._publishLinkLoaderState(thread.link);
      return;
    }
    if (r.yield === 12) {
      // io_wait: this thread's brokered ReadFile hit a provider-backed chunk
      // that is not resident (a mounted ISO read through the async File API).
      // Select only this guest thread's request, never a peer's last import.
      const vfs = this._getVfs();
      const pending = vfs && vfs.getPendingRead((thread.tid | 0) + 1);
      if (pending) {
        try { await this._fillIoRead(vfs, pending); }
        catch (e) { this._log(`[io] T${thread.tid} ${pending.path}: ${e && e.message}`); }
      }
      await thread.link.callExport('clear_yield');
      return;
    }
    if (r.yield === 13) {
      if (this._strictServiceTime) thread.sleepUntil = (r.vblankDeadline >>> 0) + 1;
      // Otherwise sleep it to the boundary the park named, as a clock park
      // does: re-slicing at once only re-tests a vblank that cannot have
      // arrived, and a vsync'd Flip loop on a loader thread (Re-Volt) turned
      // that into a hot slice round trip. Bounded like a clock park.
      else if (r.vblankOwedMs !== undefined) {
        thread.sleepUntil = this._waitNow() + Math.max(1, Math.min(CLOCK_PARK_MAX_MS, r.vblankOwedMs | 0));
      }
      // vblank_wait: this thread called IDirectDraw::WaitForVerticalBlank.
      // EIP is on the thunk, so clearing re-enters the same call, which
      // re-tests the model and completes once the display has moved on. The
      // main instance is the one the host arms a requestAnimationFrame for
      // (host.js _awaitVblank); a worker just retries against the same clock,
      // which is what keeps it from falling through to a thread abort.
      await thread.link.callExport('clear_yield');
      return;
    }
    if (r.yield === 17) {
      if (this.workerBackend.hasIncomingProcessSends?.(thread.link)) return;
      await thread.link.callExport('set_incoming_send_pending',0);
      // A foreign send parks a Worker at a message point. Once its broker
      // has no pending requests, clear the flag and let the call run again.
      await thread.link.callExport('clear_yield');
      return;
    }
    if (r.yield === 14 || r.yield === 15) {
      if (this._strictServiceTime) thread.sleepUntil = r.yield === 14
        ? (r.spinDeadline >>> 0) + 1
        : (Number.isFinite(r.serviceRunEndMs) ? r.serviceRunEndMs : this._waitNow()) + 1;
      // A spin park (clock / empty message queue) on a guest thread. The
      // detector state lives in that thread's own instance globals, so this is
      // its own spin and not the main thread's. Clearing re-enters the same
      // call, which re-reads the clock or the queue on the next slice — the
      // slice boundary is this thread's sleep. Falling through to 'abort'
      // would throw a worker away over a busy-wait.
      await thread.link.callExport('clear_yield');
      return;
    }
    // Every known code that needs a host sequence returned above; one the
    // WAT does not define (lib/guest-rpc.js YIELD_REASONS) would otherwise be
    // re-sliced forever with nothing to clear it.
    if (r.yield && !_threadGuestRpc().yieldReasonName(r.yield))
      throw _threadGuestRpc().yieldReasonError(r.yield, `guest thread ${handle >>> 0}'s scheduler`);
    if (r.sleepLeftMs > 0) {
      // Still inside a Sleep the Worker was waiting out when the step ended.
      thread.localSleepUntil = this._waitNow() + r.sleepLeftMs;
      thread.sleepUntil = 0;
      thread.sleepCount++;
    } else if (r.sleepYielded) {
      thread.sleepUntil = r.sleepMs ? (this._strictServiceTime && Number.isFinite(r.serviceRunEndMs)
        ? r.serviceRunEndMs : this._waitNow()) + r.sleepMs : 0;
      thread.sleepCount++;
    } else {
      thread.sleepUntil = 0;
      thread.sleepCount = 0;
    }
    } catch (error) {
      // Includes an admitted post-slice callExport (for example clear_yield)
      // that was still pending when this exact WorkerLink was cancelled.
      if (!link.isRetirementCancellation?.(error)) throw error;
    } finally {
      thread.inFlight = false;
      // Includes preparatory callExport, nested send/import continuations,
      // errors and every early return. Free-run may outlive the host step.
      writerObservation?.end(writerTicket);
    }
  }

  // A restored thread still inside its SendMessage (sendRoot saved while the
  // receiver's frames were parked) has no JS awaiting it in this process.
  // Re-enter its frames and finish it as the yield-10 branch of
  // _runWorkerThread, and the free-run dispatch around it, would have.
  _resumeRestoredSendRoots() {
    for (const [handle, thread] of this.threads) {
      if (!thread || !thread.sendRoot || !thread.link) continue;
      if (this._liveSendRoots && this._liveSendRoots.has(thread)) continue;
      this._resumeSendRoot(handle, thread);
    }
  }

  async _resumeSendRoot(handle, thread) {
    const live = this._liveSendRoots || (this._liveSendRoots = new WeakSet());
    live.add(thread);
    const root = thread.sendRoot;
    try {
      await this.workerBackend.resumeThreadSend(thread.link, root);
      if (root.toMain && !this.hasDeferredMainSends()) await this.workerBackend.releaseMainMessagePoint();
    } catch (err) {
      this._log(`[ThreadManager] worker thread ${thread.tid} restored send: ${err && err.message}`);
    } finally {
      thread.sendRoot = null;
      live.delete(thread);
      thread.inFlight = false;
      if (thread.freeRunPending) this._freeRunSliceDone(handle, thread, root.sliceSize);
    }
  }

  // Resolve a wait a worker parked on, from the wait parameters its slice result
  // carried. Runs here, on the main thread, because the sync table bookkeeping
  // (auto-reset events, semaphore counts, thread-exit handles) is shared and
  // single-owner. Returns null while the wait is unsatisfied.
  //
  // NOT COMPLETING A PARKED WAIT IS NOT A NO-OP, which is the trap this exists to
  // avoid. $run pops the saved return address whenever a handler leaves EIP
  // alone, so by the time the yield is visible the guest's EIP is already past
  // the call — with the stdcall arguments still on the stack. Completing the wait
  // is what drops them. "Just clear the yield and let it re-poll" leaks 12 bytes
  // of guest stack per wait, and the app dies later, somewhere else, at
  // EIP=0xffffffff.
  resolveWait(r, state, opts) {
    opts = opts || {};
    const threadId = (opts.threadId | 0) || 1;
    const waitStackBytes = r.waitStackBytes || (r.waitHandlesPtr ? 20 : 12);
    if (!r.waitHandlesPtr && waitStackBytes === 12 &&
        this._issuedAuthorityEvents.has(r.waitHandle >>> 0)) {
      if (opts.wallClock) return { result: 0xFFFFFFFF, waitStackBytes }; // recursive callback path
      const result = this._resolveAuthorityWait(r.waitHandle, r.waitTimeout, threadId, r);
      return result === null ? null : { result, waitStackBytes };
    }
    const hasMessage = () => (this._hasMessage ? !!this._hasMessage() : false);
    const msgWait = !!((r.waitMsgMask >>> 0) & 0x80000000);
    let result;
    if (msgWait) {
      // No instance on this side: host-level input is the message half.
      result = this._pollMsgWait(null, r.waitHandle, r.waitHandlesPtr, !!r.waitAll,
        r.waitMsgMask >>> 0, threadId, true);
    } else if (waitStackBytes === 24 && !r.waitHandlesPtr) {
      // MsgWaitForMultipleObjects: input satisfies it as well as the object does.
      result = hasMessage() ? r.waitHandle : 0xFFFF;
    } else if (r.waitHandlesPtr) {
      // An ordinary WaitForMultipleObjects is never message-aware. Treating a
      // queued paint/input message as WAIT_OBJECT_0+nCount wakes the caller
      // while every requested object may still be unsignaled.
      result = this.waitMultiple(r.waitHandle, r.waitHandlesPtr, !!r.waitAll, 0, threadId);
    } else {
      result = this.waitSingle(r.waitHandle, 0, threadId);
    }
    if (result === 0xFFFF || result === 0x102) {
      const timeout = r.waitTimeout >>> 0;
      const syncIdx = r.waitHandlesPtr ? -1 : this._getSyncIdx(r.waitHandle);
      if (opts.main && !this.hasActiveThreads() && timeout === 0xFFFFFFFF
          && syncIdx >= 0 && this.syncView[syncIdx * 4 + 1] === 1) {
        // Nobody is left who could signal this event, so waiting forever is a
        // hang rather than a wait. Same escape the cooperative main path takes.
        result = 0;
      } else if (timeout !== 0 && timeout !== 0xFFFFFFFF) {
        const nativeProcess = this._nativeProcessWait(r.waitHandle, r.waitHandlesPtr, waitStackBytes);
        const now = nativeProcess ? this._nativeProcessNow() : opts.wallClock ? Date.now() : this._waitNow();
        if (!state.waitStartedAt) state.waitStartedAt = !nativeProcess && this._strictServiceTime ? Math.max(Number.MIN_VALUE, Number.isFinite(r.serviceRunEndMs) ? r.serviceRunEndMs : now) : now;
        // Keep the isolated-Worker path consistent with checkMainYield's
        // cooperative bounded-wait rule. The guest clock can advance by more
        // than a short timeout in one host round, even though a decompressor
        // Worker received only one slice. Storm waits 255ms for MPQ jobs and
        // treats WAIT_TIMEOUT as a usable short read; completing that timeout
        // after one or two slices feeds partial data to D2CMP. While the main
        // guest has runnable workers, require a bounded number of scheduler
        // polls as well as elapsed guest time. A signal still wins immediately.
        const minPolls = !msgWait && !nativeProcess && !this._strictServiceTime && opts.main && this.hasActiveThreads()
          ? Math.min(1024, Math.max(4, timeout))
          : 0;
        if ((now - state.waitStartedAt) < timeout || (state.waitPolls || 0) < minPolls) {
          state.waitPolls = (state.waitPolls || 0) + (opts.pollWeight || 1);
          return null;
        }
        result = 0x102;                            // WAIT_TIMEOUT
      } else {
        state.waitPolls++;
        return null;                               // still waiting; re-poll next slice
      }
    }
    state.waitPolls = 0;
    state.waitStartedAt = 0;
    return { result, waitStackBytes };
  }

  // The guest MAIN thread's wait, in worker mode. host.js drives slot 0, so it
  // asks for the decision and applies it to that worker.
  //
  // `parked`: host.js is polling a wait it holds on the page (arm m) instead of
  // re-slicing the Worker. The poll floor above assumed ~1 poll per ms, which
  // held while an unsatisfied wait cost a Worker round trip each time; polled
  // from a parked step it comes far less often, and StarCraft's 50ms
  // WaitForMultipleObjects took ~110ms to time out. Weight each parked poll by
  // the wall time since the previous one, so the floor still means "this much
  // real time with the siblings running beside it" and a guest-clock jump
  // still cannot expire the wait early.
  resolveMainWorkerWait(r, opts) {
    if (!this._mainWaitState) this._mainWaitState = { waitPolls: 0, waitStartedAt: 0 };
    const state = this._mainWaitState;
    const wall = typeof performance !== 'undefined' ? performance.now() : Date.now();
    const pollWeight = opts && opts.parked && state.lastPollAt
      ? Math.max(1, Math.floor(wall - state.lastPollAt)) : 1;
    const done = this.resolveWait(r, state, { main: true, threadId: 1, pollWeight });
    state.lastPollAt = done ? 0 : wall;
    return done;
  }

  async _completeWorkerWait(thread, r, done) {
    const { result, waitStackBytes } = done;
    const woke = await thread.link.completeWait(result, waitStackBytes, undefined, r.namedWaitSequence);
    if (woke?.ownershipMismatch) throw new Error('Named wait continuation ownership mismatch');
    if (woke && woke.rewrote) {
      // See the note in guest-worker.js: the stack's return address was
      // rejected and guessed at. Rare and load-bearing, so it is never silent.
      this._log(`[wait-resume] T${thread.tid} return address rewritten `
        + `${this._describeAddr(woke.rewrote.from)} -> ${this._describeAddr(woke.rewrote.to)}`);
    }
    if (this._traceThread) {
      this._log(`[ThreadManager] worker thread ${thread.tid} resumed from wait, `
        + `handle=0x${(r.waitHandle >>> 0).toString(16)} result=0x${(result >>> 0).toString(16)}`);
    }
  }

  async _pumpWorkersForThreadSend(activeLinks, keepPumping = () => true) {
    if (!this.workerBackend) return 0;
    const work = [];
    let count = 0;
    const sync = this.workerSyncState();
    for (const [handle, thread] of this.threads) {
      if (!keepPumping()) break;
      if (thread.state !== 'active' || thread.suspendCount > 0 || thread.inFlight ||
          thread.freeRunPending || thread.link.processSendPending) continue;
      if (activeLinks && activeLinks.has(thread.link)) continue;
      count++;
      if (this.serialSlices) await this._runWorkerThread(handle, thread, 20000, sync);
      else work.push(this._runWorkerThread(handle, thread, 20000, sync));
    }
    if (work.length) await Promise.all(work);
    return count;
  }

  // A WndProc entered for cross-thread SendMessage can block just like ordinary
  // guest code. Resolve the same yield protocol without abandoning the nested
  // interpreter frame; while an object/message wait is unsatisfied, give every
  // unrelated Worker a slice so a third thread can signal it.
  async _resolveScopedThreadSendYield(link, r, state, activeLinks) {
    const isMain = !!(this.workerBackend
      && (link === this.workerBackend.link || link === this.workerBackend._localLink));
    const owner = isMain ? null : [...this.threads.values()].find(thread => thread.link === link);
    const live = () => !link._stopped && !link._stopping && !this.workerBackend?._stopped
      && (isMain || (owner && owner.state === 'active' && owner.link === link
        && [...this.threads.values()].includes(owner)));
    if (!live()) throw new Error('Callback yield target is not a live registered thread');
    const token = { frameToken: r.frameToken, waitEpoch: r.waitEpoch };
    const loading = r.yield === 3 || r.yield === 5;
    const checked = loading ? await link.scopedThreadSendLoader(token) : await link.scopedThreadSendYield(token);
    if (checked.ownershipMismatch) throw new Error('Callback yield ownership mismatch');
    if (!checked.ready) return 'pending';
    if (!live()) throw new Error('Callback yield owner retired');
    if (loading && checked.publication) {
      const loadKey = checked.loadToken.frameToken + ':' + checked.loadToken.waitEpoch;
      const load = state.callbackLoaders?.get(loadKey);
      if (!load) throw new Error('Callback loader publication lost its prepared transaction');
      if (!load.publication) load.publication = (async () => {
        await this._publishLinkLoaderState(link, checked.loaderState);
        await load.prepared.publish?.(checked);
      })();
      await load.publication;
      if (!live()) throw new Error('Callback loader owner retired during publication');
      let result;
      try { result = await link.scopedThreadSendLoader(token, { publish: true }); }
      catch (error) { if (!live()) throw error; return 'pending'; }
      if (result.ownershipMismatch) throw new Error('Callback loader publication ownership mismatch');
      if (result.completed) {
        load.finished = true;
        load.prepared = null; load.work = null; // retain only the publication receipt
      }
      return result.completed ? 'resume' : 'pending';
    }
    if (checked.completed && !loading) return 'resume';
    if (r.yield === 13 && this.workerBackend.awaitThreadSendDisplay) {
      let display = state.callbackDisplay;
      if (!display || display.frameToken !== token.frameToken || display.waitEpoch !== token.waitEpoch)
        state.callbackDisplay = display = { ...token, phase: 'parked' };
      if (display.phase === 'parked') return 'display';
      if (display.phase !== 'ready') throw new Error('Callback display wait retired');
      // Revalidate at the endpoint after the real beat. No guest yield is
      // cleared by the host wake, and a newer frame/epoch cannot consume it.
      const completed = await link.scopedThreadSendYield({ ...token, displayBeat: true }, true);
      if (completed.ownershipMismatch) throw new Error('Callback display ownership mismatch');
      if (!completed.completed) return 'pending';
      state.callbackDisplay = null;
      return 'resume';
    }
    const key = token.frameToken + ':' + token.waitEpoch;
    let record = state.callbackYield;
    if (!record || record.key !== key) state.callbackYield = record = { key };
    if (loading) {
      if (!state.callbackLoaders) state.callbackLoaders = new Map();
      for (const [priorKey, prior] of state.callbackLoaders) {
        if (prior.finished && priorKey !== key && priorKey.startsWith(token.frameToken + ':'))
          state.callbackLoaders.delete(priorKey);
      }
      record = state.callbackLoaders.get(key) || record;
      state.callbackLoaders.set(key, record);
    }
    // Retain asynchronous work across polls/nesting. The endpoint alone may
    // clear the yield, and rechecks the exact frame+epoch after that work.
    if (!record.work) record.work = (async () => {
      if (loading) {
        if (!this._resolveThreadSendExternalYield) throw new Error('No callback DLL resolver');
        const inspectNames = async names => {
          for (;;) {
            if (!live()) throw new Error('Callback loader owner retired during dependency inspection');
            const result = await link.scopedThreadSendLoader(token, { inspectNames: names });
            if (result.ownershipMismatch) throw new Error('Callback loader ownership mismatch');
            if (result.ready) return result.known;
            await this._pumpWorkersForThreadSend(activeLinks);
            await new Promise(resolve => setTimeout(resolve, 0));
          }
        };
        record.prepared = await this._resolveThreadSendExternalYield(link, r, checked, inspectNames);
        if (!record.prepared || !('bytes' in record.prepared)) throw new Error('Callback DLL resolver must return prepared bytes');
      } else if (r.yield === 12) {
        const vfs = this._getVfs();
        const pending = vfs && vfs.getPendingRead(isMain ? 1 : (owner.tid | 0) + 1);
        if (pending) await this._fillIoRead(vfs, pending);
      } else if (r.yield === 8 || r.yield === 9) {
        if (r.yield === 8) this.netWaitPending = true;
        await this._pumpWorkersForThreadSend(activeLinks);
      }
    })().then(() => { record.done = true; }, error => { record.error = error; record.done = true; });
    await record.work;
    if (record.error) throw record.error;
    if (!live()) throw new Error('Callback yield owner retired during resolution');
    let result;
    try {
      result = checked.completed ? checked : loading
        ? await link.scopedThreadSendLoader(token, {
          bytes: record.prepared.bytes, deps: record.prepared.deps, exeBytes: record.prepared.exeBytes,
        }) : await link.scopedThreadSendYield(token, true);
    } catch (error) {
      if (!loading || !live()) throw error;
      // A reply can be lost after mapping. The retained endpoint result (or
      // retained fault) is authoritative on the next poll; never remap here.
      record.deliveryError = error;
      return 'pending';
    }
    if (result.ownershipMismatch) throw new Error('Callback yield ownership mismatch');
    return result.completed ? 'resume' : 'pending';
  }

  async resolveThreadSendYield(link, r, state, activeLinks) {
    const isMain = !!(this.workerBackend
      && (link === this.workerBackend.link || link === this.workerBackend._localLink));
    if ([3, 5, 8, 9, 12, 13, 14, 15, 16, 17].includes(r.yield)) {
      return this._resolveScopedThreadSendYield(link, r, state, activeLinks);
    }
    if (r.yield === 1) {
      // A callback's polling state belongs to a frame, not a thread. In
      // particular GuestThreadHost creates it without a tid. Charge consuming
      // waits to the exact live link's registry record, never a default owner
      // or a caller-supplied tid that may name a retired/reused Worker slot.
      const owner = isMain ? null : [...this.threads.values()].find(thread => thread.link === link);
      if (!link || link._stopped || (this.workerBackend && this.workerBackend._stopped)
          || (!isMain && (!owner || owner.state !== 'active'))) {
        throw new Error('Thread send wait target is not a live registered thread');
      }
      if (!Number.isSafeInteger(r.frameToken) || !Number.isSafeInteger(r.waitEpoch)) {
        throw new Error('Callback wait requires frame and wait epoch');
      }
      const token = { frameToken: r.frameToken, waitEpoch: r.waitEpoch };
      const key = token.frameToken + ':' + token.waitEpoch;
      const records = link.threadSendWaitResults || (link.threadSendWaitResults = new Map());
      const threadId = isMain ? 1 : (owner.tid | 0) + 1;
      if (!link._threadSendWaitRetire) link._threadSendWaitRetire = () => {
        for (const record of records.values()) record.phase = 'retired';
        records.clear();
        this._abandonMutexesOwnedBy(threadId);
      };
      let record = records.get(key);
      if (!record) {
        record = { token, phase: 'reserving' };
        records.set(key, record);
      }
      if (record.inFlight) return record.inFlight;
      record.inFlight = (async () => {
        // The host retains the consumed result before awaiting transport. A lost
        // reply retries delivery of this same value, never resolveWait again.
        if (record.phase === 'retired') throw new Error('Callback wait owner retired');
        if (record.phase === 'faulted') throw new Error('Callback wait resolver fault requires owner retirement');
        if (record.phase !== 'consumed' && record.phase !== 'delivered') {
          let reserved;
          try { reserved = await link.reserveThreadSendWait(token); }
          catch (error) {
            if (link._stopped) throw error;
            record.lastError = String(error.message || error);
            return 'pending';
          }
          if (reserved.ownershipMismatch) throw new Error('Callback wait reservation ownership mismatch');
          if (!reserved.reserved) return 'pending';
          if (reserved.phase === 'pending' || reserved.phase === 'delivered') {
            record.phase = 'faulted';
            throw new Error('Callback wait result missing from host reservation');
          }
          // Stop/TerminateThread can run during the reservation round trip.
          if (record.phase === 'retired' || link._stopped || this.workerBackend?._stopped
              || (owner && (owner.state !== 'active' || owner.link !== link))) {
            await link.cancelThreadSendWait(token).catch(() => {});
            throw new Error('Callback wait owner retired before consumption');
          }
          let done;
          try { done = this.resolveWait(r, state, {
          main: isMain,
          wallClock: true,
          threadId,
          }); } catch (error) {
            record.phase = 'faulted';
            throw error;
          }
          if (!done) {
            await link.cancelThreadSendWait(token);
            records.delete(key);
            await this._pumpWorkersForThreadSend(activeLinks);
            return 'pending';
          }
          record.done = done;
          record.phase = 'consumed';
        }
        let completed;
        try { completed = await link.completeWait(record.done.result, record.done.waitStackBytes, token); }
        catch (error) {
          if (record.phase === 'retired' || link._stopped) throw error;
          record.lastError = String(error.message || error);
          return 'pending';
        }
        if (record.phase === 'retired') throw new Error('Callback wait owner retired during delivery');
        if (completed.ownershipMismatch) throw new Error('Reserved callback wait lost its owning frame');
        if (completed.delivered) { record.phase = 'delivered'; return 'resume'; }
        await this._pumpWorkersForThreadSend(activeLinks);
        return 'pending';
      })();
      try { return await record.inFlight; }
      finally { record.inFlight = null; }
    }
    if (r.yield === 7) {
      let resumed;
      try { resumed = await link.resumeThreadSendMessageWait(this._hasPendingMessage(null),
        { frameToken: r.frameToken, waitEpoch: r.waitEpoch }); }
      catch (error) {
        if (link._stopped || this.workerBackend?._stopped) throw error;
        return 'pending';
      }
      if (resumed && resumed.ownershipMismatch) throw new Error('Callback message wait ownership mismatch');
      if (resumed && resumed.resumed) return 'resume';
      state.waitPolls++;
      await this._pumpWorkersForThreadSend(activeLinks);
      return 'pending';
    }
    if (r.yield === 6) {
      await this._pumpWorkersForThreadSend(activeLinks);
      await new Promise(resolve => setTimeout(resolve, 0));
      return 'resume';
    }
    return 'abort';
  }

  spawnPending() {
    if (this.workerBackend) return this._spawnPendingWorkers();
    for (const pending of this._pendingThreads) {
      const tid = pending.tid;
      const imports = this.makeImports(tid);
      this.writerObservation?.invalidateVersions();
      const observationApi = _threadRenderObservation || globalThis.RenderWorker;
      const nativeInstance = this.writerObservation ? observationApi.observeCall(this.writerObservation,
        this._instantiateCooperative, this, [this.module, imports]) : this._instantiateCooperative(this.module, imports);
      const instance = observationApi && nativeInstance instanceof WebAssembly.Instance
        ? observationApi.observeInstance(nativeInstance, () => this.writerObservation) : nativeInstance;
      if (imports && typeof imports.__setInstance === 'function') {
        imports.__setInstance(instance);
      }

      // Get PE metadata from main instance
      const main = this.mainInstance.exports;
      instance.exports.init_thread(
        tid,
        main.get_image_base(),
        main.get_code_start(),
        main.get_code_end(),
        main.get_thunk_base(),
        main.get_thunk_end(),
        main.get_num_thunks(),
        main.get_rsrc_rva ? main.get_rsrc_rva() : 0
      );
      instance.exports.set_msgwait_park?.(1);
      // Legacy modules keep a private DLL count. Current modules read the
      // shared registry directly; replaying this snapshot could erase a load
      // another worker published after the snapshot was taken.
      if (!main.has_shared_dll_registry?.() && main.get_dll_count) {
        const dllCount = main.get_dll_count() | 0;
        if (instance.exports.set_dll_count) instance.exports.set_dll_count(dllCount);
        else if (instance.exports.test_set_dll_count) instance.exports.test_set_dll_count(dllCount);
      }
      // The virtual LAN room address is a property of the process, not of one
      // thread. The socket table itself lives in shared memory, but the local
      // address is a per-instance global, so a worker that opens a socket
      // would otherwise send frames from address 0. Liquid War connects to its
      // server on a worker thread, so this is the normal case, not a corner.
      if (main.get_vlan_local_ip && instance.exports.set_vlan_local_ip) {
        instance.exports.set_vlan_local_ip(main.get_vlan_local_ip() | 0);
      }
      // Likewise the per-app pacing of small wire sends: Jazz Jackrabbit 2
      // does its socket work on a network thread.
      if (main.get_vlan_nagle_ms && instance.exports.set_vlan_nagle_ms) {
        instance.exports.set_vlan_nagle_ms(main.get_vlan_nagle_ms() | 0);
      }
      // Likewise the process ANSI code page: it is a per-instance global,
      // and a spawned thread whose instance kept the CP1252 default would
      // convert the process's DBCS text one byte per character while the
      // main thread converts it by character.
      if (main.get_ansi_code_page && instance.exports.set_ansi_code_page) {
        instance.exports.set_ansi_code_page(main.get_ansi_code_page() | 0);
      }

      // Set up thread stack in shared memory
      // Allocate stack space from main heap (guest addresses)
      const stackSize = pending.stackSize;
      // Above the main thread's stack, as Win9x's VirtualAlloc'd thread
      // stacks are: a single-threaded Watcom CRT judges every thread's ESP
      // against the main thread's floor (guest_stack_alloc in 13-exports.wat).
      const mappedStack = main.guest_stack_alloc ? main.guest_stack_alloc(stackSize) >>> 0 : 0;
      const stackBase = (mappedStack || main.guest_alloc(stackSize)) >>> 0;
      const stackTop = stackBase + stackSize;

      // Zero the stack — Windows zero-fills new stack pages
      this._zeroGuestRange(stackBase, stackSize);

      // Set ESP to top of stack
      instance.exports.set_esp(stackTop);

      // Push parameter and return address (ExitThread thunk) onto stack
      // Push parameter
      instance.exports.set_esp(stackTop - 4);
      instance.exports.guest_write32(stackTop - 4, pending.param);
      // Push return address = 0 (will halt thread when it returns)
      instance.exports.set_esp(stackTop - 8);
      instance.exports.guest_write32(stackTop - 8, 0);
      instance.exports.arm_thread_return?.(stackTop - 8);
      if (this.terminalTransferDiagnostics)
        instance.exports.configure_terminal_transfer?.(pending.handle, pending.startAddr);

      // Set EIP to thread start function
      instance.exports.set_eip(pending.startAddr);

      // Partition hwnd allocator per-thread. Without this, T1 reuses main's
      // range — when a worker thread calls e.g. PrintDlgA the stub dialog
      // hwnd collides with the main window and the renderer entry gets
      // clobbered (size, title). Same shape as the thread-cache fix.
      //
      // The slices are carved out of THIS APP's range, not the whole hwnd
      // space. They used to be `0x10001 + tid * 0x10000`, which ignored the
      // app entirely, and two things fell out of that. A worker window of the
      // app based at 0x10001 got 0x20001 -- outside its own owner's range, so
      // _removeAppWindows left it in the renderer forever when the app
      // closed, and the repaint that follows a stop then saw a live window
      // and put the page back into exclusive fullscreen over a dead guest:
      // desktop icons hidden, nothing drawing, no way to launch anything.
      // The same range test decides which queued input an instance may take.
      // And the second app's range collided with the first app's T1 outright.
      //
      // Split unevenly on purpose. $next_hwnd only ever counts up, so a slice
      // is a budget of window *creations* for the life of the app, not of
      // windows alive at once -- and the main thread is where nearly all of
      // them happen (every dialog, every control). So main keeps the bottom
      // half of the app's 0x10000, and the fifteen workers divide the top half
      // into 0x800 each, which is far more than a render or audio thread has
      // ever needed.
      instance.exports.set_hwnd_base(this.workerHwndBase(tid));

      // Allocate TIB/FS base and a per-thread TLS slot block. Real Win32 gives
      // each thread its own TIB and TLS values while sharing TLS indexes across
      // the process. Worker WASM instances have their own globals, so make the
      // WAT-visible fs_base/tls_slots point at the blocks allocated here.
      const tib = main.guest_alloc(0x34);
      // Bootstrap metadata comes from the surviving allocator. Reserving a
      // child's private 1-MB arena for its TLS vector strands almost all of it
      // on short-lived threads. Guest allocations still use private arenas.
      if (main.thread_allocate_tls_storage && instance.exports.thread_attach_tls_storage) {
        const storage = main.thread_allocate_tls_storage();
        if (!storage) throw new Error('Unable to allocate thread TLS vector');
        instance.exports.thread_attach_tls_storage(
          Number(storage & 0xFFFFFFFFn), Number(storage >> 32n));
      }
      const tlsSlots = instance.exports.ensure_tls_slots() >>> 0;
      if (!tlsSlots) throw new Error('Unable to allocate thread TLS vector');
      instance.exports.guest_write32(tib, 0xFFFFFFFF); // SEH head = -1
      instance.exports.guest_write32(tib + 4, stackTop);  // stack top
      instance.exports.guest_write32(tib + 8, stackBase);  // stack bottom
      instance.exports.guest_write32(tib + 0x18, tib);     // self pointer
      instance.exports.guest_write32(tib + 0x2c, tlsSlots); // ThreadLocalStoragePointer
      // Win9x process database: shared by every thread, copied from main's TIB.
      instance.exports.guest_write32(tib + 0x30, main.guest_read32(main.get_fs_base() + 0x30));
      if (instance.exports.set_fs_base) instance.exports.set_fs_base(tib);
      if (instance.exports.set_tls_next_index && main.get_tls_next_index) {
        instance.exports.set_tls_next_index(main.get_tls_next_index());
      }
      if (instance.exports.thread_clone_exe_tls &&
          !instance.exports.thread_clone_exe_tls(main.get_exe_tls_recipe?.() || 0))
        throw new Error('Unable to clone main EXE thread TLS');
      // Every process configuration global (CPU features, debugger state,
      // counters and decoder switches) is applied from the same declarative
      // call list that initGuestThread receives in the real Worker backend.
      _applyInheritedWasmGlobals(instance.exports, this._workerWasmGlobals(main));
      // Host render ownership needs the initialized caller's process tables
      // and scratch allocator, before any guest thread-attach callback runs.
      if (typeof imports.__initializeCooperative === 'function') {
        imports.__initializeCooperative();
      }

      // Deliberately NOT copying heap_ptr / free_list / heap_sparse_ptr /
      // virtual_alloc_top from main. Those cursors used to be marshalled in
      // before each slice and out after it, which made a per-instance global
      // behave like shared state — but only because exactly one instance ran at
      // a time and JS got to run in between. It breaks in worker mode, where
      // `main` is the idle main-thread instance and the guest actually runs
      // somewhere else, and it cannot work at all once two instances run
      // concurrently. The WAT now reserves a private arena per instance from a
      // cursor in shared memory (see $heap_low_reserve, $virtual_reserve_down),
      // so init_thread's zeroing is the correct state.

      // Notifications run after the thread record is registered, before its
      // first guest slice. Contention leaves it parked with the entry intact.
      const activeThread = {
        instance,
        handleClosed: !!pending.handleClosed,
        state: 'active',
        tid,
        startAddr: pending.startAddr >>> 0,
        param: pending.param >>> 0,
        creationFlags: pending.creationFlags >>> 0,
        suspendCount: pending.suspendCount || 0,
        priority: pending.priority | 0,
        locale: (pending.locale || 0x0409) >>> 0,
        comApartment: pending.comApartment | 0,
        comInitCount: pending.comInitCount >>> 0,
        fsBase: tib,
        stackAlloc: mappedStack,  // released when the slot is reused
        sleepCount: 0,  // track consecutive Sleep yields for deprioritization
        sleepUntil: 0,
        waitPolls: 0,
        waitStartedAt: 0,
      };
      this.threads.set(pending.handle, activeThread);
      // A duplicate may have been created while this slot was still pending.
      // Keep that handle attached to the instantiated thread object.
      for (const [alias, target] of this._threadHandleAliases) {
        if (target === pending) this._threadHandleAliases.set(alias, activeThread);
      }
      this._spawnedCount++;

      this._log(`[ThreadManager] Spawned thread ${tid} handle=0x${pending.handle.toString(16)} EIP=0x${pending.startAddr.toString(16)} ESP=0x${(stackTop - 8).toString(16)}`);
      this._emitThreadEvent('spawn', {
        handle: pending.handle >>> 0,
        tid: tid | 0,
        startAddr: pending.startAddr >>> 0,
        creationFlags: pending.creationFlags >>> 0,
        suspendCount: pending.suspendCount >>> 0,
        eip: pending.startAddr >>> 0,
        esp: (stackTop - 8) >>> 0,
      });
    }
    this._pendingThreads = [];
  }

  // Run one batch across all active threads, interleaved in small slices.
  // Threads that repeatedly yield via Sleep (idle loops like timer/monitor
  // threads) are deprioritized: they run only every Nth slice, freeing
  // instruction budget for compute-heavy threads (MP3 decode, audio output).
  runSlice(batchSize, options) {
    options = options || {};
    // The cooperative backend only. Worker-backed threads keep a Worker where
    // this expects an instance, and calling e.run() on them would throw halfway
    // through the loop — better to say so than to half-run a batch.
    if (this.workerBackend) {
      throw new Error('ThreadManager.runSlice is the cooperative backend; use runWorkerSlices()');
    }
    const main = this.mainInstance.exports;
    const stats = {
      elapsedMs: 0,
      steps: 0,
      blocks: 0,
      threadsRun: 0,
      hitDeadline: false,
      stoppedForMessage: false,
    };
    const startedAt = this._now();
    const maxWallMs = Number.isFinite(options.maxWallMs) ? Math.max(0, options.maxWallMs) : 0;
    const deadline = maxWallMs > 0 ? startedAt + maxWallMs : 0;
    const finishStats = () => {
      stats.elapsedMs = Math.max(0, this._now() - startedAt);
      this._lastCooperativeRunHadWork = stats.threadsRun > 0;
      return stats;
    };
    const shouldStop = () => {
      if (this.nativeFaultLatch?.isHeld()) return true;
      if (deadline && this._now() >= deadline) {
        stats.hitDeadline = true;
        return true;
      }
      if (options.stopIfMessagePending && this._hasPendingMessage(main)) {
        stats.stoppedForMessage = true;
        return true;
      }
      return false;
    };
    // Count active non-idle threads to divide budget
    let activeCount = 0;
    for (const [, t] of this.threads) {
      if (t.state === 'active' && !(t.suspendCount > 0)) activeCount++;
    }
    if (!activeCount) return finishStats();
    const requestedQuantum = (options.quantumSteps | 0) > 0 ? (options.quantumSteps | 0) : 0;
    const sliceSize = requestedQuantum || Math.max(1000, Math.floor(batchSize / Math.min(activeCount, 4)));
    const numSlices = Math.ceil(Math.max(0, batchSize | 0) / Math.max(1, sliceSize));
    // Hot waveOut workers still lead often enough to keep buffers filled, but
    // alternating prevents them from consuming every small wall-clock budget.
    const audioPriorityActive = !!(options.prioritizeAudioThreads && this._hasHotAudioThreads());
    const hotFirst = !!(audioPriorityActive && this._audioPriorityNextHotFirst);
    const threadOrderOptions = Object.assign({}, options, { prioritizeAudioThreads: hotFirst });
    if (audioPriorityActive) {
      this._audioPriorityNextHotFirst = !hotFirst;
    } else {
      this._audioPriorityNextHotFirst = true;
    }

    for (let slice = 0; slice < numSlices; slice++) {
      if (shouldStop()) return finishStats();
      for (const [handle, thread] of this._threadEntries(threadOrderOptions)) {
        if (options.onlyThreadHandle &&
            (handle >>> 0) !== (options.onlyThreadHandle >>> 0)) continue;
        if (shouldStop()) return finishStats();
        if (thread.state !== 'active') continue;
        if (thread.suspendCount > 0) continue;
        if (this.isExternallyParked?.(thread.tid)) continue;
        if (!this._notifyThreadAttach(thread, handle)) continue;
        if (thread.sleepUntil && this._sleepRemaining(thread, this._waitNow()) > 0) continue;
        // Deprioritize idle threads: if a thread has called Sleep 3+ times
        // consecutively, only run it every 8th slice to save budget for
        // compute-heavy threads.
        // A thread whose Sleep carried a real duration is already paced by
        // sleepUntil above; demoting it as well only makes it late. Sleep(0)
        // spinners are the idle loops this demotion is for.
        if (thread.sleepCount >= 3 && (slice & 7) !== 0 &&
            !((options.exemptTimedSleepers || this.deadlineClock) && thread.lastSleepMs > 0)) continue;
        if (options.onlyDueSleepers && !(thread.sleepCount > 0 && thread.sleepUntil > 0)) continue;

        const e = thread.instance.exports;
        if (this._renderSendTargets.has(e)) continue;

        // Track state transitions for --trace-thread / --trace-yield
        if (this._traceThread || this._traceYield) {
          const curState = thread.state;
          const yr = e.get_yield_reason();
          const eipNow = e.get_eip();
          const sig = `${curState}|${yr}`;
          if (thread._lastSig !== sig) {
            if (this._traceThread) {
              const desc = yr === 1 ? `wait(h=0x${e.get_wait_handle().toString(16)})` :
                           yr === 2 ? 'exited' :
                           yr === 3 ? 'com_load_dll' :
                           yr === 4 ? 'help_load' :
                           curState;
              this._log(`[thread] T${thread.tid} ${thread._lastSig || 'init'} → ${desc} eip=0x${eipNow.toString(16)}`);
            }
            if (this._traceYield && yr) {
              const name = YIELD_NAMES[yr] || '?';
              const extra = yr === 1 ? ` h=0x${e.get_wait_handle().toString(16)}` : '';
              this._log(`[yield] T${thread.tid} reason=${yr} (${name})${extra} eip=0x${eipNow.toString(16)}`);
            }
            thread._lastSig = sig;
          }
        }

        // Check if thread is waiting
        const yieldReason = e.get_yield_reason();
        if (yieldReason === 7) {
          if (!this._hasPendingMessage(e)) {
            thread.waitPolls++;
            continue;
          }
          thread.waitPolls = 0;
          const retAddr = e.guest_read32 ? e.guest_read32(e.get_esp()) : 0;
          const parked = e.get_eip();
          if (e.resume_message_wait && (e.resume_message_wait() | 0)) {
            // A message that entered a USER hook (WH_KEYBOARD) owns EIP.
            if (e.get_eip() === parked) e.set_eip(retAddr);
          } else {
            continue;
          }
        } else if (yieldReason === 1 && e.apc_wake_wait && (e.apc_wake_wait() | 0)) {
          // An alertable WaitFor*Ex with a user APC queued to this thread: the
          // export abandoned the wait and pointed EIP at the APC routine; the
          // call returns WAIT_IO_COMPLETION after it. Run the thread.
          thread.waitPolls = 0;
          thread.waitStartedAt = 0;
        } else if (yieldReason === 1) {
          const waitHandle = e.get_wait_handle();
          const waitHandlesPtr = e.get_wait_handles_ptr ? e.get_wait_handles_ptr() : 0;
          const waitAll = e.get_wait_all ? !!e.get_wait_all() : false;
          const waitTimeout = e.get_wait_timeout ? (e.get_wait_timeout() >>> 0) : 0xFFFFFFFF;
          const waitStackBytes = e.get_wait_stack_bytes ? (e.get_wait_stack_bytes() | 0) : (waitHandlesPtr ? 20 : 12);
          let result;
          const authorityWait = !waitHandlesPtr && waitStackBytes === 12 &&
            this._issuedAuthorityEvents.has(waitHandle >>> 0);
          const msgMask = this._waitMsgMask(e);
          if (authorityWait) {
            result = this._resolveAuthorityWait(waitHandle, waitTimeout, e.get_current_thread_id());
            if (result === null) { thread.waitPolls++; continue; }
          } else if (msgMask) {
            result = this._pollMsgWait(e, waitHandle, waitHandlesPtr, waitAll, msgMask,
              e.get_current_thread_id(), false);
          } else if (waitStackBytes === 24 && !waitHandlesPtr) {
            result = this._hasPendingMessage(e) ? waitHandle : 0xFFFF;
          } else if (waitHandlesPtr) {
            result = this.waitMultiple(
              waitHandle, waitHandlesPtr, waitAll, 0, e.get_current_thread_id()); // nCount is in waitHandle
          } else if (thread.grantedWait && (thread.grantedWait >>> 0) === (waitHandle >>> 0)) {
            result = 0;   // a release already handed this wait its unit
            if (this._callbackLifecycleTrace) {
              this._callbackLifecycleTrace.semaphore({ event: 'semaphore-grant-consumed',
                handle: waitHandle >>> 0, release: thread.grantedWaitTrace ?? null }, e);
              thread.grantedWaitTrace = null;
            }
          } else {
            result = this.waitSingle(waitHandle, 0, e.get_current_thread_id());
          }
          thread.grantedWait = 0;
          if (!authorityWait && (result === 0xFFFF || result === 0x102)) {
            if (waitTimeout !== 0 && waitTimeout !== 0xFFFFFFFF) {
              const nativeProcess = this._nativeProcessWait(waitHandle, waitHandlesPtr, waitStackBytes);
              const now = nativeProcess ? this._nativeProcessNow() : this._waitNow();
              if (!thread.waitStartedAt) thread.waitStartedAt = !nativeProcess && this._strictServiceTime
                ? Math.max(Number.MIN_VALUE, e.get_service_run_end_ms ? e.get_service_run_end_ms() : now) : now;
              if ((now - thread.waitStartedAt) >= waitTimeout) {
                result = 0x102;
              } else {
                thread.waitPolls++;
                continue;
              }
            } else {
              thread.waitPolls++;
              continue; // still waiting
            }
          }
          thread.waitPolls = 0;
          thread.waitStartedAt = 0;
          // Signaled — resume thread
          // Stack depends on which API yielded: 12/20/24 bytes for the
          // single/multiple/message-aware wait variants respectively.
          const retAddr = this._completeWait(e, result, waitStackBytes);
          // Unlike the lifecycle lines around it, this one fires on every
          // satisfied wait — a game loop signalling a worker each frame logs
          // it hundreds of thousands of times. It belongs behind the thread
          // trace, not in the default output.
          if (this._traceThread) {
            this._log(`[ThreadManager] Thread ${thread.tid} resumed from wait, handle=0x${waitHandle.toString(16)} ret=0x${retAddr.toString(16)}`);
          }
        } else if (yieldReason === 8) {
          // net_wait: a blocking socket call parked itself. EIP is still on the
          // thunk, so clearing the yield re-enters the same handler with the
          // same arguments once the wire has moved. Give up the slice rather
          // than spinning here — frames arrive on the host event loop.
          e.clear_yield();
          if (e.vlan_pump) e.vlan_pump();
          // Frames arrive on the host event loop, and runSlice is synchronous:
          // spinning here would poll a wire that nothing can refill. Record
          // that a thread is parked so the caller gives the event loop a turn
          // before the next slice — without that, a worker blocked in connect
          // starves the very delivery it is waiting for.
          this.netWaitPending = true;
          thread.waitPolls++;
          continue;
        } else if (yieldReason === 9) {
          // EnterCriticalSection left EIP/ESP on the import thunk. Clear only
          // the yield and retry after another scheduler turn; the owner lives
          // in shared guest memory and LeaveCriticalSection will release it.
          // A completion-port wait says itself whether a retry can end it.
          if (this._iocpWaitLeft(e) !== 0) { thread.waitPolls++; continue; }
          if (this._traceThread && thread.waitPolls < 3) {
            const cs = e.get_wait_handle() >>> 0;
            const esp = e.get_esp() >>> 0;
            this._log(`[ThreadManager] T${thread.tid} critical wait cs=0x${cs.toString(16)} ` +
              `lock=${e.guest_read32((cs + 4) >>> 0) | 0} recursion=${e.guest_read32((cs + 8) >>> 0) >>> 0} ` +
              `owner=${e.guest_read32((cs + 12) >>> 0) >>> 0} tid=${e.get_current_thread_id() >>> 0} ` +
              `eip=0x${e.get_eip().toString(16)} esp=0x${esp.toString(16)} ` +
              `stack=[0x${(e.guest_read32(esp) >>> 0).toString(16)},0x${(e.guest_read32((esp + 4) >>> 0) >>> 0).toString(16)},0x${(e.guest_read32((esp + 8) >>> 0) >>> 0).toString(16)}]`);
          }
          e.clear_yield();
          thread.waitPolls++;
          continue;
        } else if (yieldReason === 11) {
          // A resumed self-suspended thread still carries the dispatcher yield
          // that parked it. Its suspend count has reached zero or this thread
          // would have been filtered above, so consume the private yield and
          // continue at the instruction after SuspendThread.
          e.clear_yield();
        } else if (yieldReason === 13) {
          // vblank_wait on a cooperative guest thread. The call is parked on
          // its import thunk with the stdcall frame intact, exactly like the
          // Worker backend handled in _afterWorkerSlice. Clear it only when
          // this thread gets another scheduler turn, then give up that turn:
          // the next slice re-enters WaitForVerticalBlank after the shared
          // guest clock/display beat has had a chance to advance. Omitting
          // this branch left the instance permanently halted on the thunk.
          e.clear_yield();
          thread.waitPolls++;
          continue;
        } else if (yieldReason === 14 || yieldReason === 15) {
          // A spin park on a cooperative guest thread: it is busy-waiting on
          // the clock or on an empty message queue and has asked to be let go.
          // `continue` is load-bearing — it gives up this thread's turn, which
          // is what a park MEANS here. Clearing the yield and falling through
          // instead re-enters the same call in the same turn, so the thread
          // spins exactly as hard as before and pays a park on top: measured
          // on Abe's Oddysee, whose 56.9 MILLION clock reads over 800 batches
          // live on a spawned thread and did not move at all until this line
          // said `continue`.
          e.clear_yield();
          thread.waitPolls++;
          continue;
        } else if (yieldReason === 10) {
          if (!this.resolveCooperativeThreadSend(e)) continue;
        } else if (yieldReason === 17) {
          // Parked in a message call for a send addressed to this thread.
          this.serviceIncomingSends(e);
          if (e.get_yield_reason() | 0) continue;
        } else if (yieldReason === 12) {
          // io_wait: a provider-backed ReadFile needs a chunk only an async
          // fill can bring in, and runSlice is synchronous. Start the fill
          // once and leave the thread parked on the thunk; the first slice
          // after the fill lands clears the yield, so the same ReadFile
          // re-runs and takes the cache hit. If its request was retired (for
          // example by CloseHandle), retry to observe the current file state.
          if (thread.ioFillDone) {
            thread.ioFillDone = false;
            e.clear_yield();
          } else if (thread.ioFill) {
            thread.waitPolls++;
            continue; // fill still in flight
          } else {
            const vfs = this._getVfs();
            const pending = vfs && vfs.getPendingRead((thread.tid | 0) + 1);
            if (pending) {
              thread.ioFillRead = pending;
              thread.ioFill = Promise.resolve(this._fillIoRead(vfs, pending))
                .catch(() => false)
                .then(() => { thread.ioFill = null; thread.ioFillRead = null; thread.ioFillDone = true; });
              thread.waitPolls++;
              continue;
            }
            e.clear_yield();
          }
        } else if (yieldReason === 5 || yieldReason === 3 || yieldReason === 18) {
          const gate = _threadDllLoader.tryDllCallbackGate(e);
          if (!gate) continue; // leave yield=5/arguments intact; pump worker RPC then retry
          const priorHandle = this._runningThreadHandle;
          this._runningThreadHandle = handle;
          try {
            if (!this._serviceDllYield) throw new Error('Cooperative DLL yield resolver is unavailable');
            if (!this._serviceDllYield(this.cooperativeCallbackExports(thread))) {
              // The bytes need an async lookup (a lazy VFS entry: msiexec /i's
              // engine thread loading a DLL its parent process wrote). Leave
              // yield 5/3 and its arguments intact: both hosts service parked
              // LoadLibrary/COM yields asynchronously after the slice
              // (threadsAwaitingLoadLibrary / threadsAwaitingComDll). The NE
              // lifecycle yield has no such pump.
              if (yieldReason === 18) throw new Error('Cooperative DLL yield requires unavailable bytes');
              thread.waitPolls++;
              continue;
            }
          } catch (error) {
            // The resolver may throw before the callback runner gets control
            // again. Retire its owning notification here too, so a failed
            // nested load cannot strand the process-wide callback gate.
            if (thread._dllAttachOperation) this._markThreadExited(handle, thread, 1, 'DLL yield failure');
            throw error;
          } finally { this._runningThreadHandle = priorHandle; gate.release(); }
          continue;
        } else if (yieldReason === 2 && !thread._dllAttachOperation) {
          const prev = e.get_dbg_prev_eip ? e.get_dbg_prev_eip() : 0;
          if (!this._notifyThreadDetach(thread)) continue;
          this._markThreadExited(handle, thread, thread.exitCode, 'yield=2');
          this._log(`[ThreadManager] Thread ${thread.tid} exited (yield=2) prev_eip=0x${prev.toString(16)} esp=0x${e.get_esp().toString(16)}`);
          continue;
        }

        if (!e.get_eip() && !thread._dllAttachOperation) {
          if (this.terminalTransferDiagnostics && e.get_yield_reason() === 0 && !thread.terminalTransfer) {
            const f = i => (e.terminal_transfer_field?.(i) || 0) >>> 0, site = f(0);
            thread.terminalTransfer = {version:1, kind:site >= 2 && site <= 4 ? 'RET' : site === 5 ? 'JMP' : site === 6 ? 'CALL' : 'other',
              site, sourceEip:site ? f(1) || null : null, target:0, preEsp:site ? f(3) : null, postEsp:e.get_esp() >>> 0,
              ownerTid:e.get_current_thread_id() >>> 0, incarnation:handle >>> 0, entry:thread.startAddr >>> 0};
          }
          if (e.get_thread_returned?.() === 1) {
            // Capture before callbacks. A busy detach gate may require another
            // scheduler turn, but the returned DWORD remains authoritative.
            thread._returnedDWORD ??= e.get_eax() >>> 0;
            if (!this._notifyThreadDetach(thread)) continue;
            this._markThreadExited(handle, thread, thread._returnedDWORD, 'ThreadProc return');
            this._log(`[ThreadManager] Thread ${thread.tid} ThreadProc returned DWORD=0x${thread._returnedDWORD.toString(16)} (host return sentinel)`);
            continue;
          }
          const prev = e.get_dbg_prev_eip ? e.get_dbg_prev_eip() : 0;
          this._log(`[ThreadManager] Thread ${thread.tid} EIP=0 (likely call/jmp to NULL), prev_eip=0x${prev.toString(16)} esp=0x${e.get_esp().toString(16)} eax=0x${e.get_eax().toString(16)} ebx=0x${e.get_ebx().toString(16)} ecx=0x${e.get_ecx().toString(16)} edx=0x${e.get_edx().toString(16)} esi=0x${e.get_esi().toString(16)} edi=0x${e.get_edi().toString(16)}`);
          // Dump near-stack so we can see where the threadproc ret popped 0 from
          try {
            const espNow = e.get_esp() >>> 0;
            const mem32 = new Uint32Array(e.memory.buffer);
            const wEsp = _threadMemUtils.guestToWasm(
              espNow, e, this.memory, e.get_image_base() >>> 0);
            let stk = '';
            for (let i = -8; i < 16; i++) {
              const v = mem32[(wEsp >> 2) + i] >>> 0;
              stk += `[esp${i>=0?'+':''}${i*4}]=0x${v.toString(16)} `;
            }
            this._log(`[ThreadManager]   stack: ${stk}`);
          } catch (_) {}
          // No consuming RET proof: do not run arbitrary DLL cleanup for a
          // NULL transfer or corrupt return, and do not report exit success.
          this._markThreadExited(handle, thread, 1, 'unexpected-eip=0');
          continue;
        }

        // No heap-cursor sync-in here — see the note in the spawn path. The
        // allocator's shared state lives in memory, which this instance already
        // sees; its own arena bounds must survive across slices.
        this.adoptMainGlobals(e);
        const eipBeforeRun = e.get_eip();
        if (!thread._firstRunEmitted) {
          thread._firstRunEmitted = true;
          this._emitThreadEvent('first_run', {
            handle: handle >>> 0,
            tid: thread.tid | 0,
            startAddr: thread.startAddr >>> 0,
            creationFlags: (thread.creationFlags || 0) >>> 0,
            suspendCount: (thread.suspendCount || 0) >>> 0,
            eip: eipBeforeRun >>> 0,
          });
        }
        this._runningThreadHandle = handle;
        const profileStartedAt = this._profileThreadRun ? this._now() : 0;
        let eipAfterRun = 0;
        let yieldReasonAfterRun = 0;
        let sleepYielded = false;
        let sleepMs = 0;
        let runError = null;
        let ranBlocks = 0;
        try {
          if (thread._dllAttachOperation) {
            const result = thread._dllAttachOperation.advance(sliceSize);
            ranBlocks = result.blocks || 0;
            if (thread._exitCleanup) {
              this._markThreadExited(handle, thread, thread.exitCode, thread._exitCleanup.reason);
            }
            if (result.status === 'fault') throw result.error;
            if (result.status === 'completed' || result.status === 'exited') {
              thread._dllAttachOperation = null;
              if (result.status === 'completed' && thread._normalCompletion) {
                thread._dllDetachNotified = true;
                e.thread_release_exe_tls();
                this._markThreadExited(handle, thread, thread._normalCompletion.code, thread._normalCompletion.reason);
              } else if (result.status === 'completed') thread._dllAttachNotified = true;
            }
          } else {
            e.run(sliceSize);
            ranBlocks = e.get_last_run_blocks ? e.get_last_run_blocks() >>> 0 : 0;
          }
        } catch (err) {
          runError = err;
          // Retain before crash reporting, thread retirement, or another sibling.
          if (this.nativeFaultLatch?.capture(err, e,
              { schedulerSlot: thread.tid, handle, main: false }, 'cooperative-thread')) return finishStats();
          // Every CS counter is a per-instance global and this thread has its own
          // instance, so the crash has to read them here — the process-wide
          // summary in test/run.js sees the main instance's copy, which is 0.
          // Crash reporting must not prevent the existing retirement path.
          try {
            const cs = (name) => { try { return e[name] ? e[name]() | 0 : 0; } catch (_) { return 0; } };
            const abandoned = cs('get_cs_abandoned');
            const prev = cs('get_dbg_prev_eip') >>> 0;
            const prev2 = cs('get_dbg_prev2_eip') >>> 0;
            const reason = cs('get_yield_reason') >>> 0;
            this._log(`[ThreadManager] Thread ${thread.tid} crashed at `
              + `EIP=${this._describeAddr(cs('get_eip'))} ESP=0x${(cs('get_esp') >>> 0).toString(16)}: ${err.message}`
              + `\n  prev_eip=${this._describeAddr(prev)} prev2_eip=${this._describeAddr(prev2)} yield=${reason} `
              + `csPark=${cs('get_cs_waits')} csBarge=${cs('get_cs_barges')} `
              + `csAbandoned=${abandoned}`
              + (abandoned ? ` (last dispatched at ${this._describeAddr(cs('get_cs_abandoned_eip'))})` : '')
              + ` espDeltaAcrossPark=${cs('get_cs_resume_esp_delta')}`
              + ` parkEip=${this._describeAddr(cs('get_cs_park_eip'))}`);
          } catch (_) {} // Even a failing log sink cannot keep a crashed child alive.
          try {
            const read = (name, ...args) => {
              try { return typeof e[name] === 'function' ? e[name](...args) >>> 0 : null; }
              catch (_) { return null; }
            };
            const regs = {};
            for (const name of ['eip','esp','eax','ebx','ecx','edx','esi','edi','ebp',
              'sreg_cs','sreg_ss','sreg_ds','sreg_es']) regs[name] = read('get_'+name);
            const segments = { csBase: read('win16_seg_base_of',1), ssBase: read('win16_seg_base_of',2) };
            const stack = { guestAddress: regs.esp, hex: '', complete: false };
            // Translate each byte: sparse pages need not be contiguous. Reject
            // NULL/sentinel translations and bounds before constructing a view.
            if (regs.esp !== null && regs.esp <= 0xFFFFFF80 && this.memory) {
              const bytes = new Uint8Array(this.memory.buffer);
              for (let i=0; i<128; i++) {
                const wa = read('guest_to_wasm',regs.esp+i);
                if (wa === null || wa <= 0xFF || wa >= bytes.length) break;
                stack.hex += bytes[wa].toString(16).padStart(2,'0');
              }
              stack.complete = stack.hex.length === 256;
            }
            this._log('[ThreadManager] crash detail '+JSON.stringify({ tid: thread.tid,
              errorStack: String(err && (err.stack || err.message) || err).slice(0,8192),
              regs, segments, stack }));
          } catch (_) {} // Diagnostics are best effort; never replace the trap.
          this._markThreadExited(handle, thread, 1, 'crash');
          // A GPU stream executor error is a broken producer/executor
          // contract, not a guest fault, and it unwound the producer while it
          // held its device lock and the ring's producer_lock. Retiring only
          // this thread left main spinning on those WAT spinlocks inside one
          // batch, past --max-seconds (Re-Volt's loader thread). Fail the run.
          if (err && err.name === 'GpsError') throw err;
        } finally {
          this._runningThreadHandle = 0;
          try {
            eipAfterRun = e.get_eip ? (e.get_eip() >>> 0) : 0;
            yieldReasonAfterRun = e.get_yield_reason ? (e.get_yield_reason() >>> 0) : 0;
            if (!runError && e.get_sleep_yielded) {
              sleepYielded = !!e.get_sleep_yielded();
              if (sleepYielded && e.get_sleep_timeout) sleepMs = e.get_sleep_timeout() >>> 0;
            }
          } catch (_) {}
          if (this._profileThreadRun && profileStartedAt) {
            try {
              this._profileThreadRun({
                handle: handle >>> 0,
                tid: thread.tid | 0,
                startAddr: thread.startAddr >>> 0,
                param: thread.param >>> 0,
                steps: sliceSize | 0,
                eipBefore: eipBeforeRun >>> 0,
                eipAfter: eipAfterRun >>> 0,
                yieldReason: yieldReasonAfterRun >>> 0,
                sleepYielded,
                sleepMs: sleepMs >>> 0,
                hotAudio: this._audioThreadHotUntil.has((thread.tid || 0) | 0),
                state: thread.state || '',
                elapsedMs: Math.max(0, this._now() - profileStartedAt),
                crashed: !!runError,
              });
            } catch (_) {}
          }
        }
        if (runError) continue;
        stats.threadsRun++;
        stats.steps += sliceSize;
        // run() budgets basic blocks; a parked/yielding guest may retire none.
        // Never substitute the requested scheduler budget for measured work.
        stats.blocks += ranBlocks;
        // A notification can terminate its own thread through a host import.
        // Once advance unwinds, do not service yields/detach on that dead frame.
        if (thread.state !== 'active') continue;
        // ...and no sync-out. What this thread allocated is recorded in the
        // shared cursor, not in main's copy of a global.
        if (main.sync_thunk_state && main.get_num_thunks && e.get_num_thunks && e.get_thunk_end) {
          const mainThunkCount = main.get_num_thunks() >>> 0;
          const workerThunkCount = e.get_num_thunks() >>> 0;
          if (workerThunkCount > mainThunkCount) {
            main.sync_thunk_state(e.get_thunk_end() >>> 0, workerThunkCount);
          }
        }
        // Surface bp halts on this thread's instance.
        if (e.get_bp_addr) {
          const bp = e.get_bp_addr();
          const eipNow = e.get_eip();
          if (bp && eipNow === bp) {
            // --break-thread filter: only surface bp if tid matches
            if (this._breakThreadFilter !== null && this._breakThreadFilter !== thread.tid) {
              if (e.set_bp) e.set_bp(bp); // re-arm and continue silently
            } else {
              const prev = e.get_dbg_prev_eip ? e.get_dbg_prev_eip() : 0;
              const esp = e.get_esp() >>> 0;
              let stack = '';
              if (e.guest_read32) {
                const words = [];
                for (let i = 0; i < 8; i++) {
                  words.push(`+${i * 4}=0x${(e.guest_read32((esp + i * 4) >>> 0) >>> 0).toString(16)}`);
                }
                stack = ` stack{${words.join(' ')}}`;
              }
              this._log(`[ThreadManager] T${thread.tid} BP hit at 0x${eipNow.toString(16)} prev_eip=0x${prev.toString(16)} esp=0x${esp.toString(16)} eax=0x${e.get_eax().toString(16)} ebx=0x${e.get_ebx().toString(16)} ecx=0x${e.get_ecx().toString(16)} edx=0x${e.get_edx().toString(16)} esi=0x${e.get_esi().toString(16)} edi=0x${e.get_edi().toString(16)}${stack}`);
              if (this._traceCallstack && e.get_callstack_depth) {
                const d = e.get_callstack_depth() | 0;
                const n = Math.min(d, this._traceCallstackDepth);
                this._log(`  [stack T${thread.tid} depth=${d}]`);
                for (let i = 0; i < n; i++) {
                  this._log(`    #${i} ret=0x${(e.get_callstack_entry(i) >>> 0).toString(16)}`);
                }
              }
              if (e.set_bp) e.set_bp(bp);
            }
          }
        }
        // Surface watchpoint halts on this thread's instance. WAT halts the
        // run loop when the watched memory changes; main's watch_val won't
        // see the new value, so we resync main here and report the change.
        if (e.get_watch_addr && main.get_watch_addr) {
          const wa = e.get_watch_addr();
          if (wa) {
            const newVal = e.get_watch_val();
            const mainVal = main.get_watch_val();
            if (newVal !== mainVal) {
              const prev = e.get_dbg_prev_eip ? e.get_dbg_prev_eip() : 0;
              this._log(`[ThreadManager] T${thread.tid} WATCH 0x${wa.toString(16)} 0x${mainVal.toString(16)} -> 0x${newVal.toString(16)} eip=0x${e.get_eip().toString(16)} prev_eip=0x${prev.toString(16)} esp=0x${e.get_esp().toString(16)} ebp=0x${e.get_ebp().toString(16)} eax=0x${e.get_eax().toString(16)} ebx=0x${e.get_ebx().toString(16)} ecx=0x${e.get_ecx().toString(16)} edx=0x${e.get_edx().toString(16)} esi=0x${e.get_esi().toString(16)} edi=0x${e.get_edi().toString(16)}`);
              if (main.set_watchpoint) main.set_watchpoint(wa); // resync to suppress dup log on next slice
            }
          }
        }

        // Track Sleep yielding: get_sleep_yielded atomically reads and clears
        // the flag. Threads that repeatedly call Sleep (idle polling loops)
        // get deprioritized so compute-heavy threads get more budget.
        if(thread.waveWaitSaved && !e.is_mm_timer_callback_active()) {
          Object.assign(thread,thread.waveWaitSaved);thread.waveWaitSaved=null;
        }
        const postYield = yieldReasonAfterRun;
        if (postYield === 2 && !thread._dllAttachOperation && thread.state !== 'exited') {
          const prev = e.get_dbg_prev_eip ? e.get_dbg_prev_eip() : 0;
          if (!this._notifyThreadDetach(thread)) continue;
          this._markThreadExited(handle, thread, thread.exitCode, 'postYield=2');
          this._log(`[ThreadManager] Thread ${thread.tid} exited (postYield=2) prev_eip=0x${prev.toString(16)} esp=0x${e.get_esp().toString(16)}`);
        } else if (postYield === 9) {
          // Blocked on a critical section another thread holds. EIP is still on
          // the thunk, so clearing the yield re-enters EnterCriticalSection; the
          // point of parking was to let the holder run, and it just did (or is
          // about to, later in this same round).
          if (this._traceThread && thread.waitPolls < 3) {
            const csWa = e.get_cs_wait_addr ? e.get_cs_wait_addr() >>> 0 : 0;
            const cs = csWa && e.get_image_base
              ? (csWa - 0x12000 + (e.get_image_base() >>> 0)) >>> 0 : 0;
            const esp = e.get_esp() >>> 0;
            this._log(`[ThreadManager] T${thread.tid} critical park cs=0x${cs.toString(16)} ` +
              `lock=${e.guest_read32((cs + 4) >>> 0) | 0} recursion=${e.guest_read32((cs + 8) >>> 0) >>> 0} ` +
              `owner=${e.guest_read32((cs + 12) >>> 0) >>> 0} tid=${e.get_current_thread_id() >>> 0} ` +
              `eip=0x${e.get_eip().toString(16)} esp=0x${esp.toString(16)} ` +
              `stack=[0x${(e.guest_read32(esp) >>> 0).toString(16)},0x${(e.guest_read32((esp + 4) >>> 0) >>> 0).toString(16)},0x${(e.guest_read32((esp + 8) >>> 0) >>> 0).toString(16)}]`);
          }
          // A wait on an empty completion port stays parked until it can end.
          if (this._iocpWaitLeft(e) === 0) e.clear_yield();
          thread.waitPolls++;
        } else if (postYield === 10) {
          this.resolveCooperativeThreadSend(e);
        } else if (postYield === 17) {
          this.serviceIncomingSends(e);
        } else if (postYield === 13 && this._strictServiceTime) {
          thread.sleepUntil = (e.get_vblank_deadline_ms() >>> 0) + 1;
          e.clear_yield();
        } else if (postYield === 14 && this._clockParkSleep) {
          // A clock spin park ($clock_spin_arm): the detector proved this
          // thread is re-reading the same millisecond from one call site with
          // no API and almost no guest work in between, so nothing it can do
          // before the clock moves is observable. Sleep it to the deadline the
          // park named instead of handing it the next turn: re-slicing it at
          // once only re-reads the same value (the one-park-per-ms latch then
          // lets it spin out the rest of its slice), and a thread left with
          // yield 14 still pending is "not idle" to parkedThreadDelay, so the
          // host never slept either. Blobby Volley's frame limiter
          // (0x445242, `GetTickCount; cmp; jb`) burned ~30% of page CPU that
          // way. The yield is cleared now so the due turn re-enters the call.
          const owed = e.get_spin_deadline_ms && e.get_tick_count
            ? ((e.get_spin_deadline_ms() >>> 0) - (e.get_tick_count() >>> 0)) | 0 : 1;
          e.clear_yield();
          thread.sleepUntil = this._strictServiceTime
            ? (e.get_spin_deadline_ms() >>> 0) + 1
            : this._waitNow() + Math.max(1, Math.min(CLOCK_PARK_MAX_MS, owed));
          thread.sleepCount = 0;
          thread.lastSleepMs = 0;
          thread.clockParkSleeps = (thread.clockParkSleeps || 0) + 1;
        } else if (sleepYielded) {
          // Catch-up: a periodic sleeper that was run late counts its next
          // deadline from the one it was due at, not from now, so the wakes
          // it missed while the host was busy happen back to back instead of
          // being lost. Bounded, so a thread parked for long does not spin.
          const nowW = this._waitNow();
          let base = this._strictServiceTime && e.get_service_run_end_ms ? e.get_service_run_end_ms() : nowW;
          if (!this._strictServiceTime && options.catchUpSleep && sleepMs > 0 && thread.sleepUntil > 0 &&
              thread.sleepUntil <= nowW && nowW - thread.sleepUntil < 100) {
            base = thread.sleepUntil;
          }
          thread.sleepUntil = sleepMs ? base + sleepMs : 0;
          thread.sleepCount++;
          thread.lastSleepMs = sleepMs | 0;
        } else {
          thread.sleepUntil = 0;
          thread.sleepCount = 0;
        }
      }
    }
    return finishStats();
  }

  // The global deadline clock at real time `real` (see the constructor).
  deadlineNow(real) {
    if (!(real >= 0) || this.workerBackend) return real;
    if (this._dcNow > real) {
      // A clock reset (new session) rather than lag: follow it down.
      if (this._dcNow - real > DEADLINE_CLOCK_MAX_LAG_MS) this._dcNow = real;
      return this._dcNow;
    }
    let pin = real;
    for (const [, t] of this.threads) {
      if (t.state !== 'active' || t.suspendCount > 0) continue;
      if (!(t.sleepCount > 0 && t.lastSleepMs > 0 && t.sleepUntil > 0)) continue;
      if (t.sleepUntil < pin) pin = t.sleepUntil;
    }
    if (pin < real - DEADLINE_CLOCK_MAX_LAG_MS) pin = real - DEADLINE_CLOCK_MAX_LAG_MS;
    if (pin > this._dcNow) this._dcNow = pin;
    return this._dcNow;
  }

  // How far the deadline clock trails real time right now, in ms (0 when off).
  deadlineLagMs() {
    if (!this.deadlineClock || this.workerBackend) return 0;
    const real = this._realWaitNow();
    const lag = real - this.deadlineNow(real);
    return lag > 0 ? lag : 0;
  }

  // The service clock wraps at 2^31 ms. Compare elapsed time from the
  // original Sleep start, including when the saved deadline itself did
  // not wrap but the next scheduler turn did. Other parks have no duration.
  _sleepRemaining(t, now) {
    if (this._strictServiceTime && t.sleepCount > 0 && t.lastSleepMs > 0 && t.sleepUntil) {
      const elapsed = (now - (t.sleepUntil - t.lastSleepMs)) & 0x7fffffff;
      return Math.max(0, t.lastSleepMs - elapsed);
    }
    return Math.max(0, (t.sleepUntil || 0) - now);
  }

  // A thread that slept for a real duration and whose deadline has passed.
  // Such a thread (a DirectSound mixer on Sleep(5)) is owed a turn now, not at
  // the next host step, which can be tens of milliseconds away.
  hasDueSleeper() {
    if (this.workerBackend) return false;
    let now = -1;
    for (const [, t] of this.threads) {
      if (t.state !== 'active' || t.suspendCount > 0) continue;
      if (!(t.sleepCount > 0 && t.lastSleepMs > 0 && t.sleepUntil > 0)) continue;
      if (now < 0) now = this._waitNow();
      if (!this._sleepRemaining(t, now)) return true;
    }
    return false;
  }

  runDueSleepers(options) {
    options = options || {};
    const quantumSteps = Math.max(1, (options.quantumSteps | 0) || 10000);
    // An extra turn in the middle of a host step; it must not disturb the
    // step-level bookkeeping runSlice keeps for the regular thread phase.
    const hadWork = this._lastCooperativeRunHadWork;
    const hotFirst = this._audioPriorityNextHotFirst;
    const maxWallMs = Number.isFinite(options.maxWallMs) ? options.maxWallMs : 2;
    const rounds = Math.max(1, options.rounds | 0);
    const startedAt = this._now();
    let stats = null;
    for (let i = 0; i < rounds; i++) {
      const left = maxWallMs - (this._now() - startedAt);
      if (i && (left <= 0 || !this.hasDueSleeper())) break;
      const s = this.runSlice(quantumSteps, {
        quantumSteps,
        maxWallMs: Math.max(0.5, left),
        onlyDueSleepers: true,
        exemptTimedSleepers: true,
        catchUpSleep: !!options.catchUpSleep,
      });
      if (!stats) stats = s;
      else { stats.blocks += s.blocks || 0; stats.steps += s.steps || 0; stats.threadsRun += s.threadsRun || 0; }
    }
    this._lastCooperativeRunHadWork = hadWork;
    this._audioPriorityNextHotFirst = hotFirst;
    return stats;
  }

  // Main can await DLL admission before the regular cooperative thread phase.
  // Advance only the existing notification owner, never main or an unrelated
  // guest. Host-I/O owners and real Workers keep their ordinary async wait.
  runDllCallbackOwnerSlice(owner, batchSize) {
    if (this.workerBackend || this._runningThreadHandle) return null;
    const main = this.mainInstance.exports;
    if (!main.get_dll_callback_lock) return null;
    const word = new Int32Array(this.memory.buffer, main.get_dll_callback_lock(), 1);
    if (!owner || Atomics.load(word, 0) !== owner) return null;
    for (const [handle, thread] of this.threads) {
      if (thread.state !== 'active' || !thread._dllAttachOperation ||
          !thread.instance || thread.instance.exports.get_dll_callback_owner() !== owner) continue;
      const hadWork = this._lastCooperativeRunHadWork;
      const hotFirst = this._audioPriorityNextHotFirst;
      const quantum = Math.max(1, Math.min(batchSize | 0, 10000));
      try { return this.runSlice(quantum, { onlyThreadHandle: handle, quantumSteps: quantum }); }
      finally {
        this._lastCooperativeRunHadWork = hadWork;
        this._audioPriorityNextHotFirst = hotFirst;
      }
    }
    return null;
  }

  runBudgeted(options) {
    options = options || {};
    const quantumSteps = Math.max(1, (options.quantumSteps | 0) || 1000);
    const maxTotalSteps = Math.max(quantumSteps, (options.maxTotalSteps | 0) || quantumSteps);
    return this.runSlice(maxTotalSteps, {
      quantumSteps,
      maxWallMs: Number.isFinite(options.maxWallMs) ? options.maxWallMs : 0,
      stopIfMessagePending: !!options.stopIfMessagePending,
      prioritizeAudioThreads: !!options.prioritizeAudioThreads,
      exemptTimedSleepers: !!options.exemptTimedSleepers,
      catchUpSleep: !!options.catchUpSleep,
    });
  }

  // Threads parked on the LoadLibraryA yield (reason 5). runSlice cannot serve
  // that one: the host has to read the file and relocate the image, and both
  // hosts do that asynchronously, so the load happens in the caller's own loop
  // where it can await. A worker left parked here never resumes -- the Winamp
  // NSIS installer runs its whole extraction on a worker and stops dead at the
  // first plug-in it loads.
  threadsAwaitingLoadLibrary() { return this._threadsParkedOn(5); }

  // Same for the COM in-proc server yield (reason 3): a worker whose
  // CoCreateInstance needs a DLL not yet loaded. DirectShow creates its
  // filters on its own worker thread, so Morrowind's music graph parked
  // forever at the first filter DLL that thread asked for.
  threadsAwaitingComDll() { return this._threadsParkedOn(3); }

  _threadsParkedOn(reason) {
    const out = [];
    for (const [, thread] of this.threads) {
      if (!thread.instance || thread.state === 'exited') continue;
      const e = thread.instance.exports;
      if (e.get_yield_reason && (e.get_yield_reason() | 0) === reason) out.push(thread);
    }
    return out;
  }

  // The reverse of publishWorkerGlobals: bring a worker's private thunk
  // cursor (and legacy modules' DLL count) up to main's. Every slice does this
  // on entry; a host servicing a parked worker's DLL load between slices must
  // too, or the loader appends at a stale DLL-table row and reissues thunk
  // slots main has handed out since that worker last ran.
  adoptMainGlobals(e) {
    const main = this.mainInstance && this.mainInstance.exports;
    if (!e || !main || e === main) return;
    if (!main.has_shared_dll_registry?.() && main.get_dll_count) {
      const dllCount = main.get_dll_count() | 0;
      if (e.set_dll_count) e.set_dll_count(dllCount);
      else if (e.test_set_dll_count) e.test_set_dll_count(dllCount);
    }
    if (main.get_thunk_end && main.get_num_thunks && e.get_thunk_end && e.get_num_thunks && e.sync_thunk_state) {
      const mainThunkEnd = main.get_thunk_end() >>> 0;
      const mainThunkCount = main.get_num_thunks() >>> 0;
      if ((e.get_thunk_end() >>> 0) !== mainThunkEnd || (e.get_num_thunks() >>> 0) !== mainThunkCount) {
        e.sync_thunk_state(mainThunkEnd, mainThunkCount);
      }
    }
  }

  // Publish the per-instance globals a worker can advance on its own. Guest
  // memory is shared, but the heap cursors, the thunk arena and the loaded-DLL
  // count are instance-local mutable globals, and every thread's next slice
  // copies them from main -- so work done on a worker outside runSlice has to
  // be handed back here or it is silently reverted.
  publishWorkerGlobals(e) {
    const main = this.mainInstance.exports;
    if (!e || !main) return;
    if (main.set_heap_ptr && e.get_heap_ptr) main.set_heap_ptr(e.get_heap_ptr());
    if (main.set_free_list && e.get_free_list) main.set_free_list(e.get_free_list());
    if (main.set_heap_sparse_ptr && e.get_heap_sparse_ptr) main.set_heap_sparse_ptr(e.get_heap_sparse_ptr());
    if (main.set_heap_sparse_end && e.get_heap_sparse_end) main.set_heap_sparse_end(e.get_heap_sparse_end());
    if (main.set_virtual_alloc_top && e.get_virtual_alloc_top) main.set_virtual_alloc_top(e.get_virtual_alloc_top());
    if (main.sync_thunk_state && main.get_num_thunks && e.get_num_thunks && e.get_thunk_end) {
      if ((e.get_num_thunks() >>> 0) > (main.get_num_thunks() >>> 0)) {
        main.sync_thunk_state(e.get_thunk_end() >>> 0, e.get_num_thunks() >>> 0);
      }
    }
    if (!main.has_shared_dll_registry?.() && main.get_dll_count && e.get_dll_count) {
      const workerCount = e.get_dll_count() | 0;
      if (workerCount > (main.get_dll_count() | 0)) {
        if (main.set_dll_count) main.set_dll_count(workerCount);
        else if (main.test_set_dll_count) main.test_set_dll_count(workerCount);
      }
    }
  }

  // Also check main thread for yield (WaitForSingleObject)
  async resolveMainThreadSend() {
    if (!this.workerBackend) return false;
    if (this.workerBackend._localSendFrames?.length) return false;
    const e = this.mainInstance.exports;
    if (!e.get_yield_reason || (e.get_yield_reason() | 0) !== 10) return false;
    await this.workerBackend.resolveThreadSend(this.workerBackend._localLink, {
      targetTid: e.get_send_target_tid() | 0,
      hwnd: e.get_send_hwnd() | 0, msg: e.get_send_msg() | 0,
      wparam: e.get_send_wparam() | 0, lparam: e.get_send_lparam() | 0,
      postKind: e.get_send_post_kind ? e.get_send_post_kind() | 0 : 0,
      win16Identity: e.get_send_win16_identity ? [0, 1, 2, 3].map(i => e.get_send_win16_identity(i)) : null,
    });
    return true;
  }

  _cooperativeTargetExports(win32Tid) {
    if ((win32Tid | 0) === 1) return this.mainInstance.exports;
    for (const [, thread] of this.threads) {
      if ((thread.tid | 0) === ((win32Tid | 0) - 1) && thread.state === 'active'
          && thread.instance) return thread.instance.exports;
    }
    return null;
  }

  _snapshotCooperativeSend(ex) {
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

  _restoreCooperativeSend(ex, s) {
    if (s.segments && ex.restore_thread_send_segments) ex.restore_thread_send_segments(...s.segments);
    ex.set_esp(s.esp); ex.set_ebp(s.ebp); ex.set_eax(s.eax);
    ex.set_ebx(s.ebx); ex.set_ecx(s.ecx); ex.set_edx(s.edx);
    ex.set_esi(s.esi); ex.set_edi(s.edi);
    ex.set_handler_set_eip(s.handlerSetEip); ex.set_steps(s.steps);
    ex.set_yield_state(s.yieldReason, s.yieldFlag); ex.set_eip(s.eip);
  }

  // A cooperative cross-thread send in progress is one plain record per
  // frame, never a closure, so a save point can carry it (the 'thread-sends'
  // snapshot part):
  //   { targetTid, request: {hwnd,msg,wparam,lparam,postKind}, depth,
  //     phase: 'deferred' | 'running', saved: <receiver registers>,
  //     vblankPark, nested: <the record of the send this WndProc made> }
  // _driveCooperativeSend(rec) is the one step function: it returns the
  // LRESULT once the frame finishes, or the record itself while it is parked
  // (a vertical-blank wait in the WndProc, or a nested send to a receiver
  // that is itself parked). 'deferred' is a send whose receiver was already
  // parked in another send when it arrived; it begins on a later step.
  _isCooperativeSendRecord(value) { return !!value && typeof value === 'object'; }

  _cooperativeTidOf(exports) {
    if (!exports) return 0;
    if (this.mainInstance && exports === this.mainInstance.exports) return 1;
    for (const [, thread] of this.threads) {
      if (thread && thread.instance && thread.instance.exports === exports) return (thread.tid | 0) + 1;
    }
    throw new Error('cooperative send: receiver is not a known instance');
  }

  _dispatchCooperativeSend(target, request, depth, targetTid) {
    if (!target || depth > 64) return 0;
    const rec = {
      targetTid: targetTid | 0,
      request: { hwnd: request.hwnd | 0, msg: request.msg | 0, wparam: request.wparam | 0,
        lparam: request.lparam | 0, postKind: request.postKind | 0,
        win16Identity: request.win16Identity ? request.win16Identity.slice() : null },
      depth, phase: 'deferred', saved: null, vblankPark: false, nested: null,
    };
    if (this._renderSendTargets.has(target)) return rec;
    return this._beginCooperativeSend(rec, target);
  }

  _beginCooperativeSend(rec, target) {
    const request = rec.request;
    const saved = this._snapshotCooperativeSend(target);
    if ((request.postKind | 0) === 1 && (!request.wparam || !request.lparam)) {
      const result = target.thread_send_post ? target.thread_send_post(
        request.hwnd | 0, request.msg | 0, request.wparam | 0, request.lparam | 0,
        request.postKind | 0, 0) | 0 : 0;
      this._restoreCooperativeSend(target, saved);
      return result;
    }
    const asyncDispatch = target.thread_send_begin(
      request.hwnd | 0, request.msg | 0, request.wparam | 0, request.lparam | 0, ...(request.win16Identity || [0, 0, 0, 0])) | 0;
    if (!asyncDispatch) {
      const result = target.get_eax() | 0;
      const finalResult = target.thread_send_post ? target.thread_send_post(
        request.hwnd | 0, request.msg | 0, request.wparam | 0, request.lparam | 0,
        request.postKind | 0, result | 0) | 0 : result;
      this._restoreCooperativeSend(target, saved);
      return finalResult;
    }
    rec.phase = 'running';
    rec.saved = saved;
    return this._driveCooperativeSend(rec);
  }

  _driveCooperativeSend(rec) {
    const target = this._cooperativeTargetExports(rec.targetTid);
    if (rec.phase === 'deferred') {
      if (!target) return 0;
      if (this._renderSendTargets.has(target)) return rec;
      return this._beginCooperativeSend(rec, target);
    }
    const request = rec.request;
    let result = 0;
    const park = () => { this._renderSendTargets.add(target); return rec; };
    // A vertical-blank park resumes by re-entering the parked DirectDraw call,
    // which re-tests its deadline against a clock that has moved on since.
    if (rec.vblankPark) { rec.vblankPark = false; target.clear_yield(); }
    if (rec.nested) {
      const nested = this._driveCooperativeSend(rec.nested);
      if (this._isCooperativeSendRecord(nested)) { rec.nested = nested; return park(); }
      rec.nested = null; target.complete_thread_send(nested | 0);
    }
    for (let round = 0; round < 64; round++) {
      try { target.run(1000000); } catch (_) { break; }
      const y = target.get_yield_reason ? target.get_yield_reason() | 0 : 0;
      if (y === 10) {
        const nestedTid = target.get_send_target_tid() | 0;
        const nestedTarget = this._cooperativeTargetExports(nestedTid);
        const nested = this._dispatchCooperativeSend(nestedTarget, {
          hwnd: target.get_send_hwnd() | 0, msg: target.get_send_msg() | 0,
          wparam: target.get_send_wparam() | 0, lparam: target.get_send_lparam() | 0,
          postKind: target.get_send_post_kind ? target.get_send_post_kind() | 0 : 0,
          win16Identity: target.get_send_win16_identity ? [0, 1, 2, 3].map(i => target.get_send_win16_identity(i)) : null,
        }, rec.depth + 1, nestedTid);
        if (this._isCooperativeSendRecord(nested)) { rec.nested = nested; return park(); }
        target.complete_thread_send(nested | 0);
        continue;
      }
      if (y === 13) {
        // WaitForVerticalBlank (or a vsync'd Flip) parked inside the WndProc
        // this send is running. The host resolves that park for a thread's
        // own code by re-entering the call once the vblank is due; here it
        // used to fall through to the `break` below, which abandoned the
        // dispatch and restored the receiver's interrupted context -- the
        // rest of the sender's method simply never ran. Age of Wonders II
        // switches to 1024x768 inside a Delphi TThread.Synchronize call
        // (CM_EXECPROC to main): the method waits for a vblank after building
        // the new surfaces and only then re-creates the Direct3D device, so
        // the device stayed released and Start dereferenced it through NULL.
        // Park the dispatch instead, like a render wait, and continue it.
        rec.vblankPark = true;
        return park();
      }
      if (y === 17) {
        // The WndProc called a message function while another send for this
        // same receiver is parked. That is a legal delivery point (Win32
        // nests it there too), and breaking out instead would abandon the
        // dispatch in progress.
        this.serviceIncomingSends(target, rec.depth + 1);
        continue;
      }
      if (y) break;
      if (!(target.get_eip() >>> 0)) {
        result = target.thread_send_end() | 0;
        if (target.thread_send_post) result = target.thread_send_post(
          request.hwnd | 0, request.msg | 0, request.wparam | 0, request.lparam | 0,
          request.postKind | 0, result | 0) | 0;
        break;
      }
    }
    // If a trap or unrelated blocking yield aborted this nested dispatch, keep
    // sync_msg_depth balanced before restoring the interrupted context.
    if (target.get_eip() >>> 0) target.thread_send_end();
    this._restoreCooperativeSend(target, rec.saved);
    this._renderSendTargets.delete(target);
    return result | 0;
  }

  // Win32 delivers a SendMessage from another thread only while the receiver
  // is inside a message call: GetMessage/WaitMessage (yield 7), a PeekMessage
  // or modal-loop park (15), its own outgoing SendMessage (10), or a message
  // call that stopped for exactly this (17). Anywhere else the receiver is in
  // the middle of its own code, and running a WndProc there is reentrancy no
  // real program is written to survive -- Blobby Volley's main thread was
  // inside TControlCanvas.FreeHandle, and the paint that ran there adopted
  // the HDC it had just released. Worker-backend instances never see the
  // pending flag; this is the cooperative scheduler's rule.
  _sendTargetAtMessagePoint(target) {
    const y = target.get_yield_reason ? target.get_yield_reason() | 0 : 0;
    return y === 7 || y === 10 || y === 15 || y === 17;
  }

  // Deliver every cooperative send parked for `target` -- which is now at a
  // message point -- then let the message call it stopped in run again.
  hasDeferredMainSends() {
    for (const [, t] of this.threads) if (t && t.mainSendDeferred && t.state === 'active') return true;
    return false;
  }

  serviceIncomingSends(target, depth = 0) {
    if (!target) return;
    // Sends from Worker-backend threads to the main thread wait in the
    // backend for this moment (guest-thread-host _awaitMainMessagePoint).
    // While they run, main stays parked at yield 17; the backend clears it.
    // A Worker thread's send to main is delivered by the worker scheduler's
    // next round (yield-10 branch); keep main parked at its message call
    // until then.
    if (this.workerBackend && this.mainInstance && target === this.mainInstance.exports &&
        this.hasDeferredMainSends()) return;
    if (target.set_incoming_send_pending) target.set_incoming_send_pending(0);
    const senders = [];
    const consider = ex => {
      if (ex && ex !== target && ex.get_yield_reason && (ex.get_yield_reason() | 0) === 10 &&
          this._cooperativeTargetExports(ex.get_send_target_tid() | 0) === target) senders.push(ex);
    };
    consider(this.mainInstance && this.mainInstance.exports);
    for (const [, thread] of this.threads) {
      if (thread && thread.state === 'active' && thread.instance) consider(thread.instance.exports);
    }
    for (const sender of senders) {
      if (depth > 0 && this._renderSendContinuations.has(sender)) continue;
      this.resolveCooperativeThreadSend(sender);
    }
    // Sends from another process's thread (test/run.js: ProcessDesktop.serviceSends).
    if (this.processSendDeliver && depth === 0) this.processSendDeliver(target);
    if ((target.get_yield_reason() | 0) === 17 && !this._renderSendTargets.has(target)) {
      target.clear_yield();
    }
  }

  resolveCooperativeThreadSend(sender) {
    if (!sender || !sender.get_yield_reason || (sender.get_yield_reason() | 0) !== 10) return false;
    if ((sender.get_send_target_tid() | 0) < 0 && this.processSendRoute) {
      const r = this.processSendRoute({ tid: this._cooperativeTidOf(sender), hwnd: sender.get_send_hwnd() >>> 0,
        msg: sender.get_send_msg() >>> 0, wparam: sender.get_send_wparam() >>> 0, lparam: sender.get_send_lparam() >>> 0 });
      if (!r || !r.done) return false;
      if (r.lastError) sender.set_last_error(r.lastError);
      sender.complete_thread_send(r.result | 0);
      return true;
    }
    const pending = this._renderSendContinuations.get(sender);
    const targetTid = sender.get_send_target_tid() | 0;
    const target = this._cooperativeTargetExports(targetTid);
    if (!pending && target && target.set_incoming_send_pending &&
        !this._sendTargetAtMessagePoint(target)) {
      // Not deliverable yet: leave the sender parked and ask the receiver's
      // next message call to stop for it.
      target.set_incoming_send_pending(1);
      const waits = (this._sendParkRounds.get(sender) || 0) + 1;
      this._sendParkRounds.set(sender, waits);
      if (waits === 20000) {
        // A receiver that never reaches a message call deadlocks here exactly
        // as it would on Windows (e.g. WaitForSingleObject on the sender).
        // Say so once rather than hang in silence.
        this._log(`[ThreadManager] SendMessage 0x${(sender.get_send_msg() >>> 0).toString(16)} ` +
          `to hwnd 0x${(sender.get_send_hwnd() >>> 0).toString(16)} has waited ${waits} rounds: ` +
          `receiver tid ${sender.get_send_target_tid() | 0} is at yield ` +
          `${target.get_yield_reason() | 0} eip=0x${(target.get_eip() >>> 0).toString(16)}, not in a message call`);
      }
      return false;
    }
    this._sendParkRounds.delete(sender);
    const result = pending ? this._driveCooperativeSend(pending) : this._dispatchCooperativeSend(target, {
      hwnd: sender.get_send_hwnd() | 0, msg: sender.get_send_msg() | 0,
      wparam: sender.get_send_wparam() | 0, lparam: sender.get_send_lparam() | 0,
      postKind: sender.get_send_post_kind ? sender.get_send_post_kind() | 0 : 0,
      win16Identity: sender.get_send_win16_identity ? [0, 1, 2, 3].map(i => sender.get_send_win16_identity(i)) : null,
    }, 0, targetTid);
    if (this._isCooperativeSendRecord(result)) {
      this._renderSendContinuations.set(sender, result);
      return false;
    }
    this._renderSendContinuations.delete(sender);
    sender.complete_thread_send(result | 0);
    return true;
  }

  // True while a main-thread Sleep(n) has not run out on the guest clock.
  // Synchronize help interruption bookkeeping before reading its deadline.
  isMainSleeping(observe) {
    this._syncMainHelpCallback();
    if (!observe) return !!this._mainSleepUntil && this._waitNow() < this._mainSleepUntil;
    // Capture the exact comparison operands, including short-circuiting when
    // no deadline exists. Never spend a second scheduler clock read.
    let now = null, deadline = this._mainSleepUntil;
    const sleeping = !!this._mainSleepUntil &&
      (now = this._waitNow()) < (deadline = this._mainSleepUntil);
    observe({ now, deadline, sleeping });
    return sleeping;
  }

  // Guest ms left on a main-thread Sleep, or 0. The headless runner uses it
  // to move its clock straight to the deadline when no other guest thread
  // could have used the idle batches.
  mainSleepRemaining() {
    return this.isMainSleeping() ? this._mainSleepUntil - this._waitNow() : 0;
  }

  hasLiveThreads() {
    for (const t of this.threads.values()) if (t && t.state !== 'exited') return true;
    return false;
  }

  // Sleep is a slice yield rather than a Win32 wait yield, so it leaves
  // yield_reason at zero. Workers consume the same sleep_yielded flag in
  // runSlice(); the main instance needs an equivalent guest-clock gate.
  // Without it Sleep(10) resumes on the next MessageChannel task, which can
  // let shutdown polling observe a worker-owned queue between mutations.
  // Consume main's flag into a deadline. Call it wherever the host decides
  // whether main may run again, not only at the end of a batch: the CLI
  // re-runs main between cooperative thread slices, and Red Alert's
  // Sleep(1000) after timeSetEvent (which starts the timer thread) resumed on
  // the very next slice, saw no timer tick and reported a timer error.
  noteMainSleep() {
    this._syncMainHelpCallback();
    const e = this.mainInstance.exports;
    if (e.get_sleep_yielded && e.get_sleep_yielded()) {
      const sleepMs = e.get_sleep_timeout ? (e.get_sleep_timeout() >>> 0) : 0;
      this._mainSleepUntil = sleepMs ? (this._strictServiceTime && e.get_service_run_end_ms
        ? e.get_service_run_end_ms() : this._sleepNow()) + sleepMs : 0;
    }
  }

  _syncMainHelpCallback() {
    const e = this.mainInstance.exports;
    if (!e.get_help_macro_suspended_token) return;
    if ((e.get_yield_reason() | 0) === 2) {
      // Termination discards the interrupted wait; it must never be revived.
      this._mainHelpCallbackState = null;
      return;
    }
    let state = this._mainHelpCallbackState;
    if (state && (state.exports !== e || state.root !== e.null_diag_root())) {
      this._mainHelpCallbackState = state = null;
    }
    if (state) e.null_diag_token(); // rejects retired roots before restoration
    const token = e.get_help_macro_suspended_token();
    if (token && !state) {
      const names = ['_mainSleepUntil', '_mainWaitStartedAt', '_mainWaitPolls', '_mainWaitState'];
      this._mainHelpCallbackState = { exports: e, root: e.null_diag_root(),
        fields: names.map(name => ({
          name, present: Object.prototype.hasOwnProperty.call(this, name), value: this[name],
        })) };
      this._mainSleepUntil = this._mainWaitStartedAt = this._mainWaitPolls = 0;
      this._mainWaitState = { waitStartedAt: 0, waitPolls: 0 };
    } else if (!token && state) {
      for (const { name, present, value } of state.fields) {
        if (present) this[name] = value;
        else delete this[name];
      }
      this._mainHelpCallbackState = null;
    }
  }

  // Admission holds the main guest stopped across these owner calls. The
  // yielded getter consumes a flag: read it once, and do not probe timeout
  // or the scheduler clock unless this observation actually saw a Sleep.
  async noteMainSleepOwned(owner, slice) {
    // Worker slices consume the flag before replying. Never query it again
    // instead of recording the already observed sleep from that exact slice.
    if (slice !== undefined) {
      if (!slice || typeof slice.sleepYielded !== 'boolean' ||
          !Number.isInteger(slice.sleepMs) || slice.sleepMs < 0 || slice.sleepMs > 0xffffffff)
        throw new Error('invalid main Worker sleep observation');
      if (slice.sleepYielded) this._mainSleepUntil = slice.sleepMs ? this._sleepNow() + slice.sleepMs : 0;
      return;
    }
    // A local owner is mainInstance: keep noteMainSleep's help-interruption
    // bookkeeping and strict service-time deadline base on this path too.
    if (owner.kind === 'local') this._syncMainHelpCallback();
    if (await owner.optionalCall('get_sleep_yielded')) {
      const sleepMs = (await owner.optionalCall('get_sleep_timeout')) >>> 0;
      const serviceEnd = sleepMs && this._strictServiceTime
        ? await owner.optionalCall('get_service_run_end_ms') : undefined;
      this._mainSleepUntil = sleepMs ? (serviceEnd !== undefined ? serviceEnd : this._sleepNow()) + sleepMs : 0;
    }
  }

  async checkMainMessageWaitOwned(owner) {
    if (this.workerBackend?._localSendFrames?.length) return true;
    if (owner.kind === 'local' && this._renderSendTargets.has(this.mainInstance.exports)) return true;
    const now = this._waitNow();
    await this.noteMainSleepOwned(owner);
    if (this._mainSleepUntil) {
      if (now < this._mainSleepUntil) return true;
      this._mainSleepUntil = 0;
    }
    // Host input is only an indication; native resumption still checks the
    // frame on its owner. The Worker command also checks callback reservations.
    const result = await owner.resumeMessageWait(this._hasPendingMessage(null));
    if (!result || typeof result !== 'object') throw new Error('invalid main message-wait reply');
    if (result.resumed) {
      this._mainWaitPolls = 0; this._mainWaitStartedAt = 0;
      return false;
    }
    this._mainWaitPolls = (this._mainWaitPolls || 0) + 1;
    return true;
  }

  // Synchronous twins of noteMainSleepOwned / checkMainMessageWaitOwned for a
  // LOCAL owner, whose every call is a plain export call. The CLI batch loop
  // uses them so a settled answer does not suspend its (very large) async
  // frame. Same owner calls in the same order as the async versions; keep
  // each in step with its twin.
  noteMainSleepLocal(owner) {
    if (owner.kind !== 'local') throw new Error('noteMainSleepLocal needs a local owner');
    this._syncMainHelpCallback();
    if (owner.optionalCall('get_sleep_yielded')) {
      const sleepMs = owner.optionalCall('get_sleep_timeout') >>> 0;
      const serviceEnd = sleepMs && this._strictServiceTime
        ? owner.optionalCall('get_service_run_end_ms') : undefined;
      this._mainSleepUntil = sleepMs ? (serviceEnd !== undefined ? serviceEnd : this._sleepNow()) + sleepMs : 0;
    }
  }

  checkMainMessageWaitLocal(owner) {
    if (owner.kind !== 'local') throw new Error('checkMainMessageWaitLocal needs a local owner');
    if (this.workerBackend?._localSendFrames?.length) return true;
    if (this._renderSendTargets.has(this.mainInstance.exports)) return true;
    const now = this._waitNow();
    this.noteMainSleepLocal(owner);
    if (this._mainSleepUntil) {
      if (now < this._mainSleepUntil) return true;
      this._mainSleepUntil = 0;
    }
    const result = owner.resumeMessageWait(this._hasPendingMessage(null));
    if (!result || typeof result !== 'object') throw new Error('invalid main message-wait reply');
    if (result.resumed) {
      this._mainWaitPolls = 0; this._mainWaitStartedAt = 0;
      return false;
    }
    this._mainWaitPolls = (this._mainWaitPolls || 0) + 1;
    return true;
  }

  checkMainYield() {
    if (this.workerBackend?._localSendFrames?.length) return true;
    const e = this.mainInstance.exports;
    if (this._renderSendTargets.has(e)) return true;
    const now = this._waitNow();
    this.noteMainSleep();
    if (this._mainSleepUntil) {
      if (now < this._mainSleepUntil) return true;
      this._mainSleepUntil = 0;
    }
    const yr = e.get_yield_reason();
    if (yr === 10) {
      return !this.resolveCooperativeThreadSend(e);
    }
    if (yr === 17) {
      // The main thread's message call stopped for a send another thread
      // parked on it; deliver it here, then that call runs again.
      this.serviceIncomingSends(e);
      return (e.get_yield_reason() | 0) !== 0;
    }
    if (yr === 9) {
      // Blocked on a critical section another guest thread holds. Clear it so the
      // call is re-entered next batch, by which time the caller has given the
      // other threads a turn. Never spin in WAT for this: the holder may be
      // parked in Atomics.wait for a host import only this thread can serve.
      //
      // A safety net as things stand — the guest's main thread does not park
      // (see $handle_EnterCriticalSection) — and cheap enough to keep so that a
      // change to that rule degrades instead of hanging.
      e.clear_yield();
      return false;
    }
    if (yr === 7) {
      if (!this._hasPendingMessage(e)) {
        this._mainWaitPolls = (this._mainWaitPolls || 0) + 1;
        return true;
      }
      this._mainWaitPolls = 0;
      this._mainWaitStartedAt = 0;
      // Read the resume address straight off the guest stack. NOT
      // _readWaitReturnAddress(): that helper treats "retAddr is outside
      // [get_code_start, get_code_end)" as evidence of a garbage stack and
      // re-derives the address by scanning dbg_prev_eip for a call opcode.
      // Those bounds cover the EXE image only, so a message wait that returns
      // into a loaded DLL -- which is the normal case for an MFC app, whose
      // pump lives in mfc42.dll -- looks garbage and gets rewritten to the
      // wrong instruction. The message-wait path always has a real return
      // address at [esp], so it needs no recovery heuristic.
      const retAddr = e.guest_read32 ? e.guest_read32(e.get_esp()) : 0;
      const parked = e.get_eip();
      if (e.resume_message_wait && (e.resume_message_wait() | 0)) {
        // A message that entered a USER hook (WH_KEYBOARD) owns EIP.
        if (e.get_eip() === parked) e.set_eip(retAddr);
      } else {
        return true;
      }
      return false;
    }
    if (yr === 9) {
      // As with a worker, retry the same import thunk. Returning false lets
      // the caller execute one main slice; if still contended it immediately
      // yields again and workers get the rest of the scheduler turn.
      e.clear_yield();
      this._mainWaitPolls = (this._mainWaitPolls || 0) + 1;
      return false;
    }
    if (yr !== 1) return false; // not waiting
    if (e.apc_wake_wait && (e.apc_wake_wait() | 0)) {
      // Alertable wait with a user APC queued to main: run it (see runSlice).
      this._mainWaitPolls = 0;
      this._mainWaitStartedAt = 0;
      return false;
    }

    const waitHandle = e.get_wait_handle();
    const waitHandlesPtr = e.get_wait_handles_ptr ? e.get_wait_handles_ptr() : 0;
    const waitAll = e.get_wait_all ? !!e.get_wait_all() : false;
    const waitTimeout = e.get_wait_timeout ? (e.get_wait_timeout() >>> 0) : 0xFFFFFFFF;
    const waitStackBytes = e.get_wait_stack_bytes ? (e.get_wait_stack_bytes() | 0) : (waitHandlesPtr ? 20 : 12);
    let result;
    const authorityWait = !waitHandlesPtr && waitStackBytes === 12 &&
      this._issuedAuthorityEvents.has(waitHandle >>> 0);
    const msgMask = this._waitMsgMask(e);
    if (authorityWait) {
      result = this._resolveAuthorityWait(waitHandle, waitTimeout, 1);
      if (result === null) return true;
    } else if (msgMask) {
      result = this._pollMsgWait(e, waitHandle, waitHandlesPtr, waitAll, msgMask, 1, true);
    } else if (waitStackBytes === 24 && !waitHandlesPtr) {
      result = this._hasMessage && this._hasMessage() ? waitHandle : 0xFFFF;
    } else if (waitHandlesPtr) {
      result = this.waitMultiple(waitHandle, waitHandlesPtr, waitAll, 0, 1);
    } else {
      result = this.waitSingle(waitHandle, 0, 1);
    }
    if (!authorityWait && (result === 0xFFFF || result === 0x102)) {
      const syncIdx = waitHandlesPtr ? -1 : this._getSyncIdx(waitHandle);
      if (
        !this.hasActiveThreads() &&
        waitTimeout === 0xFFFFFFFF &&
        syncIdx >= 0 &&
        this.syncView[syncIdx * 4 + 1] === 1
      ) {
        result = 0;
      } else if (waitTimeout !== 0 && waitTimeout !== 0xFFFFFFFF) {
        // A bounded wait whose object nothing can signal is already decided:
        // only guest code sets these, the main thread is the guest code, and
        // it is blocked here. Sitting out the timeout in wall-clock costs the
        // app exactly that long and cannot change the answer. Age of Empires
        // II waits 5000ms on a count-1 semaphore it has already taken (its
        // "am I the only instance" probe) before it will start.
        const nativeProcess = this._nativeProcessWait(waitHandle, waitHandlesPtr, waitStackBytes);
        // Not a message-aware wait: input, a timer or a paint can still end it.
        if (!msgMask && !nativeProcess && !this._treeEventWait(waitHandle, waitHandlesPtr) && !this._strictServiceTime && !this.hasActiveThreads()) {
          result = 0x102;
          this._mainWaitPolls = 0;
          this._mainWaitStartedAt = 0;
          const retAddr = this._completeWait(e, result, waitStackBytes);
          if (this._traceThread) {
            this._log(`[ThreadManager] Main wait on 0x${waitHandle.toString(16)} timed out early ` +
              `(nothing can signal it), ret=0x${retAddr.toString(16)}`);
          }
          return false;
        }
        // `this._waitNow`, not `Date.now`: the host supplies the clock, and the
        // CLI's is the batch counter. Every other timed decision here already
        // uses it (`thread.sleepUntil` above), and so does the clock the guest
        // itself reads — so measuring this one wait against the wall left the
        // two incoherent, a 5s wait advancing the guest's own GetTickCount by
        // millions of milliseconds. It is also the last real-clock read that
        // can change control flow, and so the last thing making a headless run
        // depend on machine load.
        const now = nativeProcess ? this._nativeProcessNow() : this._waitNow();
        if (!this._mainWaitStartedAt) this._mainWaitStartedAt = !nativeProcess && this._strictServiceTime
          ? Math.max(Number.MIN_VALUE, e.get_service_run_end_ms ? e.get_service_run_end_ms() : now) : now;
        // The clock is not the only thing a bounded wait is measured against.
        // A poll here is one host batch, and the CLI's clock charges 200ms to
        // each one -- so a 255ms wait expires after two batches, which is a
        // couple of hundred thousand guest instructions. The same wait on the
        // hardware this code was written for bought its worker something like
        // a hundred million. Storm's MPQ reader is exactly that shape: it
        // waits 255ms for three decompression jobs, we hand it 1.3 batches,
        // it collects 16 of 32 sectors, ignores the WAIT_TIMEOUT and reports
        // the short read as EOF -- and Diablo's menu art comes out half
        // decoded and black below the seam.
        //
        // So while a runnable thread could still signal the object, also
        // require a floor of polls before calling time. Nothing is lost when
        // the work does finish: the wait returns the moment the object is
        // signalled, several branches above. The floor only costs batches on
        // an object that was never going to be signalled, and the
        // `!hasActiveThreads()` case above already takes the fast exit out of
        // that. Bounded above so a livelock still terminates.
        // A message-aware wait is a pump's idle wait, not a worker's result
        // being collected: its deadline is the guest's, with no poll floor.
        const minPolls = msgMask || nativeProcess || this._strictServiceTime ? 0 : Math.min(1024, Math.max(4, waitTimeout));
        if ((now - this._mainWaitStartedAt) >= waitTimeout
          && (this._mainWaitPolls || 0) >= minPolls) {
          result = 0x102;
        } else {
          this._mainWaitPolls = (this._mainWaitPolls || 0) + 1;
          return true;
        }
      } else {
        this._mainWaitPolls = (this._mainWaitPolls || 0) + 1;
        return true; // still waiting
      }
    }
    this._mainWaitPolls = 0;
    this._mainWaitStartedAt = 0;

    // Signaled — complete the wait call.
    const retAddr = this._completeWait(e, result, waitStackBytes);
    // This is a per-completion event, not lifecycle information. Storm's
    // preload queue satisfies thousands of waits, so logging it by default
    // turns normal browser startup into a console-I/O benchmark. Worker wait
    // completions already obey the same trace-only policy above.
    if (this._traceThread) {
      this._log(`[ThreadManager] Main thread resumed from wait, handle=0x${waitHandle.toString(16)} ret=0x${retAddr.toString(16)}`);
    }
    return false;
  }

  // Read only: a deadline is evidence of progress only when its remainder
  // decreases between scheduler observations. Merely having a finite timeout
  // must not hide a frozen clock or a wait that never completes when due.
  mainFiniteWaitRemaining() {
    const e = this.mainInstance.exports;
    if (e.get_yield_reason() !== 1 || !this._mainWaitStartedAt || !this._mainWaitPolls) return null;
    const timeout = e.get_wait_timeout() >>> 0;
    if (!timeout || timeout === 0xFFFFFFFF) return null;
    const nativeProcess = this._nativeProcessWait(e.get_wait_handle(),
      e.get_wait_handles_ptr?.() || 0, e.get_wait_stack_bytes?.() || 12);
    const now = nativeProcess ? this._nativeProcessNow() : this._waitNow();
    const remaining = this._mainWaitStartedAt + timeout - now;
    return Number.isFinite(remaining) && remaining > 0 ? remaining : null;
  }

  // ms until a GetQueuedCompletionStatus park can end by itself: Infinity with
  // no timeout, 0 when it should re-enter now or is another kind of yield 9.
  _iocpWaitLeft(e) {
    const left = e?.iocp_wait_left ? e.iocp_wait_left() | 0 : 0;
    return left < 0 ? Infinity : left;
  }

  // Called after runSlice, not as a replacement for its wait checks. A live
  // thread blocked on an event is not runnable work. Do not probe waitSingle
  // here: doing so would consume auto-reset events/semaphores a second time.
  // Require a no-work scheduler pass and already-observed waits; unfamiliar
  // yields and true Worker instances remain conservative (no host sleep).
  serviceIdleDelay() {
    if (this._pendingThreads.some(t => !(t.suspendCount > 0))) return 0;
    const now = this._waitNow();
    let delay = Infinity;
    const frame = (e, sleepUntil, startedAt, observed, parked) => {
      if (sleepUntil > now) return sleepUntil - now;
      const reason = parked ? 1 : e?.get_yield_reason();
      if (reason === 1) {
        if (!observed) return 0;
        if (this._nativeProcessWait(parked ? parked.waitHandle : e.get_wait_handle(),
            parked ? parked.waitHandlesPtr : e.get_wait_handles_ptr?.() || 0,
            parked ? parked.waitStackBytes : e.get_wait_stack_bytes?.() || 12)) return 4;
        const timeout = parked ? parked.waitTimeout >>> 0 : e.get_wait_timeout() >>> 0;
        // A parked MsgWait also ends on a queued message or a due timer.
        const msgMask = parked ? ((parked.waitMsgMask >>> 0) & 0x80000000 ? parked.waitMsgMask >>> 0 : 0)
          : this._waitMsgMask(e);
        if (msgMask && e?.msgwait_ready && (e.msgwait_ready(msgMask & 0xFFFF) | 0)) return 0;
        const due = msgMask && e?.next_timer_due_ms ? e.next_timer_due_ms() | 0 : -1;
        if (timeout === 0xFFFFFFFF) return due >= 0 ? due : Infinity;
        const left = startedAt ? Math.max(0, startedAt + timeout - now) : 0;
        return due >= 0 ? Math.min(left, due) : left;
      }
      if (reason === 7 || reason === 15) {
        if (e && this._hasPendingMessage(e)) return 0;
        const due = e?.next_timer_due_ms ? e.next_timer_due_ms() | 0 : -1;
        return due >= 0 ? due : 1; // next observable millisecond for an empty poll
      }
      if (reason === 13 || reason === 14) {
        const due = reason === 13 ? e.get_vblank_deadline_ms() : e.get_spin_deadline_ms();
        return Math.max(0, (due >>> 0) + 1 - now);
      }
      if (reason === 9) return this._iocpWaitLeft(e);
      return 0; // unknown, asynchronous, or runnable: never speculate
    };
    // Main parked in a guest-clock named wait (snapshot session, see
    // waitSingle): only its deadline or this process can end it.
    const named = this._authorityWaits?.get(1);
    // A completed main has no runnable frame or future guest deadline. Its
    // retained yield-2 sentinel must not freeze sleeping live siblings.
    if (this._mainThreadState.state !== 'exited') delay = Math.min(delay, named?.local && named.result === undefined &&
      this.mainInstance.exports.get_yield_reason() === 1 ? Math.max(0, named.deadline - now)
      : frame(this.mainInstance.exports, this._mainSleepUntil, this._mainWaitStartedAt, this._mainWaitPolls > 0));
    for (const t of this.threads.values()) {
      if (t.state === 'exited' || t.suspendCount > 0) continue;
      if (t.inFlight || t.freeRunPending || t.importRetryPreparing || t.grantedWait ||
          t.link?._waveOffer || t.link?.threadSendDepth > 0) return 0;
      if (this.workerBackend) {
        // A completed Worker wait was already polled by its owner. This hint
        // must not consume an event/grant or wake a parked guest frame.
        if (t.parkedWaitDone) return 0;
        if (t.lastYield === 7 && !t.parkedWait) {
          if (this._hasMessage?.()) return 0;
          delay = Math.min(delay, Math.max(0, t.serviceMessageDeadline - now));
          continue;
        }
        delay = Math.min(delay, frame(null, t.sleepUntil, t.waitStartedAt,
          !!t.parkedWait, t.parkedWait));
      } else {
        delay = Math.min(delay, frame(t.instance?.exports, now + this._sleepRemaining(t, now),
          t.waitStartedAt, t.waitPolls > 0));
      }
    }
    return delay;
  }

  parkedThreadDelay(capMs) {
    if (this.workerBackend || this._lastCooperativeRunHadWork !== false) return 0;
    if (this._pendingThreads.some(t => !(t.suspendCount > 0))) return 0;
    const now = this._waitNow();
    let delay = capMs;
    for (const [, t] of this.threads) {
      if (t.state !== 'active' || t.suspendCount > 0) continue;
      const remaining = this._sleepRemaining(t, now);
      if (remaining > 0) {
        delay = Math.min(delay, remaining);
        continue;
      }
      const e = t.instance && t.instance.exports;
      if (!e || !(t.waitPolls > 0)) return 0;
      const reason = e.get_yield_reason();
      if (reason === 1) {
        if (this._nativeProcessWait(e.get_wait_handle(), e.get_wait_handles_ptr?.() || 0,
            e.get_wait_stack_bytes?.() || 12)) { delay = Math.min(delay, 4); continue; }
        const named = this._authorityWaits && this._authorityWaits.get((t.tid | 0) + 1);
        if (named && (e.get_wait_handle() >>> 0) === named.handle) {
          // No local Set notification exists for an external producer. Bound
          // idle polling without consuming a signal in this scheduling hint.
          delay = Math.min(delay, 4);
          continue;
        }
        const timeout = e.get_wait_timeout() >>> 0;
        const msgMask = this._waitMsgMask(e);
        if (msgMask) {
          // A parked MsgWait: a queued message ends it now, a timer when due.
          if (e.msgwait_ready && (e.msgwait_ready(msgMask & 0xFFFF) | 0)) return 0;
          const due = e.next_timer_due_ms ? e.next_timer_due_ms() | 0 : -1;
          if (due >= 0) delay = Math.min(delay, due);
        }
        if (timeout !== 0xFFFFFFFF) {
          if (!timeout || !t.waitStartedAt) return 0;
          delay = Math.min(delay, t.waitStartedAt + timeout - now);
        }
      } else if (reason === 7) {
        if (this._hasPendingMessage(e)) return 0;
        const due = e.next_timer_due_ms ? e.next_timer_due_ms() | 0 : -1;
        if (due >= 0) delay = Math.min(delay, due);
      } else if (reason === 9) {
        const left = this._iocpWaitLeft(e);
        if (left <= 0) return 0;
        delay = Math.min(delay, left);
      } else return 0;
    }
    return Math.max(0, Math.min(capMs, delay));
  }

  // Worker free-run (host arm f): how long the host step may park before some
  // guest thread needs it. A thread mid-slice re-dispatches itself when the
  // slice ends (FREE_RUN_STEP_STALE_MS outlasts any park), and a suspended one
  // is woken through onRunnable when resumed, so neither bounds the park. One
  // waiting out a page-side Sleep or WaitFor* does, to its deadline; one that
  // is runnable and idle, or still spawning, needs the step now (0).
  freeRunParkBound(capMs) {
    if (!this.workerBackend || !this.workerFreeRun || this.serialSlices) return 0;
    if (this._pendingThreads.some(t => !(t.suspendCount > 0))) return 0;
    const now = this._waitNow();
    let delay = capMs;
    for (const [, t] of this.threads) {
      if (t.state !== 'active') continue;
      if (!t.link) return 0;
      if (t.inFlight || t.freeRunPending || t.importRetryPreparing || t.suspendCount > 0) continue;
      if (t.importRetryAt && this._now() < t.importRetryAt) {
        delay = Math.min(delay, t.importRetryAt - this._now());
        continue;
      }
      if (t.netWaitUntil && this._now() < t.netWaitUntil) {
        delay = Math.min(delay, t.netWaitUntil - this._now());
        continue;
      }
      if (t.sleepUntil && now < t.sleepUntil) {
        delay = Math.min(delay, t.sleepUntil - now);
        continue;
      }
      if (t.parkedCriticalSection) {
        if (!this._criticalSectionBlocked(t)) return 0;
        continue;
      }
      if (t.parkedWait) {
        // A live thread is not necessarily runnable. Treating an unsatisfied
        // event wait as work made an idle GetMessage main thread spin through
        // thousands of empty Worker slices per second (Collapse Crunch).
        // Reuse the scheduler poll: it retains a consumed auto-reset signal in
        // parkedWaitDone until _runWorkerThread completes that exact wait.
        if (this._pollParkedWait(t)) return 0;
        if (this._nativeProcessWait(t.parkedWait.waitHandle, t.parkedWait.waitHandlesPtr,
            t.parkedWait.waitStackBytes || 12)) { delay = Math.min(delay, 4); continue; }
        const named = this._authorityWaits && this._authorityWaits.get((t.tid | 0) + 1);
        if (named && (t.parkedWait.waitHandle >>> 0) === named.handle) {
          delay = Math.min(delay, 4);
          continue;
        }
        const timeout = t.parkedWait.waitTimeout >>> 0;
        if (timeout !== 0xFFFFFFFF) {
          if (!timeout || !t.waitStartedAt) return 0;
          delay = Math.min(delay, t.waitStartedAt + timeout - now);
        }
        continue;
      }
      return 0;
    }
    return Math.max(0, Math.min(capMs, delay));
  }

  // Is any spawned thread parked on a lazy-read fill that is still in flight?
  // A host whose batch loop is otherwise synchronous (test/run.js) must give
  // the event loop a turn for that fill to land.
  _fillIoRead(vfs, pending) {
    return this._fillIoReadHook ? this._fillIoReadHook(vfs, pending) : vfs.fillPendingRead(pending);
  }

  hasIoFillInFlight() {
    for (const thread of this.threads.values()) if (thread && thread.ioFill) return true;
    return false;
  }

  hasActiveThreads() {
    for (const [, t] of this.threads) {
      if (t.state === 'active' && !(t.suspendCount > 0)) return true;
    }
    return this._pendingThreads.some(thread => !(thread.suspendCount > 0));
  }
}

// These paths write shared bytes outside interpreter exports. Their callers
// need no new rendezvous or scheduling decision: only the observer is gated.
for (const name of ['spawnPending', '_zeroGuestRange', 'createThread', 'snapshotThreads']) {
  const method = ThreadManager.prototype[name];
  ThreadManager.prototype[name] = function(...args) {
    const epoch = this.writerObservation;
    if (!epoch || (name === 'spawnPending' && !this._pendingThreads.length)) return method.apply(this, args);
    return (_threadRenderObservation || globalThis.RenderWorker).observeHostWrite(epoch, method, this, args);
  };
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { ThreadManager, cliProcessBirthKey };
} else if (typeof window !== 'undefined') {
  window.ThreadManager = ThreadManager;
}
