# Claw desktop startup timeout investigation (2612)

ORIGINAL7 remains closed. Its retained evidence identifies an uncompleted
synchronous desktop `hello`, but cannot distinguish worker scheduling,
bootstrap failure/exit, authority loss after readiness, or IPC/reply loss.
**No runtime fix is justified yet.** No guest, snapshot, capture, CPU sample,
remote box or old endpoint was run/contacted in this investigation. This is
ordinary Win98 emulator startup/transport engineering.

The retained stderr's frozen a949 `fault:123 → receive:143 → call:556 →
constructor:544 → test/run.js:3222` stack names the constructor's authenticated
`hello` call. The preceding authority-readiness `receive` at constructor:522
returned if this invocation created its own authority. Constructor:544 does
not establish authority ownership: an inherited `WINE_PROCESS_DESKTOP` endpoint
would skip authority creation. The failed runtime's environment was not
recorded; do not infer a stale endpoint or a fresh authority solely from that
stack. No guest PE/snapshot load had occurred. A load-recipe JSON describes
intended inputs; it is not evidence that the CLI loaded them.

`receive` uses an unchanged 3000ms monotonic deadline and a shared completion
predicate. Repeated notifications do not reset its deadline or establish
completion. A worker's parent-side `error`/`exit` listeners run on the blocked
main event loop, so a failed worker can yield this same timeout before those
callbacks run. The server can also have accepted a request whose reply was
lost; timeout alone does not identify which phase failed. `bridge()` queues a
socket write while connecting, handles error/close as `ECONNECTION`, and
completes requests through the shared buffer. None of its phase observations
were retained for ORIGINAL7. There are zero `.trace` files in2600's989-file
final inventory. No worker-local first-error/exit record, response words,
per-thread scheduling sample or memory-pressure/OOM record selects a cause.

The native receipt spans13:29:09.081..13:29:14.718 UTC (5637ms total process
lifetime, not measured `hello` latency), exit1/signalnull, spawnErrornull,
terminatednull/terminationCausenull, leakedfalse/pollErrornull. Its deadline
was14:14:28 UTC. The disk guard sampled at least56,708,878,336 free bytes,
with no trigger/failure. This excludes that supervisor's deadline/disk
termination as the recorded cause. It neither measures scheduler latency nor
rules out worker-thread resource loss. `tracked:[32862]` tracks OS processes,
not separate Worker threads. No Linux cgroup/OOM evidence was retained.

Frozen a949 and the inspected current main have byte-identical
`lib/process-desktop.js` and `lib/cli-failure-cleanup.js`. They already retire
failed authority/client construction: a terminal call closes its response
buffer scope, and constructor failure invokes `close()` to terminate both
workers and remove its owned directory. CLI registers its desktop only after
construction. Native supervision's current delta is an event-loop yield after
child exit to record queued cancellation callbacks; it does not change the
startup handshake. No timeout increase, suppression, desktop bypass, frozen
source migration or speculative runtime patch was made.

## Maintained transport tests

`node test/test-process-desktop-startup-bounds.js` uses production constructor,
receive/cleanup and real Node Workers/AF_UNIX transport with an injected worker
bootstrap only. Each of authority/client has four independent cases:

- 200ms delayed bootstrap authenticates and supports snapshot/foreground queries.
- An uncaught bootstrap error rejects within the existing deadline; an independent
  shared marker proves the fault happened before main's exception, while the
  actual Worker error event arrives after main unwinds.
- Explicit Worker exit23 similarly rejects, and its actual exit code is observed.
- A live stalled bootstrap sends repeated notifications without changing ready;
  the deadline remains bounded and no false success is returned.

All created Workers must actually exit and the socket directory must disappear
before the test's rescue cleanup. The fixtures instantiate no WebAssembly,
game, PE or snapshot and read no scratch evidence. The test is discovered in
the default unit tier. These are behavior/diagnostic-limit tests, not a
reproduction or repair claim for ORIGINAL7. Existing constructor-retirement,
observation (including lost IPC reply), CLI-failure-cleanup and native-supervise
fixtures also pass on Node24.22.1. The locked full build passes. Exact outputs,
source identities, bounds and verification receipts are retained in
`scratch/runs/claw-process-desktop-startup-timeout-cause-and-fix-20261210T2612/`.

## Necessary next observation

A separately authorized fresh minimal startup investigation needs a new owned
observation directory with `WINE_PROCESS_DESKTOP_OBSERVE`, worker-local
identity/first-error/exit records and the full `hello` phase chain: main
submission, bridge receipt/socket write, authority receipt/completion/reply,
bridge frame receipt/shared notification, main return/timeout words. Retain
whether this launch owns its authority or inherited an endpoint, without
serializing credentials. Independent OS thread scheduling/resource and
cgroup/OOM observations must cover the same interval. A missing trace record
alone is not evidence a phase never executed: the diagnostic sink is async and
can coalesce or lose writes at termination. A fixture that succeeds only
establishes that fixture's success. Never retry ORIGINAL7, its controller or
stale endpoints, or contact archived bx_5uzmcc9r. No remote allocation is needed
for the present tests, and none was made.

The paired OWN1567, seven segments/55publications/234910crossings/506947 abstract
service-clock ms per phase, full512MiB zeros/two instances/4465live versus4464
saved globals plus depth0/19HOST23chunks/all joins/input/pixels/canonical and
layer copies/heldLeft+Space queues/21gzip members and measured239-event prefix
remain inherited2600 proof. All2471parent/historical and989final2600 files are
hash/length verified unchanged. Frozen371/a949/canonical16944aa6/twin0530c980/
map0004/Node24.22.1/logicalroot `/home/user/claw2576` remain untouched.

Prepared239publications/2183175abstractms, five USER median3014.309ms,
range2694.367..3208.365,12.612171548ms/publication and
FPS=guestFps0.10947358777926643 are inherited2576 numbers, not new measurements.
Full1751/native5d8+5SM/corpus remain incomplete. The unique2612 suite entry is a
startup diagnosis with unresolved cause and null new CPU/FPS fields. New box
ID/state/expiry/stop receipt/delete time are all null; no watchdog was allocated.

## Fresh minimal startup, 2026-12-11 (2992)

One separately authorized, fresh transport-only startup **succeeded** on
Node24.18.1. No lifecycle/IPC defect was reproduced, so production and
maintained tests were left unchanged. This does not resolve ORIGINAL7 or
establish that Claw itself loads. No PE, game, snapshot, capture, replay or
performance run was attempted; no historical endpoint/controller or box was
contacted. Evidence is `scratch/runs/claw-desktop-hello-20261211T2992/`.

The run used the production `ProcessDesktop({endpoint:null})` constructor,
with inherited endpoint/claim and `NODE_OPTIONS` removed and
`WINE_PROCESS_DESKTOP_OBSERVE` set to its new owned directory. It created its
own authority and client, using a fresh mode0700 temporary socket directory;
authentication and the unchanged monotonic3000ms waits remained active.
Construction took62.231246ms including authority readiness and authenticated
hello. Hello submission through main return took27.574000ms. These are the
observed startup boundaries of this single launch, not benchmark results.

All nine matching hello phase records survived with the same client/sequence:
main submission → bridge receipt → socket write → authority receipt → handler
completion → reply write → bridge frame receipt → shared notification → main
return. Authority listening/readiness notification and all three main/worker
identities were also retained. Main's immediate successful hello response words
were `[1,67]`; ordinary snapshot and foreground queries then returned empty
rows and0. No first-error record was present. A token exclusion check passed;
no endpoint credential was retained.

An independent parent-process sampler was ready before construction, and
retained25 OS samples across05:10:14.767..05:10:15.016 UTC, including Linux
task status/stat/schedstat/wchan, process memory, host memory/CPU pressure,
and cgroup membership. Main/authority/client TIDs2398521/2398532/2398533 each
had samples during construction (6/6/3 respectively). The sampled cgroup
mount-root CPU counters are not this process's own cgroup counters. Memory
event/limit and PID controller files at that sampled root returned `ENOENT`:
**no same-interval cgroup OOM-event/limit evidence was obtained**. Sampled task
states are not a complete scheduler trace; none of these resource observations
can select a cause for the different historical run.

Production `close()` joined both Workers and removed its socket directory.
Parent-side exit records show code1 for each explicitly terminated Worker,
following `Worker.terminate()` cleanup, rather than a bootstrap failure.
Worker-local reserved exit slots were empty: forced termination
does not guarantee execution/draining of those hooks. This specific diagnostic
gap remains explicit, rather than treating an absent record as no exit.
The native supervisor recorded process exit0/signalnull/leakedfalse, no deadline
or disk termination, and minimum sampled free disk17,855,950,848bytes. The
owned process identity was absent after closure; no endpoint was reused.

Maintained startup-bounds (eight cases), constructor-retirement, observation
(including worker-local uncaught-error/exit and lost reply), and observer-stall
tests all passed on Node24.18.1. Observer-stall's own historical slow-sink
negative control is a separate synthetic fixture, not an ORIGINAL7 reproduction.
Production transport/dependency hashes matched Git
`f4d1759c859e1b75d9a5ae3a9eb0c44099002f2f`; no source archive or module copy
was needed. This is a documentation-only bounded result, with no new full-build
or runtime-repair claim. Box ID/state/expiry/create/delete/stop receipt are all
null; no box or emulator slot was allocated.
