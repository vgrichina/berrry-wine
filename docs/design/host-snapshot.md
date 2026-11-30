# Design: full-state snapshot / restore (host + wasm)

**Status:** stages A and C, and the cooperative half of B, are implemented on
`feat/host-snapshot` (2026-11-30). For usage, see [../snapshot.md](../snapshot.md).
For what each simplification became, see section 14.4. The design text below
is the 2026-11-29 plan, kept as written. Where the build differs, 14.4 says
so.

```
 tl;dr ----------------------------------------------------------------------
     boot ... batch N (top of batch loop)        restore ... N ... N+k
  QUIESCE  wasm depth 0 . no host-service yield/await in flight . (B) workers
           parked at slice end, RPC slots IDLE . (C) GPU rings drained
           . else REFUSE (or --snapshot-save=N+ slides to next quiet batch)
  SAVE     WASNAP = header{fmt ver, module sha256, gexport ver, host-schema
           hash, app+manifest sha, run-config fingerprint, N}
           MEMM page bitmap + nonzero 4KB pages, zstd   (H2: 19MB raw ~5MB)
           GLOB 4130 mutable globals x instance . INST instance table
           HOST/<part> vfs (written files by sha, handles=path+pos, maps)
             registry/com . sync . gdi-surface table . renderer records
             titles/menus/cursors . clocks/PIT/CMOS . input schedule
             (B) threads . (C) gps executors, audio voices/queues
           FILE content-addressed blobs . DIGS per-part digests
  REGISTRY snapshot.register({id,ver,stage,after,claims,quiesce,save,
           restore,digest}); check-snapshot-coverage.js FAILS the build on
           any unclassified stateful identifier (part/derived/config/diag/
           refuse) + save(load(S)) == S round-trip check
  RESTORE  same app+flags, skip PE boot: instantiate main + T instances ->
           pages -> globals -> parts in order -> reopen files by path+pos,
           Workers "adopt" their GLOB, GPU objects re-uploaded -> loop at N
  VERIFY   A: boot -> N (save S) -> N+k        C: load S -> N+k
           A == C on mem hash + import-crossing digest + part digests + PNG
           corpus in CI; --branch-clock/service clock, pinned calendar, UTC
  SIMPLIFY (sec 14, zero hot-path cost; shrinks the JS inventory)
           S1 state objects via registry -> gate trivial          [A]
           S2 GDI surface target in WAT DC record -> derived      [A]
           S3 clock/PIT/CMOS in a region (like SERVICE_CLOCK)     [A]
           S4 one sync impl (ThreadManager + SYNC_TABLE)          [A,B]
           S5 titles/menus/cursor bits in WAT tables              [A]
           S6 deterministic ids . S7 VFS handles = pure records   [A]
           S8 Worker = instance SNAP + small descriptor           [B]
           S9 send/DllMain closures -> data (only on evidence)    [B]
           S10 textures re-uploaded from $gtc + guest memory      [C]
           S11 wave/MIDI queues in a region, guest-clock pumps    [C]
           S12 hybrid globals: keep 147 hot + 639 per-thread (+283
               GL/D3D warm until measured); 3061 cold -> per-subsystem
               STATE regions, help first -> GLOB 4130 -> ~1070, no
               spawn copies for moved state                      [B,D]
           => A ~25 -> ~12 JS-authoritative items; B no Worker part;
              C no CPU-shadow ledger. Net cost +2-3 wk (S12 off-path)
  STAGES   A 2D/1-thread/CLI ~4.5-7 wk . B threads ~2-3 wk
           C GPU/audio/net ~4-5 wk . D browser save-states: later
  REFUSE   loudly, never "close enough": live child process, vlan link,
           pending lazy fetch, worker mid-RPC, JS continuation (cross-thread
           send, DllMain, COM call), WebGL depth live, unknown/missing part,
           digest/module/schema/config mismatch
 ----------------------------------------------------------------------------
```

## 1. Goal and non-goals

Save the complete emulator state at a batch boundary, then restore it in a
fresh process so the run continues **bit-identically**: every byte of wasm
memory, every mutable global of every instance, and every piece of host state
that can influence a later import result, host memory write or rendered pixel.

Uses, in order:

1. **Start benchmarks and wasm-replay recordings mid-gameplay** without
   paying for boot. A Heroes II gameplay window at batch 2030 or an RA mission
   at batch 100000 today costs minutes of boot every recording.
2. **Later, user save-states** in the browser (stage D, out of scope here, but
   nothing below may preclude it).

Non-goals: live migration between module builds; snapshotting in the middle
of a wasm call; snapshotting a process tree with live children or a live
network peer (refused, section 11).

## 2. What already exists

| piece | where | what it gives us |
|---|---|---|
| WARP `SNAP` | `tools/wasm-replay/record.js` on `bench/engines` (1010af194, **not on main**) | nonzero 4 KB pages + every instance's mutable globals; proven hash-exact on d8/sm/jsc/wasm2c. Heroes II: 4863 pages (19 MB raw), 2 instances, 268-677 ms to take |
| `gexport.js` | same branch | exports every mutable global as `__wrg<idx>`; code bytes unchanged |
| WARP `HASH` | `log-format.js` `hashWords` | FNV + position-weighted sum of all memory; the VERIFY hash |
| fork-time VFS+registry snapshot | `lib/cli-memory-child.js` `capture`/`validate`/`restore`/`delta` | writable C: namespace, dirs, attrs, FILETIMEs, volume metadata, `storage.exportStore()`; readonly drives as source-owned recipes + pins (`readonly-media-context.js`) |
| registry/INI store | `lib/storage.js` `exportStore`/`importStore`/`clearStore` | already a flat `reg:`/`ini:` string map |
| VFS export | `lib/vfs-export.js` | host-dir export (not used for snapshots; useful for debugging one) |
| GPU stream dump | `--gpu-stream-dump` / `tools/gpu-stream.js` | every v2 record plus the arena bytes it reads: the raw material of the GPU ledger (stage C) |
| frozen/controlled runs | `--frozen`, `--control-stdin` `{"action":"step"}` | a natural place to issue `snapshot` at a parked batch |

The wasm side is the easy half and is essentially done. **Most of the OS lives
in wasm memory**: `src/00-regions.wat` declares the window records, class
records, Z order, thread message queues, post queues, timers, MM timers,
critical-section table, sync table, GDI object/DC/region tables, DX surface
metadata, GPU stream ring, VSOCK table, DLL table, page tables and the decoded
code caches as regions. They come back with the memory chunk for free. The
work is the **host**: device state, caches, and the authoritative tables that
still live in JS closures.

## 3. State inventory

Surveyed 2026-11-29 on `origin/main` 8ceeeaea6 by reading code: ~150 of the
192 `lib/*.js` files, plus `host.js` and the host wiring in `test/run.js`.
UI-only files (touch controls, perf HUD, agent/pairing, media import UI) were
only grepped. `test/run.js` and `host.js` are 141k lines of host JS together
with `lib/`.

### 3.1 Headline counts

**Pattern census.** Every hit is a candidate for the coverage gate
(section 7.3). These are regex counts over `lib/*.js host.js test/run.js`:

| pattern | hits | files |
|---|---:|---:|
| `new Map(` / `new Set(` / `new WeakMap(` | 408 / 318 / 42 | 98 / 86 / 25 |
| `this.X =` | 2109 | 52 |
| `new Promise(` | 127 | 37 |
| `setTimeout` / `setInterval` / `setImmediate` / `requestAnimationFrame` | 122 / 31 / 12 / 17 | 39 / 15 / 4 / 8 |
| `new Worker(` / `SharedArrayBuffer(` / `Atomics.wait` | 14 / 27 / 36 | 10 / 13 / 13 |
| `Date.now()` / `performance.now()` | 153 / 131 | 41 / 49 |
| `Math.random()` / `getRandomValues` | 4 / 5 | 4 / 4 |
| WebGL object creation / `AudioContext` | 39 / 56 | 3 / 7 |

**Inventory rows**, each a distinct stateful object found by the survey. The
row counts are approximate:

| area | rows | serialize | derived / drop / rebuild | refuse while live | config |
|---|---:|---:|---:|---:|---:|
| VFS, registry, byte providers, DLL/NE loader | ~48 | 22 | 10 | 12 | 4 |
| renderer, window host, input, `createHostImports` closure | ~56 | 20 | 22 | 9 | 5 |
| threads, RPC, COM, cross-process | ~55 | 20 | 10 | 25 | — |
| GPU stream executors, audio, vlan | ~50 | 18 | 14 | 14 | 4 |
| run.js/host.js wiring and clocks | ~45 | 20 | 10 | 7 | 8 |
| **total** | **~254** | **~100** | **~66** | **~67** | **~21** |

**The two findings that decide the design:**

1. **The wasm side is the OS.** USER/GDI/kernel tables, queues, timers, sync
   table, critical sections, GPU ring and texture-cache bookkeeping, DLL
   table, VSOCK table and the service-clock ledger are all memory regions.
   DLL and NE module state can be fully rebuilt from guest memory.
   `dll-loader.js` holds no module list, and `loadedModuleNames` re-reads the
   guest tables. GDI **pixels** also live in wasm. The `GdiSurface` storage is
   a view of memory, and the canvas is "only a derived presentation cache"
   (`host-imports.js` at `gdi_surface_create`).
2. **About 25 pieces of host state are authoritative in JS and guest-visible.**
   Losing any one of them produces a silently different run. They are what
   stage A is mostly about, listed in 3.2 with **A**. Examples:
   - the GDI surface → hwnd binding table;
   - renderer z-order, restore rects and foreground;
   - top-level window titles and `CreateMenu` trees;
   - built cursors;
   - the host sync objects;
   - VFS handles and section mappings, including the JS-only bytes of
     pagefile-backed sections;
   - registry handles and COM class registrations;
   - the PIT, CMOS and calendar offset;
   - the batch-clock epoch;
   - waveOut and MIDI queues.

### 3.2 State inventory

Kinds: **D** plain data, **C** derived cache, **R** live resource (fd,
canvas, fetch), **P** promise/closure, **G** GPU, **W** Worker/SAB, **K**
clock/random, **T** timer, **F** config fixed at startup. Strategy:
**ser** = serialize in a part, **reb** = rebuild from memory or another part,
**drop** = discard and let it repopulate, **ref** = the part's `quiesce`
refuses while this is non-empty, **fp** = covered by the run-config
fingerprint. **A** marks JS-authoritative, guest-visible state.

#### VFS, registry, loader (stage A)

| file | object | kind | restore |
|---|---|---|---|
| filesystem.js | `VirtualFS.files` (writable drives), `dirs`, `readOnlyDrives`, volume maps, `fileApisAnsi`, `cwd`, `_tempCounter` **A** | D | ser. Unchanged manifest files go by sha256; written bytes go to `FILE` blobs. Provider-backed read-only entries: reb from the mount recipe |
| filesystem.js | `handles` (`VfsHandleMap`: path, pos, access, `fileOwner` refs/locks, `closed` tombstones, `crtOpenFlags`, shared-position groups) **A** | D + refs | ser by path. Re-bind `entry`; keep `fileOwner` identity and shared-position groups |
| filesystem.js | `_nextHandle`, `_nextLegacyHandle`, `_nextFindHandle`, `_fileIdentity` (ids + `next`) **A** | D | ser (handles are never recycled, so these counters decide later handle values) |
| filesystem.js | `findHandles`, `changeNotifications` (data part), `fileByteLocks` | D | ser. Notification callbacks are re-attached by the sync part |
| filesystem.js | `_mappings` (including **`mapping.anon` section bytes, JS-only**), `_mappedViews`, `_nextMappingHandle`, `_mapAllocPtr` **A** | D | ser |
| filesystem.js | `pendingRead`, `readFaults`, `_threadIo[*].{pendingRead,_lockRead,_rtfOpen}`, `filePendingReads`, `_pendingProviderMappings`, `_diskHandlesRetired` | P | ref |
| filesystem.js | `_readRetries`, `_bpCache`, provider `data` caches | C | drop |
| filesystem.js | `currentFileTime()` uses `Date.now()` | K | **a determinism hole even without snapshots**: file times ignore the pinned calendar. Pre-requisite fix: route it through `ctx.calendarClock` |
| byte-provider.js | `NodeFileProvider.fd`, `HttpRangeProvider` bodies, `ChunkCache._chunks`/`_pinned` | R/C | reopen by path or url and verify `sourcePin`; drop chunks; re-`preload` pinned ranges |
| byte-provider.js | `ChunkCache._inflight`, `_opening`, `_pendingParts`, download and retry timers | P/T | ref |
| byte-provider.js | `SparseByteProvider` pages (copy-on-write over read-only media) **A** | D | ser via the existing `snapshot()` / `vfs.restoreSparseFile` |
| readonly-media-context.js | `vfs.readonlyMediaContexts` | D + refs | existing `capture()` / `restore()` |
| zip-mount.js, iso9660.js, cdrom.js | lazy member loaders, `loaded` track promises | P/C | reb by remounting; ref while `mountZip` runs |
| vfs-overlay.js, vfs-persistence.js | dirty journal, `flushChain`, `pending` | D/P | `flush()` at quiesce; ref while unsettled |
| storage.js | `_persistentStore` (`reg:`/`ini:`) **A** | D | ser (existing `exportStore`/`importStore`) |
| storage.js | `_regHandles`, `_nextRegHandle` (module-global) **A** | D | ser |
| storage.js | `_comState` (`classes`, `cookies`, `nextCookie`, `proxyStubClasses`, ...), `_comPendingDll` **A** | D | ser (`comPendingScope.save/restore` exists) |
| storage.js | `_deviceStore` | C | reb (`_initDeviceRegistry`). Ser it instead if guest writes turn out to persist (to be checked during implementation) |
| storage.js | `_iniMaterializing` | P | ref. It is a WeakMap and cannot be enumerated, so it needs a counter |
| shared-heap.js | `SharedHeap` (`handle` random tag, `bytes`, `top`, `live`, `free`, `sections`, `nextSection`) **A** | D/K | ser when this process is the only client; ref otherwise |
| dll-loader.js | module list, bases, relocations, lifecycle | in memory | nothing to do |
| dll-loader.js | `dllCallbackOwners` gates and generators, `dllMainSteps` / `dllUnloadSteps` | P | ref (the existing `receipt()` is the "unwound" check) |
| ne-lifecycle.js | `images` | C | reb from source bytes |

