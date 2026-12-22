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
| running | `running=true` | `host.js:run` sets `running=true` (it throws on a stopped host), then calls `step` | the step chain (`_stepPort` MessageChannel or `_stepTimeoutId`), scheduled by `host.js:_scheduleStep` |
| yielded | `$yield_reason != 0` | WAT sets `$yield_reason` and returns from the slice | the async work named by the reason (below) |
| parked | local in `step` | `ThreadManager.checkMainYield` (`lib/thread-manager.js` ≈5133) returns true, or yield 12/14/15 | same; the next step is delayed by `host.js:_parkedSleepMs` |
| hidden-paused | `_pausedStep` | `host.js:_maybePauseForHidden` | nothing scheduled until the page is visible again |
| stopped | `_stopped=true`, `running=false` | `host.js:stop` (≈5673) | the Memory is still referenced, retirement is in flight |
| released | `memory=null`, `instance=null` | `host.js:_releaseGuestMemory` (≈5865) | nothing |

**Yields.** `$yield_reason` is declared in `src/01-header.wat` with every code
listed, and `lib/guest-rpc.js` `YIELD_REASONS` is the same table for the hosts.
`test/test-yield-reasons.js` re-derives the set from every
`(global.set $yield_reason (i32.const N))` and `$spin_park` call in `src/` and
fails when the two drift. The set is 1, 2, 3, 5-15, 17, 18, 19 and 23. 4
(help_load) is retired and never set; 16 and 20-22 are unused.

The step closure in `host.js:run` dispatches each one:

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
| 2 | exited | ExitProcess already called `stop()`; threaded main ExitThread completes its thread after the owning Worker reply, then stops the process only after its last thread |
| 6 | modal dialog | nothing: the WAT drives the dialog |
| 11 | self-suspend | the main-suspension gate |

Where each code is serviced, by loop:

