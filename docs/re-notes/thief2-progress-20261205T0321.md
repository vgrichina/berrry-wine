# Thief II: grille-side ledge, 2026-12-05

Evidence: `scratch/runs/thief2-progress-20261205T0321/`.
Original guest controls were used solely for Windows 98 emulator compatibility
engineering. No patches, cheats, Wine reference, workers or boxes were used.

## Restore and one new navigation advance

The sole initial actual restore loaded predecessor0249 S11758 with the exact
retained module and recipe. All three instances and 19 host parts restored.
Its +20 frame at S11778 is byte-identical to predecessor0249's retained
`original-plus20.png`, personally viewed. This resolves that previously open
normal-restore comparison; qualified S11302 and all other inherited inputs
remain retained unchanged. No failed restore or automatic-review rejection
was retried.

Right40/release/neutral80 inspected the enclosed roof's stone-window side.
Left20/release/neutral60 showed the sloped covered structure, recognized as
prior territory and not counted as new progress. Left8/release/neutral40
aligned the grille-side parapet. S+Space40, both released, then neutral60
approached the parapet without establishing a crossing. S+Space80, both
released, then neutral60 reached a **narrow raised brick ledge beside the
grille, beyond the former roof parapet**. G15/release/neutral80 looked down
at the landing: brick support remains beneath the player, with the lower
roof across/below and the grille alongside. These captures were personally
viewed. This is one short new ledge traversal, not two advances for its two
jump-walk intervals. Health remained displayed and no street-fall or
failed-mission screen occurred. A safe further crossing remains untested.

`align-grille.png`, `grille-climb.png`, `parapet-landing.png` and
`inspect-landing.png` record the route. Previous lateral Z20/Left25/S20,
window use, roof crossings and torches are not recounted. No opening, loot,
machinery operation or mission-objective completion is established.

## Authentic save/reload and normal checkpoint

F11 down10/release/neutral140 created a new authentic quicksave, retained as
`mission-quick.sav`: 2,328,055 bytes, SHA-256
`9a5f0802b0df4c8d9e3a75e272e0db906eee7d260f56e44165c959f7a5ddf29c`.
It differs from predecessor0249's save and matches the snapshot VFS and both
ordinary exit exports. F12 down10/release/neutral100 initially still showed
the world. Further neutral batches reached the authentic loading/objective
screen, then returned to the saved ledge by S14921, personally viewed in
`authentic-reload-2390.png`. The early frame alone was not counted as reload
proof. There were 2,400 neutral batches after releasing F12 in total.

New normal `objective.wasnap` is S14922, 32,486,853 bytes, SHA-256
`b091d8f0d4cbfc76f0dab55c9de1cfca345e44bcdcc36da54ae16ed9db343f80`.
Snapshot status reported done without refusal. The sole actual short restore
adopted all three instances and 19 host parts and advanced 20 batches to
S14942. Its full `restored-plus20.png` is byte-identical to the original +20
frame, with zero differing pixels; both were personally viewed. Strict
memory/import-crossing continuation equivalence remains untested.

The exact retained module remains
`scratch/runs/20261204-thief2-objective-progress/current.wasm`, SHA-256
`1ed327e82428fed8930e503f2ad810db5740185089739ea0c3392cdcfe0ab3e9`.
The literal runtime commands preserve software 640×480, 100,000-block
batches, 200 ms/batch, entropy 3446, `/usr/bin/node` v20.20.2 and the original
save-vfs destination plus `.sav` suffix. The host preload redirects exports
only into this task's directories. `recovery.md` records continuation.

All ten keyboard press/release pairs were balanced. Offline checkpoint
decoding shows physical/async keys false, mouse mask zero, renderer queue
empty and no active event. Pressed-key latches record past presses; guest
post queue and SDL consumption remain unknown.

## Provenance and resources

Both guests exited zero with both streams closed; finite native supervisors
report zero, no disk trigger and no tracked leaks. All tracked processes and
slot waiters are absent, and the task guard and board watcher are stopped
before final publication. Each scope used one slot for exactly 512 MiB,
under a finite 900-second blocking flock admission. The current whole-fleet
reservation was 1,055 MB above the actual 6 GB floor, checked again before
guest spawn. No obsolete larger reservation or polling flock was used.

All 59 inherited/predecessor pins matched, including all 40 media files.
Each runtime's 2,029 recorded source pins showed no drift. Exact runtime Git
identities, compressed binary diffs, untracked runtime patches and owned
helper patches are retained. The shared checkout contains others' WIP; this
does not assert a clean tree or exhaustive OS read coverage. No production
code changed, so no build was run. No WARP, CPU, browser, audio or FPS result
is added.

The before-write guard enforces a 45.5 MB operational ceiling inside the
50 MB task cap, reserving 4.5 MB for finalization; its oversized-write negative
test rejected before creating a file. Final bytes and disk samples are in
`closeout.json` and the native/guard receipts. No input, module, media or
source-tree copy, archive, deletion, foreign cleanup or staging box was used.
Qualified and open-comparison pins remain unchanged. Box ID/state/expiry/stop
receipt are all null. Only this note is committed. Publication, ownership and
resource release precede `result.json`, written last.
