# GTA2 2708 recording ACK: static diagnosis, 2026-12-03

**The retained evidence cannot locate the unfinished operation.** Recording
startup at 2708 completed before the failed `ctl-10` step was sent. The partial
WARP's apparent stop inside SNAP is a buffered-output visibility limit, not
evidence that startup remained inside SNAP. No source-level deadlock,
transport mismatch, or particular scan/copy/I/O stall is established. The
minimal missing observation is the recorder's last entered/completed stage
and crossing, including scanner generation/completion state when waiting.
No production repair is justified yet.

This is CPU-light compatibility engineering of emulated guest DirectInput
and WARP recording in the Windows 98 emulator, never real-user input capture
or security work. No guest binary analysis or modification was necessary.
Only retained logs and JavaScript source were read. No emulator, browser,
Wasm, game, build, recording, replay, benchmark, endpoint, process signal,
Boat box, download, worker or deployment was used. The failed producer was
never contacted or retried; its files were read in place.

Evidence: `scratch/runs/20261203-gta2-2708-recording-ack-static-diagnosis/`.
`check.cjs`, `checks.json` and `check.log` preserve 26 source assertions,
the exact retained request/ACK pairing, metadata offsets, configuration
comparison and small-file SHA pins. The parser reads **69,248 metadata bytes**
from the partial WARP, seeks over every page payload and prints no dump.
It neither reads a module nor executes a replay. Original artifacts remain
in the producer directories, without copies.

## Retained command and ACK order

All times below are original controller log timestamps on 2026-12-03 UTC,
not measurements made by this investigation. Source inputs are
`capture.cjs`, `controlled.cjs`, `capture-lifecycle.json`, `capture-stdout.log`,
`capture-error.json`, `control-audit.json` and `start-snapshot.json` in
`scratch/runs/20261203-gta2-presenting-driving-2708-capture/`.

| ID | Request time | Command | ACK time and retained value |
|---|---|---|---|
| ctl-1 | 05:03:59.311 | wrapper ping | 05:04:00.384; frozen at 2707 |
| ctl-2 | 05:04:00.385 | capture ping | 05:04:00.385; frozen at 2707 |
| ctl-3 | 05:04:00.386 | read-only endpoint eval | 05:04:00.387; guest 23478933, blocks 106095273, frame ends 487 |
| ctl-4 | 05:04:00.387 | restored-b2707 PNG | 05:04:00.450; batch 2707, 255716 bytes |
| ctl-5 | 05:04:00.450 | di-keydown:38 | 05:04:00.451; queued at 2707 |
| ctl-6 | 05:04:00.451 | di-keydown:39 | 05:04:00.452; queued at 2707 |
| ctl-7 | 05:04:00.452 | step 1 | 05:04:01.731; batch 2708, ran/steps 1, frozen |
| ctl-8 | 05:04:01.732 | read-only endpoint eval | 05:04:01.733; guest 23487845, blocks 106135273, frame ends 487 |
| ctl-9 | 05:04:01.733 | recording-start-b2708 PNG | 05:04:02.248; batch 2708, 255716 bytes |
| ctl-10 | 05:04:02.396 | step 1 | **No raw ACK or lifecycle ACK** |

The nine successful raw `[ctl]` lines match IDs and values exactly. Both
endpoint evals report pausedMs 1016 and branch 1. Input logs confirm the two
keydown edges were consumed at 2707. Before ACK 7, stdout reports the bounded
`2708+0` save at 2708 (15893 pages, two instances, 19 host parts), then the
recorder's 2708 start boundary (guest 23487845; main frame ends 487, T1 0).
The start snapshot metadata check and exact PNG ACK precede request 10.
The producer's closing note reports personal review of that exact PNG;
this static task does not repeat visual qualification.

`capture-error.json` records `ctl-10 ("step") exceeded 180000 ms total ACK
deadline; completion UNKNOWN`, raised by `enforceElapsedDeadline` through
`armDeadline`. No exact 2709 eval/image, 2709 boundary ledger, END, `.pages`,
`.final`, recorder report, strict proof, qualified recipe or queue follows.
Key releases and quit were not sent. The retained native receipt records
supervisor TERM, subsequent KILL escalation, and `leaked:false`; this is
cleanup evidence, not an orderly quit or completion of the step. During this
investigation the producer published its note as `57d27f214` and sealed its
`result.json`; the final receipt corroborates WITHHELD/failed, completion
UNKNOWN and the cleanup limits above. Initially it was still sealing, so
the analysis began from the stable named receipts rather than mutable WIP.

## Actual source order: save, record start, guest work, END, ACK