#### Windows, GDI, input, `createHostImports` closure (stage A)

| file | object | kind | restore |
|---|---|---|---|
| host-imports.js | `_gdiSurfacePresentations` metadata (bits, stride, bpp, palette ptr, masks, `targetHwnd`/`targetDesktop`/`targetOverlay`, `writeSeq`) **A** | D + R | ser the metadata. On restore, re-run `gdi_surface_create` + `gdi_surface_attach` and mark the surface fully dirty, so the pixels come back from memory |
| host-imports.js | `_syncObjects`, `_syncNamedObjects`, `_nextSyncHandle` **A** | D | ser |
| host-imports.js | `_builtCursorCss` **A** (WAT sends the pixels only once per handle) | D | ser |
| host-imports.js | `_daImages` (ids returned to the guest) **A** | D | ser the ordered path list; re-resolve from the VFS |
| host-imports.js | `_dxPresentationActive`, `_dxExplicitPrimarySlot`, `_dxAllocationGenerations`/`Sequence` | D | ser |
| host-imports.js | `ctx.pitTimer` (`tick`, `systemControl`, `counters`, `origin`) **A** | D/K | ser. **Pre-requisite: in the CLI the PIT reads `performance.now()`** (`ctx.pitNowMs` is never set in run.js), which is a determinism hole today. Bind it to the guest clock |
| host-imports.js | `ctx.cmosRtc` (`ram`, `index`, `flags`, `previous`, `frozen`), `ctx.calendarClock.offsetMs` **A** | D | ser (needs an accessor on the factory closure) |
| host-imports.js | `_regionPresentations` (HRGN bands) | D | ser (small) |
| host-imports.js | `ctx.desktopWallpaper` | D | ser path and tiled flag; re-apply |
| host-imports.js | `_owedPresentRequest`, `set_wallpaper` late `.then` | P | ref |
| host-imports.js | `_dxPresentedSignatures`, `_dxPendingPresentSeq`, `_dxLiveSurfaceSlots` (+`Bootstrapped`), `_cursorCssCache`, `_pixelCache`, `_dxPresent*` scratch, `_daLastBlit` | C | drop. Rebuilt by the `DX_OBJECTS` census or the next present |
| host-imports.js | `unmappedFaults`, `_waveStats`, `ctx.lastUnimplemented`, `_unresolvedOrdinals` | D (diag) | diag |
| host-window.js | `ctx._windowText` (top-level titles; `GetWindowTextLength` reads the host) **A** | D | ser |
| host-window.js | `ctx._hostMenus`, `ctx._nextHostMenu` (`CreateMenu`/`AppendMenu` trees) **A** | D | ser |
| host-window.js | `keyboardBuffers` (DirectInput keyboard) **A** | D | ser, or ref if non-empty |
| host-window.js | `windowLookupContexts` | R | reb (re-register the new ctx) |
| renderer.js | `windows` records: `zOrder`/`_nextZ`, `_restoreRect`, `_minimizeRestoreRect`, `_maximized`/`_minimized`, `visible`, dialog-kind bits, `ownerHwnd`, `parentHwnd`, `className`, `region`, `_menuId` **A** | D | ser the plain fields (no canvases). Geometry and style are mirrored from WAT and are cross-checked against `wnd_*` exports on restore |
| renderer.js | `_foregroundWindow`, `_diForegroundWindow` **A** | D | ser as an hwnd |
| renderer.js | `inputQueue`, `_activeInputEvent`, `_mouseButtonsMask`, `_menuMode`, `_notifyIcons` | D | ser |
| renderer.js | back canvases, `_dxFrameLayer`, desktop/wallpaper canvases, `_parentSnapshot` | R | reb (the canonical surfaces re-attach and the next flush repaints); drop parent snapshots (cosmetic only) |
| renderer.js | `_gpuFrameLayer.pendingWindowReadback` (the GL frame exists only on the GPU) | G | at quiesce, `resolveGpuWindowReadback(hwnd)` for every window; ref if that fails |
| renderer.js | `restoreParentUnderChild` and legacy `draw_rect`/`draw_text` (pixels painted directly into the canvas) | R | not guest-visible (guest screen reads go through canonical surfaces). Restore repaints; recorded as a known cosmetic delta for PNG comparisons |
| renderer.js | `_gdiWriteSeq`, `_surfaceWriteSeq`, `_d3dimGdiPatches` | D | ser (compositor ordering) |
| renderer.js | repaint rAF, caret blink, `_animatedRect*`, `_pendingBackingGrowth`, `_workerGuestSliceDepth`/`_workerGdiPaintDepth` | T/D | cancel and reschedule; ref if a depth is non-zero |
| renderer.js | `singleAppMode`, `viewMode`, zoom, colors, fonts | F | fp / host config |
| renderer-input.js | `_physicalKeys`, `_asyncKeys`, modifier owners, `_mouseX/_mouseY`, `_diKeyboardClients`/`Sequence`, `_nativeTextClipboard` **A** | D | ser |
| renderer-input.js | drag/resize/capture gestures (`_draggingWin`, `_resizingWin`, `_menuMouseCapture`, ...), `_imeComposition`, `_buttonHoldTimer` | D/T | ref if live (in the CLI they only become live by scripted input) |
| renderer-input.js | cursor-warp and relative-mouse heuristics (`performance.now`) | K | ser the state; under VERIFY they must be on the guest clock (to be checked during implementation) |
| gdi-surface.js, surface.js, raster-canvas.js, dib.js, presentation-filter.js | views, LUTs, post-filter | C/R | reb with their owner |
| browser-input.js | DOM wiring | — | page-lifetime, not guest state (stage D) |

#### Clocks, input schedule, loop (stage A)

| file | object | kind | restore |
|---|---|---|---|
| batch-clock.js (batch mode) | `state {batch, callsInBatch, lastTick, pausedMs}`, closure `epochBatch`, `epochMs`, `batchStep` **A** | D | ser. The closure needs an accessor |
| batch-clock.js (service mode, the default) | `totals` (blocks, pausedMs) and `active`. These are in guest memory at `SERVICE_CLOCK` after `bindMemory` | in memory | restore must not re-run `bindMemory`'s copy over the restored region |
| batch-clock.js | service `readers[]` per instance: `last` (block baseline), `runEndMs`, `depth` | D | ser. `last` must equal the restored `get_blocks_now`; assert `depth == 0` |
| startup-clock.js | `state {active, offset, endedAtRaw, reason}` | D | ser |
| run.js | `CLOCK_ORIGIN` (a `const`, `Date.now()` at load) | K | only matters for `--real-ticks`: make it rebindable and rebase it |
| run.js | `DX_LOCK_PAUSE`, `VBLANK`, `SPIN_PARK` counters (charge `pausedMs`) | D | ser |
| run.js | `scheduledInput`, `inputEvent`, `inputQueue`, `crossThreadMsgs`, `lastInputEvent` | D | ser (filtered to `batch >= N`) |
| cli-guarded-input.js | tickets with wall deadlines | P/T | ref |
| run.js | `batch`, `batchesRun`, `apiCount`, `BATCH_SIZE` (mutable via `set-batch-size`), `netWaits`, `goPending`, stuck-detector fingerprints | D | ser (the stuck detector is diag but cheap) |
| run.js | `--control` replies (`liveOutstanding`, `controlWake`, `controlStepWaiter`) | P | settle before saving; the control command that requested the save is answered after it |
| run.js | `ctx.comInterfaces` | P | ref unless idle; reb lazily |
| run.js | `processDesktop` (`pending`, seen counters) | W | reb; ref if another session is live |
| run.js | `vfsOverlay`, `videoRecorder`, `gameplayBench`, `audioTapPumps` | P | flush, or ref |
| run.js | `deadlineMs` (`--max-seconds`) | K | rebase on the remaining time |

#### Threads (stage B)

| file | object | kind | restore |
|---|---|---|---|
| thread-manager.js | `threads` Map **in order**, record fields (`state`, `tid`, `startAddr`, `param`, `suspendCount`, `priority`, `locale`, `comApartment`, `fsBase`, `stackAlloc`, `sleepUntil`, `localSleepUntil`, `importRetryAt`, `waitStartedAt`, `parkedCriticalSection`, `mainSendDeferred`, `grantedWait`, `exitCode`) **A** | D | ser. `instance`/`link` are rebuilt. Map order matters: `_threadEntries` sorts it stably |
| thread-manager.js | `parkedWait` + `parkedWaitDone` (the signal is **already consumed**) **A** | D | ser as a value; never re-poll |
| thread-manager.js | `_nextHandle`, `_spawnedCount`, `_threadHandleAliases`, `_mainThreadState`, `_pendingThreads` | D | ser |
| thread-manager.js | `_syncRefs`, `_syncNames`, `_syncCurrentHandles`, `_syncEverUsed`, `_syncHandleToIdx`, `_nextSyncHandle`, `_namedSyncObjects` (JS metadata beside the in-memory `get_sync_table()`) **A** | D | ser, and check consistency with the sync table |
| thread-manager.js | `_mainSleepUntil`, `_mainWaitState`, `_audioThreadHotUntil`, `_audioPriorityNextHotFirst`, `_cooperativeWakeTargets`, `_dcNow` | D | ser |
| thread-manager.js | `slicePromise`, `inFlight`, `freeRunPending`, `ioFill`, `_dllAttachOperation`, `_spawningWorkers`, `_backgroundSpawnFlight`, `_signalWakeQueued`, `_sliceDoneWake`, `_writerObservationBoundary.held` | P | ref |
| thread-manager.js | `_renderSendContinuations` / `_renderSendTargets` (a cooperative cross-thread send as a `{resume: drive}` closure) | P | ref in B. A data-form rewrite is open question Q5 |
| thread-manager.js | `_authorityEvents`, `_authorityWaits` (CLI cross-process named events) | W | ref |
| guest-thread-host.js | `WorkerLink.worker`, `_pending`, `_readyPromise`, `sendDrivers`, `threadSendDepth`, `_waveOffer`, `_dllResourceRequests`; `threadLinks`, `_startingLinks`, `slotTid`, `_nextSlot` (never reused) | W/P/D | respawn with an "adopt" command. Ser `_nextSlot`/`slotTid`; ref on pending items |
| guest-thread-host.js | `waveRegistrations`, `midiRegistrations` | D | ser |
| guest-rpc.js | per-slot control block in `$THREAD_RPC` (in memory) | W | every `STATUS` must be IDLE; slot-0 published words are republished |
| guest-rpc.js | broker `pending`, `comPending` | P | ref |
| guest-worker.js | `instance` globals | W | `GLOB` |
| guest-worker.js | `threadSendFrames`, `threadSendWaits` (`epoch`, `rootSend`, `resumes`), `guestThreadDlls`, `guestThreadDetached`, wave/MIDI registrations | D | ser when frames and `rootSend` are empty; ref otherwise |
| guest-worker.js | `pendingDllLookups`, observers, COM runtime | P | ref |
| worker-imports.js | `INHERITED_WASM_GLOBALS` (propagated at spawn) | F | superseded by `GLOB` |
| thread-send-waits.js, process-send-broker.js, com-guest-continuation.js, com-interface-runtime.js, com-owned-*.js, process-boot.js `beginScopedLibraryYield`, main-io-wait.js, native-fault-latch.js | nested-send drivers, COM call stacks, LoadLibrary transactions, I/O waits | P | ref (these are suspended JS continuations; section 4.3) |
| named-event-authority.js, process-desktop.js | external authority Workers | W | ref while this process holds refs or waits |

#### GPU, audio, network (stage C)

