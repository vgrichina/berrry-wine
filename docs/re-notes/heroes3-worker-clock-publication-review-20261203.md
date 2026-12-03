# Browser guest-Worker clock publication, 2026-12-03

The ordinary synchronous host-RPC path promises a reply, not a fresh clock
sample. No per-RPC freshness defect was established. A separate, concrete
publication lifecycle defect was reproduced and fixed: the browser's clock
interval advanced guest time during a hidden-tab pause, defeating the
documented exclusion of paused time on resume.

This is Windows 98 emulator compatibility/performance engineering. Only source
review and synthetic JavaScript controls ran; no browser, emulator, game,
disassembly, replay, benchmark or audio experiment ran. Evidence:
`scratch/runs/20261203-heroes3-worker-clock-publication-review/`.

## Maintained ownership and publication contract

| Mode / owner | Clock reader and updates |
| --- | --- |
| Browser cooperative guest | `host.js:getImports` binds `get_ticks` to `_guestTickMs`. `_beginGuestTickBatch` samples scheduler elapsed time at step start. Ordinary `_guestTickMs` polls `_guestClockNow` every `guestTickPollStride` calls (default 4), retains the maximum previously returned time and masks to 31 bits. Startup dilation maps elapsed time. These are elapsed-time samples, not milliseconds charged per call. |
| Browser cooperative deadline arm | `host.js` enables `ThreadManager.deadlineClock` under scheduler arm g outside frozen mode. `_guestTickMs` then returns `_waitNow`; `_realWaitNow` reads `_guestContinuousMs`. `ThreadManager.deadlineNow` pins the earliest active overdue timed-sleep deadline, retains monotonic time and limits lag to 100 guest ms. With `workerBackend`, `deadlineNow` returns its real input directly: cooperative deadline pinning does not apply to real Workers. |
| Browser guest-main and spawned Workers | `GuestThreadHost` receives `tickMs: () => self._guestTickMs(...)`. `_startMain` publishes once before guest startup and installs a default 4 ms page interval. `host.js:_runThreaded` also publishes at step start, before handing out slices. All slots' `createWorkerImports.get_ticks` atomically read `views(...).pub[SLOT.TICK]`, the slot-0 publication block; each slot's separate RPC response block is not its clock source. `guest-worker.js` constructs these imports. |
| Browser frozen mode | `_guestTickMs` returns retained batch time without wall advancement. `_frozenPump` charges `_frozenTickMs` through `_advanceGuestTickMs` per authorized step. Publication can repeat the same value indefinitely. `setFrozen(false)` rebases the wall origin; freezing lets an already executing slice finish. A publication timer is not permission to run or advance frozen guest work. |
| CLI explicit batch mode | `test/run.js` selects `createGuestClockSource` once. `ticks()` calls `batchClock.getTicks`; `publish()` calls non-consuming `batchTicks`. Main reads can spend a bounded within-batch call step; Worker publication does not spend one. `GuestThreadHost.clockIntervalMs` is explicitly 0; the runner publishes manually before Worker slices. Frozen CLI route observations cannot establish browser publication age. |
| CLI real ticks / service mode | With `--real-ticks`, both clock-source functions read the same scaled/mapped wall source, sampled when invoked; manual publication still need not be simultaneous with a later main-thread read. Without real ticks, current CLI defaults to the block-accounted service clock unless legacy batch flags/app settings select batch mode. `guest-worker.js` overrides `get_ticks` with a shared service-ledger reader only for Node `cpuService` Workers (`!IS_WEB_WORKER`). This bypass is not browser policy. |

Exact maintained paths: `lib/guest-rpc.js` (`views`, `createWorkerImports`,
`waitForResponse`, `createMainBroker`, `respond`, `publish`, `serveClockAdvance`),
`lib/guest-thread-host.js` (`_startMain`, `WorkerLink._onMessage`, `stop`),
`host.js` (`_guestClockNow`, `_guestTickMs`, `_guestContinuousMs`,
`_runThreaded`, `_maybePauseForHidden`, `_resumeFromHidden`),
`lib/thread-manager.js:deadlineNow`, `lib/guest-clock.js`,
`lib/batch-clock.js`, and `test/run.js` clock selection/publication.
Run metadata pins the reviewed bytes and Git recovery diffs.

## Synchronous service and freshness limits

