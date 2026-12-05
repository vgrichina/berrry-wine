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

Historical motivating evidence (read-only): Homeworld
`scratch/runs/homeworld-progress-20261205T0842/ordinary/native/receipt.json`
closed with exit 75 after a single scan; Pinball
`scratch/runs/pinball-progress-20261205T0846/run.cjs` used only slot 3 with a
60-second wait and also closed with exit 75. Those closures remain failures;
these controls do not establish new game progress or CPU performance.