| file | object | kind | restore |
|---|---|---|---|
| (WAT) `$GPU_STREAM` ring, arena, caps block, `$gtc_*`, `$GPS_LAZY`, Glide texture RAM and LFB stage | in memory | must be drained (`read_pos == write_pos`, `done_seq == submit_seq`, `error_code == 0`, no `producer_lock`); clear `consumer`; refuse if the executor's `caps()` differs from the stored caps block |
| gpu-stream-software.js | `res`: TEX2D/CUBE `levels[].pixels`, VBUF/IBUF `bytes` (JS heap); `shaders`, `layouts`, `samplers`, sticky `target`/`viewport`/`raster`/`bound`/`consts`/`vconsts`/`clip` **A** | D | ser. RT/DS bytes live in the guest heap and come back with memory; ser the guest↔wa maps |
| d3d9-software-backend.js | `Device` `colorSurfaces`, `depthSurfaces`, `residentTextures` (guest-heap blocks), `fixedCache`, `queries`, `completedSamples` | D | ser the maps (bytes are in memory); ref if `active` |
| gpu-stream-webgl.js | `res` (textures, RT+FBO, DS renderbuffers, VBUF/IBUF, programs); sticky state | G | **resource ledger** (section 8.2); DS has no WebGL readback, so replay the ledger or ref |
| gpu-stream-webgl.js | `occlusion` (an open query) | G | ref |
| gpu-stream-webgl.js, gpu-backend.js, headless-gl.js | scratch GL objects, wrapper caches, GL context | C/R | reb |
| gpu-stream-host.js | `Bridge` routing, `Presenter.stamp` | P/D | reb; call `Presenter.reset()` |
| gpu-stream.js | `NullExecutor` (`live`, `filled`, `hash`, `occlusion`), `DumpWriter.fd` | D/R | ser; reopen the dump fd for append |
| d3d-command-stream.js, d3d-render-worker.js | legacy software-GL Threads transport | W | ref unless SUBMITTED==COMPLETED (it may be unreachable now) |
| host-audio.js | `_voices` (`_next`, per-voice `rate`, `bytesWritten`, `paused`, `snapshotStartMs`/`Byte`, `cursorStart`, `rateClocks`, `ringPtr`/`ringLen`, `notify` progress) **A** | D/K | ser. Exact on the guest clock (CLI); AudioContext-time bases are rebased (browser, not exact) |
| host-audio.js | voice `sources`, `timers`, gain/pan nodes, worklet node | R/T | drop; re-issue `playRing` from guest memory |
| host-audio.js | `waveDoneQueue` (`dueMs`/`dueByte`), `waveScheduledHeaders`, `waveRegistrations`, `waveSubmissionSerial`, `waveOutOpenHandles`, `pendingWaveDoneCount`, `waveFunctionDoneQueue`, `directSoundLoopingVoices` **A** | D | ser (rebuild the `guestMemory` closures) |
| host-audio.js | `_midiOut` devices and stream sequencer (`queue`, `due`, `tempo`, `division`, `remainder`), `_mci` devices and positions, mixer volumes/mutes **A** | D | ser; drop TinySynth and re-push program/controller state into it |
| host-audio.js | mixer peaks (wall clock) | K | restored as 0; ref if the guest has queried peaks (open question Q7) |
| host-audio.js | `setInterval(notifyPump)`, MCI/MIDI/CD timers (wall-clock event-loop turns) | T | **a nondeterminism source for MCI/MIDI apps today**. VERIFY must use apps that avoid them, or drive them from the guest clock first |
| host-audio.js | `_waveIn` devices, `_beepState` tones, browser waveOut poll | R/T | ref |
| host-audio.js | `_audioOutFd`, `_audioOutCount` | R | reopen and truncate to `bytes` |
| audio-worklet-host.js | worklet cursor SAB | W/K | browser only; drop and re-route |
| vlan-wire.js | `Wire.inbox` and counters | D | ser only for a `LoopbackSegment` wholly inside this snapshot |
| vlan-wire.js, vlan-star.js, vlan-rtc.js, vlan-room.js | `ProcessWire`, star links, `HostProbe` timer, `RtcWire`, `Network`, `Room` | R/T/K | ref |


## 4. Quiesce protocol

A snapshot is taken only at a **quiescent point**: the top of the CLI batch
loop (`for (let batch = 0; ...)` in `test/run.js`, the exact place
`replayRecorder.mark(1, batch)` sits on `bench/engines`), before
`processDesktop.poll()` and before batch `N`'s first export call.

### 4.1 Why the loop top, not after the prelude

The batch prelude (`processDesktop.poll`, `ctx.comInterfaces.drain`, overlay
flush, `tickState.batch = batch`, `restoreMainWait`, `pumpAudioCompletions`,
`pumpWaveCallbacks`) does guest-visible work. If the snapshot were taken
after it (the `--control` park point, ~line 8573), restore would have to
resume *inside* the prelude. At the top, the restored process simply executes
batch N from its first line, exactly as the uninterrupted run does. A
`{"action":"snapshot"}` control command received at the park point is
therefore **deferred to the next loop top**, and its reply names that batch.

### 4.2 The check, stage by stage

`snapshot.quiesce()` asks every registered part, in order, and the first
non-null reason refuses (or slides, with `B+`):

| stage | must hold at the top of batch N |
|---|---|
| A | no wasm frame (true by construction between batches: no JSPI, every export call is awaited inside the iteration); no host-service yield in progress (LoadLibrary / COM DLL load / modal handoff services finished; a guest *parked* in yields 1/7/9/10/... whose state is in globals is fine); VFS `pendingRead`, `readFaults` with fetch, `_threadIo` fills, `_pendingProviderMappings` empty; no `ChunkCache._inflight`; overlay/persistence flushed; `dllCallbackOwners` unwound; `comInterfaces` idle; no guarded-input ticket; no `_owedPresentRequest`; every GL window readback resolved; renderer paint depths zero; no live child process or second desktop session |
| B | all of the above, plus: no thread `inFlight`/`slicePromise`/`freeRunPending`/`ioFill`/`_dllAttachOperation`; `_spawningWorkers`/`_backgroundSpawnFlight` null; every `WorkerLink._pending` empty; broker `pending` empty; every `$THREAD_RPC` slot `STATUS == IDLE`; no `_renderSendContinuations`, `sendDrivers`, `threadSendFrames`, `ProcessSendBroker.requests`, `ComGuestContinuation.frames`; no authority waits |
| C | all of the above, plus: every GPU ring drained and error-free, no open occlusion query, render owner/Worker acknowledged a flush; audio state on the guest clock (no `AudioContext`, no worklet routing) or refuse; no `waveIn`, beep, vlan link, probe timer or RTC peer |

### 4.3 Suspended JS continuations

Some guest states are held as **JS closures, not data**: the cooperative
cross-thread `SendMessage` driver (`_renderSendContinuations`), DllMain
generators (`dllMainSteps`, `dllUnloadSteps`), `beginScopedLibraryYield`
transactions inside a nested send, `ComGuestContinuation.invoke` loops, and
cross-process send drivers. A closure cannot be written to a file. The
design is to **refuse while any exists**. They are short-lived (one
`SendMessage` round trip, one DllMain), so `B+` slides past them in a few
batches. Rewriting the most common one, the cross-thread send chain, as data
(`{target tid, request, saved regs, vblankPark}` frames) is possible and is
open question Q5. It matters only if real apps sit inside a send at every
batch boundary.

### 4.4 Reaching quiescence deterministically

Quiescence is a predicate over state, so under a deterministic clock it is
reached at the same batch in every run:

- **Cooperative scheduler (default)**: every guest thread runs inside the
  main batch loop and is between slices at the loop top. Determinism comes
  from `--branch-clock` (block budget = executed branches, a wasm global) or
  the default service clock (guest time from retired blocks). Either one, plus
  the pinned calendar and the UTC zone.
- **`--threads` (Workers, CLI)**: the batch's worker rounds end in
  `await Promise.all(... _runWorkerThread ...)`, so after the last round
  every slice has returned. A Worker that is blocked in an RPC is always
  *inside* a slice, so a returned slice means its RPC slot is idle. Background
  spawn passes are the exception: `startPendingWorkers` does not join them.
  So the gate adds the stage-B checks above. Worker interleaving itself is not
  deterministic (section 10).
- **Browser free-run (stage D)**: there is no natural boundary. Build one
  with the existing writer-observation machinery:
  1. `holdWriterObservationBoundary()` parks new dispatches in `held`.
  2. Poll the `attachWriterObservationAtBoundary` predicate, extended with
     the stage-B checks.
  3. Snapshot. `held` is plain data (handle, sliceSize, sync) and is saved as
     "runnable".
  4. Release.

## 5. Snapshot format (`WASNAP`)

One file, little-endian, chunked, append-only within a version.

```
header (64 bytes)
  magic 'WSNP'  u32 formatVersion  u32 flags
  sha256(module bytes as shipped, i.e. BEFORE gexport)   32 bytes
  u32 gexportVersion  u32 hostSchemaHash  u32 batch  u32 chunkCount
chunk*  { tag[4]  u16 partVersion  u16 codec(0 raw,1 zstd)  u32 partIdLen
          partId utf8  u64 rawLen  u64 storedLen  sha256(raw)  payload }
trailer { 'WEND'  sha256(all chunk digests) }
```

Chunks:

| tag | content |
|---|---|
| `META` | JSON: app id, `lib/apps.js` entry hash, the resolved file manifest `[guestPath, hostPath, sha256, size]`, the **run-config fingerprint** (section 5.2), stage set, wall time of capture (informational only), host (node version, platform), `git rev-parse HEAD` and dirty flag |
| `MEMM` | memory: `u32 pages` (=`memory.size`), page bitmap (1 bit per 4 KB page: 131072 bits = 16 KB at 512 MB), then the set pages in order. zstd level 3, 8 MB frames so restore can stream-decompress |
| `GLOB` | per instance: `u32 instanceId`, `u32 tid`, then `(globalIndex, type, value)` for every mutable global, in index order. 4,130 mutable globals in the compiled module today (17 KB of values, ~30-50 KB with index/type framing per instance); ~1,070 after S12 |
| `INST` | instance table: creation order, guest tid, kind (`main`/`coop`/`worker`), the slot in `$THREAD_RPC`, and which globals were propagated at spawn (for the stage B Worker respawn) |
| `HOST` | one per registered part, `partId` = `vfs`, `registry`, `renderer`, ...; payload = the part's `{ json, blobs[] }` encoded as section 5.1 |
| `FILE` | content-addressed blob store for VFS bytes: `sha256 -> bytes`, written once, referenced from the `vfs` part. Manifest files that are **unchanged** are *not* stored, only referenced by guest path + sha256 (the evidence-storage rule: never copy game media) |
| `DIGS` | per-part state digests at save time (VERIFY localisation, section 9) |

### 5.1 Part payload encoding

Parts return `{ json, blobs }`: `json` is a plain JSON value (no Maps, no
typed arrays, no `undefined`, keys emitted in insertion order), `blobs` an
array of `Uint8Array` referenced from `json` as `{"$blob": i}`. Not
`v8.serialize` (what `cli-memory-child.js` uses for IPC): that format is not
available in a browser and not stable across Node majors, and stage D must read
the same file. A helper `snapCodec.mapToJson/jsonToMap` keeps the Map/Set
boilerplate out of every part.

### 5.2 Binding and compatibility

Restore refuses unless all of these match exactly:

- **module sha256** (of the shipped `build/wine-assembly.wasm`, not the
  gexport twin) — a different build has different global indices and region
  bases (`lib/region-map.generated.js` moves on any region change, see
  CLAUDE.md), so there is no "compatible" older build;
- **gexport version** (how globals are reached, section 6.1);
- **host schema hash**: a hash over every registered part's `(id, version)`
  and the coverage manifest (section 7.3). A host commit that changes any
  part's layout bumps its version and old snapshots are refused, not
  migrated. Migration is a stage D concern for user save-states only;
- **run-config fingerprint**: every flag that changes guest-visible execution:
  `--batch-size`, `--thread-batch-size`, clock mode (`--clock`,
  `--branch-clock`, `--tick-ms-per-batch`, `--cpu-blocks-per-second`,
  `--time-scale`, `--wall-clock-ms`, `--tz`), `--screen`, codepage, `--no-uop`
  / `--no-fold=` / experiment bits from `test/runner-experiments.js`, threads
  mode, renderer backends (`glideBackend`, `glGpsBackend`, `d3dimBackend`,
  `d3d9GpsBackend`, `--headless-gl`), `--no-flip-vsync` / `--flip-caps`,
  `--spawn-processes`, `--child-transport`. Diagnostic-only flags
  (`--trace-*`, `--quiet-api`, `--png`, `--count`) are deliberately excluded so
  a restored run can trace differently from the run that saved it.
  `--snapshot-load` *adopts* the fingerprint and errors on an explicit
  conflicting flag, rather than silently running with a different one.
- **manifest**: every referenced file's sha256 must match what is on disk now.

### 5.3 Size estimates

Measured from the existing WARP SNAPs (`scratch/runs/20261127-engine-compare/rec/*.warp.json`):

| case | nonzero 4 KB pages | raw | zstd-3 (est., 3-6x on emulator memory) |
|---|---:|---:|---:|
| Heroes II demo loading (batch 1200) | 3761 | 15 MB | 3-5 MB |
| Heroes II demo gameplay (batch 2030) | 4863 | 19 MB | 4-6 MB |
| Heroes II gameplay, `--no-uop` | 3412 | 14 MB | 3-4 MB |
| large 3D / threaded app (estimate: thread cache partitions ~26 MB, UOP arenas, DIB arena, VirtualAlloc backing in use) | 15-60k | 60-250 MB | 15-60 MB |
| worst case, every page dirty (`bigMemory` excluded) | 131072 | 512 MB | — |

