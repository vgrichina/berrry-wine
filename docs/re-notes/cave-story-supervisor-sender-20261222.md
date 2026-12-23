# Cave Story English: incoming cancellation attribution

Evidence: `scratch/runs/P2-cave-supervisor-sender-20261222/`.
Original task outcome: **partial; host-only receiver attribution demonstrated,
code left as WIP, and no new Cave Story runtime admitted**. At 23:42:50 UTC
the coordinator directed this worker to finish and stop rather than occupy the
slot through the reordered Classic route. Elasto still owned HEAVY. No full
build, guest, browser or replay ran in this task. P1 remains unaccepted.

The previous after-storage-fix ordinary scope remains permanently closed.
Its native receipt identifies incoming SIGTERM but has null siginfo. Its queue
reports parent cancellation and completion UNKNOWN. Neither resource/disk guard
triggered. The outgoing send journal documents cleanup after receipt of the
signal; it does not identify that incoming sender. The historical sender remains
**UNKNOWN**. No old endpoint, game state or snapshot is reused.

The supported seams suffice without changing shared supervision code:
`native-supervise.cjs` installs its cancellation handlers before invoking
`onChild`; `launcher-signal-audit.cjs` explicitly loads the established native
SA_SIGINFO helper and chains the existing dispositions. The
task-owned `docs/perf/recipes/cave_story_en/supervisor-sender-20261222/receiver.cjs`
adds periodic and signal-time drains and disposes/fsyncs after a native join.
It has no signalling authority. A failure stays UNKNOWN and cancellation still
uses the native supervisor's existing path.

Six retained run-local fixtures and the portable regression demonstrate real
SIGTERM/SIGINT sender PID/UID, receiver PID/start-token parity, unchanged TERM
forwarding, child exit and pipe EOF joins, no tracked survivors, unchanged
runtime-deadline cleanup, and explicit missing/unwritable/write-failure states.
The established helper's 20 controls also pass, including native handler-chain
semantics, FD disposal, bounded overflow and restoration after disposal.
The final portable regression passes seven cases, adding a JavaScript-only
cancellation callback that correctly produces zero OS sender records. It is
discovered in the ordinary unit tier. Review also tightened fsync evidence:
an UNKNOWN directory destination must not report a persisted regular audit
log. The final test requires `fsynced:false` for that failure; the earlier six
retained cases predate this regular-file check. All children are authored
host-only processes with finite lifetimes; no guest executes.

Published input authentication covers 7,754 entries, all 439 English
media files, 188 compiler reads and 165 compiler-facts inputs. The canonical
module SHA-256 is
`2d63a97ac8e12a138dea741a934e680a7a5ffd9d77a485bfcbfaf2efcd5b1628`,
authenticated by reference. All 14 held changes remain excluded and unchanged.
Emulated input and state inspection serve original Windows 98 compatibility,
never real-user capture. No game, clock or health patch is introduced.

The owner's P1 reorder puts Spelunky Classic before Cave Story. The later
23:42:50 closeout instruction superseded the earlier conditional build turn:
this worker performed no build or runtime admission and stops after preserving
its partial evidence. A later fresh Cave worker must take ownership, review the
WIP and run the focused checks and exact normal locked build with Node 24 on child
PATH before any code commit. The P0 follow-up below completed that code work.
A fresh Cave game task must still obtain Classic's explicit positive runtime
release before fresh current-source/media/resource/actual-lock game admission.
The prepared game caller requires a Classic-specific handoff and cannot admit a
game from the earlier Elasto handoff. Healthy Polar Star before firing, original
pacing, sound and normal Quit remain unproved here. Attribution instrumentation
is not gameplay, an identified historical cause or P1 release readiness.

The original uncommitted code paths were the recipe's `receiver.cjs` and
`test/test-native-supervise-receiver.js`. The latter is discovered in the unit
tier and has no retained-run dependency. Run-local preparation/callers remain
under the evidence directory; `owned-new-files.patch`, `run-callers.patch` and
the hashed inventories preserve their exact bytes. The existing native helper
was explicitly provisioned only to that directory, never the shared binary.
Recovery must verify `receiver-source-identity.json` and
`recovery-references.json`, rebuild the established helper explicitly if needed,
and keep all closed scopes closed. No ordinary snapshot or endpoint was created
by this task. Its partial closeout was interrupted before publication; retained
drafts and code were preserved for the P0 follow-up.

## P0 follow-up, 2026-12-23

The coordinator adopted these four files after the cancelled worker's processes
were verified absent. The receiver caller and portable regression were reviewed
without changing shared supervision or the native helper. Seven fresh receiver
cases and twenty established helper controls passed, including real sender
identity, preserved cancellation, deadline cleanup, audit failures and the
senderless JavaScript callback.

The exact normal `flock /tmp/wine-build.lock bash tools/build.sh` passed with
Node 24.18.1 on child PATH and no preload or gate bypass. Native exit was zero,
signal null and leaked false; stdout/stderr were fsynced. The fourteen held
files were byte-identical before and after the build. The build's wall-time
budget warning is retained; its required gates passed. Evidence and recovery
belong to `scratch/runs/P0-cave-receiver-land-20261223/`. This publishes the
caller and regression with these notes; it does not identify the historical
SIGTERM sender, admit a Cave game or establish a perf entry. Classic remains
the next game runtime under the owner's P1 order.

No benchmark box, worker or deployment was created. Box ID/state/expiry/stop
receipt are all null. Recovery and unchanged admission/proof requirements are
in the [supervision recipe](../perf/recipes/cave_story_en/supervisor-sender-20261222/README.md).
