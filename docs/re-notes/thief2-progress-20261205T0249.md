# Thief II: alcove-side rooftop exploration, 2026-12-05

Evidence: `scratch/runs/thief2-progress-20261205T0249/`.
Original guest controls were used solely for Windows 98 emulator compatibility
engineering. No patches, cheats, Wine reference, workers or subagents were used.

## One new exploration route

Continued qualified S11302 from `thief2-progress-20261205T0231/objective.wasnap`
with its exact retained module and recovery recipe. The original fingerprint,
including the original save-export destination and `.sav` suffix, is unchanged.
The host export preload redirects output only into this task's own directories.

After 20 neutral batches, `before.png` shows the far window alcove. Z held for
20 batches, released, then 80 neutral batches visibly moved left along the
stone facade: the formerly edge-on shutter becomes central and another lit
window appears (`facade-left.png`, S11422). Left held for 25 batches, released,
then 60 neutral batches inspected the adjoining grille-facing roof segment
(`onward-inspect.png`, S11507). S held for only 20 batches, released, then 80
neutral batches moved a short distance toward the parapet beside the large
metal grille (`grille-roof.png`, S11607). The before and after frames were
personally viewed. This records a new short lateral exploration from the
window alcove and inspection of the adjacent roof, not a new room or completed
mission objective. Roof and parapet remain beneath the player, with health
shown; no street fall or failed-mission screen occurred.

The predecessor's right-button window use had no visible change. It was not
repeated and no opening is claimed. No loot, grille operation, objective
completion or safe onward crossing is established. Earlier roof crossing and
torches are prior progress and are not counted again. Stay off streets: an
earlier long forward route fell and failed the mission.

## Save and checkpoint

F11 down, 10 batches, up, then 140 neutral batches generated an authentic new
`mission-quick.sav`: 2,327,159 bytes, SHA-256
`2b911a3c98ac98cc6c76ec0eef75294340a89016a1158f6a826a13e9a6acff3f`.
Snapshot VFS bytes differ from the predecessor's save. Independent UI reload
of this newest authentic save is untested.

New normal `objective.wasnap` is S11758, 28,494,905 bytes, SHA-256
`d07e89a8b93a204c04e04b5e9185adb69090d137da6fa4c750a15c524c57f298`.
Snapshot status reported done with no refusal before quit. Exact module:
`scratch/runs/20261204-thief2-objective-progress/current.wasm`, SHA-256
`1ed327e82428fed8930e503f2ad810db5740185089739ea0c3392cdcfe0ab3e9`.
Software 640×480, 100,000-block batches, 200 ms/batch and entropy 3446 remain
unchanged. Literal commands and actual Git commits are in the runtime JSONs;
`recovery.md` records continuation instructions. Original +20 reached S11778.

The required short actual restore of **new S11758 remains untested**. Its
finite 900-second slot queue acquired slot 1, but the controller's finite
120-second disk admission expired before spawning any guest. Native exit was
1 with no tracked leaks; no runtime command, guest PID or control endpoint
was created. The finisher observed the closed scope and stopped. No stale
endpoint was contacted. A further finite 300-second headroom wait held no
slot and launched no guest: actual free space never reached its 8.5 GB
threshold. The full required reservation was 6,000,000,000 + 2,455,000,000
bytes. The coordinator's later smaller fleet reservations were not substituted
for this task's explicit requirement. This is a preguest resource admission
failure, not a failed emulator restore. No unchanged failed restore was retried.

**Latest qualified recovery remains predecessor S11302.** Retain the new
S11758 and its original S11778 comparison frame as an open comparison until
a fresh ordinary restore is authorized and admitted. Do not claim PNG
equivalence for S11758 or relabel its checkpoint as restore-qualified. The
original +20 frame was personally viewed; there is no new restored frame.

Snapshot input decoding shows physical/async keys false, mouse mask zero,
renderer queue empty and no active event. Four keyboard press/release pairs
were balanced. Pressed-key latches record earlier presses; guest-post queue
and SDL consumption remain unknown.

## Provenance and resources

The initial polling admission was intentionally stopped before any guest,
restore or input; its supervisor reports 143 and no tracked leaks. A fresh
finite 900-second blocking weighted flock admission launched the actual
continuation. It restored all three instances and 19 host parts. No failed
restore or automatic-review rejection was retried.

All 40 media files and inherited/predecessor exact pins were checked before
launch; qualified and open-comparison inputs remain retained. Runtime source
pins, exact Git identities, compressed binary diffs and untracked runtime
patches are retained. The shared checkout contains others' WIP; this is not
a clean-tree or exhaustive OS read claim. No production code changed and no
build was run. No WARP, CPU, browser, audio or FPS result is added.

All 54 retained preflight pins matched; the original's 2,029 recorded runtime
source pins showed no drift at verification. The original guest exited zero
with both streams closed; its native supervisor reports zero and no tracked
leaks. Preguest scopes, slot waiters and task helpers are closed before final
metadata publication. The actual original launch had 8,653,746,176 bytes free;
its native sampled minimum was 8,417,243,136 bytes. This preserves the 6 GB
floor; later whole-fleet headroom failure stopped additional launch.

The before-write guard and compact checker enforce a 45.5 MB operational
ceiling inside the 50 MB whole-task cap, reserving 4.5 MB for finalization.
The oversized-write negative test rejected before creating a file. Final
byte totals, sampled guard minimum and process closures are retained in
closeout/guard JSONs. No obsolete budget lock, source-tree archive, media,
module or checkpoint copy, staging box, foreign cleanup, archive or input
deletion was used. All qualified/open-comparison pins remain unchanged;
prior rejected temporary cleanup was untouched. Box ID/state/expiry/stop
receipt are all null. Only this note is committed. Publication, ownership
and resource release precede result.json, written last.