The bitmap makes zero pages free. Two cheap reductions, both **off by default
because they break bit-identity of memory**: `--snapshot-drop-caches` zeroes
the decoded-code cache and UOP arenas and sets the "cache empty" globals
(restore is then *behaviourally* but not *memory-hash* identical — the Heroes
II `--no-uop` hash differs for exactly this reason, `docs/wasm-replay.md`).
`bigMemory: true` apps (Black & White 2) add the `$VIRTUAL_BACKING_EXT` window
above 512 MB to `MEMM` as more pages; restore refuses if the host cannot
create a memory of the saved `memory.size`.

Save time: the WARP SNAP's 268-677 ms is a JS word loop; a 64-bit-word
nonzero scan plus zstd is expected to be ~0.5-2 s for 20-60 MB of pages.
Restore is a copy plus decompress, under 1 s for the common case.

## 6. The wasm part

### 6.1 Reaching the globals

Mutable globals are not exported, so the host cannot read them. Two options
(open question Q1):

- **(a) gexport at load time.** The host always loads the module through
  `gexport()` (a pure export-section rewrite, milliseconds) when a snapshot
  flag is present. Code is byte-identical; the module the engine compiles is
  not, so the binding hash is of the *input* module plus `gexportVersion`.
  Zero WAT changes; works today.
- **(b) compiler-generated `snapshot_globals_save(ptr)` /
  `snapshot_globals_restore(ptr)`** exports, emitted as a generated fragment
  like `09b2-dispatch-table.generated.wat`, writing every mutable global into a
  reserved region. One module for every host and the browser; costs a code
  generator and a region. (A generated fragment, not a new WATX language
  feature; still flagged for sign-off.)

The design assumes (a) for stages A-C and leaves (b) for stage D, where the
browser should not ship two modules.

### 6.2 Instances

The main instance plus, under the cooperative scheduler, one instance per guest
thread (`ThreadManager` creates them via `instantiateCooperative`), all over
the one shared memory. `GLOB` holds each instance's globals; `INST` the order.
Restore instantiates them in the same order **without running their start
paths**: the thread manager gets a `restoreThread(record, globals)` entry that
builds the instance and the JS thread record (section 8, part `threads`)
instead of `CreateThread`'s spawn path. Funcref table and data segments are
immutable (no `table.set`, `data.drop` or `memory.grow` anywhere in `src/`),
so nothing else in the instance is stateful.

## 7. Per-subsystem interface and the registry

### 7.1 Interface

```js
// lib/snapshot/registry.js  (works in node and browser, no deps)
snapshot.register({
  id: 'vfs',                 // unique, stable; the chunk partId
  version: 1,                // bump on any layout change -> old files refused
  stage: 'A',                // 'A' | 'B' | 'C'
  owner: 'lib/filesystem.js',
  after: ['memory'],         // restore ordering (topologically sorted)
  claims: ['VirtualFS#files', 'VirtualFS#handles', ...], // coverage manifest keys
  quiesce(ctx)  -> null | 'reason',     // null = ok to snapshot now
  save(ctx)     -> { json, blobs },
  restore(ctx, { json, blobs }),        // may be async (reopen files, GPU)
  digest(ctx)   -> string,              // cheap canonical hash, for VERIFY
});
```

Every part lives next to the state it owns (inside `createHostImports`, the
`VirtualFS` class, the clock factories, ...), because only that code can see
its closure variables. A module that holds state and cannot express it as a
part registers a **refusal** instead (`quiesce` returns a reason whenever the
state is live), so the gap is visible rather than silent.

### 7.2 One registry per process, one per instance where needed

`createSnapshotRegistry()` is created once in `run.js` (and later `host.js`)
and passed in `ctx.snapshot`. Factories call `ctx.snapshot.register(...)`.
Per-thread host objects (worker import objects) register under
`threads/<tid>/...` ids. `snapshot.save()` refuses if two parts claim the same
key or a part registered after save started.

### 7.3 Coverage gate: a new host field cannot be forgotten

Two layers:

