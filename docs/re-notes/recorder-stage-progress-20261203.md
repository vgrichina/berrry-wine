# Opt-in host recorder stages, 2026-12-03

This is emulator recording/input compatibility work, not capture of real-user
input. It addresses the observation gap in the
[GTA2 static diagnosis](gta2-2708-recording-ack-static-diagnosis-20261203.md),
without a new game recording or a proposed stall repair. The failed GTA2
endpoint remains closed; neither its process nor its artifacts were touched.

## Programmatic option

Pass **`progress: true`** to `tools/wasm-replay/record.js`'s `create(opts)`.
The returned `recorder.progress` is a structured-cloneable descriptor. Before
calling `instantiate`, `mark`, or guest exports, send that descriptor to an
independent Node reader using `workerData` or `postMessage`. In the reader:

```js
const { read } = require('./tools/wasm-replay/progress');
const snapshot = read(descriptor, previousSequence);
// Persist or display this bounded snapshot using the reader's own policy.
previousSequence = snapshot.sequence;
```

SABs must be shared through structured clone, not JSON. `read` is read-only;
never write to either buffer. There is no CLI flag, automatic reader thread,
timer, file sink or automatic console output in this first change. A caller
must arrange the independent reader before entering synchronous recording
work. Reading from the recording thread's event-loop timer cannot observe it
while that thread blocks. This does not yet observe CLI admission, waiter
resolution or ACK issuance.

Disabled is the default, including false or omitted `progress`: no helper
load, diagnostic allocation, timestamp, log or per-crossing diagnostic token.
The enabled helper also takes no timestamps. Existing recorder clocks for
aggregate statistics retain their existing purpose and calls.

## State and limits

The shared diagnostic buffer is **6304 bytes**, separate from guest memory,
shadow memory and WARP output: a 16-byte header, 128 48-byte transition slots,
and three 48-byte slots for current stage and last entered/terminal crossing.
The descriptor's import/export name tables come from the parsed module; IDs
are the real signature-table indices, with the recorder instance number.
No arguments, input values or memory payloads are retained by diagnostics.

Each event carries sequence, stage, phase (`enter`, `complete`, `throw`),
crossing entry sequence, kind/name/instance, detail and parent-stage entry
sequence. Nested work restores the active parent on return or throw. Failed
operations close abandoned child stages with `throw`, then restore their
parent; a failed write cannot leave a stale active stage. A crossing
terminal record includes its post-call recorder scans and serialization;
`native-call` brackets the actual host function/export/instance constructor.
`lastCrossingCompleted` includes exceptional termination as `phase: throw`;
it must not be interpreted as successful completion. The last crossing slots
survive transition-ring overwrites. `current.sequence` is its original entry
sequence, which can be older than the snapshot's latest transition sequence.

Stages cover `scan` (detail 1 = emit, 0 = absorb), `scan-search`, `scan-wait`
(detail = generation), `diff-copy`, `mem-buffer`, `snapshot`, `snapshot-copy`,
`mark` (detail = value), `boundary-hash-write`, `finish`, `full-hash`,
`guest-hash`, `page-hashes-write`, `final-copy-write`, `buffered-write`
(detail = buffered byte count), and `end-close`.

`scanner` exposes the **existing** scanner control SAB, without worker code
or synchronization changes. `read` reports raw generation/done/worker count
even while main is in `Atomics.wait`. `generationChanged` detects a generation
change during that sample. These counters and stage slots are independent
observations, not a transaction: notably, resetting done precedes advancing
generation. Read generation together with the entered scan-wait detail;
do not infer worker death, a deadlock, or a cause from one sample. Generation
-1 is the recorder's existing scanner stop request, not proof of worker exit.

Reads make one bounded pass, return at most 128 transitions, and validate
each slot before/after copying atomic fields. `overwritten` counts evicted
transitions since construction; `lostSinceCursor` counts evictions newer than
the supplied cursor; `unavailable` counts slots replaced during this read.
Neither missing nor overwritten transitions establish completion. A null
current stage with nonzero unavailable count may reflect replacement.
Sequence saturates at 2147483646 and sets `exhausted`; observations after
exhaustion cannot establish ordering. There are no retries or writer waits.
Snapshots are partial host boundaries, never scheduling or clock authority.

