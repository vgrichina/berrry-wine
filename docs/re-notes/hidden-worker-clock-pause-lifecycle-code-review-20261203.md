# Hidden Worker clock pause lifecycle review, 2026-12-03

Source review of `734d4dd164ca97193d56894cd5f753da1b1f0939` found
two adjacent lifecycle defects, reproduced with authored JavaScript time and
fixed in `host.js:setFrozen`. The original hidden-pause/boot-hold repair passes
its supported controls. No ordinary RPC freshness defect was established.
The defects below also involve pre-existing frozen-transition code; this
review does not claim that 734d4dd introduced them.

This is Windows 98 emulator compatibility engineering. No game, browser,
WASM instantiation, replay, local timing experiment, download, worker spawn,
media/module copy or Boat allocation ran. Evidence and runnable source controls:
`scratch/runs/20261203-hidden-worker-clock-pause-lifecycle-code-review/`.

## Maintained contract and source boundaries

The [previous publication review](heroes3-worker-clock-publication-review-20261203.md)
correctly distinguishes an RPC reply from a new clock sample. In
`lib/guest-rpc.js:createWorkerImports`, every browser slot's `get_ticks` reads
the slot-0 publication block. `createMainBroker.publish` writes TICK only when
given `tickMs`. Ordinary `serveRpc`/`respond` do not refresh it. The separate
explicit `serveClockAdvance` publishes its resulting tick before replying.

`lib/guest-thread-host.js:_startMain` publishes once before startup and requests
a 4 ms interval; this is a cadence, not a freshness deadline. `stop` fences
admission and clears that interval. A stopped `GuestThreadHost.start` rejects;
its comment explicitly requires a fresh host after failure. The browser shell
constructs a new `WineAssembly` for a launch (`lib/browser-shell.js`). No new
requirement to reset/reuse an old clock or retired Worker endpoint is inferred.

`host.js:_guestClockNow` samples the hidden boundary while paused, holds a
runnable pending Worker boot, then excludes its elapsed hold by shifting the
origin. `ThreadManager.hasBootingRunnableThread` only holds runnable pending
threads on the Worker backend. `_resumeFromHidden` excludes hidden time and
shifts an overlapping boot boundary by the same amount. `_guestTickMs` polls
at its configured stride and retains previously returned time; the continuous
reader also stays above retained time. `ThreadManager.deadlineNow` returns
the real input directly with `workerBackend`; cooperative deadline pinning
does not create a browser Worker RPC freshness promise.

Frozen mode explicitly retains clock time until authorized advancement.
`setFrozen(true)` latches continuous/audio time and takes a sleeping
continuation; `_frozenPump` spends step credit and advances time.
`setFrozen(false)` promises to exclude the frozen interval, then transfers
the held continuation back to the scheduler. `_maybePauseForHidden` explicitly
excludes frozen guests because hidden pausing would swallow frozen steps.
These maintained promises establish the following counterexamples.

## Counterexamples and minimal repair

| Authored production-method sequence | Before | After |
| --- | --- | --- |
| Clock 100; runnable boot starts; freeze, advance 16; unfreeze with boot still pending; boot settles; another 5 ms live | Still 116, expected 121: unfreeze used raw wall time, then boot completion excluded the overlapping interval again | 121; unfreeze rebases against `_guestClockNow(st)`, retaining the effective boot boundary |
| Hidden pause holds the delayed continuation; call `setFrozen(true)` | `_frozenStep` absent; continuation remains in `_pausedStep`, inaccessible to frozen stepping | The same function is transferred to `_frozenStep`, `_pausedStep` is cleared, and the hidden pause ends |
| Hidden pause; freeze, advance 16; unfreeze; visibility resume; another 5 ms live | Still 116, expected 121: hidden resume shifts an origin already rebased by unfreeze | 121; ending the hidden pause when frozen ownership begins prevents the second exclusion |

Both changes are confined to `setFrozen`. The continuation transfer happens
after zeroing frozen budget, clears `_pausedStep` before calling
`_resumeFromHidden`, and directly retains the function without scheduling or
executing it. In-flight slices still finish and park through the existing
`_scheduleStep` path. Unfreeze uses the existing boot-aware clock reader,
preserving startup-clock unmapping and the existing continuation transfer.
No RPC, publication timer, guest entry or stop method changes.

## Focused controls and lifetime review

`test/test-thread-boot-clock-hold.js` retains its original boot hold and actual
interval/broker/import controls. New public-method controls cover boot starting
or settling during a hidden pause, boot/frozen overlap, hidden-to-frozen
continuation ownership, hidden/frozen/live progress, boot settling while frozen,
frozen pause exclusion and repeated resume. All time and timer delivery is
authored, with no sleeping or guest execution. Running the final maintained
regression against the exact 734d4dd host source fails the three table controls
and the combined hidden/boot/frozen case; the two isolated hidden/boot controls
pass. Candidate worktree and exact staged host
source pass the full regression.

The production interval/broker/import fixture now also calls the actual
`WineAssembly.stop`, joins `_guestRuntimeStopPromise`, verifies removal of the
publication interval and hidden continuation, verifies retired-owner startup
rejection, and starts a fresh `GuestThreadHost` with one new interval and its
own initial tick. The replacement reuses the synthetic shared publication
buffer deliberately: startup replaces its old published value. This covers
clock-owner lifecycle without claiming a complete browser relaunch or
late-Promise/endpoint-reuse qualification.

Cooperative deadline-clock and RPC import-throw regressions pass. The ordinary
`flock /tmp/wine-build.lock bash tools/build.sh` passes under Node 24.18.1.
No gate was bypassed. The new callback review explicitly examines continuation
ownership, zero step budget, no scheduling at transfer, boot-aware rebase,
unchanged in-flight parking and stop retirement. The committed-only review
chain matches the exact staged host hash; general callback ownership remains
pending. The released, untracked box review bridge only reanchors the preserved
foreign integrity/Retry WIP. Only this task's host hunks are staged/committed;
the foreign host changes are checked byte-for-byte against the starting diff.
Publication correction: the first explicit-path commit (`a8f3b96ea`)
unexpectedly included the foreign working-tree host hunks because Git's
path-limited commit reads working files. An immediate corrective commit
restores the tested host blob in the index without altering the shared file;
the final published tree contains only the reviewed clock changes, and the
foreign WIP remains in the working tree. Both publication receipts are retained.

Exact revisions, relevant recovery diffs, source hashes, test/build logs,
publication receipt and process cleanup are recorded in the run's `result.json`,
written last. No application candidate or gameplay result is inferred.
Actual H3 performance, browser scheduling/publication age, audio, and full
browser stop/relaunch behavior remain **UNKNOWN**. No box was created; box
ID, state, expiry, creation/deletion times and stop receipt are all null.
