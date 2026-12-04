# Snapshot audio resume watch (2026-12-04)

Windows 98 emulator guest audio compatibility. The production-host graph test
reproduced `TypeError: watch.remove is not a function` during repeated restore,
before the original graph/MIDI cases. The codec walks enumerable object keys:
it saved `_snapshotResumeWatch` but skipped its cleanup function and revived
its AudioContext as null. Restoring this as data invalidated listener ownership.

`_watchSnapshotResume` now defines its watch as a non-enumerable runtime field.
The original cleanup function and identity guards remain intact. A live watch
survives restore over boot; a fresh host rebuild creates its own watch. Replacing
a context removes the previous listener, and stale callbacks cannot clear a
replacement watch. No optional-call fallback or changes to `_mciArmEndTimer`.

The existing production-host test now exercises repeated restore, replacement
before a queued close event, delivered close, stale callbacks, and synchronous
stop cleanup, using deterministic AudioContexts/timers and no compiled module.
Fresh passes: snapshot-audio-graph (including original MIDI/timer/done cases),
snapshot-audio, midi-retired-timer-callback, ring-interruption-refresh.
Adjacent host-stream-resume-rate failed (resume leaves old sources/chunks);
that test's fake context delivers no statechange event. Its broader resync
contract is unresolved here; no baseline execution or historical PASS claimed.

Evidence: `scratch/runs/20261204-next-1905-snapshot-audio-resume-watch/`.
The mandatory build was not launched: one admission check under the global
build lock, jobs=1, found 6,004,580,352 available bytes, below the 6.3 GB floor
including compiler margin (hard floor 6 GB). No retry, commit or publication.
Repair and regression remain together uncommitted pending a full locked build
and explicit own-hunk commit followed by canonical pinned-SSH pull/push.

Follow-up task `20261204-refill-20261204T193839-snapshot-watch-resume` reviewed
the retained exact repair and regression and found no published successor.
Entry disk availability was 5,991,583,744 bytes, below the owner's hard
6,000,000,000-byte floor. Per the task's stop condition, no fresh focused or
adjacent tests or build were launched; earlier passes are historical only.
The runtime repair and graph cases are unchanged, with writeStream, MIDI and
other peer changes preserved. No staging, commit, pull or push occurred.
Exact patches and preservation metadata are retained in that run directory;
validation and publication remain unfinished.

Follow-up `20261204-refill-20261204T201906-snapshot-watch-resume` checked the
released 193839 successor first and found no newer published repair. Initial
available disk was 5,904,441,344 bytes, below the hard 6 GB floor. No fresh
tests or build ran; no historical PASS is transferred. The exact runtime
repair and regression remain uncommitted, with writeStream and MIDI peer
changes preserved. This run retained patches and released ownership before
writing its final result; validation and publication remain unfinished.

Follow-up `20261204-refill-20261204T204532-snapshot-watch-resume` read the
released 201906 result and exact patch first; board and local main/origin-main
path history showed no newer publication. The retained runtime/test patch
reverse-applies exactly. Disk admission found 5,994,278,912 available bytes,
below the hard 6,000,000,000-byte floor. No fresh tests or build ran; no
historical PASS is transferred. Runtime, test, peer changes and index remain
untouched. Exact own patches and relevant binary Git diff are retained in
that run directory. No commit or publication; ownership/resources released.

Follow-up `20261204-refill-20261204T225529-snapshot-watch-resume` read the
released 204532 and 201906 results and exact patches, then fetched canonical
origin/main; no newer publication was present. The retained runtime/test patch
matches exactly with the zero-context reverse check. Fresh supervised tests
passed: snapshot-audio-graph (all original cases retained), snapshot-audio,
midi-retired-timer-callback, ring-interruption-refresh (18 cases), and
host-stream-resume-rate (111 checks). These are fresh results against the
shared tree, including the peer stream repair; the earlier failure remains
recorded above.

The mandatory globally locked build ran once with `WINE_BUILD_JOBS=1` and
failed at callback-census: `changed producer lib/host-audio.js:host-file
(sha256); review its lifetime`. Compilation did not start. This is a build
prerequisite failure, not lock contention; no retry or gate change was made.
The build supervisor reported exit 1, no leaks, and sampled minimum free disk
7,983,661,056 bytes (hard floor 6,000,000,000). The exact repair/regression
remain uncommitted with peer hunks and index preserved. No commit or publication.
Fresh logs, receipts, own patch and relevant binary Git diff are retained in
that run directory. Watcher, processes and locks closed; no boxes created.

Follow-up `20261204-refill-20261204T230059-snapshot-watch-resume` reviewed
the latest225529 release and exact evidence before204532/201906. The live
WaveOut author's callback repair passed its census and locked build, then
published33ff44042; this worker did not invoke the unchanged known-failing
build. Five fresh supervised host-only suites passed with all original
assertions preserved: snapshot-audio-graph, snapshot-audio,
midi-retired-timer-callback, ring-interruption-refresh and
host-stream-resume-rate. A fresh required locked build was queued afterward.

