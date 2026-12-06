# LF2 clock boundaries and complete short cross-build correctness

This corrects the standalone correctness observer published in `8c1eeca77`.
Original-game state inspection serves Windows 98 emulator compatibility and
performance engineering. No optimization is published by this correction.

## Exact observation boundaries

The maintained source explains the two different values without tolerance:

1. `test/run.js` calls `snapLoop.top(batch, ...)` before `replayRecorder.mark`.
   Snapshot META records the current loop-top batch, but the saved clock part
   still contains the previous executed batch. Assignment of `tickState.batch`
   and reset of `callsInBatch` happen later in that iteration.
2. `tools/wasm-replay/record.js` starts the capture with SNAP, writes MARK, then
   writes the optional raw-global boundary evidence and invokes the boundary
   callback. The callback in `test/run.js` logs `guestClock.publish()` and
   presentation counters. Its exported counter getter calls are recorded
   **after** MARK, at both ends. At the final boundary, `finish()` follows the
   callback, scans host writes, writes the full memory hash and END.
3. `tools/wasm-replay/replay-core.js` restores SNAP before its first MARK and
   invokes `onMark` immediately after reading each MARK. The qualifier reads
   native exported globals directly there; it does not call guest getters.
   The final endpoint check runs after the complete replay, including the
   final callback's recorded exports, full HASH and END.
4. `lib/guest-clock.js` distinguishes `publish()` (batch base, no per-call
   step) from `ticks()` (a guest clock call). `lib/batch-clock.js` computes
   the base from saved epoch, batch and paused time; guest calls consume
   per-call steps, subject to ceiling and monotonicity. The handlers update
   `$tick_count` from `$host_get_ticks`; `src/13-exports.wat` exports
   `get_tick_count` as a pure read of that saved global. It is not a request
   for a new host publication.

The authentic endpoints contain these exact facts:

| Observation | S4765 | S4766 | Difference |
|---|---:|---:|---:|
| Saved host clock `tick.batch` | 4764 | 4765 | 1 |
| Saved host clock `callsInBatch` | 43 | 13 | -30 |
| Original host loop-top publication, ms | 952800 | 953000 | 200 |
| Guest `$tick_count` global, ms | 952842 | 953012 | 170 |
| Presentation counter | 3488 | 3491 | 3 |

Both host epochs are `{batch:0,ms:0,step:200}`, with `pausedMs:0`.
The saved host clock's `lastTick` also equals the respective guest global in
this capture. Thus the start global is 42 ms above the published base and the
end global is 12 ms above it: `200 + 12 - 42 = 170`. No guest-global claim of
200 ms follows from the original host log.

The historical failed scope
`lf2-scoped-correctness-capture-support-20261206T2340` remains unchanged.
Its baseline passed full-state replay but rejected the conflation of those
clock axes before starting a candidate. This task does not repair or relabel
that failed scope.

## Maintained correction

Standalone correctness manifests now additionally require `boundaryLog`, an
absolute SHA-256 pin to the original capture's log. It must appear by actual
path and hash in that capture's original evidence. Exactly two original
`[replay-boundary]` rows are required.

The loader decodes the actual start and end WASNAP `clock` HOST chunks using
the maintained format and graph codec. The supported clock is explicitly a
batch clock with no service readers or active/startup-offset mapping. Unknown
clock semantics refuse before execution. It computes publication through the
maintained batch/guest-clock implementations with the saved state. These
publications and presentation counters must exactly match the original log,
and their host delta must equal the unchanged original work metadata.

The loader separately derives expected guest-clock and presentation endpoints
from **all actual saved globals** in those same snapshots. Each replay must
match those MARK observations exactly, including their 170 ms guest-global
delta, and must independently match both complete snapshot memory/global
endpoints. Every import/export call and return hashes the entire memory and
all mutable globals; baseline and candidate observations must agree in full.

Observation `guestMilliseconds` means the observed guest-global delta.
`hostLoopTopBoundaries` retains the validated original host evidence; these
are not claims that isolated replay executes the original JS host clock.
`work.guestMilliseconds` remains the immutable capture metadata's host
loop-top publication delta. The result remains distinctly typed
`crossbuild-correctness-capture-result` with `timing:false`.

The benchmark path and its 8000..12000 ms requirement are unchanged, including
its exact getter-denominator check. Correctness captures/results remain
rejected by benchmark validation, projections, suites, comparison and box
planning. This change neither qualifies a longer window nor supplies CPU/FPS.

## Validation and scope