The relevant paths are unchanged in the two runs' recorded Git versions.
The checker matches current source against both retained manifests where
present. `record.js` and `scan-worker.js` are **absent from those manifests**;
their reconstruction instead matches both recorded Git commits with neither
file in either retained dirty diff. This is source recovery evidence, not a
complete actual-read journal or exclusive source lease.

1. `test/run.js:5533` creates the recorder with `sync=heavy`, default impure
   imports and probes, no custom ranges or purity overrides. `record.js:270`
   defaults to four scanner workers; these are recorder implementation
   threads, independent of the cooperative guest instances. The recorder
   instantiates main (`run.js:5590`) and restored cooperative instances
   (:6301). With FROM=2708 it remains inactive through the 2707 prefix.
2. At each loop top `run.js:8827` calls `snapLoop.top` before
   `replayRecorder.mark` (:8849). `lib/snapshot/run-wiring.js:163` delegates to
   `snap.atLoopTop`; `session.js:454–466` skips completed saves and marks this
   one done after `trySave`. The actual save serializes memory, globals and
   host parts and writes the compressed WASNAP (`session.js:208–234`). That
   completed 2708 save is distinct from WARP SNAP, and is not repeated by
   request 10 or at 2709.
3. `record.js:558–574` activates at FROM, synchronously executes `snapshot`,
   emits MARK, writes the separate all-instance globals/FULL-memory-hash
   ledger, then invokes the original clock/presentation observer. `snapshot`
   (:515–553) walks memory for nonzero pages, serializes globals and sparse
   PAGES, and copies the entire 512 MiB memory into the shadow. The 2708
   ledger and boundary output prove all those start operations returned.
   These operations happened **before ACK 7**, not under ctl-10's allowance.
4. The loop performs desktop/service work after MARK and before its control
   seam. It sets tickState.batch, pumps completions, and calls
   `finishPreviousControlBatch` (`run.js:8925–8948`). That resolves ctl-7's
   waiter, yields through setImmediate, then parks in `waitForControlBatch`.
   Thus an ACK is after loop-top observers and intervening host work; it is
   not a direct acknowledgment of a Wasm `run` return. Some recorder crossings
   can occur between SNAP and that park without being ctl-10's guest batch.
5. Frozen PNG commands execute immediately (`run.js:8689`), and frozen
   keydowns queue immediately (:8714). For step, :8628–8645 adds credits,
   wakes the loop and returns an unresolved waiter. Waking a Promise schedules
   a continuation; installing the waiter happens synchronously before that
   continuation runs. No source-level lost-wake cycle is demonstrated here.
6. To ACK ctl-10 normally, batch 2708 must finish and the loop must pass the
   next 2709 snapshot hook, recorder MARK/END path and intervening host work
   before `finishPreviousControlBatch` can resolve its one-batch waiter.
   `record.js:577–631` finishes with a full diff, FULL hash, guest hash,
   per-page hashes, sparse-final serialization/copy/write, END and WARP
   flush/close. At 512 MiB there are 131072 4 KiB page hashes. Those host
   operations also lie before ACK issuance; the deadline does not distinguish
   them from guest execution. Absence of the 2709 globals row/boundary does
   **not** prove the guest failed to finish: that row itself follows a full
   hash and synchronous append. Completed 2709 observer/END is unevidenced.
7. Stdin processing is the `stdinCommands` Promise chain
   (`run.js:8727–8750`); it writes the matching JSON reply only after the step
   Promise settles. The client (`test/control-session.js:113–158`) installs
   an ID waiter and absolute deadline before writing NDJSON to stdin. It
   matches `[ctl]` IDs on stdout (:67–86) and treats elapsed deadlines as
   terminal even when a late reply arrives. The controller sends one command
   at a time; requests 1–9 prove the framing is compatible. There is no HTTP
   transport, HTTP progress allowance, or queued release/quit command to
   explain this request. A ctl-10 server-admission receipt is missing, so its
   delivery/admission, waiter resolution and ACK write remain UNKNOWN.

## Why the partial file cannot identify the stalled stage

The retained `window.warp` is exactly **62914560 bytes (60 MiB)**. Its v3
header declares 8192 initial memory pages (512 MiB). SNAP contains two
instances and 4323 mutable globals per instance. PAGES counts are
4096,4096,4096,3605, totaling 15893 nonzero pages. The fourth PAGES tag is at
byte 50486928; its payload should end at 65267436. The retained file stops
2352876 bytes short of that payload end. No later WARP event is persisted.

But `record.js:205–224` uses a **4194304-byte buffer**, flushing only when
full (plus segment/final flushes) with synchronous `fs.writeSync`. The
start SNAP would logically end at byte 65267444, including the zero-page
terminator, and its MARK at 65267456. The proven completed start therefore
already left at least 2352896 bytes beyond the retained file boundary in
memory, with 1841408 bytes of buffer capacity still available at that point.
Later crossings can occupy that tail without another disk write. No flush
occurs merely because a control ACK is sent. Forced cleanup need not run the
ordinary exit handler that calls `finish` and writes the report.

