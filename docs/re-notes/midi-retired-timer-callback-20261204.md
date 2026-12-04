# MIDI completion callback retirement — 2026-12-04

Run: `20261204-refill-1854-midi-retired-timer-callback`.

This is Windows 98 emulator guest-game API compatibility work. The regression
executes production `createAudioHost` imports in Node with deterministic timers
and a fake AudioContext. It does not execute a compiled guest or a browser,
produce audible output, or establish native Windows timing behavior.

## Existing coverage

- Published `test/test-midi-stop-replay-notify-1338.js` explicitly uses a guest
  clock without an AudioContext or host timers. Its old-horizon checks do not
  invoke a cancelled completion callback.
- The requested `test/test-midi-valid-score.js` does not exist in this checkout.
  `test/test-midi-valid-score-timing.cjs` covers valid SMF parsing, channel notes,
  tempo changes, duration and command/string status; it has no retired timer test.
- `test/test-snapshot-audio-graph.js` already injects `shared.timers` into
  `createAudioHost` and injects a fake context through `ctx._voices._ac` and
  `ctx._audioCtx`. It covers MIDI timer restoration and normal completion, but
  discards cancelled callbacks. The new test uses those existing seams.

## Reproduced defect and repair

`_mciArmEndTimer` previously scheduled an unconditional call to
`_mciMarkPlaybackDone(dev)`. STOP cancels its timeout, but a callback retained by
the timer host still refers to the same mutable device. Once replay arms a new
notification, invoking the old callback stops the replacement, cancels its
timeout and posts the replacement's SUCCESSFUL notification prematurely.

The new test authors a valid format-0 SMF: 96 ticks per quarter, twelve track
bytes, one 500 ms note. It opens through `mci_open`, then uses `mci_command` for
play with notify, status, stop, replay and close. After stopping at 250 ms, it
retains the actually cancelled callback and invokes it at the old 600 ms
completion horizon, only 350 ms into replay. Before repair the exact notification
assertion fails with an unexpected `[hwnd, MM_MCINOTIFY, SUCCESSFUL, id]`.

The repair owns only `_mciArmEndTimer` in the shared `lib/host-audio.js`: capture
the newly armed timer identity and require both that identity and `playing`
state before completing. Cleared, replaced and already consumed callbacks are
inert. Existing cancellation, clocks, scheduling and notification code remain
responsible for normal completion. Alias-lifetime1850 released its distinct
`_mciStringCommand` alias-lookup scope; its changes and all other foreign WIP
are preserved.

The unchanged regression then proves:

- STOP sends ABORTED exactly once and actually cancels the retained timeout.
- Replay schedules another oscillator and a separate completion timeout.
- The stale callback cannot notify, change playing status/position, cancel the
  replacement timeout or alter its oscillator stop/disconnect records.
- Replay stays playing until its own existing 600 ms grace-inclusive deadline,
  then reports stopped/500 ms and SUCCESSFUL exactly once.
- Reinvoking both completion callbacks and advancing the clock cannot duplicate
  completion. Input bytes, score bytes and full status-output guards survive;
  close/stopAudio leave no devices, aliases or pending fake timers.

## Fresh validation and publication limit

PASS: new regression, `test-midi-valid-score-timing.cjs`, `test-midi-mci.js`,
and `test-snapshot-audio.js`. All used current working production JavaScript.
No historical PASS is transferred to this change.

`test-snapshot-audio-graph.js` exits 1 in its earlier waveOut stream restoration:
`TypeError: watch.remove is not a function` in `_watchSnapshotResume`, before its
MIDI section. That foreign resume work is outside this assignment and unchanged.
The failed process ended; no retry or stale endpoint was used.

The first new-test run had an incorrect cleanup call (`audio.stopAudio`), which
masked the assertion; it was corrected to the existing `ctx.stopAudio` method.
Both that log and the corrected pre-repair assertion failure are retained.

