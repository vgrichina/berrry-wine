# BG2 equipment-table key pickup and verified save/restore

One fresh ordinary continuation acquired the yellow key from the western
equipment table. Before/after loot panels show it leaving the table's middle
slot and appearing in the selected hero's first backpack slot. A new original
quicksave reloads through the normal game menu with the key still present.
New normal checkpoint S13859 restores with an identical image and continues
20 batches. Jaheira has not been freed; the key's tooltip name and unlocking
behavior were not tested in this run.

Evidence: `scratch/runs/bg2-dungeon-progression-20261205T0100/`.
All input and save inspection serve Windows 98 emulator compatibility for the
original guest game. No real-user input capture, guest patch or cheat was used.

## Recovery and new action

The newest actually qualified predecessor was S10531, not the nonexistent
snapshot queued by [the western-door task](bg2-rescue-quest-action-20261205T0042.md).
S10531 restored normally: six instances, 19 host parts, no compatibility
override. Its initial PNG is byte-identical to the qualified predecessor.
All 645 media files, 845 predecessor runtime inputs and 36 retained pins
matched at admission and postflight.

The western-door task's seven authentic quicksave files were imported unchanged
using the maintained VFS file-import action. Read-only extraction verified all
seven hashes inside the VFS. Options → Load Game → confirmation → Quick-Save
Load restored their western-room position at batch11828. The old doorway,
recruitment and journal objective are recovery context, not new progress.
An initial Escape did not open Options, and clicking the clock paused play;
the actual Options button at39,414 supplied the normal load route.

Balanced Left-arrow camera input exposed the equipment table. A normal click
at480,220 opened its loot panel at12168. Three scrollbar-down clicks and one
up exposed the yellow key at12348 (`key-before-transfer.png`). Clicking276,521
transferred it into the hero's backpack at12408 (`key-transferred.png`).
The older key-route notes supplied navigation hints only; these paired scenes
are new evidence from the current three-member party route.

Escape closed the container. Q produced **Quick-save successful** at12688.
All seven game-produced files are preserved under
`guest-save/000000001-quick-save/`, with original bytes, sizes and SHA256.
The read-only GAMEV2.0 decoder reports time266, partyCount3 and AR0602 positions
3112,2826; 3240,2826; 3208,2862, versus the imported save's time256.
The new save was then loaded through the same normal Options/Load route.
Reopening the table at13838 shows the key still in the first backpack slot
(`reloaded-key-retained.png`). No save content was edited.

## New checkpoint and closure

The controller requested `progress.wasnap`, stepped one batch, observed
`snapshot-status` **done:true**, batch13859, and the complete 47,573,974-byte
file before quitting. `snapshot-completed.json` records that observation.
A separate fresh normal runtime restored S13859 with six instances and all
19 parts accepted. Its PNG and both original checkpoint images have SHA256
`8d204f6e1b5847e75e30c5a00742b3299f5d6bf2800e0efeaa3b327de269bc01`.
The restored run stepped20 to13879; the reviewed continuation retains the key.
This establishes image equality and normal continuation, not a new strict
memory/import-crossing equivalence proof.

Both guests acknowledged quit, exited0 and reached both stdio EOFs. The
controller, slot wrapper and native supervisor exited0 with `leaked:false`;
all tracked process identities and the monitor are absent. One weighted slot
covered the exactly512MiB app and the sequential restore, then released.
Admission had a finite600s wait; CLI/native/cleanup bounds were1800/2400/2420s.
Coordinator0106 reserved100MB before launch within its2600MB batch commitment
above the6GB floor. Native free-space samples bottomed at8,231,100,416 bytes,
with no disk trigger; sampling does not prove space between observations.
The live monitor's peak was59,409,374 bytes; final evidence stays below100MB.

The retained module remains
`1ed327e82428fed8930e503f2ad810db5740185089739ea0c3392cdcfe0ab3e9`.
`inventory.json`, actual-input hashes, binary/new-file source patches and the
predecessor's documented source recovery preserve provenance. Qualified
capsule/S10531, predecessor saves and open comparison inputs remain unchanged;
none were archived or removed. No emulator code changed, so no build was
needed. No WARP, CPU capture, worker, benchmark box or deployment was created.
Box ID/state/expiry/stop receipt are all null. Own-path documentation is
committed and immediately published; resources and ownership are released,
then `result.json` is written last.