1. **Static: `tools/check-snapshot-coverage.js`** (a build gate next to the
   existing ones). It scans `lib/*.js`, `host.js`, `test/run.js` and every
   Worker entry for state *declarations*: module-level `let`/`var`; `let`
   and `const X = new Map|Set|WeakMap|[]|{}|TypedArray` at the top level of a
   factory function (`createHostImports`, `createAudioHost`, ...); and
   `this.X =` in class methods. Each `(file, scope, name)` must appear in
   `lib/snapshot/coverage.json` with one class:

   | class | meaning |
   |---|---|
   | `part:<id>` | saved/restored by that part (cross-checked with the part's `claims`) |
   | `derived:<rebuild fn>` | a cache rebuildable from memory or another part; restore calls the named rebuild |
   | `config` | set from flags/manifest at startup, never changed after; covered by the run-config fingerprint |
   | `diag` | tracing, stats, census only; never reaches the guest (the gate also checks the name is not read inside an import's return path — heuristic, reviewed) |
   | `refuse:<reason>` | live resource; the owning part's `quiesce` must refuse while it is non-empty |

   An unclassified identifier fails the build with its file:line, the same
   ratchet style as the raw-address-literal gate. A classified identifier that
   no longer exists also fails (stale manifest). Parsing: a vendored
   `acorn` (no parser exists in the repo today) — open question Q4; the
   fallback is an indentation/regex census, which is what the headline counts
   in section 3 used and is good enough to *find* candidates but not to prove
   absence.

2. **Dynamic: the VERIFY gate** (section 9) plus a **round-trip check**:
   save at N, restore into a fresh process, save again immediately → the two
   files must be byte-identical (minus `META` wall time). A part that saves
   something it does not restore, or restores to a different canonical form,
   fails here at once, without needing a divergence later.

## 8. Restore and resource re-creation

Restore order (topological over `after`):

1. `META` checks (section 5.2); create the memory at the saved `memory.size`.
2. Build the host exactly as boot does **up to, not including, PE loading**:
   `ctx`, `createHostImports`, renderer, VFS with the app's mounts, thread
   manager. All factories run; none of them is allowed to have guest-visible
   side effects before the first export call (a constraint the coverage gate
   records as `config`).
3. `MEMM` into memory (memory is fresh, so only set pages are written);
   instantiate instances (`INST`), set `GLOB`.
4. Parts, in order: `clock` → `vfs` → `registry` → `dll-loader` → `sync` →
   `com` → `renderer` → `input` → `audio` → `gpu` → `threads` → `desktop`.
5. Enter the batch loop with `batch = N`, `scheduledInput` filtered to
   entries with `batch >= N`, all per-batch counters restored.

How live resources come back:

| resource | saved as | re-created by |
|---|---|---|
| open file handle | `{handle, guestPath, pos, access, share, flags}` + whether the bytes are manifest (by sha) or VFS-written (by `FILE` blob) | `VirtualFS` restore inserts the handle record pointing at the restored `files` entry; handle counters (`_nextHandle`, `_nextLegacyHandle`, `_nextFindHandle`) restored exactly so later handle values match |
| find handle | pattern + materialised `results[]` + index | as is (results are data) |
| change notification | dir, subtree, filter, pending count | re-registered; refuse if a host-side watcher is attached |
| lazy / zip / ISO mount | source recipe + pin (`readonly-media-context.capture`) and the set of byte ranges already materialised | reopen source, verify pin; **refuse** if `pendingRead` or a fetch is in flight |
| OS fd (`--audio-out` file, dumps) | path + offset | reopen for append; diagnostic outputs are `diag` and are simply new files in the restored run |
| renderer back-canvas | RGBA bytes per hwnd (where the canvas is authoritative) | new canvas, `putImageData` |
| Worker (stage B) | its instance's `GLOB`, tid, RPC slot, scheduler state | spawn a fresh Worker with `workerData.restore = {globals, tid, slot}`; the Worker instantiates over the shared memory and sets globals instead of running the thread start |
| WebGL object (stage C) | ledger: creation params + last content bytes | re-created and re-uploaded in id order; render targets via readback |
| AudioContext / WebAudio (stage C/D) | voice positions in samples, queued buffer ids | new context; positions restored in guest time |

### 8.1 Pre-requisite host changes (small, independently useful)

Several pieces of state are private to factory closures or are `const`:

- an accessor pair on `createBatchClock` (`epochBatch`, `epochMs`,
  `batchStep`);
- accessors on the service-clock readers (`last`, `runEndMs`), plus
  `bindMemory({adopt: true})`, which does not copy over a restored
  `SERVICE_CLOCK` region;
- `createPolledPIT` / `createPolledCMOS` accessors;
- a rebindable `CLOCK_ORIGIN`, with `createGuestClockSource` reading it late.

Two existing **determinism holes** should be fixed first, because VERIFY
would otherwise flag them as snapshot bugs:

1. The CLI never sets `ctx.pitNowMs`, so the PIT runs on `performance.now()`.
2. `filesystem.js currentFileTime()` uses `Date.now()` and ignores the
   pinned calendar.

### 8.2 GPU: the resource ledger (stage C)

The GPU stream v2 executor is a pure function of **every record since device
creation**. Consumed ring and arena bytes are overwritten, so the history
cannot be recovered from memory. Per executor:

- **software / null:** everything is plain data, and render targets and
  depth buffers already live in the guest heap. Serialize `res` and the
  sticky state. This is exact, and it is the **only stage C configuration
  in VERIFY**.
- **WebGL (`--headless-gl`; the browser later):** a **resource ledger**
  inside the executor, maintained whenever snapshot support is armed. It
  records, per live resource id, the CREATE record and the *latest full
  content* (every UPLOAD/sub-UPLOAD is applied to a CPU shadow, using the same
  arena bytes the executor uploads), plus shaders/IR and the sticky state.
  Render targets are read back at save time (exact, through the existing
  A8B8G8R8 READBACK). Depth/stencil cannot be read in WebGL, so:
  - refuse when a live DS resource has been drawn into since its last clear,
    **or**
  - (opt-in) resolve depth by keeping a shadow D32 copy rendered as a colour
    target, which costs one extra pass per draw and is open question Q8.

  Restore re-creates resources in id order, uploads the shadows, re-binds the
  sticky state and checks `caps()` against the stored caps block. A
  restore onto a different executor kind or GL driver is refused. Cost: CPU
  shadows roughly double the resident texture memory (tens of MB for DX7-era
  games).
- Alternative considered: *replay a full `--gpu-stream-dump` from device
  creation*. This is exact but grows without bound, and replay time grows with
  the run. It is useful only as a debugging cross-check of the ledger.

### 8.3 Workers: adopt, do not re-spawn the thread (stage B)

`initGuestThread` allocates a stack, a TIB and TLS, and runs DLL_THREAD_ATTACH
guest code, so it cannot be replayed. A new Worker command `adopt` does
`init` (module, memory, sigs, slot) → instantiate → set `GLOB` → restore the
per-Worker data (registrations, `guestThreadDlls`, `threadSendWaits.epoch`) →
reply ready. The host side rebuilds the `WorkerLink`, `slotTid`, `_nextSlot`
and the per-slot import table (`makeWorkerImports(tid)`). Cooperative-thread
instances use the same path through `instantiateCooperative`, without a
Worker.

### 8.4 Audio (stage C)

Headless audio already runs on the guest clock: voice cursors, waveOut
completion `dueMs`, and MCI/MIDI positions read `guestClock.publish()`. The
audio part serializes voices, queues and sequencers, then re-issues
`playRing`/`writeStream` from guest memory. Audible-only objects
(AudioBufferSources, TinySynth, gain nodes) are dropped. The wall-clock
`setInterval`/`setTimeout` pumps in host-audio are a nondeterminism source
today. Until they are driven from the guest clock, VERIFY C excludes MCI/MIDI
apps. Browser audio (AudioContext time) is restorable but not exact (stage D).

## 9. The VERIFY gate

```
run A  boot ──────────────► N ─────────────────────► N+k   H_A, X_A, P_A, PNG_A
run B  boot ──────────────► N  save S
run C                  load S ─► N ─────────────────► N+k   H_C, X_C, P_C, PNG_C
            pass iff  H_A == H_C  and  X_A == X_C  and  P_A == P_C  and  PNG_A == PNG_C
            plus      save(load(S)) at N == S  (round trip, byte-identical minus META time)
```

- **H**: `WarpLog.hashWords` over all memory at the top of batch N+k. It is
  the same function a WARP `HASH` uses.
- **X**: the import-crossing digest. It is a running FNV over every import
  call `(importIdx, instance, args, result)` and every export call made by
  the host, from N to N+k. The wasm-replay recorder already wraps exactly
  this boundary. The VERIFY recorder is the same wrapper reduced to a digest,
  with no memory scans, so it costs about one hash update per crossing. On a
  mismatch, rerun with `--snapshot-verify-log`, which keeps the last 4096
  crossings of each run and prints the first divergent crossing.
- **P**: per-part digests (`part.digest()`) at N+k. They name the subsystem
  whose host state drifted even when memory still matches. Example: a
  restored `_windowText` that the guest has not read yet.
- **PNG**: the composited screen at N+k, with `--png --no-close`.
- Run A and run B are the same process when `--snapshot-verify=K` is used.
  It saves at N, keeps running to N+k, and records H/X/P. Run C is a second
  process with `--snapshot-load`. So CI pays for 2 runs, not 3.
- Several (N, k) pairs per app, because a single boundary proves little:
  - an early one (just after boot);
  - one mid-load (files and handles open);
  - one in gameplay (audio and timers live);
  - one right after a scripted input.
- Configuration: `--branch-clock` (or the default service clock),
  pinned calendar and UTC zone, cooperative scheduler,
  `--quiet-api --quiet-blocks`, software GPU executors, no `--real-ticks`.
- **CI corpus** (start small; each entry is `app, route input, N list, k`):
  - stage A:
    - `notepad`, `calc`, `sol`, `freecell`, `winmine` (USER/GDI, menus, dialogs, timers);
    - `mspaint` (DIB, clipboard);
    - `ski32` (timers, sprites);
    - `pinball` (DirectSound via waveOut, PIT, timers);
    - `heroes2_demo` (DirectDraw, file streaming, 2 instances; its replay
      windows 1200 and 2030 are known-good SNAP points);
    - `caesar3_demo`;
    - `diablo_demo` (DDraw, Smacker, Storm);
    - one Win16 app (`sol16`).
  - stage B: `winamp` (decode/output threads), `diablo_demo` and
    `starcraft_shareware` with threads, `heroes2_demo` (its second instance).
  - stage C: `quake2_demo` (GL GPS, software executor), `nfs3_glide_demo` or
    `nfs2se_glide_demo` (Glide), one D3DIM and one D3D9 title, and
    `blobby_volley` as a **refusal** test (vlan live → refuse).

  Run time is bounded by the smallest N that reaches each state. Long-boot
  apps get their N from a nightly-refreshed snapshot rather than a boot on
  every CI run. That use of the feature is also its own regression test.
- The gate runs on the bench box, not on laptops. Each entry is 30-60 s,
  matching the "short tests" rule.

## 10. Determinism caveats

| source | where | handling |
|---|---|---|
| wall clock (`Date.now`, `performance.now`) | ~150 / ~130 call sites across ~45 host files; reaches the guest only through `get_ticks`, `real_time_ms`, the calendar import, startup dilation and QPC interpolation | guest-visible ones go through the clock part; VERIFY requires `--branch-clock` (or the service clock) plus the pinned calendar and UTC zone; `--real-ticks`/`--real-calendar` runs may save and load (the clock part rebases its origin so the guest's next reading continues from the saved one) but are **excluded from VERIFY** |
| `entropy_u32` (`host-imports.js` `getRandomValues`) | `$pointer_secret` latches it once into `$POINTER_SECRET` in memory | restored with memory; nothing to do after the latch. For boot-to-boot comparisons, add `--entropy-seed` (open question Q6) |
| `SharedHeap` handle generation (`lib/shared-heap.js` `getRandomValues`) | guest-visible handle tag | saved by the shared-heap part (`handle`, `bytes`, `top`, `live`, `free`, `sections`, `nextSection`) |
| `Math.random` | `renderer.js` canvas `_tag`, `perf-hud`, `media-library`, `cli-recorder` nonces | none reach the guest (`diag`); the gate classifies them |
| host timers (`setTimeout` ~120, `setInterval` ~30, `setImmediate`, rAF) | vlan pumps, audio pumps, lazy fetch retries, desktop polling, browser paint | none may be pending with guest-visible effect at the quiescent point; parts that own timers report them in `quiesce` |
| async ordering (Promises ~130 sites) | LoadLibrary/COM yields, lazy reads, wave callbacks, GPU node owner, Worker RPC | the quiescent point requires every such service drained; a restored run re-enters the loop with nothing in flight, which is exactly the state the saving run had |
| Worker scheduling (stage B, `--threads`) | real concurrency | not deterministic in either run; VERIFY B uses the cooperative scheduler, and `--threads --threads-serial` as a second arm (open question Q3) |
| uop / block caches | compile decisions depend on heat counters in memory | in memory, restored; bit-identical by construction |

## 11. Refusals

Snapshot **save** fails loudly (non-zero exit, `[snapshot] refused at batch
N: <part>: <reason>`) when:

- any wasm frame is active, or `$yield_reason` is a host-service yield whose
  JS-side service is still running (LoadLibrary, COM DLL load, modal pump
  handoff) — a guest *parked* in a yield whose state is fully in memory
  (wait, message wait, critical-section wait) is fine;
- a VFS lazy read is pending (`pendingRead`, `readFaults` with an outstanding
  fetch) or any byte provider has a fetch in flight;
- a child process is live (`ctx.hasLiveChildren()`, process-desktop sessions
  other than this one) — the child is another 512 MB process with its own
  state; a process tree snapshot is out of scope;
- a vlan socket is open or a frame is queued (stage C: a peer is not ours to
  rewind);
- (B) a Worker is mid-slice after the park deadline, an RPC slot is not IDLE,
  or a cross-thread send is in flight in JS (not yet reflected in memory);
- (C) the GPU ring is not drained (`done_seq != seq`), an executor holds a
  state it cannot read back (WebGL default-framebuffer depth/stencil, float
  formats without `EXT_color_buffer_float`), or a render Worker owns the
  device and has not acknowledged a flush;
- (C) audio: a host-side buffer exists whose contents are not reconstructible
  from guest memory plus the saved voice table;
- any part's `quiesce` returns a reason, or any part throws in `save`.

**Restore** fails loudly on: format/module/host-schema/config/manifest
mismatch; an unknown chunk or part id; a registered part with no chunk (a part
added since the save); a chunk digest mismatch; a part's restore throwing; a
resource that cannot be re-created (file missing, pin mismatch). There is no
"partial restore" mode.

`--snapshot-save=B+:path` (note the `+`) slides to the first quiescent batch
`>= B` instead of failing, and records the actual batch in the header and on
stdout. Because quiescence is a function of deterministic state, the slide
lands on the same batch every time under the branch clock.

## 12. CLI flags and wasm-replay integration

| flag | meaning |
|---|---|
| `--snapshot-save=B:PATH` | save at the top of batch B; repeatable (`B1:P1,B2:P2`); `B+` slides to the next quiescent batch; the run continues afterwards |
| `--snapshot-save-exit` | stop after the last save (a "warm-up" run) |
| `--snapshot-load=PATH` | restore and continue at the saved batch; adopts the saved run config |
| `--snapshot-verify=K` | in-process self-check: save at the load/save batch, run K batches, record hashes; used by the CI gate (section 9) |
| `--snapshot-info=PATH` | print header, chunk table, sizes, parts, config fingerprint; no emulation |
| `--snapshot-drop-caches` | smaller files, behaviour-identical only (section 5.3) |
| control command | `{"action":"snapshot","path":...}` over `--control-stdin` while `--frozen` or between steps |

`--input=` batch numbers are absolute, so the same input script drives both a
boot run and a restored run; entries before N are ignored with one summary
line. `--max-batches` counts absolute batches.

**wasm-replay:** with `--snapshot-load`, `--replay-record --replay-window=N:T`
writes its WARP `SNAP` straight from the restored `MEMM`/`GLOB`/`INST` (no
second scan), so one warm-up run per app produces a snapshot, and every later
recording window starts from it in seconds. `tools/wasm-replay.js snap-import
--snapshot=PATH` converts the wasm half of a WASNAP into a WARP SNAP for
replays that do not need the host. Both sides use 4 KB pages and the same
memory hash (`WarpLog.hashWords`), so a WARP `HASH` at T and a VERIFY hash at
T are the same number. This requires landing the `bench/engines` replay
tools (or at least `gexport.js` and `log-format.js`) on main first.

## 13. Browser (stage D, out of scope, not precluded)

- Format is engine-neutral (section 5.1); zstd via a wasm decoder or
  `CompressionStream('gzip')` as a second codec id.
- In the browser the main guest runs in a Worker (`guest-main-owner.js`); the
  quiescent point is that Worker's slice boundary, reached with the same park
  protocol as stage B.
- The browser has no batch clock: guest time is wall-derived, so save-states
  rebase the clock (like `--real-ticks`) and are not bit-identical; that is
  fine for user save-states and is why VERIFY lives in the CLI.
- WebAudio, real WebGL contexts, pointer lock and fullscreen are re-created by
  the same parts; GPU context loss is a restore path the ledger already needs.
- User save-states need migration across host versions; the strict refusal of
  section 5.2 stays for benchmarks, and a separate, versioned "compat" path
  can be added for save-states without changing the format.
- Storage: OPFS / IndexedDB blobs; a 5-60 MB file is acceptable.

## 14. Simplifications that make snapshots easier

These are implementation changes that make state snapshot-friendly **by
construction**, so a part has less to save, or nothing at all. Each one was
checked against the code. Each one is accepted only if it adds nothing to a
hot path. "Hot" means:
- per guest instruction or block;
- per `get_ticks` (129k calls in the Heroes II replay window);
- per `get_blocks_now` / `wnd_lookup_slot` export (10.8M / 2.4M calls in that
  window, already the largest non-guest cost per `docs/wasm-replay.md`);
- per texture upload or present.

Nothing was measured for this section; the reasoning is from code and
existing benchmarks.

### 14.1 Ranked list

Each item gives the change, the state it removes from the JS inventory, the
perf risk, the effort, and whether a stage needs it first.

**S1. One state object per subsystem, created through the registry.**
- *Change:* replace scattered module `let`s and closure variables with
  `const S = snapshot.state('host-imports/dx', { ... })`. `host-imports.js`
  alone has ~40 closure `let`/Map variables. The coverage gate then only has
  to forbid new mutable module or closure state *outside* a declared state
  object, which is a much simpler lint and probably needs no parser (Q4). The
  part's `save` becomes a structured copy of `S` plus its `derived` list.
- *Removes:* nothing from the inventory directly, but it collapses ~250 rows
  into ~30 objects and makes the gate exact.
- *Perf:* a closure-slot load becomes a property load on a monomorphic
  constant object, which is noise even on `get_ticks`. Import calls are a
  small share of crossings (209k imports against 13.4M exports in the window).
- *Effort:* 1.5-2 weeks, mechanical, file by file. It conflicts with
  concurrent agents, so land it per file with board notes.
- *Prerequisite for A2* (it replaces most of the coverage-gate work).

**S2. The GDI surface binding goes into the WAT DC/surface record.**
- *Change:* WAT already stores w/h/bits/stride/bpp at offsets 8-24 of the
  record (`10f-gdi-dc.wat` ~1576). Add the attach target (hwnd, desktop or
  overlay) and the palette pointer, plus one cold export,
  `gdi_surface_enum(i)`. The host's `_gdiSurfacePresentations` then becomes
  a **derived** cache, rebuilt on restore by `gdi_surface_create` +
  `gdi_surface_attach` for each record.
- *Removes:* the largest and most fragile stage-A part (surface metadata,
  targets, the `writeSeq` coupling).
- *Perf:* the code runs only on create/attach, which are cold.
- *Effort:* 2-3 days.
- *Prerequisite:* none, but it shrinks A3.

**S3. Clock, PIT and CMOS state go into a memory region**, the way
`SERVICE_CLOCK` already does.
- *Change:* batch-clock `state` + `epochBatch`/`epochMs`/`batchStep`, PIT
  `tick`/`systemControl`/`counters`, CMOS `ram`/`index`/`flags` and the
  calendar `offsetMs` become typed-array views over a small declared region.
- *Removes:* the clock part and its accessors (about 8 rows). It also fixes
  the PIT wall-clock hole (bind `pitNowMs` to the guest clock in the same
  change).
- *Perf:* `get_ticks` reads `state.lastTick` from an object today and would
  read an `Int32Array` element instead, which costs the same. The service
  clock, the default, already works this way and is in the replay numbers.
- *Effort:* 2 days.
- *Prerequisite for A0* (it replaces the accessor work).

**S4. One sync-object implementation.**
- *Change:* in the CLI, `create_event`/`create_mutex`/`create_semaphore`
  already route to `ThreadManager` (`test/run.js` ~5113, backed by the
  in-memory `SYNC_TABLE`). `host-imports.js` keeps a second,
  JS-only implementation (`_syncObjects`, `_syncNamedObjects`,
  `_nextSyncHandle`) as a fallback. Delete the fallback and always use a
  `ThreadManager`. Then move `_syncRefs` and the name hash into spare
  `SYNC_TABLE` columns. Name strings can stay in JS, keyed by table index.
- *Removes:* about 10 rows across stages A and B.
- *Perf:* `CreateEvent`/`CloseHandle`/`DuplicateHandle` are cold. The
  `WaitFor*` path does not read refcounts.
- *Effort:* 2-4 days.
- *Prerequisite:* none. It makes A3 and B smaller.

**S5. Window titles, `CreateMenu` trees and built-cursor bits go into WAT
tables.**
- *Change:* `title_table`, `MENU_DATA_TABLE` and `CURSOR_TABLE` /
  `CURSOR_COLOR_DESC` / `CURSOR_MASK_DESC` regions already exist. Titles
  that fall back to `host_get_window_text` and host menus that reach WAT only
  on `set_menu` move into those tables. The cursor CSS becomes derived from
  retained cursor bits.
- *Removes:* `ctx._windowText`, `ctx._hostMenus`/`_nextHostMenu`,
  `_builtCursorCss` (4 A rows).
- *Perf:* neutral or better: `GetWindowTextLength` currently *crosses to the
  host*. All of these are cold.
- *Effort:* 4-6 days.
- *Prerequisite:* none.

**S6. Deterministic host IDs.**
- *Change:*
  - `_fileIdentity` changes from a WeakMap keyed by entry object to an
    `entry.fileId` field;
  - `fileByteLocks` and `_readRetries` become entry or handle fields;
  - `fileOwner` gets an id;
  - the `SharedHeap` handle tag comes from a seeded counter (with
    `--entropy-seed`, Q6);
  - `_directInputMousePoints` is keyed by instance id rather than by
    memory object.
- *Removes:* every identity-keyed table from the inventory. Identity maps
  cannot be serialized without an id scheme anyway.
- *Perf:* the fields are read on cold paths; `ReadFile` does not touch them.
- *Effort:* about 1 day.
- *Prerequisite for A3.*

**S7. VFS handles become pure records with a lazy re-bind.**
- *Change:* handles are already mostly `{path, pos, access, flags}`. Make
  `entry` a cached reference re-bound by path on a generation mismatch, so
  restore only sets the fields and the first access re-binds. Store the
  shared-position group and the `fileOwner` as ids.
- *Removes:* the custom handle re-linking code in the vfs part.
- *Perf:* `ReadFile` keeps its cached `entry`. The one compare added per call
  is in a JS import, not per guest instruction.
- *Effort:* 1-2 days.
- *Prerequisite:* none.

**S8. A Worker is its instance SNAP plus a small descriptor.**
- *Change:* the per-Worker JS state is wave/MIDI registrations,
  `guestThreadDlls`, `guestThreadDetached` and the `threadSendWaits.epoch`.
  The registrations are already mirrored on the main side
  (`guest-thread-host.js` `waveRegistrations`/`midiRegistrations`). Make the
  main-side record authoritative and the Worker copy derived. The `adopt`
  command (section 8.3) then needs only `{tid, slot, GLOB, descriptor}`.
- *Removes:* the Worker-side part entirely.
- *Perf:* registration is cold.
- *Effort:* 3-5 days.
- *Prerequisite for B.*

**S9. Suspended continuations become data plus a dispatcher.**
- *Change:* the cooperative cross-thread `SendMessage` driver
  (`_renderSendContinuations`, a `{resume: drive}` closure over 13 saved
  registers, the request, depth and `vblankPark`) becomes a frame record
  `{target, request, regs, depth, vblankPark}` stepped by one dispatcher. The
  DllMain generators (`dllMainSteps`/`dllUnloadSteps`) become `{dllIndex,
  phase}` state machines.
- *Removes:* the most common reasons a stage-B save cannot quiesce.
- *Perf:* the send path runs per cross-thread message, not per instruction.
  A data record is no slower than a closure allocation.
- *Effort:* 1-2 weeks; this is risky code (reentrancy).
- *Prerequisite:* **not** a prerequisite; `B+` sliding covers it. Do it only
  if the corpus shows apps that never quiesce (Q5).

**S10. Textures are re-created from their guest-memory description; no
CPU shadows.**
- *Change:* each `$gtc_*` slot payload already records the producer's key, its
  executor texture id and its validity state (Glide TMU ranges and palette,
  D3DIM page-watch generations). The source texels mostly live in guest memory:
  Glide texture RAM, and D3D/DirectDraw surfaces under page-watch. So a
  **restore-only** WAT export `gps_restore_reupload(cache)` can walk the live
  slots and re-run the producer's own upload path into a *separate, restore-only
  ring and arena*, which the executor drains before the main ring is
  re-armed. Main-ring cursors and memory are not touched, so the memory hash
  is unchanged.
- *Remaining work:*
  - render targets are read back **once at save** (not on a hot path);
  - Glide's tagged LFB stage copies cover the front buffer where they are
    current;
  - textures whose source is gone (a `D3DPOOL_DEFAULT` texture filled from a
    since-freed system-memory surface) need a per-API flag. They fall back to
    refusal, or to the armed ledger of section 8.2 for those resources only.
- *Removes:* the always-armed CPU-shadow ledger and its doubled texture memory.
- *Perf:* zero at runtime. The upload path is only re-run at restore.
- *Effort:* 1-2 weeks (per-API audit of source retention).
- *Prerequisite for C-webgl.*

**S11. waveOut and MIDI completion queues go into `WAVE_OUT_SHARED` and are
pumped on the guest clock.**
- *Change:* `waveDoneQueue`, `waveScheduledHeaders`, the serials and the
  MIDI stream queue become region records, and the `setInterval(notifyPump)`
  and MCI/MIDI timers are driven from the batch loop's guest-clock pump.
- *Removes:* most of the audio part, and the main wall-clock nondeterminism
  source for MCI/MIDI apps.
- *Perf:* the pump already runs once per batch; event-loop timers become
  per-batch checks, which is not a hot path.
- *Effort:* about 1 week.
- *Prerequisite:* not required for C-soft, but it lets C VERIFY include
  MCI/MIDI apps.

**S12. Hybrid globals: hot and per-thread state stays in wasm globals;
cold process-wide state moves into allocator-placed `STATE` regions, one
subsystem at a time.** (Approved direction, 2026-11-30. Design only.)

*Why it is listed separately.* S1-S11 shrink the **JS** inventory. S12
shrinks the **wasm global** inventory, which today is the second half of
`GLOB` and the source of a recurring threads bug class. It is not on any
stage's critical path: Q1(a) captures every global whatever S12 does. It
makes B cheaper and less fragile, and it makes Q1(b) small enough to be
attractive for stage D.

*Census.* Recomputed from `build/watx-facts.json` of a canonical compile of
`origin/main` at `ace590f08` (worktree build: `concat-wat.js` +
`build-compile-wat.js`, no gates, no app runs). Static `global.get/set`
counts come from the `src/` fragments in `main.watx` include order, with
`;;` comments stripped. Each site is attributed to its fragment, and sites
inside `(func (export ...))` host accessors are counted separately.
The script is a one-off and is not committed. Its rules are in the
classification paragraph below, so the census can be rebuilt.

| | count |
|---|---:|
| globals in the compiled module | 5,911 |
| immutable (region bases/sizes, constants) | 1,781 |
| **mutable, non-imported** | **4,130** (i32 3,917 . i64 136 . f32 77) |
| ... initialised from `region.addr` (movable bases: `$reg_base`, `$THREAD_BASE`, `$uop_arena`, `$PAGE_DIR` ...) | 30 |
| ... declared in a `*.generated.wat` fragment | 0 |
| raw payload of one instance's mutable globals | 17,064 bytes |

Every one of the 4,130 has a hand-written `(global $x (mut ...))` in `src/`.
The earlier estimate (~2,467 in `src`, ~3.8K in the module) is out of date,
so do not reuse it.
- The "gap" it explained by generated files does not exist.
- Only 30 mutable globals are region-initialised; the other 1,751 of the
  1,781 extra module globals are immutable region bases and sizes, not state.
- 1,100 of the growth is a single block: the native USER causal ring.
  `$nuc_*` is 12 control words plus 64 records x 17 fields, added in
  `e01f1f66a` (2026-11-20) in `09a5-handlers-window.wat`.
- This document's own earlier "3784" was a single-line grep and is
  superseded too.

By prefix (top of the table; HOT / PER-THREAD / WARM / COLD as defined below):

| prefix | n | HOT | PT | WARM | COLD | static reads | core reads |
|---|---:|---:|---:|---:|---:|---:|---:|
| `nuc` | 1100 | 0 | 0 | 0 | 1100 | 1549 | 0 |
| `help` | 294 | 0 | 0 | 0 | 294 | 1266 | 0 |
| `gl` | 183 | 0 | 0 | 83 | 100 | 1369 | 0 |
| UPPER_CASE (mutable bases/cursors) | 131 | 2 | 11 | 1 | 117 | 745 | 47 |
| `uc` (uop compiler) | 128 | 22 | 105 | 0 | 1 | 475 | 441 |
| `win16` | 104 | 2 | 0 | 0 | 102 | 438 | 2 |
| `bx` (block-exec) | 96 | 6 | 86 | 0 | 4 | 240 | 184 |
| `d3dim` | 96 | 0 | 0 | 3 | 93 | 229 | 0 |
| `glg` | 86 | 0 | 0 | 82 | 4 | 320 | 0 |
| `uop` | 76 | 8 | 68 | 0 | 0 | 301 | 235 |
| `pending` | 63 | 9 | 43 | 0 | 11 | 351 | 69 |
| `tth` (TrueType hinter) | 60 | 0 | 0 | 0 | 60 | 390 | 0 |
| `cf` | 60 | 0 | 0 | 0 | 60 | 60 | 0 |
| `gdi` | 52 | 0 | 0 | 2 | 50 | 135 | 0 |
| `heap` | 46 | 0 | 7 | 0 | 39 | 102 | 0 |
| `d9g` | 43 | 0 | 0 | 43 | 0 | 284 | 0 |
| `native` | 42 | 0 | 24 | 0 | 18 | 143 | 84 |
| `dfold` | 39 | 1 | 0 | 0 | 38 | 69 | 1 |
| `page` | 37 | 1 | 36 | 0 | 0 | 91 | 63 |
| `rast` | 33 | 0 | 0 | 16 | 17 | 125 | 0 |
| `gmf` / `user` / `clock` | 32 / 30 / 30 | 0 | 0 | 0 | all | 69 / 57 / 57 | 0 |
| `clipboard` / `enum` | 23 / 23 | 0 | 0 | 0 | all | 156 / 51 | 0 |

Compared with the figures the request quoted: help 294 (not 285), gl 183
(181), d3dim 96 (97), win16 104 (90), glg 86 (81), pending 63 (60), cf 60,
gdi 52 (51), heap 46, d9g 43 (45), clock 30, clipboard 23.

*Classification* (static, and conservative: a global is kept as a global
on any of these signals):
- **PER-THREAD** if any of these holds:
  - it is set by `init_thread` (45 globals);
  - it is set by a per-thread spawn setter (`set_esp/eip/e?x/fs_base/hwnd_base/yield_state/steps/...`);
  - it is declared in `03-registers.wat`;
  - it is **written** inside the CPU core (`02`-`07e`) outside an export
    accessor. That last rule catches decoder, uop-compiler and block-exec
    working state, which is per instance because each instance compiles
    into its own cache partition.
- **HOT** if it is not per-thread and is **read** inside the core.
  - *exec* when a read is in the execute path (`02`-`06c`, `07c`, `07d`:
    dispatch, handlers, block-exec, uop engine).
  - *decode* when every core read is in `07`, `07b` or `07e`, which run
    once per block, not per instruction.
- **WARM** if it is not one of the above and is read in a per-vertex,
  per-pixel or per-command fragment: the GL encoder/raster/GPS, the D3D
  GPS, shader VM, software rasteriser, Glide or the GPU stream. These are
  cold for the interpreter but not for a GL/D3D frame, so they move only
  after measurement on a GL/D3D app.
- **COLD** otherwise.

| class | count | notes |
|---|---:|---|
| HOT | **147** | 94 exec (`$code16`, `$seg_base_*`, `$sreg_*`, `$WIN16_THUNK_SEL`, `$current_thunk_eip`, `$branch_clock`, `$bp_addr`, `$fault_unmapped`, `$pending_armed`, ...), 53 decode-only switches (`$uc_*`, `$block_exec_*`, `$loop_*_emit_enabled`, fusion switches) |
| PER-THREAD | **639** | 558 core-written. 391 of them are read on the execute path (`$reg_base` 21,504 static reads, `$mr_*` modrm temporaries, `$d_pc`, `$eip`, `$yield_*`); 248 are decode/compile scratch |
| WARM | **283** | almost all GL/D3D GPS + GL encoder/raster: `09a8gt` 82, `09akg` 80, `09a8c` 45, `09a8g` 41 |
| COLD | **3,061** | 1,100 `$nuc_*` diagnostic ring + **1,961 other**, 12,556 of the 17,064 payload bytes |

So the **keep set is 786 (HOT + PER-THREAD), not the ~50-100 first
guessed**. Most of the difference is JIT/decoder working state (`uc`, `bx`,
`uop`, `page`, `loop`, `tree`, `dao`, `x87` prefixes), which is genuinely
per instance. Add the 283 WARM globals until they are measured, and about
**1,070 remain globals**. About 3,060 can move.

Static census limits:
- A macro body (`dispatch-next`, 419 expansions) is counted once. That does
  not change any class: its globals are core reads either way.
- `--handler-hist` and the native profiles (`tools/wasm-native.js`) were
  **not** re-run for this design (laptop rule; nothing heavy). They become
  the per-move gate below instead.
- The static census already shows that no `help` global is read outside
  the 9 help/UI fragments and their export accessors. Every function that
  touches one is a WinHelp/UI path that runs per user action.

*COLD is not automatically process-wide.* At least 47 COLD globals are
**thread-scoped by Win32 semantics**: `$focus_hwnd`, `$active_hwnd`,
`$capture_hwnd`, `$modal_*`, `$send_*` / `$send_reply_*`, `$pending_input_*`,
`$last_error`, `$tls_slots`, `$sync_msg_ret_thunk` and others, found by name
pattern, so 47 is a lower bound. Focus, capture, active window and
last-error are per thread (per input queue) in Win32. The per-instance
global is *accidentally right* for them under `--threads`. Moving one into a
single shared cell would be a behaviour change. Each subsystem move therefore
carries a reviewed **keep list**. Those globals either stay or go into a
per-thread record (`THREAD_STATE` indexed by `$current_thread_id`), which is
also memory-covered. The per-thread record is a later option, not part of the
first moves.

*Plan.*
1. **One `STATE` region per subsystem**, e.g. `$HELP_STATE`. Each is a
   `region.declare` in `00-regions.wat` with `(owner ...)`, allocator-placed
   like every other region. The base is never written as hex anywhere, and
   the existing `--js-copies` / region-census gates already enforce that.
   - The fields are a WATX `(layout HelpState (field doc_file_wa i32) ...)`.
     The region size is the layout size.
   - Accesses lower through the existing `(load.field HelpState f (global.get $HELP_STATE))`
     / `(store.field ...)`.
   - No new language feature is needed: layouts, `load.field`/`store.field`
     and `region.declare` all exist (`docs/watx-layout-migration-design.md`,
     VSock wave).
   - Per-subsystem regions, rather than one big `STATE`, keep a move
     reviewable and reversible. They also let one owner's region change size
     without shifting another's offsets. Bases move anyway, which is fine.
   - i64 fields come first in each layout, because layouts insert no
     padding, so they are 8-aligned.
2. **A rewrite tool, `tools/globals-to-state.js --prefix help [--keep list]`.**
   It is mechanical and idempotent, like `tools/regarray-transform.js` and
   `tools/layout-migrate.js`:
   - turns the `(global $help_x (mut T) (T.const K))` lines into layout fields;
   - rewrites `global.get $help_x` to `load.field` and `global.set $help_x v`
     to `store.field`;
   - emits `$help_state_init`, which stores the non-zero initial values.
     For `help` that is 18 of 294. It is called once at **process** init on
     the main instance, never from `init_thread`; a worker must see the main
     instance's values, which is the point.
   - `--gate` mode fails the build if a moved name reappears as a global.
3. **Order of moves.**
   - `help` first: 294 globals (291 i32, 3 i64), all COLD, 1,266 reads and
     981 writes, in 9 fragments (`09c-help`, `09c6`-`09c9` winhelp, plus
     call sites in `09c3-controls`, `09a-handlers1-user`, `09a-handlers4-late`
     and `13-exports` accessors).
   - Then the pure-COLD prefixes, smallest risk first: `tth`, `cf`, `gmf`,
     `clipboard`, `enum`, `clock`, `user`, `d3dim`, `win16`, `gdi`, `dfold`,
     `msvcrt`, `console`, `dlg`, `propsheet`.
   - Then the COLD remainder of mixed prefixes (`gl` 100, `heap` 39, ...)
     with keep lists.
   - The `$nuc_*` ring (1,100) is **not** moved without its owner. Its
     header says "Per-instance globals; no shared region or guest scratch" on
     purpose (a causal record per instance). For snapshots it is class
     `diag` and is excluded from VERIFY digests. Moving it is open question
     Q12.
   - HOT, PER-THREAD and WARM are not moved by this plan.
4. **A sharing policy for every moved global** (approved 2026-11-30).
   Moving a global into a STATE region turns a per-instance copy into one
   cell every thread instance reads and writes. That is the point, and it is
   also a semantics change, so each moved global carries a policy tag and
   `globals-to-state.js` refuses a move unless every moved global has one.

   *Write-pattern census* of the 3,061 COLD globals (static, on
   `combined.wat`): never written 74 (36 f32); written only by host
   accessors 126; read-modify-write (`global.set $g (op (global.get $g) ..)`)
   at least 254 (245 i32, 9 i64; a lower bound, since a read into a local
   followed by a set is missed); plain stores 2,607, of which 1,096 are
   `$nuc_*` (64 i64, 22 f32). The census must be extended before the first
   move to catch local-mediated RMW and to record which threads can reach
   each writer: a writer reachable only from main-thread handlers is
   different from one a worker-thread handler can reach.

   | tag | which globals | moved as |
   |---|---|---|
   | `local` | read by no other thread | a plain shared field, or keep it per-thread |
   | `per-thread` | per-thread or per-context in Win32: the 47 named Win32 per-thread globals, and **all `gl_*`/`glg_*`** state (the current context is per-thread through `wglMakeCurrent`) | stays a global; if anything, a per-context record, never one shared copy |
   | `rmw` | read-modify-written by 2+ threads: counters and allocators (`$clipboard_fmt_counter`, `$dx_vidmem_used`, `$guest_span_cursor`, `$atexit_count`, `$heap_*` cursors, id generators) | `i32.atomic.rmw.*` / `i64.atomic.rmw.*` |
   | `owner` | i64 owner/generation tags (`$*_owner`, `$nested_box_gen`, `$beep_owner`, ...) | `i64.atomic.load` / `store` / `rmw.cmpxchg`; a plain i64 store to shared memory may tear |
   | `invariant` | multi-field invariants (help layout, dialog and modal state, ...) | the existing critical-section helpers, or keep per-thread |
   | `f32` | f32 globals | bits stored as an i32 field, or keep as globals |

   *This is a live bug today, not only a snapshot concern.* The `rmw`
   class is already wrong under `--threads`: each thread instance owns a
   private copy of every counter, so two guest threads can mint the same
   clipboard format id or double-count video memory. Each `rmw` move comes
   with a test that reproduces the duplicate under `--threads` before the
   move and passes after it.

*Benefits.*
- **Memory covers it.** A moved global is in `MEMM` with no `GLOB` entry,
  no gexport index, and no Q1 dependence.
  - `GLOB` drops from 4,130 to ~1,070 per instance, ~17 KB to ~5 KB raw.
  - The size gain is small next to MB of pages. The real gain is that
    restore of a moved subsystem cannot desync between instances.
- **One copy across threads removes the stale-per-instance-copy bug
  class.** The memories `feedback_per_instance_globals` and
  `feedback_thread_bp_propagation` record four multi-hour bugs of this
  shape: `dll_count`, `vsock_local_ip`, the thread-cache partition, and
  worker breakpoints. In each, a worker instance started with the module's
  initial value. The code that papers over it today:
  - `lib/worker-imports.js` `INHERITED_WASM_GLOBALS`: **86 setters touching
    98 globals**, re-applied at every spawn (`applyInheritedWasmGlobals`).
    By class: 69 HOT, 9 PER-THREAD, 1 WARM, and **19 COLD**: `$winver`,
    `$bp_first_caller`, `$watch_size/val/addr`, `$cs_steal_after`,
    `$spin_work_max`, `$spin_regs_check`, `$spin_park_k`,
    `$trace_eip_flag/lo/hi`, `$hit_count_n`, `$mmx_fill64_enabled`,
    `$x87_fuse_dbg_mask/lo/hi`, `$delphi_fold`, `$gm_fold`, `$api_log_on`.
  - `lib/thread-manager.js` spawn path, hand-copied main → worker:
    `set_vlan_local_ip` (`$vsock_local_ip`), `set_vlan_nagle_ms`
    (`$vsock_nagle_ms`), `set_ansi_code_page` (`$ansi_code_page`),
    `set_tls_next_index`, legacy `set_dll_count`, and `init_thread`'s
    image/code/thunk/rsrc arguments.
  - `publishWorkerGlobals` / `adoptMainGlobals`: worker → main and back for
    `heap_ptr`, `free_list`, `heap_sparse_ptr/end`, `virtual_alloc_top`, the
    thunk cursor and `dll_count`.
  - The heap cursors were *already* moved to a shared-memory cursor
    (`$heap_low_reserve`, `$virtual_reserve_down`; see the comment at
    thread-manager.js ~3518). That is the precedent for S12.
  - **Prime candidates** are those 19 COLD inherited globals plus
    `$vsock_local_ip`, `$vsock_nagle_ms`, `$ansi_code_page` and
    `$tls_next_index`. Each move deletes an entry from a list somebody must
    remember to extend.
  - The 69 HOT inherited switches stay globals and stay on the list. Most
    are decode-time switches, so a later option is to make them
    instantiation-time imports. That is not part of S12.
- **Stage B gets cheaper.** The Worker "adopt" descriptor (section 8.3)
  carries ~1,070 globals instead of 4,130, with no process state among them
  for moved subsystems. A restored worker cannot disagree with main about a
  moved value, because there is one copy.

*Perf rule and gate.*
- **Move only what the census shows has no core read**, i.e. class COLD,
  minus the keep list. HOT, PER-THREAD and WARM are out of scope until a
  profile says otherwise.
- **Measure every subsystem move**: fixed work, user CPU, null band, per
  `feedback_fixed_work_cpu_time`. Use the apps that exercise that
  subsystem: help → notepad/calc with WinHelp open and paged; `tth` → a
  TrueType-heavy dialog app; `d3dim` → a D3DIM app's fixed-work window;
  `win16` → a Win16 corpus app.
  - Run on the quiet bench box, not the laptop.
  - Record a `--handler-hist` / native profile before and after for any
    subsystem that has a WARM neighbour.
  - Per the repo's optimization rule, inspect V8 + SpiderMonkey disassembly
    of the hottest moved accessor.
- **Expected cost.** Per access, a `global.get` (2-4 bytes) becomes
  `global.get $BASE` + `i32.load offset=` (~6-8 bytes). For help that is
  ~2,250 sites, about +9 KB of wasm; ~3,000 moved globals overall come to
  ~+40-60 KB.
  - Runtime cost on cold paths is noise.
  - Immutable region-base globals are already read this way across the
    tree (`$SERVICE_CLOCK`, `$VSOCK_TABLE`, ...).
- **Precedent: register file in memory, −7.3%.** Moving the guest
  registers from globals to a memory array was a **win** on StarCraft
  (−7.31% laptop, −7.28%/−9.81% x86 box) and Heroes II
  (`project_regfile_in_memory_neutral`).
  - That win came from deleting a `br_table`, not from memory being faster.
  - What it shows here is that memory cells are not intrinsically slower
    than globals under V8/SM. It is not a reason to expect a speedup from
    S12.
- **Alias risk, the real one.** The engine knows a `global.set` cannot
  change linear memory, and a store to memory cannot change a global. After
  the move, a `store.field` to a STATE cell and a guest-memory store may
  alias as far as the JIT knows. Values the JIT used to keep in a register
  across such a store are then reloaded.
  - For COLD code that is a few extra loads.
  - It is exactly why HOT and PER-THREAD stay globals: the dispatch loop's
    `$reg_base`/`$eip`/`$mr_*` must not be reloaded around every guest
    store.
- **Concurrency.** Under `--threads`, a moved cell is now really shared
  between concurrently running Workers, where before each Worker had a
  private stale copy.
  - That is the intent.
  - A field written by two threads must use the existing atomics, which
    i64 needs anyway for tear-free access.
  - The rewrite tool flags every moved field with writes in more than one
    `$current_thread_id`-reachable path, for review.

*Effort:*
- rewrite tool + gate: 3-4 days;
- `help`: 2-3 days, including measurement;
- each further pure-COLD prefix: 0.5-1 day;
- mixed prefixes with keep lists: 1-2 days each.

The whole COLD set is about 3-5 weeks spread over time; nothing waits on it.
*Prerequisite:* none for A-C. Q1(a) stays the mechanism for whatever
remains global. S12 shrinks what Q1 has to cover and makes Q1(b), a
generated save/restore export over ~1,070 globals, a reasonable stage D
choice.

### 14.2 Rejected (they would cost performance or memory)

| idea | why not |
|---|---|
| Derive renderer z-order, geometry and visibility from WAT on every composite | one export call per window per present, on top of `wnd_lookup_slot`, which is already the second-largest crossing cost (2.4M calls in the H2 window). Keep the JS copy and treat it as **derived**: rebuild it from `wnd_z_get`/`wnd_*` on restore only, after reconciling the separate JS z counter with the WAT Z table, which is a behaviour change to review on its own |
| An always-on GPU resource ledger with CPU shadows of every upload | a hot path for streaming textures (video, LFB, dynamic textures). It is armed only when a snapshot is requested, and S10 replaces it for most textures |
| Reading WebGL render targets back every frame so that memory is always authoritative | the GL deferred-readback design (`docs/js-libraries.md`) exists to avoid exactly this per-frame copy |
| Moving VFS file bytes into wasm memory | it would spend the 512 MB budget. Written files are stored once in content-addressed `FILE` blobs instead |
| Moving HOT or PER-THREAD wasm globals (`$reg_base`, `$eip`, `$mr_*`, segment bases, decoder/JIT scratch) into a STATE region | alias reloads around every guest store on the dispatch path; per-instance is also their correct semantics. S12 moves COLD only |
| Making back-canvas pixels authoritative or saving canvases | they are already derived from memory, except cosmetic parent-under-child pixels |

### 14.3 What it buys

| stage | without | with S1-S8 (+S10, S11 for C) |
|---|---|---|
| A | ~25 JS-authoritative items; a parser-based gate; 8-12 days of part code | ~12 items, mostly plain records (VFS, registry, renderer flags, input); a lint over `snapshot.state` declarations; ~4-6 days of part code |
| B | thread-manager, guest-thread-host *and* Worker-side parts | main-side records plus the `adopt` descriptor; the Worker side has no part |
| C | CPU-shadow ledger (2x texture memory), audio queues in JS, MCI/MIDI excluded from VERIFY | restore-only re-upload, RT readback at save only, audio in a region, MCI/MIDI in VERIFY |
| B, D (S12) | 4,130 globals per instance in `GLOB`/adopt; 98 inherited + ~10 hand-copied globals kept in sync by spawn code | ~1,070 globals; moved subsystems live once in memory; Q1(b) becomes a small generated export for D |

The simplifications cost ~4-6 weeks if all of them are done. About half of
that (S1, S3, S6, S8, S10) replaces work the stages would otherwise do, so
the **net added cost is ~2-3 weeks**. In exchange, part code is smaller and
there are fewer places for a new field to hide.

### 14.4 Implementation record (2026-11-30)

The rule throughout was the user's: **less code and less state.** That means
moving state into memory, recomputing what is derived, refusing rare live
cases loudly, and keeping one registry, one format and one verify tool.
Before a refactor, the build first asked whether the state could be saved
*as data* by a one-line `registry.state(...)`. Usually it could, and then
the refactor was skipped.

| item | outcome |
|---|---|
| S1 one state object per subsystem | **Through the registry, not by refactor.** 13 parts, most of them one `state(id, obj, opts)` line over the existing objects. `assignInPlace` refills live containers in place, so closures keep their captures. The `host-imports.js` closure `let`s did not move, because the regex gate (Q4) covers them instead. |
| S2 GDI binding into the DC record | **Not needed.** The `gdi` part saves the binding table and region bands as data, and restore rebuilds regions through the existing `gdi_set_region_bands` import. |
| S3 clock/PIT/CMOS into memory | **Saved as data** (the `clock` part, about 10 fields). The memory move was not needed for stage A. |
| S4 one sync-object implementation | **Not done.** The named event authority is its own part (`named-events`), restored through its own create/open API and read through a new read-only `peek` op. |
| S5 titles/menus/cursors into WAT | **Not needed.** The `renderer` part holds them as data. |
| S6 deterministic host ids | **`--entropy-seed=N`** (Q6). Without it, sol already boots byte-identical. |
| S7 VFS handles as records | **Done as a diff against the boot baseline.** Handles are `{file: path}` tokens re-bound on restore. A parked lazy read refuses. |
| S8 Worker = SNAP + descriptor | **Not built** (the stage B gap). `--threads` saves while no guest thread is in a Worker, and the threads smoke row passes. |
| S9 continuations as data | **Not needed: refused instead** (Q5). A main yield 3/4/5/10/17, a cross-thread send or a pending spawn refuses, and `B+` slides. |
| S10 textures from guest memory | **The software executors already keep their data in wasm memory**, so their JS tables are plain data and `gps` saves them. The WebGL executor refuses (re-upload not built). |
| S11 audio on the guest clock | **Already true headless** (`audioClockMs` is the guest clock). Queues are saved as data in the `audio` part. An AudioContext, the DirectSound notify pump and MCI timers refuse. |
| S12 hybrid globals | **Gexport rewrite for GLOB** (Q1). The first STATE move is `$CLIPBOARD_STATE` (`tools/globals-to-state.js`), which fixed duplicate `RegisterClipboardFormat` ids under `--threads`. `tools/globals-census.js` adds local-mediated RMW and guest-thread reachability to the census. The help move is next, and it needs hand tags (see snapshot.md, Gaps). |

**JS state inventory, before and after.**
- *Before:* the 2026-11-29 survey found ~254 rows, of which ~25 were
  JS-authoritative and guest-visible. Nothing was saved and nothing was
  gated.
- *After:* the coverage gate's regex census finds **535 holders** in 132
  files of the CLI host closure.
  - **174 are classified:**
    - 124 are claimed by a part: renderer 33, threads 23, vfs 20, gps 16,
      audio 14, desktop 10, storage 8 (the other six parts save state
      that the regex does not match);
    - 20 are wiring;
    - 20 are derived;
    - 10 are transient.
  - **361 are unclassified.** They are a ratchet that can only shrink. Many
    of them are holders that VERIFY shows are not reached by the corpus.
  - Every one of the ~25 JS-authoritative items is now in a part.
  - No subsystem had to change shape to be saved, apart from three host
    additions:
    - a read-only `peek` on the named event authority;
    - the lazy GPU bridge accessors on `ctx`;
    - `ctx.diKeyboardBuffers`.

## 15. Effort per stage

Estimates are for one agent working full-time with review. The ranges
reflect how many hidden JS-authoritative fields turn up once VERIFY runs on
real apps. The survey found about 25; expect 10-20 more.

| stage | work | estimate |
|---|---|---|
| A0 | land `gexport.js` + `log-format.js` from `bench/engines`; fix the PIT and file-time determinism holes; clock/PIT/CMOS accessors | 3-4 days |
| A1 | format + codec + `META`/`MEMM`/`GLOB`/`INST`; `--snapshot-save/-load/-info`; restore path that skips PE boot | 4-5 days |
| A2 | registry + coverage gate (`check-snapshot-coverage.js`, `coverage.json` seeded from this inventory, about 700 candidate identifiers to classify) | 4-6 days |
| A3 | parts: vfs (+mappings, providers), registry/COM state, sync objects, GDI surface table, renderer records, window text/menus/cursors, input, clocks, shared heap, DX present state | 8-12 days |
| A4 | VERIFY gate + `--snapshot-verify`, crossing digest, per-part digests; corpus of about 10 apps x 3-4 boundaries; fixing what it finds | 5-8 days |
| **A** | | **~4.5-7 weeks** |
| B | Worker `adopt` command; thread-manager/guest-thread-host/guest-worker parts; RPC idle checks; stage-B refusals; `--threads` restore; corpus of 3-4 threaded apps | **~2-3 weeks** |
| C-soft | software/null executor parts, d3d9 software `Device`, audio parts (voices, waveOut, MIDI/MCI on the guest clock), vlan refusals | ~2 weeks |
| C-webgl | WebGL resource ledger, RT readback, DS policy, caps check | ~2-3 weeks |
| **C** | | **~4-5 weeks** |
| D (not in scope) | browser host parts, Worker-main boundary, OPFS storage, wall-clock rebase, compat/migration for user save-states | (sized later) |

The first useful milestone is **A1+A3 for a single 2D app**, such as
`heroes2_demo` from batch 2030. It already pays off for wasm-replay
recordings, which delete the host anyway and need only the wasm half plus
"the run continues". Even an imperfect host restore is enough to *record*
from, because the WARP log captures every crossing that follows.

## 16. Risks

| risk | effect | mitigation |
|---|---|---|
| Hidden JS-authoritative state (the survey missed some, or new code adds it) | a restored run silently differs | static coverage gate + round-trip check + VERIFY with per-part digests; refuse unknown parts |
| Long-lived suspended JS continuations (cross-thread send, COM calls) | some apps never quiesce, so `B+` never lands | measure how often the refusal fires per app in the corpus; rewrite the cross-thread send as data (Q5) only if needed |
| Existing nondeterminism (PIT on wall clock, file times, host-audio wall timers, mixer peaks, `--threads` interleaving) | VERIFY failures that are not snapshot bugs | fix the first two as pre-requisites; keep the rest out of VERIFY's configuration and document them |
| Host-schema churn: about 30 agents edit `lib/` concurrently | old snapshots refused after many host commits; nightly snapshots needed for long-boot apps | that is the intended behaviour for benchmarks; a nightly job regenerates snapshots; schema hash per part, not global, so unrelated parts do not invalidate |
| The coverage gate is noisy (2109 `this.X =` hits) | friction for every agent | classify by scope (class field declared once), allow `diag` with one review; ratchet so only *new* unclassified identifiers fail |
| gexport changes the compiled module | engine tiering or inlining could differ from the shipped module | the code is byte-identical; benchmarks already run the gexp module under wasm-replay. Long term, option (b) in section 6.1 |
| Memory size of snapshots for big apps (60-250 MB raw) | slow CI, disk | zstd; `--snapshot-drop-caches` for non-VERIFY uses; content-addressed `FILE` blobs |
| GPU WebGL depth not readable | stage C refusals on most 3D games mid-frame | VERIFY uses software executors; the WebGL ledger with the opt-in depth shadow (Q8) |
| Restore path diverges from boot path (a factory with guest-visible side effects at construction) | wrong initial state | coverage class `config` asserts no side effects; VERIFY at an early N catches it |

## 17. Open questions for the user

- **Q1. How to reach the globals:**
  - (a) gexport at load time when a snapshot flag is set (proposed for A-C), or
  - (b) a compiler-generated `snapshot_globals_save/restore` export from now
    on. (b) is a generated fragment plus a region; it needs WATX sign-off.
  - S12 does not replace either: (a) stays for whatever remains global
    (~1,070 after the COLD moves, 4,130 before). S12 only shrinks what Q1
    covers, which makes (b) cheaper for stage D.
- **Q2. Land the replay tools on main first?** Stage A wants `gexport.js`,
  `log-format.js` and the crossing wrapper from `bench/engines` (1010af194),
  which is not on main. OK to cherry-pick those three files as stage A0?
- **Q3. VERIFY under `--threads`.** Worker interleaving is
  non-deterministic. Options:
  - accept "restores and runs" without hash equality;
  - require `--threads --threads-serial` to be deterministic and make it a
    VERIFY arm (which may need scheduler work);
  - verify B only on the cooperative scheduler.

  Proposed: cooperative for the gate, `--threads` smoke only.
- **Q4. Vendoring a JS parser** (`acorn`, ~250 KB, MIT) under `tools/vendor/`
  for the coverage gate, or a regex/indentation census (weaker, no
  dependency)?
- **Q5. The cross-thread `SendMessage` continuation as data.** Do it in B,
  or refuse and slide until we see an app that never quiesces?
- **Q6. `--entropy-seed`.** Add a deterministic `entropy_u32` /
  `SharedHeap` tag so that two *boots* are identical too, not only a
  boot and its restore? It is cheap. It changes only what EncodePointer keys
  look like.
- **Q7. Wall-clock audio leftovers.** Restore mixer peaks as 0, and leave
  MCI/MIDI timer pumps on the wall clock (excluding those apps from VERIFY),
  or move them to the guest clock as part of stage C?
- **Q8. WebGL depth.** Refuse when a live depth buffer has content, or build
  the opt-in depth-shadow pass?
- **Q9. Where the snapshot is taken:** the loop top (proposed; the
  `--control` snapshot is deferred to it) versus the existing `--control` park
  point after the batch prelude.
- **Q10. Should stage A's first milestone be wasm-only?** That is "WARP
  SNAP + host best effort, for recording only", shipped before the full host
  parts. The proposal says yes: it unblocks replay windows deep into gameplay
  in about a week.
- **Q11. Which simplifications to adopt, and when.** Proposed:
  - S3, S6 and S7 as part of A0;
  - S1 and S2 before A2/A3, since they replace work;
  - S4 and S5 during A;
  - S8 before B;
  - S10 and S11 before C;
  - S9 only on evidence;
  - S12 continuously, off the critical path: the tool, then `help`, then
    one pure-COLD prefix at a time, each measured.

  S1 touches ~25 files that other agents edit constantly, so it needs a
  board-coordinated, file-by-file rollout. Also confirm that S4 may delete
  the `host-imports.js` sync fallback (is any host still running without a
  `ThreadManager`?).
- **Q12. S12 scope decisions.**
  - (i) May the `$nuc_*` causal ring (1,100 globals, deliberately
    per-instance) be moved to a per-thread region, or does it stay global as
    class `diag`? Its owner should decide.
  - (ii) Thread-scoped COLD globals (focus/capture/active/modal/send/
    last-error, at least 47): leave them as globals in the keep lists, or
    give them a `THREAD_STATE` record per tid as a separate step?
  - (iii) The 69 HOT inherited switches: keep them on
    `INHERITED_WASM_GLOBALS`, or turn them into instantiation-time imports
    later?

## 18. Test plan

1. **Unit (no app runs, seconds):**
   - codec round trips: Map/Set/typed arrays/BigInt/blobs; header binding
     refusals (wrong module hash, wrong schema, wrong config, truncated
     chunk, bad digest);
   - page bitmap edge cases: page 0, the last page, the `bigMemory` window;
   - every part's `save → restore → save` equality on a synthetic host
     (`test/test-snapshot-parts.js`), using the run.js source-only harness
     pattern that `test-cli-tick-ms-input.js` already uses.
2. **Coverage gate tests:**
   - a fixture file with an unclassified `let` fails;
   - a stale `coverage.json` entry fails;
   - a part claiming an unknown key fails.
3. **wasm-only smoke:** a tiny WAT module test, in the style of
   `test/watx-compiler-macro-body.test.js`, that *calls* the restored
   instance and checks globals and memory, not only that it builds.
4. **Refusal tests:** for each section-11 condition, a scripted run that puts
   the host in that state and asserts that save fails with that part's
   reason. Examples: an open lazy read under a throttled
   `NodeFileProvider`; a live child under `--spawn-processes`; a vlan link
   in a loopback room; an open occlusion query in a GPS unit test.
5. **VERIFY corpus** (section 9) on the bench box, sharded, each entry 30-60 s.
   On failure it reports the first divergent crossing, the part digests that
   differ, and the page list via `--replay-page-hashes`-style per-page hashes.
6. **wasm-replay integration:**
   - record a window from `--snapshot-load`;
   - replay it on d8/sm/wasm2c;
   - the end hash equals the boot-recorded window's end hash for the same
     (N, T).
7. **Long-run soak** (nightly, not on laptops): save at N, restore, run 10k
   batches, and compare the PNG series against the uninterrupted run with
   the md5-series method.
8. Evidence for each stage goes in `scratch/runs/<id>/result.json`, following
   `ops/README.md`.