The own-only publication projection is blocked independently: applying the
retained nonenumerable assignment hunk to a private index initialized from
HEAD33ff44042 fails at host-audio.js:1692. HEAD still uses
`_snapshotResumeContext`; the retained six-line fix requires the unpublished
peer `watch` record, remove closure and identity/prune lifecycle. Committing
the complete working function would adopt peer changes outside this task's
explicit ownership. No such hunks, callback review hashes or pending ownership
assertions were changed. The failed projection was not retried. Exact evidence
is in that run's `own-projection-check.json`; publication remains unfinished
until the prerequisite listener lifecycle is published by its owner.

The queued build was cancelled on this new publication prerequisite failure,
while waiting for the global lock: no build gates or compiler started (empty
output log; receipt tracks only flock). Supervisor SIGTERM143, leaked=false,
minimum free disk7,800,008,704 bytes. This is cancellation during contention,
not a failed build or a fresh build PASS. No commit/pull/push, staged edits,
workers, emulator slots or boxes. Retained runtime/test bytes are unchanged.

Follow-up `20261204-next-20261204T2305-snapshot-resume-complete-feature` was
explicitly authorized to implement the released prerequisite lifecycle as a
single feature. Board releases for the original audio-stream implementation
and the later nonenumerable repair were checked before ownership. The retained
watch/resync/unlock/schedule/stop/pause hunks were reviewed as implementation:
one removable listener per context, captured context and watch identities,
once-per-transition recovery, paused-tail preservation, and runtime-only watch
serialization. The exact released host `wakeAudio` context-token prerequisite
is included. New integration observes an active consumer before synchronous
wake, rejects closed/foreign context registration, prunes on last chunk
retirement, and removes a watch explicitly during host teardown.

The expanded graph test retains every original graph, ring, stream, MIDI end
and scheduler timer, notification and waveOut done-poll assertion. It also
checks nonenumerability, stale explicit resume, repeated running events and a
second interruption, two-consumer retirement, last pause/restart, chunk
retirement and stop. Exact HEAD `7d8471913` plus the complete owned feature
passes this test and the six unpaused interruption controls (including both
promise/event orders and stale closed/replaced contexts); earlier in the same
projection snapshot-audio and MIDI-retired-timer also passed. HEAD without the
feature fails the first listener-count control. Tests use Git blobs in memory,
not a copied source tree. An initial harness ENOBUFS occurred before test load;
the corrected bounded file inventory ran in fresh supervised scopes.

Publication has two separately owned prerequisites, demonstrated without
changing their original assertions. Exact HEAD plus this feature fails
ring-interruption-refresh at line119 (expected silence, actual stale `[0.5]`);
HEAD alone fails identically. Its pending-span retirement hunk is excluded.
The direct stream resume-rate suite fails old-source/chunk/frontier controls
without the separately owned three-line frozen `writeStream` observation.
Neither foreign change was adopted. The shared tree, including those pending
changes, passes all seven focused/adjacent suites: graph, snapshot-audio,
MIDI-retired-timer, ring-interruption-refresh, stream-resume-rate, unpaused
interruption and interrupted-resume. These mixed passes cannot qualify the
own-feature publication. No failed assertion was retried unchanged.

A live-consumer condition on the new hot-window registration was necessary:
completion bookkeeping after close otherwise reattached an ownerless watch.
After that concrete repair the interrupted-resume suite passes, including
last-close listener cleanup. Callback review describes the actual lifecycle
and carries distinct mixed-tree and HEAD-plus-feature hashes; general callback
ownership remains pending and nonlocal APIs stay disabled. No peer MIDI,
WaveOut poll, restart/decode, stream write, ring queue, MCI or DS3D changes are
part of the publication projection. Exact patches, test logs and native
receipts are retained in the named run. Work remains uncommitted pending the
ring and stream prerequisite publications and fresh exact-feature validation.

## Cohesive stream publication follow-up

At 23:12:57 UTC the coordinator authorized stream-complete-resume-2310 to own
and publish these released lifecycle hunks together with writeStream,
restartStream and its cancellation lines. This resolves the stream prerequisite
described above. Fresh exact HEAD f110f01f2 plus the cohesive feature passes the
original 111 stream assertions, 17 interrupted cases, 7 idle transitions,
suspend-backlog, unpaused interruption and this graph test. The separate ring
stale `[0.5]` defect remains identical on baseline HEAD and the projection;
its foreign queue retirement patch is excluded. See
[stream-complete-resume-20261204.md](stream-complete-resume-20261204.md) and
`scratch/runs/20261204-stream-complete-resume-2310/` for the final feature scope,
test limitations, locked build and publication receipts.
