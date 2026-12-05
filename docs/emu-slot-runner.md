# Weighted emulator admission

For new emulator routes, run a literal command through:

```sh
node tools/emu-slot-runner.cjs run scratch/runs/NEW-ROUTE/slots 512 900 300 -- node controller.cjs
```

Arguments are a fresh output directory, **maximum guest memory in MiB**,
queue timeout in seconds (positive, at most 900), and runtime timeout in
seconds (positive, at most 86400). Declare `bigMemory` routes above 512 MiB.
At most 512 MiB takes one slot; anything above takes two. A controller must
start only one emulator at a time within its admitted scope. Do not nest a
second slot acquisition inside this runner. Existing closed routes and live
worker scripts are not migrated automatically.

The runner uses the existing `/tmp/wine-emu-slot-{1,2,3}.lock` files. It tries
all three single slots or all three pairs using nonblocking `flock`. It closes
every partial allocation before trying another combination or sleeping. This
allows light jobs to progress while a heavy job waits for two slots, avoids
lock-order deadlocks, and works alongside older flock holders. It is a bounded
polling queue, not a FIFO scheduler: continuous competing traffic can cause
queue timeout. It never removes lock files, bypasses locks, or retries a guest
after closure.

The queue holder is detached by `native-supervise.cjs`; its admitted command
also runs under native supervision. The holder retains the locked file
descriptors through command cleanup, and the command inherits copies. Queue
and runtime deadlines are separate; waiting does not consume guest runtime.
The outer deadline allows the entire queue, runtime and inner cleanup, then
has a finite cleanup deadline of its own. TERM, INT and HUP cancel waiting;
native supervision handles active cancellation and descendant cleanup using
its existing process identity helpers and strongest available containment.
Its documented sampled process-discovery limitations still apply. The outer
supervisor allows ten seconds for cancellation cleanup before escalation.

The runner checks actual `/home` free space before admission and guest spawn,
and native supervision monitors the 6 GB floor during both scopes. A failed
floor check stops dependent launch and slot-close publication. This does not
replace a task's full-batch reservation, cap, stricter admission or publication
guards. Continue using those before invoking the runner and before publishing.

`queue-native/receipt.json` records the entire detached scope;
`guest-native/receipt.json` exists only after a guest starts.
`slot-close.json` records the selected slots, admission status and full guest
receipt. Queue timeout exits 75, queued cancellation exits 130, and an admitted
command preserves native supervision's exit status (including signals, disk
failure and leaks). Infrastructure errors exit 1. Use a fresh directory;
receipts are never overwritten. The CLI `hold` mode is internal to the outer
supervisor. It accepts no alternative slot paths.

Run the concurrent fake-child tests with:

```sh
node tools/emu-slot-runner.test.cjs
```

They use private disk-backed temporary lock files, never global emulator slots
or game binaries. The module's alternative lock paths exist only for these
fake tests; emulator callers must use the CLI's fixed global paths. Tests
compare an old immediate refusal with successful queued admission after one
slot frees, and an old fixed-slot timeout with successful admission on other
slots. The fixed-slot control uses a short timeout to test selection without
spending 60 seconds. They also exercise every weighted combination, capacity
three, no child before admission, no retained partial allocation, mixed
concurrent progress, queued and active signal/AbortSignal cancellation,
queue/runtime timeout, nonzero exit propagation, descendant cleanup, and lock
reuse after each scope. No guest or CPU benchmark is involved.

A waiter checks worker closure while polling for admission. A child that exits
before its start event reports its exit and captured error immediately, rather
than appearing as a slot-progress timeout. A synthetic pre-admission storage
refusal covers that path without lowering the actual disk floor. The suite
joins finite workers through pipe closure and checks their PIDs and private
lock reuse in cleanup, including assertion failure paths.

Historical motivating evidence (read-only): Homeworld
`scratch/runs/homeworld-progress-20261205T0842/ordinary/native/receipt.json`
closed with exit 75 after a single scan; Pinball
`scratch/runs/pinball-progress-20261205T0846/run.cjs` used only slot 3 with a
60-second wait and also closed with exit 75. Those closures remain failures;
these controls do not establish new game progress or CPU performance.

## Prepared Pinball admission

`tools/pinball-queue-adapter.cjs` exports `create({own, historical, roles,
reconstruct, guard, read})`. Trusted callers supply expected SHA-256 pins for
their adapter and historical inputs. `reconstruct()` returns `{sources, pins}`,
where `sources` is a Map of absolute filenames to exact recovered bytes.
`roles` lists the complete module dependency filenames for `guest`, `native`,
`authority` and `client`. Recover and authenticate any preparation helpers
before importing them. Old success receipts never substitute for input pins.

Call `adapter.run({queueOptions, consume})` once. It authenticates provenance,
reconstructs once and copies the bytes before requiring the production queue.
It then calls `withAdmission(queueOptions, callback)` directly in this process.
Do not pass through the CLI `run`/`hold` process boundary or fork an old controller.
The callback rechecks all retained files and in-memory hashes before calling
`consume({load, bytes, allocation})`. All postqueue verification is read-only.
`load(role, absoluteFilename)` compiles the prepared CommonJS/JSON bytes with
a private cache and prepared relative dependencies; it never falls back to
live source or the global require cache. Node builtins remain available.
`bytes(role)` returns copies. Neither API can be used after closure.
Access is revoked as soon as the admitted callback returns, including while
the queue finishes its own bookkeeping.

The consumer owns its bounded runtime, supervision and cleanup, and must await
all of them before returning: admission retains slots through that returned
promise. `allocation` includes slot descriptors, runtimeSeconds and signal.
The adapter supplies verified inputs; it does not launch a guest or replace
the native supervision contract. In particular, instantiate helper Workers
only through a consumer that transfers the verified helper bytes; compiling
a helper module does not redirect that module's later filename-based Worker
launches. Prepared sources are trusted code, not a sandbox.

Preparation, storage and callback errors close the adapter. Queue cancellation
or timeout closes it without consuming bytes. Repeated callbacks fail, even
if the queue tries to suppress the second error. The `admission` override and
`withAdmission`'s `acquire` override are finite fixture seams; game routes use
the production defaults and fixed global locks. Existing CLI behavior and
native command supervision remain unchanged.

Offline integration tests (no emulator slots or game binaries):

```sh
node tools/pinball-queue-adapter.test.cjs
```

They exercise the actual admission loop, authenticated input failures before
and after queueing, read-only verification, stale receipt rejection, callback
closure and a finite authored control child using the production control
session and input-command client.
