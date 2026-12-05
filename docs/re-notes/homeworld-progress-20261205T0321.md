# Homeworld tactics-drone contact and attack, 2026-12-05

Evidence: `scratch/runs/homeworld-progress-20261205T0321/`.

**New drone contact and an original Scout attack are verified. Destroy Target
Drones using tactics remains INCOMPLETE.** The contact view shows eight red
noncombat ship markers; the subsequent Ctrl-drag attack produces Scout firing
trails and explosions among them. I personally viewed these images. No exact
kill count or objective completion is claimed. Seven Scouts, Aggressive tactics,
the earlier moving search, formation completion, Research Ship and RU650 are
inherited achievements, not new progress here.

This is Windows 98 emulator compatibility testing through original Homeworld
controls. No guest patches, cheats, disassembly, private memory probes, Wine,
WARP, CPU capture or production code changes were used.

## Exact input and useful route

The qualified predecessor is [S14636](homeworld-progress-20261205T0156.md).
Its unchanged `fleet-progress.wasnap` SHA-256 is
`780dd22e7289a1cbcd4200480686daa5a72519ee6c25f3f57f716f261d5ef395`.
The exact retained module remains
`scratch/runs/homeworld-progress-20261205T0123/current.wasm`, SHA-256
`1ed327e82428fed8930e503f2ad810db5740185089739ea0c3392cdcfe0ab3e9`.
The normal Node v20.20.2 launch preserved every fingerprint flag, including
batch100000, batch clock200ms, seed5289186, cooperative threads and the original
save-vfs path/suffix. S14636 +20 reproduced the predecessor PNG byte-for-byte.
All 29 retained media/module/checkpoint/save pins and 115 predecessor loaded
source identities matched before launch.

Exploratory camera checks and a briefing replay are not new progress. The
installed original quick-reference card shows that **holding both mouse buttons
and dragging vertically zooms**; repeated wheel events were not a useful way to
set this view. Home focuses the Mothership and resets the view angle. Right-button
drag upward in several small moves exposes the sensor plane.

At S15926 the tilted, widened Mothership map separated the distant Scouts'
friendly blob from the Mothership blob and a red point nearby. Clicking the
distant friendly blob returned to the Scouts without selecting them. A normal
selection rectangle around (285,210)..(355,265) selected seven Scouts, then
Ctrl+1 bound group 1. Home, Space and another upward right drag returned to the
useful Mothership sensor view. Group1, M, pointer (334,225) showed a 44km
destination near the red point (`move-to-contact-preview.png`). A normal click
there followed by four acknowledged 100-batch steps reached S16726;
`approach400.png` visibly labels the revealed red cluster **ENEMY UNITS**.

Space, 1 and F showed the Scouts and eight red noncombat markers at S16836
(`drone-contact.png`). Holding Ctrl and dragging a normal left-button rectangle
over (380,295)..(639,452), then releasing both, issued the documented group
attack. `attack-ordered.png` at S16901 shows trails, firing and explosions among
the targets. After another 100 batches the targets were outside the focused
view; this alone does not establish their destruction. The subsequently opened
Game Options panel explicitly still lists the tactics objective INCOMPLETE.
All 423 original controller requests acknowledged successfully.

## Authentic save and checkpoint

Original Game Options → Save Game accepted `hw0321`. Load Game then listed it;
selecting its row and pressing Load Game returned to gameplay after 100 batches
(`authentic-reload.png`). The supported snapshot VFS codec extracted the actual
guest-written `c:\savedgames\singleplayer\hw0321`: 764,624 bytes, SHA-256
`8de36c84cdc2e5acfc18eb30c26aef33b549df976d40bdf3f3a01903fa7ef63d`.
The inherited `hw0156` and all other predecessor save identities remain unchanged.

The new normal `fleet-progress.wasnap` saved at **S17562**, `done:true`, no
refusal: 15,648,984 bytes, SHA-256
`014ce943720e6f96ab03265ca521adf826f52970ae74e2cda7622751f8c86ee7`.
The original advanced 20 batches to S17582 and captured `baseline.png`, then
quit normally, guest/native0, no leaks. A fresh process normally restored S17562
with 19 host parts and three cooperative instances, advanced the same 20 batches,
and captured `restored.png`. Both PNG files are byte-identical, SHA-256
`fbe00b91ed2d3efdfb9abeef1dc8c1ae323f6ecb5b96d5af4081897ab9afc8ab`.
I personally viewed both. All 115 unique observed source identities match
between original, restore and current files. The restore also exited guest/
native0 with no leaks. This proves normal restore and this image continuation,
not strict whole-memory/import-crossing equivalence or three-arm VERIFY.

## Recovery and resources

`RECOVERY.md`, exact runtime arguments, recorded Git commit, binary source diff,
untracked loaded-source patch, compiled-module hashes and actual snapshot twins
preserve the tested inputs. Module/media are reused by retained path, without
source-tree snapshots or media copies. No qualified/open-comparison input or
peer artifact was changed, removed or archived.

Each runtime uses exactly 512MiB and one global weighted emulator slot, held
with finite blocking flock under finite native process-group supervision. The
current whole-batch reservation is 1,055MB above the actual 6GB floor; this task
has a 100MB cap and reserves 4.5MB for finalization, with before-write guards.
No obsolete budget lock, worker or external box was used. Box ID/state/expiry/
stop receipt are all null. Evidence `result.json` is written last.

Both finite runtime scopes, their supervisors, slot holders and completion
waits are closed; every tracked PID is absent and the board watcher is closed.
Minimum sampled free disk was 7,447,535,616 bytes. The run uses under 30MB,
including finalization. All predecessor pins remain unchanged; archive NONE.
The global evidence checker retains 201 unrelated historical errors; this run's
schema and local artifact references are checked separately.
