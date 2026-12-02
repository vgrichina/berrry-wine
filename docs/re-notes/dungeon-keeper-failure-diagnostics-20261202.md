# Dungeon Keeper gameplay-test failure diagnostics, 2026-12-02

The maintained `test/test-dungeon-keeper-gameplay.js` now has opt-in diagnostic
output. This is emulator compatibility engineering; its input ledger describes
emulated game controls only. It does not record real user input.

For a separately authorized future gameplay test, set
`DUNGEON_KEEPER_DIAGNOSTICS_DIR` to a **new directory whose parent exists**.
Do not also set `DUNGEON_KEEPER_CAPTURE_DIR`. The diagnostics directory contains:

- `stdout.log` and `stderr.log`: separate child byte streams, including their
  final bytes after the process exit event.
- `ledger.jsonl`: ordered requests, replies and errors; actual returned batch
  numbers for frozen steps, queued inputs and image probes; capture names and
  pixel statistics; and quit request/completion/error records.
- `closure.json`: observed PID, exit and close code/signal, pipe end events,
  stream/child errors, the original assertion failure and any cleanup failure.
- `captures/`: the existing named gameplay-test screenshots.

An existing directory (even empty), regular file, symlink, empty destination or
missing parent fails before child launch. The diagnostics path never removes an
existing capture directory. Without this opt-in, the legacy capture-directory
behavior remains. An interrupted parent may leave partial stream/ledger files
without `closure.json`; absence of that file is not proof of child closure.

Each reply records its own `observedBatch`, or null if the reply supplies no
batch. Requests and captures also retain the last observed batch as context;
this is not an inferred batch for a missing reply. Queued-input replies prove
the observed queue batch, not guest consumption. The pointer eval reply is
retained verbatim. No new control probes, guest steps or clock changes were
added. The shared control client's quit protocol is unchanged, and the worker
joins its close promise before finalizing diagnostics, including failure paths.
An assertion remains the primary error if cleanup also fails.

The intro/menu route, cursor deltas and click point, dynamic level detection,
Right-key hold/release, tutorial `bottomOrange > 3000`, changed-pixel `> 30000`,
trap and exit assertions, launch arguments and original installer/executable/map
hash checks remain intact. Evidence `route-preservation.json` compares the
original route body with the edited body (only the output variable renamed),
the provenance checks and the launch vector against the recorded Git base.

Validation is process-free: `node test/test-dungeon-keeper-diagnostics.cjs`
injects a synthetic child and synthetic PNGs into the maintained route. It
exercises the original tutorial failure with 262 bottom-orange pixels, a
separate camera assertion failure, success, cleanup failure, nonzero exit and
signal termination. It verifies all sent commands against the ledger, dynamic
probe batches from a nonzero starting batch, retained final stdout/stderr,
and preexisting-output protection. The child deliberately acknowledges quit
and emits exit before closing; the runner must remain pending until the test
drains both pipes and emits close. This proves joining the injected child;
it is not an OS-process or gameplay run. One finite normal full build under
`flock /tmp/wine-build.lock` and the scratch-dependency gate also passed.

Evidence: `scratch/runs/20261202-dungeon-keeper-failure-diagnostics/`, including
focused/build logs, exact tested Git, relevant binary diff, owned new-file
patches, route preservation and source hashes. Source stability is scoped to
the recorded test/control/build files; it is not an ownership lease or runtime
provenance claim for the shared emulator tree.

The closed [clean-gameplay attempt](dungeon-keeper-clean-gameplay-20261202.md)
was not retried. Its missing full stdout and exact dynamic injection ledger
remain missing; new diagnostics cannot reconstruct them. No cause of the
historical empty tutorial panel is established, and camera progression remains
unproved there. No game, browser, emulator, snapshot, WARP, profile, timing,
download, media/source-tree copy, worker, rejected-action retry or deployment
was performed. No box was created: box ID/state/expiry/create/delete times and
stop receipt are all null. No performance claim is made.
