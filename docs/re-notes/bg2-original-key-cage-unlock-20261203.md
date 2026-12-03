# BG2 original key-to-cage unlock, 2026-12-03

One fresh original-demo continuation visibly opened Jaheira's cage after
acquiring the western weapons-room key. New release dialogue says, “Well that
is a relief, and about time too.” The worker quit immediately without choosing
a recruitment response. Recruitment, a third party portrait, and the item's
exact tooltip name remain unverified. No emulator change was needed.

Evidence: `scratch/runs/20261203-bg2-original-key-cage-unlock/`.
This is ordinary emulated Windows guest input and original-game compatibility
engineering for the Windows 98 WebAssembly emulator.

## Restore and checks

The maintained earned14751 checkpoint was referenced in place at
`20261203-bg2-opening-beyond-11700-player-handoff/control-checkpoint.wasnap`,
SHA256 `4f93a81cf806c1ecacb49bbec6b42d542bf5f41270f13d993034b1c088665cf7`.
Current canonical module SHA256 is
`f34cf84041de9f6d4aaf1c3136df8025ac0f528c278c74914bba201a45ccf64f`;
maintained in-memory snapshot twin SHA256 is
`81160253c01e0b30e7de87aa4c97f7e955f385ec3e4b027e24ad14068fae3217`.
Restore passed with module/configuration/schema/part-digest checks enabled,
six instances and 19 host parts. No historical override or opening fallback.

The full ordinary `flock /tmp/wine-build.lock bash tools/build.sh` passed,
with build lock released before gameplay. Focused control-session,
snapshot-control/configuration, snapshot-session preflight, and production CLI
input source checks passed. Focused tests held weighted slot2; the game held
one free weighted slot1 without yielding. Absolute Node24.18.1/libuv1.52.1,
clock domain, executable, environment and actual CLI time namespace qualified.
Original645 files, the644-entry support manifest, actual CLI-mounted27 standard
inputs and819 audited runtime reads matched pre/postflight. Current module,
checkpoint and pinned sources also matched. Media/module/checkpoint stayed in
place; no copies were made. Git identity and binary/new-source patches are
retained in provenance.json, source.diff.gz and new-source.patch.gz.

## Reviewed ordinary route

The actual prior weapons-room controller was read and reused for one route
from14751 to16311. Every dependent capture was personally inspected before
further input. At16311 the yellow key moved from the left container into the
first right backpack slot, matching the reviewed acquisition. A100-batch
ordinary hover over that backpack slot did not display a readable tooltip.
The item's exact name is unknown.

Escape closed the container normally at16431. Balanced ground clicks and
Right-arrow camera pans returned both actors toward the opening cages.
The first cage-side click at537,140 approached the occupied northern cage.
Clicking453,143 opened ordinary Jaheira dialogue at17536. This alone was
not counted as unlocking.

The visible response1 asked her to refresh the hero's memory. Seven visible
Continue clicks advanced her history to the displayed choices at18036.
Response4 read “Relax, I think I have found the key to release you.” Ordinary
VK52 selected it; at18086 Jaheira answered “You've got the key that fits?
Then open the door already.” This is supporting dialogue, not an item tooltip
or proof that the door had opened. End Dialog returned to the HUD at18146.

One final balanced ordinary click at405,131, followed by120 settled batches,
reached18296. The cage-front door/bar geometry visibly changed to an open
passage, and fresh Jaheira dialogue began “Well that is a relief, and about
time too. We should be going immediately.” Compare dialogue-ended.png with
final-cage-door.png. The latter offers departure/companionship responses.
Together the visible opening and new release dialogue establish an ordinary
unlock consequence, beyond ACK/cursor evidence. The door's internal state,
key consumption and recruitment were not inspected. No response was selected
after this positive observation; quit was immediate.

## Bounds and cleanup

Post-acquisition continuation was1985 of2000 batches. It used three deliberate
cage/object clicks plus eight dialogue-button clicks:11 of12 even counting
those UI buttons as objects. Two visible numbered dialogue responses used
balanced key pairs. The pre-acquisition route had eight object/UI clicks.
Across the whole route,26 mouse pairs and eight key pairs were balanced;
all255 raw ACKs matched commands. No held edges remained.

Finite independent action/quit/CLI/native/cleanup deadlines were
1380/1440/1500/1520/1540 seconds, with45s ACK deadlines and maxstep2000.
Actual quitACK, stdinfinish, bothEOF and childclose0 were observed. Native
supervision exited0 without leaks; all tracked PIDs are absent and slot1's
free probe passed. No endpoint was contacted after closure. Native sampled
minimum free disk was6223818752 bytes, above6GB; retained workspace is below40MB.
The build/focused commands returned0; unlike gameplay they were not wrapped
in a task-owned native receipt, so no such receipt is claimed for them.

Selected named captures, the review journal, exact commands/ACKs, identity
pins, closure receipts and recovery references remain in the run folder.
Only this note is committed, with immediate strict-SSH pull/push; result.json
is written last. No combat extension, repeated route, forced dialogue branch,
guest writes, forced calls, patched save, hittest instrumentation, synthetic
interaction, browser, WARP/replay measurement, timing/FPS, Boat, download,
deployment, rejected-action retry or worker spawning occurred. Box ID/state/
expiry/create/delete/stop receipt are all null. Ownership and processes are
released at completion; this single-task worker stops.
