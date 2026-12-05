# Thief II: rooftop window alcove, 2026-12-05

Evidence: `scratch/runs/thief2-progress-20261205T0231/`.
Original guest controls were used solely for Windows 98 emulator compatibility
engineering. No patches, cheats, Wine reference, workers or subagents were used.

## One new exploration action

Continued qualified S10656 from `thief2-progress-20261205T013014/objective.wasnap`
with its exact retained module and recovery recipe. The original fingerprint,
including the original save-export destination and `.sav` suffix, is unchanged.
The host-only export preload routes output into this task's own directories.

After 20 neutral batches, `before.png` shows the previous far roof corner.
Right held for 35 batches, released, then 80 neutral batches revealed a brick
rooftop corridor along the building (`look-onward.png`, S10791). S held for
80 batches, released, then 80 neutral batches traversed this corridor to its
opposite **window alcove**, beside the brick wall and low parapet
(`along-roof.png`, S10951). Left for 10 batches, released, then 60 neutral
batches inspected the stone building's yellow window (`window-inspect.png`).
These before/after images were personally viewed. This establishes new roof
traversal beyond the previous parapet corner. The route stayed on the roof;
no street fall or failed-mission screen occurred. Earlier crossings and torch
interactions are not counted again.

One ordinary right-button use at canvas center, held for 30 batches, released,
then 100 neutral batches produced a byte-identical window PNG
(`window-use.png`, personally viewed). The down/up messages were dequeued,
routed and dispatched. This establishes no opening or use consequence; the
window is not identified as a door. No loot, completed objective or finish is
claimed. Further crossing of the parapet was not attempted.

## Authentic save and actual checkpoint restore

F11 down, 10 batches, up, then 140 neutral batches generated an authentic new
`mission-quick.sav`: 2,327,207 bytes, SHA-256
`07bd80da31211615fad2e907c376ef8c665c4fe32b702312ccf6acb8a12e908e`.
Its snapshot VFS bytes exactly match both ordinary exit exports and differ
from the predecessor's save. Independent UI reload of this newest save was
not tested.

New normal `objective.wasnap` is S11302, 30,584,640 bytes, SHA-256
`4c1f7a70c4b933f360f1513a21a3165e46dce9d946eef2d7a7ea61fcfacb69a9`.
Snapshot status reported done with no refusal before quit. The exact module is
`scratch/runs/20261204-thief2-objective-progress/current.wasm`, SHA-256
`1ed327e82428fed8930e503f2ad810db5740185089739ea0c3392cdcfe0ab3e9`.
Software 640×480, 100,000-block batches, 200 ms/batch and entropy 3446 remain
unchanged. Literal commands and actual Git commits are in the two
`*-runtime.json` records; `recovery.md` records continuation instructions.

The sole actual short normal restore adopted all three instances and 19 host
parts, then advanced 20 batches to S11322. `restored-plus20.png` is byte-identical
to `original-plus20.png`, with zero differing pixels. Both were personally
viewed. Strict memory/import-crossing continuation equivalence is untested.

Four keyboard press/release pairs were balanced; the right-button pair was
also released. Offline checkpoint decoding shows physical/async keys false,
mouse mask zero, renderer queue empty and no active input event. Pressed-key
latches describe prior presses. Guest-post queue and SDL consumption are unknown.

## Provenance and closeout

Both guest runs exited zero with both output streams closed. Their finite
native supervisors report exit zero and `leaked:false`; all tracked processes
are absent and weighted slots released. Exactly 512 MiB requires one slot.
The initial finite admission waited without starting a guest, then succeeded;
no failed restore, retry or automatic-review rejection occurred.

All 40 media files and 50 preflight pins matched. Each scope's 2,029 runtime
source pins remained unchanged at verification. Exact Git identity, compressed
binary diffs and untracked runtime patches are retained; this does not assert
a clean shared checkout or exhaustive OS read coverage. No production code
changed, so no build was run. No WARP, CPU, browser, audio or FPS result is added.

The before-write guard and compact checker enforce a 45.5 MB operational
ceiling inside the 50 MB whole-task cap, reserving 4.5 MB for finalization.
The oversized-write negative test rejected before creating a file. Prelaunch
free disk was 9,325,051,904 bytes, above the 6 GB floor plus the 2,455 MB fleet
reservation. Native sampled minima were 8,770,076,672 and 8,943,697,920 bytes.
The task guard covers finalization; final byte totals are in `closeout.json`.
No obsolete budget lock, media/module/checkpoint copy, source tree archive,
foreign cleanup or staging box was used. All qualified/open-comparison pins
are retained; no input was archived or removed. Prior rejected temporary
cleanup was untouched. Box ID/state/expiry/stop receipt are all null.

Only this new note is committed. Publication, ownership/resource release and
watcher/guard closure are recorded before `result.json` is written last.