One build admission was taken under `/tmp/wine-build.lock`, before the guarded
`WINE_BUILD_JOBS=1 bash tools/build.sh` body. Actual free space was 6,006,427,648
bytes, below the 6,300,000,000-byte nonmarginal launch requirement used to protect
the hard 6,000,000,000-byte floor. Admission exited 75 without starting the build
or compiler. No polling, second admission or marginal compiler launch followed.

Mandatory full build remains NOT RUN. The repair, regression and this note are
uncommitted and unpublished, since a passing mandatory build is required before
committing code. Remaining work: obtain sufficient disk headroom, run the locked
serial full build, resolve/validate the unrelated snapshot-graph failure with its
owner, rerun affected focused checks, commit only the owned completion hunk plus
this test/note, then immediately canonical pinned-SSH pull/push. Exact owned and
mixed-source patches and logs are retained in the run directory; Git plus those
patches is the recovery recipe. No source/module/media copies were made.

No workers, emulator slots or Boat boxes were used. Box ID, state, expiry and
stop receipt are all null. Ownership and the board watcher are released before
the final `result.json` is written.

## Follow-up 19:38:39 UTC task

Run: `20261204-refill-20261204T193839-midi-retired-timer`.
Read the preceding result and exact publication patch first. HEAD remains
`941a3678a8d8be4f84b998e68a94110900444250`; no published successor for this
guard/test was found. The preceding three-path patch reverse-checks against
the current tree, and the regression SHA-256 remains
`79b7ad7251d631f069d5efa4e9adff4ca781343113497dd5c063d2f83232c3c8`.
The identity/state guard and test required no further edits. Later disjoint
snapshot-resume, stream-rate and wave-poll repairs remain foreign WIP.

Initial actual free space was 5,994,340,352 bytes, below the owner's hard
6,000,000,000-byte floor. Per this task's explicit disk-stop instruction,
no fresh focused/adjacent tests or mandatory build were launched; no historical
PASS is claimed for this task. No readiness loop, cleanup batch, stage, commit,
pull or push was attempted. The exact owned patch is retained in this run;
publication still requires fresh focused/adjacent tests and a passing locked
serial full build with sufficient disk headroom. Ownership is released and no
processes, locks, emulator slots or boxes remain before result.json is written.

## Follow-up 20:19:06 UTC task

Run: `20261204-refill-20261204T201906-midi-retired-timer`.
The requested current-run result and patch did not exist on entry; read the
latest released 19:38:39 result and exact patch instead. HEAD is still
`941a3678a8d8be4f84b998e68a94110900444250`; no published successor for this
guard/test was found. The functional identity/state guard and regression remain
in the working tree unchanged, with all other host audio repairs preserved.

Initial actual free space was 5,895,254,016 bytes, below the required
6,000,000,000-byte floor. Per the explicit disk-stop instruction, fresh focused
and adjacent tests and the mandatory serial locked build were NOT RUN. No
historical PASS transfers to this task. No readiness loop, cleanup, staging,
commit, pull or push was attempted. Retain the exact owned patch and current
relevant host diff in this run. Publication remains incomplete pending fresh
validation with sufficient disk headroom. No workers, emulator runs or boxes
were created; box ID/state/expiry/stop receipt are null. Release ownership and
the board watcher before writing result.json last.

## Follow-up 20:45:32 UTC task

Run: `20261204-refill-20261204T204532-midi-retired-timer`.
Read released201906 result and exact patch first; checked newer local run
results, messageboard and path history. No later guard/test publication was
found; HEAD and origin/main remain `941a3678a8d8be4f84b998e68a94110900444250`
(remote not fetched). The existing identity/state guard and regression remain
unchanged, with foreign audio WIP and the index preserved.

