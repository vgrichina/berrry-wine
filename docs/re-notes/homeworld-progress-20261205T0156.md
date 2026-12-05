# Homeworld Aggressive tactics and Scout search, 2026-12-05

Evidence: `scratch/runs/homeworld-progress-20261205T0156/`.

The new verified original action is setting the seven Scouts to **Aggressive**
tactics and issuing a forward scouting movement order. The original right-click
Tactics submenu visibly marks Aggressive with its blue selection dot
(`tactics-menu.png`), and `new-scout-position.png` shows all seven ships moving
in formation. **Destroy Target Drones using tactics remains INCOMPLETE.**
No drone contact, attack, kill or objective completion is claimed. Research
Ship construction, RU650, harvest completion and formation completion are
inherited, not new achievements.

This is Windows 98 emulator compatibility testing through original Homeworld
controls. No guest patches, cheats, disassembly, private memory probes, Wine,
WARP or CPU capture were used. No production code was changed.

## Exact starting inputs and action

The qualified predecessor is [S11285](homeworld-progress-20261205T0123.md).
Its retained `fleet-progress.wasnap` SHA-256 is
`08a2b8cbfb7bd8d29fdbf9ebb3acb6b765a6be1156ee1e8c6d6bfa1b16e99f47`;
the exact retained `current.wasm` SHA-256 is
`1ed327e82428fed8930e503f2ad810db5740185089739ea0c3392cdcfe0ab3e9`.
The normal fingerprint, batch clock, VFS save path and suffix were preserved.
All 27 retained media/module/checkpoint/save pins matched before and after.
All 129 predecessor loaded-source records matched current files at preflight.

A normal restore reproduced S11305 after 20 batches. An unsupported controller
`status` command subsequently returned an error; the driver closed that scope
(guest/native 0, no leaks). It was never contacted again. A separate 900-second
admission expired before guest startup (native 200, no leaks; queued commands
were unconsumed). These are controller/admission failures, not failed snapshot
restores. The subsequent fresh ordinary scope waited finitely for global slot 1.

A selection box around (285,215)..(350,265) selected seven Scouts; F focused
them. F4 set Aggressive tactics, later verified through the original submenu.
The installed quick-reference card documents F2/F3/F4 and Shift movement.
The objective briefing explicitly asks for Aggressive or Evasive tactics.
Several sensor/camera and movement checks did not locate drones. In particular,
the yellow ring near the cursor disappeared when the cursor moved away: it
must not be treated as a verified objective marker. A small vertical correction
also established no target contact. These attempts are not additional progress.

The final forward search used Sensors Manager, M, and a normal destination
click at (430,195) in the reviewed `sensors-other-side.png` camera. The move
preview displayed approximately 75 km. Four acknowledged 100-batch steps
followed. The sensor captures and the subsequently focused group show new
ship displacement and moving trails. This is a Scout search/repositioning
result under verified Aggressive tactics, not proof the destination is the
mission's tactics-drone location. Tactics targets still need locating.

The original interface reference used for controls is the installed card;
[a contemporary walkthrough](https://draketungsten.org/arcade/pcmanuals/homeworld/sec6_p1_03.html)
also confirms the tactics keys and describes their use during attacks. It
supplied no verified target location for this demo.

## Save and checkpoint

Original Game Options → Save Game accepted `hw0156` and returned to gameplay.
The supported snapshot VFS codec extracted the exact guest-written
`c:\savedgames\singleplayer\hw0156`: 789,236 bytes, SHA-256
`0b17d4f794616e98f31881c45e396d439d7046aae6a8b0b880509680ff447251`.
No Load Game UI verification is claimed. All three predecessor save identities
in the new snapshot remain unchanged.

The new normal `fleet-progress.wasnap` saved at **S14636**, `done:true`, no
refusal: 15,400,832 bytes, SHA-256
`780dd22e7289a1cbcd4200480686daa5a72519ee6c25f3f57f716f261d5ef395`.
The original advanced 20 batches to S14656 for `baseline.png`, then quit
normally (guest/native 0, `leaked:false`). A fresh process normally restored S14636 with 19 host parts and three
cooperative instances, advanced the same 20 batches and captured `restored.png`.
The full PNG files are byte-identical, SHA-256
`9ef602c9591776543c0b6c7ddf55f2d55a7d53472e47e880757397b8144ef606`.
I personally viewed both continuation images. All 115 unique observed loaded
source identities match between original and restore and current files. The
restore also exited guest/native 0 with `leaked:false`. This proves this normal
restore and image continuation, not strict whole-memory/import-crossing
equivalence or three-arm VERIFY.

## Recovery and resources

`RECOVERY.md`, runtime arguments, Git identities, tracked binary source diffs,
untracked loaded-source patches, actual module hashes and actual snapshot twins
preserve the tested inputs. The base module is reused by its retained predecessor
path, without copying media or source trees. Container parsing verifies its
chunks and trailer. No qualified/open-comparison input was removed or archived.

Memory is exactly 512 MiB, so each actual runtime uses one global weighted
emulator flock slot. Admission and native process groups are finite. The task
has a 100 MB reservation inside the whole 2,455 MB fleet reservation above the
6 GB actual `/home` floor. No obsolete budget lock, worker or external box was
used. Box ID/state/expiry/stop receipt are all null. All owned emulator/native scopes and slot waits are closed. Native sampled
free disk stayed at least 8,734,150,656 bytes. The run stays under 40 MB including
finalization. Watchers are closed during finalization, and ownership is released.
`result.json` is written last.