Consequently, a truncated on-disk SNAP is compatible with completed startup
and later execution, as the independent receipts actually show. It cannot
establish a snapshot-serialization stall, lack of guest progress, an empty
crossing log, or failure of a particular scanner. No missing buffered bytes
were reconstructed or promoted to observations.

## Contrast with only the completed 2707:2708 heavy recording

Prior evidence is `scratch/runs/20261203-gta2-original-driving-perf-capture/`:
`capture-command.json`, `gta2_demo/window.warp.json`, `window-audit.json`
and the [published note](gta2-original-driving-perf-capture-20261203.md).
No prior WARP payload was read or replayed in this task.

| Configuration or retained count | Completed 2707:2708 | Unfinished 2708:2709 |
|---|---|---|
| Ordinary CLI configuration and original S2707 path | Identical after removing record/save flags | Same |
| Recorder | heavy exports, impure imports, default probes, no ranges/overrides | Same |
| Additional bounded save | None in capture process | 2708+0, completed before ctl-10 |
| WARP start | 2707 | 2708, after one prefix batch |
| Starting instances/nonzero pages | 2 / 15893 | 2 / 15893 |
| Total retained WARP bytes | 67859180, complete HASH/END/EOF | 62914560, buffered partial prefix |
| Export/import crossings | 50197 / 49602 | UNKNOWN |
| Diff/absorb scans | 170 / 169 | UNKNOWN |
| MEM runs/changed payload bytes | 14 / 17 | UNKNOWN |
| Wasm run calls | 8 | UNKNOWN |

The prior counts include 49931 `svc_flush` exports (normally light) and
49436 `math_pow2` imports (pure, periodically probed), ten `get_window_rect`
and four `wait_single` imports. Heavy mode does not turn every crossing into
a scan; probes and nested calls can still require full scans. With no ranges,
the prior 339 diff/absorb operations request 339 full 512 MiB comparisons,
169.5 GiB of logical scan coverage. This is arithmetic on retained counts,
not measured memory traffic, CPU time, or a prediction for batch 2708.
Only 17 emitted MEM bytes does not make scanning cheap, nor establish the
new attempt's write/scan volume. Identical initial page counts do not imply
identical instruction paths; the discovery's later presentation is not an
observation of this execution.

`record.js:300–322` waits synchronously for all four scanner completions;
its 1000 ms Atomics.wait timeout repeats, rather than imposing a total bound.
The worker compares its chunk slice and increments done
(`scan-worker.js:16–24`). Main then discovers byte runs/copies dirty chunks
and serializes MEM (`record.js:325–385`). No worker error/exit handling or
last-generation receipt is present in that wait. This is an observable
**diagnostic gap and unbounded wait path**, not proof a worker died or a
deadlock occurred. Full scans, main-thread copies, synchronous writes and
END work can all delay the same control completion. Their presence alone
does not identify the timeout cause.

## Minimal next diagnostic, without changing recording semantics

For a separately authorized future tooling task, retain a small host-only
progress record independent of the 4 MiB WARP buffer: request ID/admission,
last entered and last completed crossing (kind/name/instance), stage
(`native-call`, `scan-wait`, `byte-diff/copy`, `warp-write`, boundary/hash/final
write, waiter resolution, ACK write), and current scan generation/done/worker
count when applicable. It must remain available if the main thread blocks
inside Atomics.wait or synchronous guest/host work; a main-event-loop timer
alone would not provide that observation. Sequence counters and bounded
stage records suffice; no timing benchmark or guest-memory write is needed.
This would distinguish a pending native call, repeated completed scans,
an unfinished scanner generation, serialization/I/O, and an ACK transport
stage. No diagnostic was implemented or run here.

Retain required writer coverage and all existing probes/FULL verification.
The [13-pin default-input coverage review](recorder-host-input-export-coverage-review-20261203.md)
and corrected BG2 strict captures already address their separate question;
they were read, not rerun. No purity shortcut, deadline change or speculative
scan-range optimization follows from this failure.

Only this note is committed. Focused validation is the retained-log/metadata
and source assertion checker; a full build is unnecessary for this docs-only
change and prohibited by the task. Two checker setup errors are retained:
the prior manifest has a different filename, and its tool coverage omits
record/scan-worker; the corrected checker uses the actual manifest and
explicit Git-plus-diff recovery. Neither is an emulator failure. Evidence
stays below 20 MB, sampled free disk exceeds 6 GB, publication uses immediate
strict SSH pull/push, and result.json is sealed last. No automatic rejection
occurred. External box ID/state/expiry/create/delete/stop receipt are all null.
