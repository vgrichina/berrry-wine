# Native QueueUserAPC delivery and retirement (5708)

This is emulator compatibility work on guest Windows callbacks and thread
handles. Independently authored PE bytes run from a private fixture path; no
original game, Wine reference, host input, hook or security target is involved.
Evidence: `scratch/runs/native-queue-user-apc-20261214T5708/` (ignored).

## Public failure and narrow fix

`test/test-queue-user-apc.js` switches TIDs inside one WASM instance and stubs
`thread_apc_target` / `thread_alert`. The new test exercises those real imports,
the returned CreateThread handle, a DuplicateHandle alias, actual native guest
Workers and normal exit/termination joins.

The first serial run (`serial/`) queued 0x11 and 0x22 to actual TID2, verified
FIFO delivery, then queued 0x33 after the target parked in an alertable
SleepEx(100000, TRUE). The observer recorded `sleepUntil=100002`, a real Worker
link, and no local `instance`. The caller's bounded public completion wait
failed (guest exit 254). `ThreadManager.alertThread` returned early because
native records have a link instead of a local instance. This was a real wakeup
failure, rather than a callback ABI or inbox-order failure.

Only `lib/thread-manager.js` changes: record a pending APC notification on the
resolved native thread record; permit that record through the sleep filter;
once its ordinary inFlight ownership is acquired, ask its existing WorkerLink
for `apc_alertable_sleeping`. Only a true mark clears the sleep deadlines.
Check the exact record/link/state and retirement fence after the await. A new
notification during that await remains pending. Nonalertable sleeping retains
its deadline. Delivery still occurs through the target's next ordinary slice
and existing private APC continuation. Handle resolution, shared inbox storage,
heap behavior, callback frames, return values and LastError are unchanged.

`reversion-ready/serial/` reverted exactly `apc-fix.patch` and reproduced public exit
254 using the same authored PE as the final serial run. The patch was restored
before final checks. The new review companion is only for this owned producer;
no existing review anchor was changed.

## Authored coverage

Run with Node 24 and a built module:

```
node test/test-native-queue-user-apc-5708.cjs
```

Set `APC5708_EVIDENCE` to an output directory to retain receipts. Tests never
read retained runs. Each admitted process takes any available pair of emulator
locks, checks RAM/disk floors, runs under finite native-supervise epoch
deadlines, and awaits close plus stdout/stderr EOF and actual Worker exit /
terminate-promise joins. Admission 75 is WAIT, not a runtime failure.

Both serial and parallel CPUWorker modes test:

- TID1 queues 0x11/0x22 via the real target handle and its ordinary alias. TID2
  does nonalertable SleepEx and an event barrier before consuming either.
- The caller's alertable SleepEx sees no callback. Target alertable SleepEx
  consumes exactly two FIFO callbacks, each on public TID2, with one DWORD and
  stdcall return. A second zero-time alertable wait sees no duplicate.
- A third callback wakes an already parked long alertable sleep before its
  deadline. Receipts show the owner-side private sleep query returning both
  false for the nonalertable sleeper and true for the alertable sleeper.
- An old target queues a dedicated callback, then exits without alertable
  delivery. Its real Worker exits and termination joins before a distinct
  Worker reuses public TID2. A new readiness event proves that replacement Worker is
  actually running before the stale-handle attempt. It sees no old-buffer write, rejects
  the closed old handle with LastError 6, and executes its own new APC once.
  Successful QueueUserAPC still returns 1 with LastError 0.

The guest uses per-event state, rather than a shared INC readiness counter.
One guest keeper thread keeps the process's wait loop live during retirement.
The test seam joins the production dropThread promise at a requested ordinary
retirement-event barrier and then signals that event through setEvent. This
barrier applies only after the public thread exit wait; it does not delay APC
publication/wakeup or serialize callback execution. Earlier fixture failures
(`fixed/`, `barrier/`, `diagnostic/`, `keeper/`) are retained: immediate reuse
preceded termination, or a fast batch clock outran the asynchronous retirement
event. No sleep, timeout extension or production lifecycle rewrite was used to
hide those fixture prerequisites.

Seven separate public FAIL controls omit, duplicate, misidentify the callback
thread, change data, reverse FIFO, demand stale-handle success, or deliberately
queue the retired callback to the replacement. Each exits 254. The last control
writes the dedicated old-buffer sentinel before FAIL, proving that detector is
live. These are authored public-outcome controls, not transport credential or
header-field guard claims.

## Validation and limits

`accepted/runtime.json` holds final serial/parallel results and all seven
controls. `regressions/` holds QueueUserAPC, ReadFileEx, overlapped pending,
synchronous/lazy-park I/O, native retry, native suspended primary case A, CLI
retirement order, snapshot codec/refusal, load-PE caller and snapshot preflight
checks. The 5664 regression is one original native serial resident run, with no
snapshot/reuse matrix. The Node 24 PATH-locked full build passed under
`/tmp/wine-build.lock`; see `build.log`. An intermediate build failed on active 5716 producer-review
hashes (`build-final.log`), without foreign repair. After that owner supplied
its own reviews, the final locked build passed (`build-ready.log`). All accepted
serial/parallel source pins still match the checkout.

No optional snapshot was added, no TID16 repetition was needed, and no heap API
or heap-service bypass was used. This does not qualify heap-bearing native
restore, token-admission protocols, full raw-memory snapshot equality, all
possible native Worker-local-sleep/free-run modes, CI, performance, or historical
Windows parity. Existing oracle files and frozen/foreign work are untouched.

Publication and final artifact hashes are recorded in the evidence result,
written last. The shared main checkout's foreign host-imports/src13/test-run
changes can block the required normal pull; no alternate publication or foreign
repair is authorized. No Boat box was created (box/state/expiry/stop receipt are
all null).