| Code | Name | Browser cooperative step | Threads main loop (`_runThreaded`) | Guest Worker / thread scheduler | CLI (`test/run.js`) |
|---|---|---|---|---|---|
| 19 | win16_nested_loader | fail fast | fail fast | never leaves `lib/ne-invoke.js` | never leaves `lib/ne-invoke.js` |
| 23 | com_interface | fail fast (the browser import never parks) | fail fast | `ComInterfaceRuntime.service` (Node Worker) | `ctx.comInterfaces.service` |
| any other value | undefined | fail fast | fail fast | fail fast (reported as the slice's trap; thrown by `_runWorkerThread`) | fail fast (thrown) |

"Fail fast" is `GuestRpc.yieldReasonError`: an `EYIELD` error naming the code
and the loop. The browser loops record it as `wine.yieldFailure`, report it
through `onFatal` and `stop()`, so a guest parked on a service nobody
performs is a visible stop, not a silent hang.

**Exits.** Every way out ends in `host.js:stop`:

- ExitProcess: host import `exit` (`lib/host-imports.js`) → `ctx.onExit` → `stop()`. The step loop then sees `!running`. The cooperative step never checks yield 2 itself.
- EIP 0 with no yield ("Program exited") → `stop()`.
- Trap: the step's catch calls `onFatal`, then `stop()`.
- Last top-level window closed: `host.js:_checkLastWindowStop`.
- WAT applet: `wat_app_pump` returns false.
- Threaded mode (`host.js:_runThreaded`): explicit main ExitThread plus the last live thread ("Process exited (last thread)"), "Program exited (worker)", a trap, or an unsupported yield.

**Explicit main ExitThread in the browser Worker loop.** The public
`exit_thread` import records intent and the DWORD on the calling thread.
Only its owning main Worker reply with EIP 0/yield 2, after DLL_THREAD_DETACH
and final callback publication, completes the main record using the ordinary
thread cleanup. The guest main is never sliced again. Its Worker remains a
process service endpoint while live, suspended or pending siblings continue.
When no thread remains, the last completed thread supplies the process DWORD
and ordinary Stop performs the existing retirement joins and memory release.
Thread/process wait state is separate from the numeric code: 259 can be a
completed code. CreateProcess's primary-thread handle refers to the durable
main-thread record independently of its process handle. Raw PE-entry returns,
zero-EIP/zero-yield behavior and unsupported-yield errors are unchanged.
See [the authored browser controls](re-notes/main-exitthread-browser-contract-5232-20261213.md).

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
9. Audio cleanup (`_cleanupAudio` → `hostCtx.stopAudio`, including the voice AudioWorklet release in §5), renderer window removal, `onStopped`.
10. Memory release (§5): at once with `{releaseNow:true}`, otherwise a `setTimeout(0)` that releases only if the host is still `_stopped`.

The CLI (`test/run.js`) has no `window` and never releases memory: the process
exits instead.

**`stop()` is terminal.** `run()` on a stopped host throws ("a stopped host
cannot be restarted"); a new run needs a new `WineAssembly`. Reviving would
race the release already in flight (the deferred release skips a host that is
no longer `_stopped`, which kept its 512 MB). `browser-shell.js` skips
`run()` for an app that exited during `init()`. Pinned by
`test-host-stop-terminal.js`.

## 2. Guest workers (real threads)

There are two classes in `lib/guest-thread-host.js`:

- `WorkerLink` (≈51): one per Worker.
- `GuestThreadHost` (≈937): the process backend, reachable as `threadManager.workerBackend`.

The scheduler's view of a thread is a record in `ThreadManager.threads`
(`lib/thread-manager.js`). Design: [design-real-threads.md](design-real-threads.md).

| State | Where recorded | Owns |
|---|---|---|
| pending | `ThreadManager._pendingThreads`, after `createThread` (≈1151) | a scheduler tid from `_allocWorkerSlot` (≈1308), the guest stack |
| starting | `GuestThreadHost._startingLinks` | a `WorkerLink`, its Worker, an RPC slot (`_allocRpcSlot`), `_readyPromise` |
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

### Ownership rule at stop

A guest Worker can park on a host import that never settles -- most often a
render-endpoint request the render Worker never answers. It then cannot answer
the scoped-loader retirement ask, and `WorkerLink.stop` deliberately never
kills an owner with retained pins. That used to pin 512 MB for good. The rule:

1. **Settle first.** `stop()` calls `RenderWorker.Manager.settleRequests`
   before retiring anything: every outstanding render request of this process
   is rejected, the broker answers the parked import with `STATUS_ERR`, and the
   guest unwinds. Endpoints stay open; later requests are unaffected.
2. **Then force, only for a stopping process.** If `_stopGuestRuntime`'s
   timeout still expires and the host is `_stopped`,
   `host.js:_forceGuestRuntimeRetirement` calls `GuestThreadHost.forceRetire`,
   which `WorkerLink.forceTerminate`s every link: pending retirement asks are
   rejected and the Worker is terminated. The pins it held are **void**: they
   live in this process's Memory, which no other process reads, and once every
   agent that could write that Memory is terminated nothing can act on them.
   Memory release still waits for each `terminate()` to succeed and for the
   render manager to retire; a failed terminate keeps the memory pinned.
   `wine._guestRuntimeForced` records that this happened.
3. A single thread's retirement inside a live process, or a startup failure that
   falls back to cooperative mode, never forces: there the Memory stays in use
   and the pins matter.

Reproduced by `test-browser-lifecycle-engines-web.js --hold-guest`; unit
coverage in `test-guest-force-retire.js` and `test-host-stop-terminal.js`.

### Pending scheduler continuations

Worker termination does not remove JavaScript promise continuations already
queued on the page. `WorkerLink._beginRetiring` creates one intentional
cancellation error per link; `isRetirementCancellation` recognizes that exact
object. `_ask` rejects both outstanding commands and later admission with it.
Transport failures retain their own error identity, even when their text is
`Callback owner retired`.

`ThreadManager._runWorkerThread` unwinds this cancellation without inventing
a guest thread exit or entering native exit cleanup. This covers an unanswered
slice and its pending post-slice command such as `clear_yield`. A successful
reply queued immediately before retirement also cannot resume normal yield
handling. Actual faults remain diagnostic, including traps received just
before Stop; a retired trap cannot safely walk native memory for more details.
The free-run finalizer settles its JavaScript flags/wake and then fences clock
polling, native wait inspection and sibling admission on a retiring owner.

Cancellation is **not** a retirement receipt. Worker/render termination and
the existing memory-pinning rules above still decide whether memory can be
released. `test-worker-slice-retirement.js` holds replies through the production
WorkerLink, scheduler and host Stop paths, checks guest TIDs 1–16, and joins
actual guest/render Workers. It also checks genuine transport/guest/trap faults
with and without a same-turn Stop.

### RPC slot reuse

`GuestThreadHost._allocRpcSlot` takes a slot from `_freeSlots` first and only
then grows `_nextSlot`, so `RPC_MAX_SLOTS - 1` bounds *live* Worker threads,
not lifetime spawns. A slot returns to the free list (`_releaseRpcSlot`) only
once its link is `_retirementComplete` (Worker terminated, writer detached),
the host is not stopping, and no starting, live or retiring link uses it. The
broker must support generations: `retireSlot` bumps the slot's generation,
drops its pending answers, input, COM and MIDI state, and zeroes the slot
block. A late async answer for the old owner checks its captured generation in
`respond` and is dropped; wave and MIDI callback owners carry the generation
too. Pinned by `test-rpc-slot-reuse.js` (8167 sequential spawns over 4079
slots).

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
2. The Worker gets `render-stop`. It closes every endpoint it knows, retires the native render heap (`d3d_render_retire_heap`, which first unmaps the instance's software render arena: its 32 MB slot and any overflow chunks go back to the sparse pool, see [memory-map.md](memory-map.md)) and replies `render-stopped {heapHead}` (`lib/d3d-render-worker.js`, the `render-stop` handler).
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
2. `allSettled` of `closeGlide`, `closeGpsBridges` and `closeD3DIMRender`.
3. Await the manager.
4. `manager.stop()`.
5. `_renderWorkerRetired=true`, then re-enter `_releaseGuestMemory`.

`closeGpsBridges` (defined by the main context in `lib/host-imports.js`)
closes every GPU-stream bridge that context built -- d3dim-gps, gl-gps and
d3d9-gps -- through each bridge's own `close()`, before the manager stops.
Guest-thread contexts borrow the process bridges and never close them. The
`closeGLRender` the release used to name belonged to the removed
`lib/gl-render-host.js`; its 'd3dim'-labelled software-GL endpoint is what
`closeD3DIMRender` retires.

**Tiled-raster helper Workers** (browser default for the software executor,
3 at ≥ 6 cores / 1 at 4–5; off for WebGL, below 4 cores, or with
`?raster-tiles=0` / `?raster-helpers=0`;
[software-raster-tiled-design.md](software-raster-tiled-design.md#default)). The
render Worker may own up to 15 (`?raster-helpers=N`) nested helper Workers
(`lib/d3d-raster-tiles-worker.js`) per software Device. They are its children,
never the page's: the page main thread refuses helpers (it may not block), and
so does a host without shared memory or `crossOriginIsolated`, where the
default is off and only an explicit request tiles on one thread. Helpers share the Memory and touch only their own mapped
job and clone slabs (`guest_map_alloc`), never the guest heap or the render
arena's transient stack. **Retirement:** step 2's endpoint close destroys each
software Device, and `Device.destroy` (wrapped by `lib/d3d-raster-tiles.js`)
flushes parked draws, sets the job's stop flag, wakes the helpers and waits
(`Atomics.wait`, at most 2 s) until each has *left* the job (`job+60`), then
terminates them and only then frees the job and slabs -- all before
`d3d_render_retire_heap`. A helper that does not leave in time is terminated
and its slabs are leaked deliberately (`rasterTiles.helperLeak`) rather than
freed under it. A forced `terminate()` of the render Worker takes its nested
helpers with it. A snapshot save quiesces the same way (flush, stop helpers,
uninstall) so nothing of the experiment is serialized; it reinstalls at the
next draw. Pinned by `test-d3d-raster-tiles.js` (Node) and
`test-raster-tiles-helpers-web.js` (Chromium: nested Web Workers, page refusal,
`render-init` config).

**Ordering.** Guest-runtime retirement (§2) runs before the render manager
stops. A `WorkerLink` legacy endpoint whose `ready` never resolves stalls
`link.stop()` until the 10 s guest-retirement timeout; the ownership rule (§2)
then force-terminates that Worker rather than pinning.

## 4. Startup cancellation

The host has no launch generation counter; `_stopped` is its only cancellation
flag. Cancelling a launch is the launcher's job (`lib/browser-shell.js`):

- `createLaunchContext` (≈2398) returns `{cancelled, abort: AbortController}`. `cancelLaunch` (≈2470) sets `cancelled`, aborts the signal, and stops the app if it is already registered.
- `throwIfCancelled(ctx)` (≈2466) runs between the awaits that cannot be aborted, for example after `wine.init`. The signal goes to manifest and asset fetches.
- On the failure path, the launcher calls `stop({releaseNow:true})` on the host it created.
- `pagehide` → `releaseForPageHide` (≈2154) calls `stop({releaseNow:true})`.

Inside the host, cancellation points are:

- `init()` calls `_throwIfStartupStopped(stage)` after each await that x86 and applet boots share: `compile` (module + Memory), `fonts`, `instantiate`, and `guest worker start`. A stopped host throws an `AbortError` ("Startup canceled: host stopped during <stage>"; applets keep "Applet startup canceled"). `loadWatApp` has its own checks.
- `_maybeStartGuestWorker` (≈4098) checks `_stopped` after its signature fetch, after `worker.start()`, in the lazy-sync loop and in its catch. A Worker still booting is held in `_guestWorkerStarting`, so `_stopGuestRuntime` retires it as well.
- Asset fetches use `_manifestAssetAbort`, which `stop()` aborts. Background jobs check `signal.aborted`.
- DLL callback admission throws "Browser stopped while waiting…" once `!running`.
- `lib/process-boot.js` has no process-level cancellation. Only the scoped loader transaction `beginScopedLibraryYield` (≈980) has `cancel()`, which rolls back its DLL loads. See [iw-scoped-lifecycle-20261015.md](iw-scoped-lifecycle-20261015.md).

So a stop during x86 `init()` ends `init()` at the next of those points,
and `stop()` / `_releaseGuestMemory` handle the partial state it leaves.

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
| voice AudioWorklet | each `wine-voice` processor's `processorOptions.memory` (the guest ring) and `control` (in worker mode a region of the Memory, `GuestRpc.AUDIO_BASE`); the main-thread router (`sharedAudio.voiceWorkletRouter`) holds the same control block and voice map |
| page | `window.wineShell`, which keeps only a `WeakRef` to a stopped host (`lib/browser-shell.js`) |

**`_releaseGuestMemory`** is the only transition into *released*. It re-enters
itself until every stage is done:

1. Guest runtime retired (§2). On failure: `_guestRuntimeRetirementError`, and stop here for good.
2. Render manager retired (§3). On failure: `_renderWorkerRetirementError`; `_renderWorkerRetirement` stays set, so every later call returns early.
3. Audio teardown once more (`_cleanupAudio`: a Threads guest's brokered DirectSound call can open a context or voice between `stop()` and here), then `closeGlide`, the final GL flush, and `_deleteOwnSurfacePresentations`.
4. Drop every renderer window record that still names *this* host's instance or Memory (a Threads guest keeps creating windows through brokered calls until its Worker retires, after `stop()` already removed its windows; a leftover record failed the next launch's first repaint), then clear the renderer fields that still point at them, so a replacement host is not disturbed. Pinned by `test-release-late-guest-windows.js`.
5. Run `_importMemoryReleases`.
6. Null `_hostImports`, `_mainImports`, `threadManager`, `guestWorker`, `_guestWorkerStarting`, `instance`, `memory`, `_wasmModule`, `hostCtx`, `_helpCtx`.

Worker-held references disappear with `worker.terminate()`. That is why
termination has to *succeed* before step 6.

**pagehide.** `releaseForPageHide` calls `stop({releaseNow:true})` whether or
not the page is `persisted`. A page frozen into the back/forward cache may run
no further task, so the asynchronous handshakes above would leave a Threads
page holding its 512 MiB while cached. `host.js:_terminateAgentsNow` instead
applies the ownership rule's forced step at once -- the whole document is
leaving -- terminating every guest Worker (`GuestThreadHost.terminateNow` →
`WorkerLink.terminateNow`) and the render Worker (`Manager.terminateNow`, the
heap handoff skipped because its Memory is being dropped) inside the listener.
Browser `terminate()` is synchronous, so both retirement stages are marked
complete and `_releaseGuestMemory` drops every reference in the same task;
`wine.syncReleased` reports it. Releasing was chosen over refusing the
back/forward cache: a restored page simply shows no running app (the same as a
reload), and blocking the cache would cost every navigation. A host whose
`terminate()` is asynchronous (Node) keeps the asynchronous path. The browser
test asserts `sync-release=true` with no live Worker in both modes.

**The voice AudioWorklet.** It is the only audio object that shares the
Memory: waveOut, one-shot DirectSound buffers and the BufferSource fallback
decode *copies*, and the MIDI synth (TinySynth) and MCI devices are plain Web
Audio nodes with no view of guest memory. An AudioWorkletGlobalScope is not an
agent `terminate()` can end, so release is a message
(`lib/audio-worklet-host.js` Rule 5). `ctx.stopAudio` (`lib/host-audio.js`),
which every path above reaches -- `stop()` for a guest exit or a shell close,
`stop({releaseNow:true})` for pagehide (persisted or not) and a failed launch,
and `_releaseGuestMemory` itself, also the shell's fallback when `stop()`
throws -- runs, each step fenced so one throwing MCI/MIDI teardown cannot skip
the rest:

1. close every voice: `router.release(v)` clears the node-owned ACTIVE word,
   posts `{t:'release'}` on the node's port, closes the port, disconnects the
   node;
2. `router.dispose()`: the same for any node whose voice record is gone, then
   drop the router's views of the control block and voice map and refuse every
   later `route()` (the disposed router stays on `sharedAudio` holding
   nothing; a new audio host on that state builds a fresh one);
3. close the AudioContext (and `host.js` closes a primed context the audio
   imports never adopted).

The processor (`lib/audio-voice-worklet.js`) answers the message by setting
RELEASED in its node-owned progress block (a small side buffer, never guest
memory), nulling its memory/control/progress views and closing its port;
`process()` returns false from then on, as it also does -- dropping the views
-- when a node lifetime ends on its own. The message is posted before the port
closes and before the context closes; Chromium, Firefox and WebKit all deliver
it (`router.releaseReports()`, asserted by the browser test on close and on
pagehide, within ~110 ms of release; the browser run in issue #43 saw every context `running`, so a never-resumed context is covered only by the main-thread half). Pinned by `test-audio-worklet-release.js`.

### Pinned memory: the failure state

A retirement that fails leaves the process in **pinned**: the host keeps its
Memory, module and allocator owner. Since the ownership rule (§2) a timeout
alone no longer pins; a failed `terminate()` or render retirement does.
`host.js:_noteMemoryPinned` makes it state, not only a log line:
`wine.memoryPinned = {owner, message, error, bytes, owners}` (`owner` is
`guest-runtime` or `render-worker`), a `[lifecycle] guest memory stays
pinned` log line, and the `wine.onMemoryPinned(pinned)` event, which
`lib/browser-shell.js` turns into a status-line warning ("closed, but N MB of
its memory could not be released... Reload the page") with
`#status[data-memory-pinned="1"]`. The browser lifecycle test asserts neither
is set. Keeping the memory is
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
| host stop and memory | `test/test-host-stop-terminal.js`, `test-guest-force-retire.js`, `test-rpc-slot-reuse.js`, `test-yield-reasons.js`, `test/test-host-worker-lifecycle.js`, `test-host-worker-lifecycle-independent.js`, `test-web-shutdown.js`, `test-process-shutdown-parameters.js` |
| workers | `test-guest-host-stop-fanout.js`, `test-guest-thread-bootstrap-cleanup.js`, `test-guest-main-start-cleanup.js`, `test-guest-worker-retiring-callback.js`, `test-worker-bootstrap-retirement.js`, `test-thread-retired-stack-lease.js`, `test-thread-retirement-heap.cjs`, `test-native-quit-critical-section-retirement.cjs` |
| render | `test-raster-tiles-helpers-web.js`, `test-d3d-raster-tiles.js`, `test-raster-tiles-default.js`, `test-render-worker-lifecycle.js`, `test-render-manager-stop-frames.js`, `test-d3dim-current-stream-shutdown.js`, `test-gpu-stream-doorbell-retirement.js`, `test-gpu-stream-foreign-retirement.cjs` |
| audio | `test-audio-worklet-release.js` (worklet release order on every path), `test-audio-worklet-connect-failure.cjs`, `test-directsound-duplicate-sharing.js` |
| browsers (Chromium, Firefox, WebKit, WebKit iPhone) | `test-browser-lifecycle-engines-web.js`: launch, close, relaunch, visibility, pagehide, voice-worklet release (processor reports its views dropped), shutdown with an unresolved render-endpoint request; `--no-isolation` for the cooperative page, `--cycles=N` for close-while-booting races |
| startup cancellation | `test-asset-load-cancellation.js`, `test-asset-integrity-bundle-cancellation.cjs` |

## Open gaps

None. The eight gaps listed here before issue #43 are closed: `run()` after
`stop()` (§1), x86 startup cancellation (§4), RPC slot reuse (§2), GPU-stream
bridge close and the dangling `closeGLRender` (§3), yield-code coverage (§1),
pinned-memory surfacing (§5), the guest parked on a never-answered render
request (§2, ownership rule) and synchronous pagehide release (§5). So is the
ninth, the voice AudioWorklet reading guest memory with no `terminate()` to end
it (§5, *The voice AudioWorklet*).

## Bounded native controller and queue ownership

For `--control-stdin` stages, the supported tree is **locks → native-supervise
→ bounded controller/queue → guest**. Put `runControlled` and its command
admission loop inside the native owner. An outer `runJoined` that spawns
`flock → native-supervise → route` does not own the detached native tree:
cancelling that driver can kill just `flock`, lose pipe EOF, and leave the
inner route accepting commands. An inner successful exit cannot repair that
failed scope. This is a caller topology issue, not evidence about the sender
of any historical signal.

`tools/bounded-control-queue.cjs` is a reusable file-queue caller for this
supported tree. Create a fresh config containing `queueDirectory`, `args`,
`directory` (the driver's gzip output directory), and the existing finite
`timeoutMs`, `ackTimeoutMs`, `graceMs`, `maxReplyBytes`, `maxLogBytes` limits.
It accepts the same command/spawn options as `runControlled`, with finite
`maxCommands` (default 200). Both directories must be new. For example, after
the task's normal resource admission, invoke the stage with actual absolute
epoch-second deadlines and its normal RSS/output guards:

```sh
flock -F -n /tmp/wine-heavy-runtime.lock \
  flock -F -n /tmp/wine-emu-slot-1.lock \
  flock -F -n /tmp/wine-emu-slot-2.lock \
  flock -F -n /tmp/wine-emu-slot-3.lock \
  node tools/native-supervise.cjs NEW/native DEADLINE CLEANUP_DEADLINE \
    --disk-path=/home --disk-min-free=8000000000 --disk-poll-ms=250 -- \
    node tools/bounded-control-queue.cjs NEW/config.json
```

`flock -F` replaces the lock launcher while retaining its lock; the process
receiving outer cancellation is the native supervisor. Do not wrap this
invocation in an unsupervised `runJoined`. The helper does not replace the
caller's finite native deadlines, resource guards or required lock set.

After `ready.json`, a single persistent `createQueueClient(queueDirectory,
{timeoutMs, signal})` sends commands with `await client.send(command)`.
`await client.finish()` closes admission and requests the driver's normal
quit; it is **not** a success receipt. Do not reuse a client, directory or
request ID after failure. The helper owns request/response publication;
callers must not implement independent request-file writers or gate only on
the guest's report. Existing callers with high-level command sequences should
translate them into these bounded `send` calls instead of bypassing admission.

For long serialized routes, the queue config may opt into
`completedExchangeArchive: true` (default `false`). This changes only completed
IPC retention. The helper creates `completed-exchanges.jsonl` exclusively,
fsyncs it, its directory and the directory's parent before advertising readiness.
The persistent client claims `archive-client.json` exclusively, so removing
completed IPC names cannot allow a replacement client to start again at ID 0.
The claim remains on success, cancellation and failure; directories are never
resumed or reused.

After reading each successful complete response, the client appends one UTF-8
JSON line `{version:1,id,requestJSON,responseJSON}`. `id` is the original numeric
queue ID; the two JSON strings preserve the **exact original published bytes**,
including their trailing newlines, full command and complete response envelope.
Records follow serialized command order. The client handles short writes,
fsyncs the history file, then fsyncs its directory **before** unlinking only
that exchange's `command-ID.json` and `ID.json`. It fsyncs the directory again
after retirement. `send()` returns only after this sequence and checks the same
scope and ACK deadline before retirement and return. No guest request, response
value, finish handling or native completion requirement changes.

An archive write, fsync, validation or retirement failure permanently fails the
client and cancels the queue. Before durable archival, both originals remain.
After durable archival, interruption may leave both originals, one, or neither;
the durable record preserves the complete pair. Finish, pending or failed
commands are never archived or retired. `ready.json`, `archive-client.json`,
`cancel.json`, `closed.json`, `report.json`, gzip logs and unrelated files stay.

Recovery is read-only: retain history and all remaining IPC names and inspect
the joined helper/native receipts first. Parse newline-terminated records in
order, require version 1 and consecutive IDs starting at 0, then parse each
`requestJSON`/`responseJSON` and verify matching numeric/string IDs and successful
response envelopes. The strings can be written to a **separate recovery
directory** to reconstruct original names and bytes; never republish into the
closed queue. Reject a partial final line or malformed/missing/out-of-order
record. Do not truncate, repair, append to, or retry a failed history. A complete
line may have reached disk before its fsync failed, so its presence alone never
proves that `send()` completed successfully. A partial exchange is UNKNOWN and
never a successful completed exchange. The archive is evidence, not a transport
or a recovery admission path. Native and fault coverage is in
`test/test-bounded-control-history.js` (`--native` for supervised process cases).

The driver supplies its callback a scope `signal`, synchronously aborted on
the first failure before termination/join. Queue closure is published at that
point, and both command submission and response acceptance check closure
first. The helper also cancels if its immediate parent disappears (sampled
at the queue poll interval). The existing process start identity in
`ready.json` is only a liveness check; it grants no authority to signal or
adopt another process. A cancelled or failed client is permanently closed
and publishes `cancel.json`, which immediately closes every client and is
checked by the stage before its next command. Cancelling an idle client also
cancels the stage. Native-owner cancellation or `runQueuedControlled`'s
abort signal remain available to the owning caller.

Completion requires the helper's `report.json` to pass **and** the native
owner to exit successfully with no cancellation, disk/observer failure or
leaked processes. Join output separately: forced pipe closure is not EOF;
gzip finish and fsync must both be true. Unknown sender information stays
null. `test/test-bounded-control-topology.js` exercises the unsupported tree
with an already-scheduled separate queue, then the supported tree with normal
completion, outer/driver SIGTERM, abort, parent loss, a later zero exit and
inherited writers. It verifies refusal before cleanup, actual absence of all
authored/tracked PIDs, released locks and honest signal/EOF/gzip receipts.

## Native child input-idle transport

The CLI reads the existing process-shared `INPUT_IDLE_STATE` at each child
loop top before snapshot tree hello/done/save ordering, and before its guest
exit message. `lib/native-inputidle.cjs` publishes changes on that child's
existing fork channel. It never writes queue state. Each VFS/memory/pipe child
listener is bound to its existing process object; payloads supply no lookup
identity. Queue creation and WinExec readiness do not establish GUI idle.
Only the guest first-idle bit satisfies native GUI op18. Console children
retain immediate success from the actual PE subsystem. A GUI process without
a first-idle publication stays pending while live; no native pre-queue
immediacy or historical exit-before-idle parity is claimed.

E4, independent OpenProcess and supported local duplicate references read the
same retained scalar. The bit remains sticky through busy queues and normal
exit; a message after native close cannot change it or resurrect discovery.
Existing access, reference closure, exit query and retirement mechanisms remain
responsible for the object. No process management, watchdog or scheduling
protocol is added. See [the authored native transport qualification](re-notes/native-ipc-gui-inputidle-5364-20261213.md).
