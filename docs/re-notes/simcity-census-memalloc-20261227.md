# SimCity watchdog census PF_MEMALLOC compatibility, 2026-12-27

The shared watchdog census now permits `PF_MEMALLOC` (`0x800`) to change
between bracketed procfs reads, alongside the existing `PF_MEMALLOC_NOFS`
exception. Every other flag remains strict. This is emulator runtime
supervision compatibility; no game, browser, guest input or worker was launched.

Evidence: `scratch/runs/P2-simcity-census-memalloc-20261227/`.

## Demonstrated failure

The original run is still **FAILED_PREBOOT_WATCHDOG_FLAGS_CHANGED**:
`scratch/runs/P1-simcity-after-pinned-reader-20261227/`. Its report, final
result, first-failure envelope, frozen callers and authority were read and
authenticated without modification. The final closure proves 167 recorded
PIDs absent and seven leases released. Boot, Chrome, gameplay and client.finish
were unreached; normal runtime joins were false. No closed endpoint was contacted.
The earlier failed scopes, missing identities and closed endpoints stay unchanged.

The gzip-base64 envelope
`watchdog-raw-2713897-2176013337487142-0.json` decodes losslessly to 809541 bytes,
SHA256 `d9ffb16356fc01598f48e259a301a4c1ce143c089d638f2725e896977d1e6f69`.
Its 223 rows include the exact affected process:

- PID 2713587, comm `tar`, start token `217600845`, parent 2713585.
- All four UIDs are zero in both reads; argv is identical, naming the snapshot
  staging file list. This is an unrelated host process, not the registered watchdog.
- Flags 4194560 (`0x400100`) become 4196608 (`0x400900`): XOR 2048 (`0x800`).
  State changes D to R, remaining alive. No CWD was collected for this unrelated
  row; no CWD or executable identity is inferred.
- Registered watchdog authority remains PID 94040/start `184463216`, UID1000,
  root `/home/user/wine-assembly`, argv `node ops/work-watchdog.js`.

[Linux v6.12 sched.h](https://github.com/torvalds/linux/blob/v6.12/include/linux/sched.h#L1571)
identifies this exact bit as PF_MEMALLOC.
[sched/mm.h](https://github.com/torvalds/linux/blob/v6.12/include/linux/sched/mm.h#L373)
documents `memalloc_noreclaim_save/restore` and its scoped flag changes. The
observed bit matches that documented allocation scope. There is no captured
kernel stack or call-site proof, so the particular kernel path remains unknown.

## Narrow change and validation

Only the bracketed flags comparison and exported constant change in
`tools/watchdog-census.cjs`. Complete raw words remain untouched. PID/start,
parent, UID tuple, argv, relevant CWD, live/dead state, PF_FORKNOEXEC, witnessed
fork/exec, duplicate detection, raw durability, complete-current enumeration,
fresh watchdog authentication, observation bounds, resource guard and action
deadline checks retain their original bodies. No threshold or retry limit changes.

`node test/test-watchdog-census.js` passes 290 checks, including all existing
census cases. Authored controls exercise NOFS, MEMALLOC and their combination,
set and restore, unrelated and registered processes, and the fresh boundary.
Hostile controls cover every other flag bit in both directions, identity/state
changes, duplicate watchdogs, inherited-child persistence and exec evidence,
incomplete boundaries, deadline/time/resource refusal and recorder failure.
These use the real decoder through `checkWatchdog`, with no live allocations.
The test remains discovered in the normal unit tier and reads no run artifacts.
Running these controls against the original helper body reproduces the
MEMALLOC rejection; the regression baseline intentionally exits1.

The run-local `analyze.cjs` authenticates and replays the untouched original
observation through both actual helper bodies. The old body rejects `2048 !== 0`;
the candidate obtains one COMPLETE_CURRENT result with no exec transitions.
This replay uses virtual clocks and an injected raw collector/recorder. It
proves decoder compatibility only, not historical timing, live resource
admission, a successful runtime, or a retry of the closed scope.

Normal Node v24.18.1 `flock /tmp/wine-build.lock bash tools/build.sh` passes
exit0, including test discovery and scratch-dependency gates. Build budget:
55 processes, compiler peak312.6MB, src read48.027, compile217.27 units;
all existing limits pass unchanged. FULL uses the shared physical tree and
its pre-existing foreign WIP; it is separate from the canonical game module proof.

The unchanged published167 compiler plus8 frontend inputs, retained canonical
modules (`c184e9f2…` / `aede111e…`) and original compiler-equivalence proof are
reverified against ROOT0531. No new canonical compiler/module qualification is
claimed. The 18 foreign tracked diffs are preserved byte-for-byte, including
the existing launcher change. Recovery uses the recorded base commit plus owned
binary diff/new-report patch; no source tree or game media is copied.

Read-only analysis preceded editing. Both SimCity2647543 and launcher2647533
were actually absent before production edits or FULL; ROOT's closure/source
freeze release was already recorded. This author tests and publishes the owned
helper, test and report, retaining publication and final integrity receipts in
the run and writing result.json last. No manual runtime cleanup, endpoint retry,
browser/game allocation, worker or test box is used. Box ID/state/expiry/stop
receipt are all null. A fresh worker needs its own authority for subsequent
runtime validation; this task stops after publication and ownership release.
