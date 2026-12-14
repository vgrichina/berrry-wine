# Native alertable event wait interruption (5720)

This is Windows 98 emulator compatibility work on guest APCs, owned events and
wait continuations. The PE is independently authored; no original game, host
input, Wine reference or Windows parity claim is involved. Evidence lives in
`scratch/runs/native-alertable-wait-20261214T5720/` (ignored).

## Causal failure and fix

5708 repaired native alertable SleepEx wakeups. A native thread parked in
WaitForSingleObjectEx remained different: `_workerSkipReason` polled the
unsatisfied event and skipped the thread before the pending APC preflight.
Unlike the cooperative path, it never asked the target's `apc_wake_wait`.

`initial-red/` proves public TID2 was parked on the unsignaled owned manual
reset event, in an actual CPUWorker with no local WASM instance, with a
16-byte Ex wait frame and finite timeout. The primary queued through an
ordinary DuplicateHandle alias of its returned CreateThread handle. No
callback ran; the primary's bounded done wait failed with guest exit 254.

Only two seams in `lib/thread-manager.js` change. A pending notification admits
the parked thread past the wait filter. After acquiring ordinary `inFlight`
ownership, the existing owner link calls `apc_wake_wait` before polling an
unresolved object wait. A true result discards the abandoned scheduler record
and resets that wait's poll clock; the existing guest continuation owns the
callback and stdcall frame and produces WAIT_IO_COMPLETION. A false result
keeps the wait parked and polls it normally. An already resolved completion
remains owned by its existing completion path. Record/link/state/retirement
checks follow the await, and a new notification remains pending.

`exact-reversion/serial/` reverts exactly `wait-fix.patch`, reaches public
FAIL/254 again using the identical final PE and module, then restores the fix
in `finally` and verifies its SHA. No guest source, event state, APC inbox,
timeout, sleep clock, callback ABI or lifecycle implementation changes.

## Public end-to-end coverage

Run with Node 24 and a built module:

```
node test/test-native-alertable-wait-5720.cjs
```

`ALERT5720_EVIDENCE` selects retained output. Tracked tests never read old run
folders. Before execution each stage records source/helper, module and PE
SHA-256 values. Each admitted process acquires any available pair of emulator
slots, observes RAM/disk floors and uses native-supervise epoch deadlines.
All three pairs busy means admission WAIT/75, without a runtime launch.

Serial and parallel CPUWorker modes exercise the same authored PE:

- The readiness observer signals a separate public ready event only after it
  sees TID2's actual native parked record for the owned event and Ex frame.
  It does not write the target object, complete a wait or execute an APC.
- ONE queued APC runs on public TID2, checks its DWORD and exactly-once count,
  returns stdcall, and preserves a guest stack sentinel below the wait frame.
  The public Ex wait returns 0xC0; a zero-time ordinary wait returns TIMEOUT.
- Only after that probe and a separate done barrier does the primary SetEvent.
  The target's next Ex wait returns OBJECT_0, with no second callback. Repeated
  ordinary zero-time waits prove the manual reset event remains signaled.
- The same target parks in a separate nonalertable ordinary event wait. A
  second queued APC remains deferred, proven by the still-parked record after
  a scheduler turn and the guest's unchanged count/phase. Only public SetEvent
  releases that wait. A later alertable Ex wait delivers that APC once and
  leaves its own unsignaled probe event unchanged.
- The primary waits for normal ExitThread, reads exit code 12 and closes typed
  thread/alias/event handles. Passive observers require actual Worker exits
  and settled terminate promises, including authority/client retirement.

Seven separate controls produce public FAIL/254: omitted queue, duplicate
queue, wrong expected callback TID, wrong expected wait return, callback
SetEvent before the unsignaled probe, public ResetEvent simulating lost
manual-reset state, and a callback that corrupts the guest stack sentinel.
These are public outcome detectors, not transport credential/header tests.
There is no APC/event simultaneous-order case or new precedence policy.

## Validation and limits

`accepted/` contains serial, parallel and controls; `regressions/` contains
focused QueueUserAPC, resident ReadFileEx APC, native primary, event wait,
CLI retirement, codec/refusal and caller checks. The 5708 regression uses its
serial and parallel positive stages, without repeating its SleepEx controls;
5664 uses one ordinary native resident run without snapshots. The task also
requires the Node 24 PATH-locked `flock /tmp/wine-build.lock bash tools/build.sh`.
Exact test/build/publication outcomes are recorded in the evidence result.

No optional snapshot or TID16 expansion was needed to isolate this per-record
failure. This does not qualify every native free-run/local-sleep combination,
snapshot restore, CI, performance, full Windows behavior or a clean shared
module. Five retained Win98 oracle directories are checked byte-unchanged.
Foreign heap/host/worker/src13/run WIP and frozen review anchors are preserved;
only a new owned ThreadManager review companion is added. Normal publication
may be blocked by foreign WIP; no alternate publishing or foreign repair is
authorized. No Boat box is created (ID/state/expiry/stop receipt are null).