Fifteen focused tests pass. A new small synthetic protocol fixture runs the
**actual maintained recorder and replay core**, exercises the boundary getter
exports after both MARKs, and reproduces independent host 200 / guest 170 ms
deltas with exact endpoint checks. Negative cases alter both observed clock
axes, actual saved clock state, repinned original log clocks/presentation
counters, endpoint memory/globals, work counters and purpose. Tracked tests
use temporary generated fixtures, never retained runs. All 129 benchmark
suite/comparison regression tests and the locked full build also pass.

The new scope reuses the complete authentic original S4765..4766 capture in
`lf2-node24-capture-and-blit-completion-20261206T2320` in place: one `run`,
three presentations, 99 export calls, 1209 import calls, one memory update,
8192 memory pages and two MARKs. Both existing actual endpoint snapshots are
pinned. No game recording, truncation, synthetic endpoint or new module is
used. All Node subprocesses use the absolute Node v24.18.1 executable.

The one permitted comparison takes two weighted emulator slots through one
600-second queue, then runs the supervised baseline before the candidate,
with at most 1800 seconds per side. Observer closure requires child join,
both pipe EOFs and fsynced logs/observation before validation. Failures close
that scope without retry. Runtime outcomes and closure evidence are recorded
in the task run directory and final `result.json`.

The equal-width DirectDraw source remains unchanged at SHA-256
`27a09b047fdcf44741340b1ffec8001f4baa87f32ec106f365d8a2751683d5a7`;
its inherited sprite test remains unchanged and both remain uncommitted.
No Boat box, profile, new heavy capture, final timing or optimization claim
is made. CPU/FPS and box ID/state/expiry/stop receipt are null. The perf entry
is correctness-only and excluded from benchmark consumers.

The run's `clock-source-identity.json` checks the explanation against the
original capture manifest: clock, loop, snapshot wiring/session, getter and
replay-core sources are byte-identical. An initial whole-recorder identity
probe failed because current shared-tree scanner code differs; a base-commit
only reconstruction also lacked the retained patch. Reconstructing the exact
original recorder **in memory** from its original Git commit plus source
patch matches its original SHA-256, and its entire `mark` implementation is
byte-identical to current maintained source. No source copy or historical
artifact was edited. These provenance probes did not execute guest code or
start another comparison.

## New comparison outcome

**UNKNOWN for current proof consumption.** The sole new baseline and candidate both completed
under their separate 1800-second supervisors and produced identical complete
observations. Each has 2616 crossing events hashing all 536870912 memory bytes
and all 4412 mutable globals, full replay hash `2488280751:2133694876`, exact
original start/end memory and saved-global matches, and three presentations.
Both report guest globals 952842 → 953012 (170 ms), while retaining the
independently validated original host publications 952800 → 953000 (200 ms).
The complete crossing digest is
`83580f0837df0528b5e027dc2ad7d63cb1057385e8ffb1e9bac0c99c76a484a9`.

Both observers exited zero, reached both stdout/stderr EOFs, joined their
children and fsynced observations/logs. Native receipts show no leaks. The
outer driver was awaited and exited zero; both weighted slots were released.
The qualifier emitted a complete correctness artifact after matching both
observations. Its subsequent maintained consumer and CLI verification refused
with **qualification producer drift; requalify**: another worker changed
`tools/wasm-replay/record.js` after emission. The artifact pins recorder
SHA-256 `fbe8ae851911ff6b3ca7c35c30a411d255688973565fb4248bf33981f44def63`;
postflight found `7351bca5a9004e2f4b9e9c548a94d2e60e7c2f7731317adbd8f55b65dbe0f05b`.
The foreign edit adds the gzip output-budget constructor option and is
preserved. The producer guard remains unchanged; no repinning, requalification
or second comparison occurred. Historical/protected pins remain unchanged.

The matched executions and closure are retained as facts, but current
maintained proof consumption is **UNKNOWN**. No actual-result projection
acceptance is claimed; focused synthetic wrong-purpose tests still pass.
The run retains the original emitted artifact, both observations, exact drift
pins, the foreign diff, and the failed postflight script. The initial local
document draft said PASS before postflight; its retained draft patch is
superseded by this final document and final-document patch.

The immediate correctness blocker is **producer drift in the retained proof**.
The remaining optimization blocker is **missing full 8000..12000 ms benchmark
baseline/candidate evidence and other-game proof**. This short correctness
result supplies neither. Only the tool correction, focused tests and this
note are published. CPU/FPS remain null; the original optimization and sprite
test remain unchanged and uncommitted. No benchmark box was created (all box
identity/state/expiry/stop-receipt fields null).
