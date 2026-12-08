# Process lifecycle: states, transitions, ownership

This is the one page that says, for a running guest process, **what state each
moving part is in, which function moves it, who owns which resource, and what
stop does in every state.** Each transition cites `file:function`, and line
numbers are approximate. Detailed designs already exist for some pieces; this
page indexes them instead of repeating them (see [Fragments](#fragments-indexed-not-repeated)).

The process has five lifecycles, and teardown runs through them in a fixed order:

```
 launcher ctx ──cancel──▶ stop() ──▶ guest runtime retired ──▶ render manager retired ──▶ memory released
 (§4)                    (§1)        (§2: every Worker)        (§3: every endpoint,      (§5)
                                                                 one native heap handoff)
```

A later stage never starts until the earlier one has **succeeded**. If any
retirement fails or times out, the 512 MiB `WebAssembly.Memory` is deliberately
kept and the failure is logged. Memory a Worker might still write is never
freed (see [Pinned memory](#pinned-memory-the-failure-state)).

## 1. Main guest thread: cooperative run / yield / exit

The host object is `WineAssembly` (`host.js`). In the cooperative mode the main
guest thread runs in slices on the page's (or the main Worker's) event loop.

| State | Flags | Entered by | Owns |
|---|---|---|---|
| constructed | `running=false`, `_stopped=false` | `host.js:constructor` | nothing guest-side |
| initialized | `memory`, `instance`, `hostCtx` set | `host.js:init` (≈3277) | the Memory, the instance, import closures (`_hostImports`, `_mainImports`), `hostCtx`, `threadManager` |
| running | `running=true` | `host.js:run` (≈7949) sets `running=true`, `_stopped=false`, then calls `step` | the step chain (`_stepPort` MessageChannel or `_stepTimeoutId`), scheduled by `host.js:_scheduleStep` |
| yielded | `$yield_reason != 0` | WAT sets `$yield_reason` and returns from the slice | the async work named by the reason (below) |
| parked | local in `step` | `ThreadManager.checkMainYield` (`lib/thread-manager.js` ≈5133) returns true, or yield 12/14/15 | same; the next step is delayed by `host.js:_parkedSleepMs` |
| hidden-paused | `_pausedStep` | `host.js:_maybePauseForHidden` | nothing scheduled until the page is visible again |
| stopped | `_stopped=true`, `running=false` | `host.js:stop` (≈5673) | the Memory is still referenced, retirement is in flight |
| released | `memory=null`, `instance=null` | `host.js:_releaseGuestMemory` (≈5865) | nothing |

**Yields.** `$yield_reason` is declared in `src/01-header.wat` with its codes
listed. The step closure in `host.js:run` dispatches each one:

| Code | Meaning | Serviced by |
|---|---|---|
| 1, 10, 17 | waiting / cross-thread send / incoming send | `ThreadManager.checkMainYield` |
| 3 | COM DLL load | `await handleComDllLoad()` |
| 5 | LoadLibrary | `await handleLoadLibrary()` |
| 8 | network wait | `clear_yield` + `vlan_pump` |
| 9 | critical-section wait | `clear_yield` |
| 12 | I/O wait | `host.js:_pollMainIo` |
| 13 | vblank | `host.js:_awaitVblank`, then `clear_yield` |
| 14, 15 | clock / PeekMessage spin | `clear_yield` + parked sleep |
| 18 | Win16 guest request (LoadLibrary-shaped) | `ProcessBoot.serviceLoadLibraryYieldSync` (`lib/process-boot.js`) |

Three codes are missing from the header comment. Yield 18 is set by
`$win16_guest_request_begin` and yield 19 by `$win16_nested_request_begin`, both
in `src/09e-win16-api.wat`. Yield 23 is set by `$com_interface_bridge`
(`src/09a7b-ole.wat`) and is serviced from the worker
(`lib/com-interface-runtime.js`). Nothing in `src/` sets yield 4 (help_load).
The cooperative step has no branch for yields 6, 19 or 23; the threaded loop
`host.js:_runThreaded` handles yield 6.

**Exits.** Every way out ends in `host.js:stop`:

- ExitProcess: host import `exit` (`lib/host-imports.js`) → `ctx.onExit` → `stop()`. The step loop then sees `!running`. The cooperative step never checks yield 2 itself.
- EIP 0 with no yield ("Program exited") → `stop()`.
- Trap: the step's catch calls `onFatal`, then `stop()`.
- Last top-level window closed: `host.js:_checkLastWindowStop`.
- WAT applet: `wat_app_pump` returns false.
- Threaded mode (`host.js:_runThreaded`): "Program exited (worker)", a trap, or an unsupported yield.

**`stop(options)`** (`host.js:stop`). This is the only legal transition into
*stopped*. It is idempotent in effect and runs these steps in order:

1. Cancel D3DIM GPS observation and the publication join.
2. Purge input, mark `_processObject.exited`, retire `_processSendEndpoint`.
3. Abort `_manifestAssetAbort`.
4. Present the last frame, cancel rAF, set `running=false`, close `_stepPort`/`_stepListenPort`.
5. Cancel vblank, visibility and input listeners.
6. Set `_stopped=true`.
7. `vfs.closeAllDiskHandles`.
8. `_stopGuestRuntime()` (§2).
9. Audio cleanup, renderer window removal, `onStopped`.
10. Memory release (§5): at once with `{releaseNow:true}`, otherwise a `setTimeout(0)` that releases only if the host is still `_stopped`.

The CLI (`test/run.js`) has no `window` and never releases memory: the process
exits instead.

**Caveat.** `run()` resets `_stopped=false`, so calling `run()` after `stop()`
revives the host. Nothing in the host forbids that. The launcher's
`throwIfCancelled` (§4) is what keeps a cancelled launch from reaching `run()`.
`_runThreaded` does not reset `_stopped`.

## 2. Guest workers (real threads)

There are two classes in `lib/guest-thread-host.js`:

- `WorkerLink` (≈51): one per Worker.
- `GuestThreadHost` (≈937): the process backend, reachable as `threadManager.workerBackend`.

The scheduler's view of a thread is a record in `ThreadManager.threads`
(`lib/thread-manager.js`). Design: [design-real-threads.md](design-real-threads.md).

| State | Where recorded | Owns |
|---|---|---|
| pending | `ThreadManager._pendingThreads`, after `createThread` (≈1151) | a scheduler tid from `_allocWorkerSlot` (≈1308), the guest stack |
| starting | `GuestThreadHost._startingLinks` | a `WorkerLink`, its Worker, an RPC slot (`_nextSlot++`), `_readyPromise` |
| active | `threads` record `state:'active'`, link in `threadLinks` | Worker, RPC slot, tid, stack, TLS, the tid's thread-cache partition |
| parked | Worker blocked in `Atomics.wait` on its RPC `SLOT.STATUS` (`lib/guest-rpc.js:createWorkerImports`) or `SLOT.STEP_EPOCH` (`waitStepEpoch`) | same; the main broker (`guest-rpc.js:createMainBroker` → `respond`) wakes it with `Atomics.notify` |
| exited | `state:'exited'`, `_exitCleanup {done,running,complete}` | the stack and tid stay reserved until cleanup and retirement both complete |
| retiring | link in `_retirementLinks`, `_stopping=true` | the Worker, until `terminate()` succeeds |
| retired | `link._retirementComplete=true` | nothing; the tid and stack may be reused |

**Transitions:**

- **spawn:** `ThreadManager.createThread` → `_spawnOnePendingWorker` (≈2617) → `GuestThreadHost.spawnThread` (≈2341) → `WorkerLink.start` (≈118). `start` creates the Worker and posts `init` with the module and the shared Memory; then `initGuestThread` runs. `_stopped` is re-checked after every await. If spawn fails, `dropThread` runs and the record becomes `exited` with its `stackAlloc` retained.
- **run:** `ThreadManager._runWorkerThread` → `WorkerLink.slice`.
- **exit:** `ThreadManager.exitThread` (≈1426) only records intent. `_markThreadExited` (≈1438) sets `state:'exited'` and runs a retryable cleanup set: wait, audio, beep, vfs, windows, queue, mutex, send, critical sections, event and notify. `_exitCleanup.complete` becomes true only when every member succeeds. Critical-section release is described in design-real-threads.md, [Releasing what a thread still owns when it ends](design-real-threads.md#releasing-what-a-thread-still-owns-when-it-ends).
- **retire:** `GuestThreadHost.dropThread` (≈2409) → `WorkerLink.stop` (≈300):
  1. `_beginRetiring` (≈253) aborts DLL resource requests, invalidates writer observation and rejects pending RPCs.
  2. Scoped loaders get `retireScopedLoaders`: up to two attempts, 5 s each.
  3. `_terminateAfterLoaderRetirement` (≈342) detaches the writer, calls `worker.terminate()` and terminates the legacy render endpoint.
  4. Only when both of those succeed: `_retirementComplete=true`.
  5. On failure, `_stopPromise` is cleared and the link stays in `_retirementLinks`, so stop can be retried.
- **reuse:** `ThreadManager._allocWorkerSlot` / `_dropExitedSlotHandles` (≈1332) give a tid back only when `_retirementComplete && _exitCleanup.complete`. Otherwise the call fails with "Worker slot N is still retiring". The stack is freed with `guest_map_free`. TLS/heap storage retirement (`thread_retire_storage`) is cooperative-only. See [iw-retirement-slot-fix-20261015.md](iw-retirement-slot-fix-20261015.md).

**Process stop.** `host.js:_stopGuestRuntime` (≈5827) calls `stop()` on the
union of `threadManager.workerBackend`, `_guestWorkerStarting` (a main-thread
Worker still booting) and `guestWorker`. It races them against
`_guestRuntimeRetirementTimeoutMs` (default 10 s) and caches `{ok,error}` in
`_guestRuntimeStopPromise`. `GuestThreadHost.stop` (≈2063) runs these steps:

1. Set `_stopped`, retire clock timing.
2. Take the union of `threadLinks`, `_startingLinks`, the main link and `_retirementLinks`, so a link that is still starting is stopped too.
3. Shut down beep, fail publications, clear the clock interval, retire local send waits.
4. `link.stop()` on every link.

**Known limit.** `GuestThreadHost._nextSlot` only grows. Scheduler tids are
reused, but RPC slots are not, so the total number of threads spawned over one
process is capped by `RPC_MAX_SLOTS` (`lib/guest-rpc.js`).

## 3. Render endpoints

One process has **one** `RenderWorker.Manager` (`lib/render-worker.js` ≈1207)
over one Worker (`lib/d3d-render-worker.js`). API contexts (Glide, GL, D3DIM,
GPS bridges, legacy per-thread producers) each get a virtual **endpoint**
multiplexed by `endpointId`. These are not MessagePorts, and no page canvas is
transferred: the render Worker draws into its own `OffscreenCanvas` and returns
`ImageBitmap`s. Design: [shared-render-worker.md](shared-render-worker.md).

**Manager states:**

| State | Set by |
|---|---|
| constructing | `host.js:_getRenderWorkerManager` (≈6029). It rejects if `_stopped` or `_renderWorkerRetired`, and re-checks after its signature fetch. The constructor posts `render-init` with the module and Memory. |
| ready | `render-ready` resolves `_ready` |
| stopping | `Manager.stop` (≈1326): `stopped=true`, `_shutdown` pending, every port marked `closed` at once so in-flight frames cannot reach a replacement renderer |
| retired | `render-stopped` with a valid `heapHead`: `_retired=true` |
| finished | the stop finalizer: ports failed, Worker terminated, `_finished=true` |
| failed | `Manager._fail` (≈1312): `_failure` set, then `stop()` |

**Endpoint states** (`Endpoint`, ≈1109):

| State | Meaning |
|---|---|
| created | `ready` is pending |
| ready | the `'ready'` message arrived |
| closed | `Endpoint.terminate` (≈1194) → `Manager._close` → `render-close` / `render-closed` |
| failed | `Endpoint._fail`: `closed=true`, and `ready` and every pending request are rejected |

**Who creates endpoints, and how each cleans up an unresolved one:**

- `host.js:_createRenderWorkerEndpoint` (≈6048) awaits `endpoint.ready`. On *any* error it awaits `endpoint.terminate()` before rethrowing, so a creation that loses a race with shutdown cannot leak its endpoint.
- `lib/gpu-stream-host.js:Bridge._openWorker` checks `workerEpoch`. A stale open terminates its own endpoint ("GPU stream open cancelled"). `Bridge._retireWorker` waits for a pending `endpointReady` and swallows its rejection.
- `lib/host-imports.js:_D3DIMRenderBridge`.
- The `WorkerLink` legacy endpoint (`lib/guest-thread-host.js`). Its retirement waits on `_renderLegacyChain` before terminating.

**What shutdown does with an endpoint whose `ready` has not resolved:**

1. `Manager.stop` marks it `closed`, so nothing more can be posted to it.
2. The Worker gets `render-stop`. It closes every endpoint it knows, retires the native render heap (`d3d_render_retire_heap`) and replies `render-stopped {heapHead}` (`lib/d3d-render-worker.js`, the `render-stop` handler).
3. The host adopts the returned free list through the `reclaimHeap` callback (`d3d_render_adopt_free_list`).
4. In `finally`, the finalizer rejects `_ready` and calls `port._fail(stoppedError)` on every port. That rejects the pending `ready` and every pending request.
5. The Worker is terminated.

The creator awaiting `ready` then reaches its own `terminate()`.
`Manager._close` returns at once when `_retired`, or chains onto the stop
promise when `stopped`. A close issued during shutdown is therefore settled by
the finalizer and never by a `render-closed` reply, which is ignored once
`stopped`. Every step shares one timeout, `shutdownTimeoutMs` (10 s). A timeout
or an invalid `heapHead` is an error, not a success: the heap was not reclaimed.

**A manager that has not resolved yet** at teardown is awaited inside
`_releaseGuestMemory`'s preparation race (`_renderWorkerPreparationTimeoutMs`,
10 s). If that race times out and no manager object exists yet, retirement
throws and memory stays pinned. Initialization might still create a manager
that owns the allocator, so freeing would be unsafe.

**Teardown order** (`host.js:_releaseGuestMemory`, render part). This runs only
after §2 has succeeded:

1. `flushGLCommands`.
2. `allSettled` of `closeGlide` and `closeD3DIMRender`. `closeGLRender` is named in the code but nothing defines it.
3. Await the manager.
4. `manager.stop()`.
5. `_renderWorkerRetired=true`, then re-enter `_releaseGuestMemory`.

In the browser the GPS bridges (d3dim-gps, gl-gps, d3d9-gps) are never
`close()`d explicitly. Only `test/run.js` calls `closeD3DIMGps`. Their
endpoints are retired by the Worker's `render-stop` loop and `port._fail`.

**Ordering hazard (not observed).** Guest-runtime retirement (§2) runs before
the render manager stops. A `WorkerLink` legacy endpoint whose `ready` never
resolves therefore stalls `link.stop()` until the 10 s guest-retirement timeout
expires, and that pins memory. This happens only if the render Worker never
answers `render-open`.

## 4. Startup cancellation

The host has no launch generation counter; `_stopped` is its only cancellation
flag. Cancelling a launch is the launcher's job (`lib/browser-shell.js`):

- `createLaunchContext` (≈2398) returns `{cancelled, abort: AbortController}`. `cancelLaunch` (≈2470) sets `cancelled`, aborts the signal, and stops the app if it is already registered.
- `throwIfCancelled(ctx)` (≈2466) runs between the awaits that cannot be aborted, for example after `wine.init`. The signal goes to manifest and asset fetches.
- On the failure path, the launcher calls `stop({releaseNow:true})` on the host it created.
- `pagehide` → `releaseForPageHide` (≈2154) calls `stop({releaseNow:true})`.

Inside the host, cancellation points are:

- `init()` checks `_stopped` only for WAT applets (`_watAppRequested`), and so does `loadWatApp`. For x86 apps, the compile, font loading, Memory allocation and instantiate steps do not check it.
- `_maybeStartGuestWorker` (≈4098) checks `_stopped` after its signature fetch, after `worker.start()`, in the lazy-sync loop and in its catch. A Worker still booting is held in `_guestWorkerStarting`, so `_stopGuestRuntime` retires it as well.
- Asset fetches use `_manifestAssetAbort`, which `stop()` aborts. Background jobs check `signal.aborted`.
- DLL callback admission throws "Browser stopped while waiting…" once `!running`.
- `lib/process-boot.js` has no process-level cancellation. Only the scoped loader transaction `beginScopedLibraryYield` (≈980) has `cancel()`, which rolls back its DLL loads. See [iw-scoped-lifecycle-20261015.md](iw-scoped-lifecycle-20261015.md).

So a stop during x86 `init()` completes `init()` and then stops. That is safe,
because `stop()` and `_releaseGuestMemory` handle every partial state above,
but it is not prompt.

## 5. Memory retirement

`host.js:init` creates `new WebAssembly.Memory({initial, maximum, shared:true})`
with `initial === maximum`: 8192 pages, or a `bigMemory` ladder
(`lib/apps.js`). See [memory-map.md](memory-map.md).

**References to the Memory, by holder:**

| Holder | References |
|---|---|
| main host | `memory`, `instance`, `_wasmModule`, `_hostImports.memory`, `_mainImports`, `hostCtx`, `threadManager` |
| renderer | `wasm` / `mainWasm` / `wasmMemory` / `mainWasmMemory` (re-pointed every slice), keyboard-input copies, surface presentations whose storage is a view on the buffer |
| import closures | registered in `_importMemoryReleases` |
| guest Workers | each holds the Memory from `init`. `WorkerLink.memory` is never cleared and becomes unreachable with the link. |
| render Worker | holds the Memory from `render-init`, as does the Manager's `options.memory` |
| page | `window.wineShell`, which keeps only a `WeakRef` to a stopped host (`lib/browser-shell.js`) |

**`_releaseGuestMemory`** is the only transition into *released*. It re-enters
itself until every stage is done:

1. Guest runtime retired (§2). On failure: `_guestRuntimeRetirementError`, and stop here for good.
2. Render manager retired (§3). On failure: `_renderWorkerRetirementError`; `_renderWorkerRetirement` stays set, so every later call returns early.
3. `closeGlide`, the final GL flush, and `_deleteOwnSurfacePresentations`.
4. Drop every renderer window record that still names *this* host's instance or Memory (a Threads guest keeps creating windows through brokered calls until its Worker retires, after `stop()` already removed its windows; a leftover record failed the next launch's first repaint), then clear the renderer fields that still point at them, so a replacement host is not disturbed. Pinned by `test-release-late-guest-windows.js`.
5. Run `_importMemoryReleases`.
6. Null `_hostImports`, `_mainImports`, `threadManager`, `guestWorker`, `_guestWorkerStarting`, `instance`, `memory`, `_wasmModule`, `hostCtx`, `_helpCtx`.

Worker-held references disappear with `worker.terminate()`. That is why
termination has to *succeed* before step 6.

### Pinned memory: the failure state

A retirement that fails or times out leaves the process in **pinned**: the host
keeps its Memory, module and allocator owner, and logs `[threads] guest worker
retirement failed` or `[render] shared worker retirement failed`. This is
intentional. A Worker that might still be running could write into memory a
new process has been given. The cost is one 512 MiB reservation until the page
is reloaded, so pinned is a bug to fix, never a steady state.

## Fragments (indexed, not repeated)

| Document | Covers | Status |
|---|---|---|
| [shared-render-worker.md § Shutdown](shared-render-worker.md#shutdown) | the endpoint vs Worker shutdown contract in five lines | current; matches `Manager.stop` |
| [render-publication.md](render-publication.md) | `PublicationQueue` ownership and colour/depth retirement; shutdown wakes producers | current |
| [design-real-threads.md § Releasing what a thread still owns](design-real-threads.md#releasing-what-a-thread-still-owns-when-it-ends) | critical-section release at thread exit | current behaviour; the hex table address in it predates allocated regions |
| [iw-retirement-slot-fix-20261015.md](iw-retirement-slot-fix-20261015.md) | `dropThread` keeps link ownership until terminate; slot reuse gated on `_retirementComplete` | matches current code |
| [iw-scoped-lifecycle-20261015.md](iw-scoped-lifecycle-20261015.md) | `beginScopedLibraryYield` and its endpoint wiring | historical checkpoint; primitive still in use |
| [iw-current-lifecycle-port-20261015.md](iw-current-lifecycle-port-20261015.md) | porting transport/yield commits onto the loader lifecycle | historical |
| [iw-receiver-retirement-native-20261015.md](iw-receiver-retirement-native-20261015.md), [iw-retirement-native-validation-20261015.md](iw-retirement-native-validation-20261015.md) | receiver retirement review and validation plan | historical |
| [iw-send-wait-retirement-20261015.md](iw-send-wait-retirement-20261015.md) | send-wait retirement | historical; superseded by the reservation follow-up |

## Tests that pin these transitions

| Area | Tests |
|---|---|
| host stop and memory | `test/test-host-worker-lifecycle.js`, `test-host-worker-lifecycle-independent.js`, `test-web-shutdown.js`, `test-process-shutdown-parameters.js` |
| workers | `test-guest-host-stop-fanout.js`, `test-guest-thread-bootstrap-cleanup.js`, `test-guest-main-start-cleanup.js`, `test-guest-worker-retiring-callback.js`, `test-worker-bootstrap-retirement.js`, `test-thread-retired-stack-lease.js`, `test-thread-retirement-heap.cjs`, `test-native-quit-critical-section-retirement.cjs` |
| render | `test-render-worker-lifecycle.js`, `test-render-manager-stop-frames.js`, `test-d3dim-current-stream-shutdown.js`, `test-gpu-stream-doorbell-retirement.js`, `test-gpu-stream-foreign-retirement.cjs` |
| browsers (Chromium, Firefox, WebKit, WebKit iPhone) | `test-browser-lifecycle-engines-web.js`: launch, close, relaunch, visibility, pagehide, shutdown with an unresolved render-endpoint request; `--no-isolation` for the cooperative page, `--cycles=N` for close-while-booting races |
| startup cancellation | `test-asset-load-cancellation.js`, `test-asset-integrity-bundle-cancellation.cjs` |

## Open gaps

These were found while writing this page. Each is a candidate issue, not a
fixed bug.

1. `run()` after `stop()` revives the host (`_stopped=false`). Only the launcher prevents it.
2. x86 `init()` does not observe `_stopped`, so cancelling during boot waits for compile and instantiate.
3. RPC slots are monotonic per process (`_nextSlot`), which bounds lifetime thread spawns.
4. In the browser, the GPS bridges have no explicit close. `closeGLRender` is referenced but not defined.
5. Yield 4 is never set; yields 18, 19 and 23 are missing from the header comment; the cooperative step has no branch for 6, 19 or 23.
6. A pinned process is reported only by a log line. Nothing on the page shows that 512 MiB is retained.
7. A guest parked on a render-endpoint request that the render Worker never answers pins its process: the guest Worker cannot answer the scoped-loader retirement ask, the guest retirement times out (step 1), and the render Worker, the page's pending requests and the Memory are never released. Reproduce with `test-browser-lifecycle-engines-web.js --engines=chromium --hold-guest` (expected FAIL).
8. A Threads host does not release on `pagehide` synchronously (`releaseNow`): release waits for the guest Worker retirement, so a page frozen into the back-forward cache right after `pagehide` keeps its 512 MiB until it is restored or discarded. The browser test reports this as `sync-release=false`.