Initial actual free space was 5,998,850,048 bytes, below the hard
6,000,000,000-byte floor. Stop-once prerequisite failure: fresh focused and
adjacent tests and mandatory locked build were NOT RUN. No historical PASS
transfers, readiness retry, cleanup, staging, commit, pull or push occurred.
The exact own patch and relevant binary Git diff are retained in this run.
Publication still requires fresh validation after sufficient headroom exists.
No workers, runtime processes, locks, emulator slots or boxes were created;
box ID/state/expiry/stop receipt are null. Ownership is released before
result.json is written last.

## Follow-up 22:55:29 UTC task

Run: `20261204-refill-20261204T225529-midi-retired-timer`.
Read released204532 and released201906 results, exact patches and referenced
evidence first. No newer guard/test publication was found; local HEAD and
the queried remote main were `941a3678a8d8be4f84b998e68a94110900444250`.
Storage admission passed at 7,989,059,584 available bytes. The existing
identity/state guard and all original regression assertions remain unchanged;
the test SHA-256 is still
`79b7ad7251d631f069d5efa4e9adff4ca781343113497dd5c063d2f83232c3c8`.

Fresh PASS under `tools/native-supervise.cjs`: the retired-timer regression,
`test-midi-valid-score-timing.cjs`, `test-midi-mci.js`,
`test-snapshot-audio.js`, and `test-snapshot-audio-graph.js`. The earlier
snapshot-graph failure is historical; this fresh execution passed against
the shared current working tree, including foreign audio repairs. No
historical PASS transfers to this run.

The mandatory `WINE_BUILD_JOBS=1` build acquired `/tmp/wine-build.lock`
through bounded flock and exited 1 at `callback-census`:
`changed producer lib/host-audio.js:host-file (sha256); review its lifetime`.
This was a build gate failure, not contention; 47 later steps did not start.
The supervisor recorded no leaked processes or disk-floor trigger. Per the
explicit stop-once rule, no readiness retry, second build, staging, commit,
pull or push followed. Updating the shared whole-file callback lifetime
review is outside this guard/test/note-only scope. Publication remains
blocked on that prerequisite and a passing fresh locked build.

Exact owned patch, relevant shared-file binary diff, fresh test/build logs
and supervisor receipts are retained in this run. Foreign WIP and index
entries are preserved. No source/module/media copies, workers, emulator
routes, slots or Boat boxes were created; box ID/state/expiry/stop receipt
are null. Ownership and the board watcher are released before result.json
is written last.

## Follow-up 23:00:59 UTC task

Run: `20261204-refill-20261204T230059-midi-retired-timer`.
Read newest released225529 result, final, exact patch and evidence before
204532/201906 history. Original timer guard and regression remain unchanged
(test SHA-256 `79b7ad7251d631f069d5efa4e9adff4ca781343113497dd5c063d2f83232c3c8`).
Five fresh host tests passed while the designated WaveOut author repaired the
common callback prerequisite. Observed its fresh passing build and published
`33ff44042`; no unchanged known-failing mandatory build was invoked.

Own fresh serial locked mandatory build then passed with the hard 6 GB disk
monitor, followed by fresh PASS for retired-timer, valid-score-timing, MIDI-MCI,
snapshot-audio and snapshot-audio-graph tests. Each native supervisor closed
with no tracked leaks. Exact tracked HEAD plus only this MIDI guard also passes
the unchanged regression using an in-memory Node module projection. The new
feature callback review anchors that exact publication projection; callback
inventory and general ownership remain pending. A separate local companion
keeps the already reviewed mixed tree validated without adopting peer hunks.

Publication contains only the timer guard, original test, this note and its
feature review. Exact own publication patch, relevant shared binary Git diff,
HEAD/hashes, logs and supervisor receipts live in this run; Git and those
patches are the recovery recipe. Foreign audio/index changes are preserved.
No compiled guest, audible output, browser or performance claim is made.
No source/module/media copies, workers, emulator slots or Boat boxes were
created; box ID/state/expiry/stop receipt are null. Publication and final
resource closure are recorded in result.json, written last.
