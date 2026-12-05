# Pinball: one new ordinary advance, 2026-12-05

Continued the latest qualified S3001 game from **83,500 to 99,000**, adding
**15,500 new points**. Personally viewed the new panel **Mission Accepted —
10000** in both original continuation and actual short restore. No mission
completion is claimed. Ordinary guest Z and slash flipper controls and
read-only inspection serve Windows 98 emulator compatibility.

Evidence: `scratch/runs/pinball-progress-20261205T044605/`.
The prior qualified image says **Target Practice**, correcting the earlier
note's Re-Entry Training wording; the new acceptance panel does not name the
mission. No prior score is counted as new progress.

## Qualified checkpoint and durability

The [latest note](pinball-progress-20261205T044001.md) resolves the input to
its retained `progress.wasnap`, S3001, 2,656,110 bytes, SHA-256
`b26b112e59616b54c1f6324c820dae5faad8d127dd55812b9acee68eaaba9cfd`.
One ordinary continuation used direct `--input=` Z/slash presses from
3040 through 3660. All **32 events** appear in the input and guest consumption
logs. No source fix, guest patch, forced call or cheat was used.

Saved normally at **S3701**, 2,686,358 bytes, SHA-256
`b403c4a72ab741c53970618d5265883384abe6690dd687f1780d469ba75cbd56`.
The sole second guest restored that checkpoint (one instance, 19 parts),
advanced to **3702**, and reproduced the original continuation's complete
640×480 PNG byte-for-byte, SHA-256
`4e07079ecbbadc2de56ecf54a9f474476d2ac4a199019cf722e71b0516106bd4`.
Personally viewed both new images and the prior image. This proves visible
short-restore durability, without a strict memory/crossing equivalence claim.
Both guest/native scopes exited 0, leaked:false; all 31 tracked PIDs were
absent at verification. No failed-runtime retry or stale endpoint contact.

## Exact recovery before both guests

Use executable and argv0 **/usr/bin/node, v20.20.2**, executable SHA-256
`6295488653f0d93b0a157841746fef7e72cc4328cfb60c4bbe0ca2668a836ffd`.
The original [opening recipe](pinball-score-progress-20261205T0025.md) retains
`scratch/runs/20261205T0025-pinball-score-progress/tested.wasm`, SHA-256
`1ed327e82428fed8930e503f2ad810db5740185089739ea0c3392cdcfe0ab3e9`.
No rebuild or fingerprint override occurred.

Original host recovery is Git base
`6e743eb49b17d1ddad91ad85a9a8ec40c318c1f7` plus that opening run's
`relevant-before.patch` and `untracked-runtime.patch`, checked against
`opening-source-pins-before.json`. This run's `recovery.cjs` reconstructs
and hash-verifies **all 237 host files before each guest**, including again
inside each guest process. Only guest thread-manager differs and is compiled
from recovered bytes in memory at its original path. The current native safety
supervisor is deliberately used and separately pinned with its helper files.
All 67 original media files match the retained provenance; original URL and
archive extraction instructions remain in the opening note/provenance.

Exact argv: `ordinary-command.json` and `restore-command.json`.
The owned `run.cjs`, `cap.cjs`, and `recovery.cjs` preserve the complete
launcher. A future task must allocate fresh owned outputs and retain the same
module/recovery preloads and flags, loading this run's new checkpoint instead
of replaying the opening. Do not rerun these launchers onto retained outputs.

## Resource closeout

Unchanged whole reservation:
`scratch/usage-watch/goal12-refill-20261205T044605-reservation.json`,
280,000,000 bytes. Admission checked the whole amount above the **6 GB** floor.
The **10 MB cap includes 3 MB final reserve**: write guard limits routine
evidence to 7 MB, checks free disk before writes, and passed its negative test.
Native disk sampling minimum was **6,142,607,360 bytes**; sampling is not a
continuous guarantee, and native stdout uses small direct log descriptors.
Own evidence remains below 4 MB.

Each scope used blocking flock -w 900 on global slot 1 and finite native
900-second supervision with cleanup; Pinball uses one weighted slot.
Slots and board watchers released. Qualified/open pins retained, archive none.
No WARP/CPU capture, large staging, code fix, workers, boxes or deployment.
Box id/state/expiry/stop receipt are all null; automatic review rejection none.
Only this owned documentation is committed. Result metadata is written last.