`mem-buffer` completion means WARP data was serialized into the recorder's
existing buffer. `buffered-write` brackets the existing synchronous write;
neither it nor `end-close` claims fsync/durable storage. On-disk WARP length
still cannot identify execution progress in the buffered tail.

## Validation and current handoff

`node test/test-wasm-replay-progress.js` uses synthetic signatures and JS
instances with the production recorder wrappers, scans, hashes and writes.
It checks enabled/disabled byte equality (WARP, boundary ledger, page hashes,
final pages), aggregate report identity, existing clock/shared-allocation
counts, nested crossing instance identity, return/throw transitions, lifecycle
idempotence, fixed capacity, overwritten/cursor/unavailable accounting, and
crossing retention after overwrite. One independent Node test Worker runs a
synthetic recorder parked in its real production `Atomics.wait`; the parent
reads the unfinished generation and supplies synthetic scanner completion.
No Wasm instance, game, browser, runtime recording, replay or timing run is
used. The first test failed because a diagnostic assertion was applied to
the intentionally unrecorded prefix; it was corrected and retained in evidence.

**Completed and validated by recorder-finish.** The four released files and
all 27 prior evidence artifacts matched the handoff SHA-256 values before
adoption. The prior 8 GB admission gate was replaced for this completion by
the owner's 6 GB floor plus at least 150 MB reserve. The measured output-path
forecast was 96,868,476 bytes; the in-lock admission required 6,150,000,000
bytes and observed 6,231,633,920 bytes. An independent parent monitored disk
at 100 ms intervals and could terminate the owned process group before the
floor, with a finite build deadline and capped logs. Sampled build minimum
was 6,084,583,424 bytes; the monitor never needed to terminate a command.
This is sampled evidence, not proof against an instantaneous foreign disk spike.

One concrete defect was corrected: a boundary ledger append failure left
`current` pointing at `boundary-hash-write` after the operation threw.
Top-level recorder operations now close their stage on exceptions, and the
helper terminates abandoned child stages before restoring the parent. The
regression reproduces the stale stage with the new exception guards removed
in memory and passes with the correction. Its first setup mistakenly used
a directory as the boundary path during create (which already initializes
that file); the corrected fixture replaces its own initialized ledger with
a directory before mark. No game endpoint was used or retried.

Validation PASS:

- `node test/test-wasm-replay-progress.js` on Node 20.20.2 and 24.18.1,
  including disabled/enabled byte identity, independent blocked-reader state,
  scanner generations/done, crossing identities, bounded loss and write failure.
- Existing `test-wasm-replay-{absorb-copy,writers,export-ranges,late-file-writes,retained-input,settings}.js`
  suites on Node 20.20.2. The latter five also passed with the public
  `progress:true` option supplied by a run-local preload, with an additional
  assertion that finish restores a null current stage. Existing fixtures
  verify strict FULL/guest hashes, coverage, purity promotion, nested stores,
  counters and negative controls; writers exercised installed Node/V8/SM.
  These are tiny authored Wasm fixtures, not game recordings or performance runs.
- Full ordinary `flock /tmp/wine-build.lock bash tools/build.sh`, including
  every gate and the unchanged build budget.

Existing coverage, probes, purity decisions, FULL hashes, timeouts, worker
synchronization, guest state and clock authority are unchanged. Aggregate
statistics retain their schema/counters; enabled diagnostic work is not a
performance qualification. The CLI seam and `scan-worker.js` are untouched.
The original evidence remains in `scratch/runs/20261203-recorder-stage-progress/`;
completion evidence is in `scratch/runs/20261203-recorder-stage-progress-finish/`,
with result.json written last. Test temporary directories, Workers and owned
processes are joined/cleaned; emulator/build locks are released after use.
No Boat box was created: box ID/state/expiry/create/delete/stop receipt are null.
