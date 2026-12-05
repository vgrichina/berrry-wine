# Heroes III: repaired module passes one authentic save/reload

One fresh actual-game check of published TLS repair `f11a892b9` passes.
The existing authentic save loads, an ordinary UI save succeeds, and its
ordinary UI reload returns to the adventure map without the earlier TLS/OOM
exception. I personally viewed the loaded and reloaded maps: Orrin's boat
beside the lighthouse, 23,000 gold, month 1/week 1/day 5. This establishes this
bounded fresh-module workload; it does not prove indefinite reload endurance
or recovery of an already exhausted historical instance.

Evidence: `scratch/runs/heroes3-fixed-reload-20261205T0421/`. Original game
controls and read-only lifetime inspection serve Windows 98 emulator
compatibility. No binary patch, cheat or forced call was used.

## Exact inputs and recovery

The prerequisite notes are `heroes3-progress-20261205T0350.md` and
`heroes3-tls-fix-20261205T0408.md`. Their diagnosis, regression and recovery
artifacts remain intact. The tested module is the retained final
`scratch/runs/heroes3-tls-fix-20261205T0408/candidate-final.wasm`, SHA-256
`a3fcf80caa8229a279b3db2090a9f7782c87840c82d77c6928a5509b69b3ccba`.
Its owner's final compiler facts, relevant Git diffs and owned-source patches
remain the module recovery recipe. No module or game media was exported again.
The production `lib/thread-manager.js` bytes match published repair
`f11a892b9ff38bb7e05f1fc8db37dc8dcdc74d14` exactly.

Fresh boot mounts the existing 36,586-byte authentic
`scratch/runs/heroes3-progress-20261205T0350/authentic-newgame.gm1` at
`c:\games\newgame.gm1`, using the documented `--vfs-mount` facility. Its
SHA-256 is `5ddff8cae5fadf58e17bb0de4d440eb6a8ed5e2922baa84247fd16650879beee`.
This is the original game's saved file, not injected emulator state.
`game/command.json`, `controller.cjs`, requests, commands and ACKs retain the
exact boot, mount and input recipe. Host recovery is admission HEAD plus
`relevant-git.diff` and `runtime-new-files.patch`; ten selected source hashes
match before/after. Comprehensive file-read-time provenance is unverified.

All 52 inherited/current pins match before and after, including the historical
modules/checkpoints, current S28567, authentic save and repaired module. No
historical WASNAP was loaded, no fingerprint was overridden, and no snapshot
upgrade is claimed. All qualified/open inputs remain in place; none is archived.

## Personally viewed ordinary route

Node 20.20.2 uses cooperative threads, 800×600, 200,000-block batches, one
thread slice and explicit 100-ms batch ticks. No Worker backend was requested.

1. Normal intro controls reach the main menu at S3050. Load Game recognizes
   `newgame.gm1` as **Dead and Buried**. Selecting its row and LOAD reaches the
   authentic saved adventure map at **S4532**, personally viewed.
2. S opens **Save the Current Game**. SAVE opens the authentic overwrite
   prompt; accepting it produces **newgame saved successfully** at **S5048**.
   A normal single-file VFS export retains `authentic-repaired.gm1`: 36,595
   bytes, SHA-256
   `e9785dc3e0316a7eca2c635be0ab93eee7503c8af388416cc37d87ec74cb74ac`.
   Its bytes differ from the mounted input.
3. Dismiss success, press L, accept the game's load confirmation, select
   `newgame.gm1`, and click LOAD. After 1,200 further batches the map is back
   at **S6833**, personally viewed with boat position, gold and date retained.
   Twenty more batches reach S6853; quit is acknowledged.

Both read-only inspections report the repaired allocation/retirement exports
as functions. The active mixer and service threads remain present; the exited
record changes between initial load and reload, consistent with ordinary
thread replacement. No diagnostic export was invoked to alter lifetime state.
Logs contain no TLS allocation exception, OOM or crash marker. Guest/native
exit is 0, both output streams reach EOF, and supervision reports no leaks.

The prior failure therefore does not recur on this authentic fresh repaired
save/reload route. The historical accumulated-allocation failure remains
recorded honestly; its old snapshot cannot be run with the changed module.
The preceding repair's 421-return regression supplies the separate allocator
endurance evidence. No additional causal code change was justified here.

## Bounds and closure

Admission reads the assigned 620-MB whole-fleet reservation and latest board,
checks 6.62 GB free before launch, and preserves the 6-GB floor. Native
supervision has finite 880/900-second execution/cleanup deadlines; weighted
global slot admission blocks at most 900 seconds. This registered 512-MB app
uses one slot, slot 2. Minimum sampled free disk is **6,473,433,088 bytes**.
All native tracked processes and slot waiters finish; the board watcher is
closed at finalization.

The 15-MB task cap has a 13-MB before-write working guard and 2-MB final
reserve; the oversized-write rejection test passes. Selected full-resolution
frames, compact logs, the small save and source recovery patches fit below
8 MB. No new qualified capsule: no new WASNAP was attempted under this cap.
Existing capsules remain available with their exact modules.

No WARP, CPU capture, benchmark, large staging, worker agent or remote box is
created. Box ID/state/expiry/stop receipt are all null. No automatic-review
rejection occurred. This documentation-only change requires no new build;
the actual game route is its focused validation. Only this owned note is
committed and immediately published using strict pinned SSH. Evidence metadata
is written last, ownership is released, and the single-task worker stops.
