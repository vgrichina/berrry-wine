# BG2 original weapons-room key, 2026-12-03

**One fresh original-game continuation reached the western weapons room,
opened its equipment table, and transferred the visible yellow key into the
selected hero's backpack. The route stopped immediately after acquisition.**
No emulator change was needed.

Evidence: `scratch/runs/20261203-bg2-original-weapons-room-key/`.
This is ordinary Windows guest input and original-game compatibility work
in the Windows 98 WebAssembly emulator. It does not capture real-user input.
Historical key/rescue attempts were navigation hints only. The resolved
DirectInput coverage and quiet benchmark work were not repeated.

## Restore and identity

The maintained restore of earned batch14751 checkpoint
`20261203-bg2-opening-beyond-11700-player-handoff/control-checkpoint.wasnap`
passed with module, run-configuration, schema and restored-part digest checks
enabled: six instances, 19 host parts. Checkpoint SHA256:
`4f93a81cf806c1ecacb49bbec6b42d542bf5f41270f13d993034b1c088665cf7`.
Current canonical module SHA256:
`f34cf84041de9f6d4aaf1c3136df8025ac0f528c278c74914bba201a45ccf64f`;
maintained snapshot twin:
`81160253c01e0b30e7de87aa4c97f7e955f385ec3e4b027e24ad14068fae3217`.
Module, checkpoint and original media were referenced in place, without copies
or historical overrides. The twin was prepared in memory by maintained code.

Absolute Node24.18.1/libuv1.52.1 passed clock-domain/procfs qualification;
the actual CLI executable, environment and time namespace matched. Original645
files, the644-entry support manifest and actual CLI-mounted27 standard inputs
passed preflight. All819 audited runtime inputs, original media, standard inputs,
module and checkpoint matched postflight; broader source pins also had no drift.
Runtime Git was `dd5270d751fcb62f0e92b9b94dab9dccbc07a4ea` plus retained
binary/new-source patches. BGMain SHA256 remains
`944db091d82c6144db8c9a21c085e4504bdc549fca8003c31e309646567bb98b`.

## Personally reviewed route

At14751 the normal dungeon HUD showed two portraits and both actors beside
the cages. Ordinary balanced Select All (VK187), a westward ground click,
and bounded balanced Left-arrow camera pans exposed the western doorway.
Ground approach reached the door. An initial click near its base brought the
party to the threshold; a subsequent room-ground click left them outside.
Clicking the door's visible center then revealed the room fully. This is a
reviewed coordinate correction, not a diagnosed pathfinding/input defect.

At15951 both actors were visibly inside the furnished room. Clicking the
central equipment table opened the original container/loot panel at16101,
showing weapons on the left and the selected hero's empty backpack on the
right (`table-container.png`). This is fresh visible object interaction.

Three ordinary scrollbar-down clicks exposed lower rows; one scrollbar-up
click returned to the row containing the distinctive yellow key. The
pre-transfer `key-row.png` at16271 shows it in the left middle slot, with
armor beside it and the right backpack empty. One ordinary click at276,521
transferred it. At16311, `key-transfer.png` shows the same yellow key in the
first right-hand backpack slot; the left container entries shifted into its
former slot. Acquisition rests on that paired container/inventory change,
not on successful ACKs, a hover highlight or a cursor icon. No additional
placement click was sent. The precise tooltip/item name and cage-unlocking
behavior remain unverified; neither is needed for this observed pickup.

Quit followed that review, with no further gameplay batches, inventory
extension, rescue or combat. Total continuation:1560 batches, within2000;
eight deliberate object interactions, within12. Twelve mouse pairs include
four ground movements; three key pairs include Select All and two camera
pans. All dependent captures were reviewed before the next action. Selected
named captures and a hashed review journal retain the evidence.

## Checks, limits and closure

The ordinary full `flock /tmp/wine-build.lock bash tools/build.sh` passed,
and its lock was released before the game. Focused control-session tests,
snapshot control/configuration and session preflight tests, and source-only
production CLI input checks passed. An additional keyboard snapshot extraction
test failed with `Unknown global '$input_sync_toggles' in
$input_sync_keyboard_reset`; this optional failure is retained in `focused.json`
and reported on the board. It did not establish a production restore defect,
and no foreign-owned source/test was edited. The full focused invocation is
therefore not described as an unconditional pass.

Finite action/independent quit/CLI/native/cleanup deadlines were
1380/1440/1500/1520/1540 seconds; each ACK had45s, maxstep2000. The512MiB
app held one free weighted slot (slot1) throughout the game. Disk guard6050MB
remained above the owner's6000MB floor; native sampled minimum6361534464
bytes, with the full build minimum6344208384 bytes. Workspace stays below50MB.
No process yielded its slot during the route.

All113 raw ACKs match their commands. Actual quitACK, stdinfinish, childclose0,
and bothEOF were observed. Game/build native receipts close0 with no leaks;
the focused-test native receipt closes1 because of the additional test above.
All recorded PIDs are absent and slot1's free probe passed. No endpoint was
contacted after closure. The first postflight checker compared standard-input
`size` records against a `bytes` field; its false mismatch is preserved. The
checker was corrected, and all27 sizes and hashes match. This did not restart
or recontact the game.

`RECOVERY.md`, original pins, source diffs, actual commands/ACKs, native receipts,
and selected PNGs preserve recovery and review. Publication commits only this
note, immediately followed by strict-SSH pull/push; result.json is written last.
No guest writes, forced calls, patched saves, hittest instrumentation, synthetic
interaction, browser, WARP/replay measurement, local timing/FPS, download,
Boat, worker, deployment or rejected-action retry occurred. Box ID/state/expiry/
create/delete/stop receipt are all null. All ownership and processes are
released at task end; this single-task worker stops.