`brokerCall` writes arguments, flushes required pending work and fences render
publication as applicable; `waitForResponse` publishes `STATUS_REQ`, posts the
request and waits. `serveRpc` invokes the host function, then `respond` writes
the result and atomically publishes response/error status before notifying the
Worker. Neither ordinary path reads `tickMs` or writes `SLOT.TICK`. A Promise
holds the slot pending until settlement; it does not certify fresh time.
The previously reviewed generic late-Promise/retirement boundary is unchanged.

The page's synchronous JavaScript service cannot be interrupted by its clock
interval. Publication can happen before the request is serviced, after the
service returns, or while an asynchronous service is pending. A resumed Worker
can therefore read the old published tick before the next page publication.
The default 4 ms interval is a requested scheduling cadence, **not an upper
bound on publication age**. Page load, timer throttling, synchronous service
and the clock reader's polling stride can delay visibility. The source comment
comparing 4 ms to Windows clock resolution does not establish a browser deadline.
`GEN` invalidates selected caches; it is not a timestamp or publication-age
certificate. Input-only `publish` calls increment GEN without updating TICK.

There is a stronger, separate loader contract: `advanceGuestTime` is a blocking
orchestration request. `WorkerLink` advances the authoritative host clock and
`serveClockAdvance` stores the resulting tick in the shared publication before
publishing response status. Its returned tick and the next local read agree
unless another publication intervenes. This explicit advance must not be
generalized into an ordinary per-RPC refresh requirement.

MIDI service still receives the tick sampled before its RPC. The WAT
`handle_timeGetTime` stores that sampled `tick_count` in EAX after service;
even a concurrent publication does not retroactively change this API result.
The next `get_ticks` reads the then-published value. The MIDI memo removal and
service marker reviews are not repeated here; no speed, wait-share or audio
consequence is inferred.

## Reproduced pause defect and minimal repair

`_maybePauseForHidden` stops slice scheduling for an eligible silent,
non-networked guest. Frozen, audio-hot and networked guests are excluded by its
existing guards. `_resumeFromHidden` explicitly promises to exclude the pause
by moving `wallStartMs` forward. But `GuestThreadHost`'s interval remains live
until `stop`, and its `_guestTickMs` calls previously sampled the advancing
scheduler clock during that pause. The maximum retained tick then prevented
the origin adjustment from removing the leaked time.

The first production-method witness returned **100 before pause, 4100 during
pause, and 4100 after resume**, with authored scheduler values and no waiting.
The maintained regression uses the actual `GuestThreadHost.start` interval
callback, broker and Worker import factories for slots 0 and 1, replacing only
timers/transport/time and creating no Worker or WASM instance. It first proves
the ordinary supported stale sample: a synchronous service changes authored
time, reply leaves TICK at 100, and the next publication exposes 120. Then four
authored hidden interval callbacks wrongly expose **4120 instead of 120**.
That assertion fails before the repair and passes afterward.

The fix makes `_guestClockNow` sample `_hiddenPausedAt` while paused. Resume
also shifts an existing `bootHoldAt` by the excluded hidden interval, so a
runnable Worker boot overlapping the pause is not subtracted twice. The
regression proves stable hidden/continuous reads, no resume jump, subsequent
live progress, overlapping boot/pause followed by immediate clock progress,
frozen publication/explicit advance and interval removal on retirement. The
original independent boot-hold assertions remain. Its VM fixture now supplies
the `require` needed by the current host module; no assertions were removed.

## Validation and remaining questions

Focused production JS regression, cooperative deadline-clock controls and RPC
import-throw controls pass. The first ordinary full flock build stopped at
the expected changed-host callback-census hash. An explicit lifetime review
pins only the committed host plus this repair; the existing untracked box
bridge is separately reanchored to preserve foreign integrity/Retry WIP.
The subsequent ordinary full flock build passes; exact logs are in `result.json`.
Only this repair's host hunks, maintained test, review and note are committed.

The source/test review does not prove browser timer scheduling, hidden-tab
Worker execution ordering, real publication ages or any H3 runtime effect.
It does not qualify late asynchronous RPC completion after endpoint reuse.
No universal freshness bound or new semantics is asserted. The later targeted
H3 observation already retained 18 complete initially-due ordered wait groups
with zero suppression; those frozen CLI observations were not repeated or used
as browser timing evidence. Quiet-browser clock/RPC/deadline correlation and
performance/audio outcomes remain **UNKNOWN**.

No box was created: box ID/state/expiry/create/delete/stop receipt are null.
