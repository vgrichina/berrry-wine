# Diablo: saved healthy retreat and one complete balanced melee swing

Run `scratch/runs/diablo-healthy-doorway-isolated-combat-20261206T055029/`
reproduced the doorway retreat and completed one ordinary melee animation
against a freshly grounded adjacent living target. This is input compatibility
engineering for the original game inside Wine Assembly. No emulator defect
or maintained code change was established.

The single original restore used the predecessor `recovery.json`
`restoreRecipe` verbatim: S5442 SHA-256
`fb2030b52c646a301eb200890e9fcf26cb6ccb3759d40e027707037c5867d8be`,
module `d9c8673a86ce3431dbee2fea8d3d7d267a7d86bfffee55c32ece31fc227bb801`
by reference, max-batches6000 and max-seconds590 unchanged. Strict live
comparison passed for all512MiB and all4411 saved globals in each of3
instances. Offline validation checked all23 chunks and19 parts.
Fresh pins covered396 runtime/compiler/MIDI/generated-facts dependencies;
all153 compiler inputs matched. Preparation, runtime and supervisor used
explicit Node24.18.1 with executable SHA and zstd guards.

Admission waited171seconds within its300second bound for1.58GB reserve
(1.5GB floor plus80MB checkpoint/evidence headroom), then held weighted
slot3. Two awaited harmless fixture scopes qualified exact read-only queries,
numeric VK16 and mouse down/up consumption and DispatchMessage entry,
read-only `action:snapshot`, PNG, save/status DONE, strict fixture restore
and ordinary quit. Each request admitted at most five total advances.
No failed/UNKNOWN scope or old endpoint was reused.

## Saved healthy retreat

The restored player was idle0 at(73,63), health3840 (60HP), with selected
monster42 at(73,65). Selection42 did not establish adjacency to45.
One balanced ordinary click at(352,160), followed by neutral advances,
reproduced S5459 idle0 at(73,62), health3840 and door89 state2.
The early save completed at **S5460**, SHA-256
`2f411f98a2dc3d78445836ac0287004c0673b7257cb92304d1128cb4581ebd4c`.
`healthy-retreat.wasnap` now contains the actual healthy doorway retreat.

At S5465 hover(320,192) selected monster45, cursor(74,63). Its current and
future positions were(74,63), rawHP512 (8HP), reciprocal occupancy46.
Player current/future were(73,62), mode0, health3840. Of eight neighboring
cells, only(74,63) was occupied. This establishes one adjacent living
creature at attack admission, without claiming permanent isolation.

## Complete attack and observed health outcome

Exactly one balanced left down/up at(320,192), one batch between edges,
started melee mode4 facing0. Both edges were consumed and entered
DispatchMessage. No held repeat, second attack or attack during block
was issued. Read-only single-batch observations showed:

| Batch | Player mode/frame | Player rawHP | Target45 rawHP |
| --- | --- | --- | --- |
| 5467 | melee4/frame2, length16 | 3840 | 512 |
| 5474 | melee4/frame8 | 3840 | 512 |
| 5475 | melee4/hitFrame9 | 3840 | 512 |
| 5484 | melee4/frame16 | 3840 | 512 |
| 5485 | idle0/frame1 | 3840 | 512 |
| 5486 | mode7/frame1, length6 | 3701 | 512 |

The target remained at(74,63), occupancy46 throughout the swing. The combat
PNG visibly shows the sword raised and CARVER selected; numeric observations
establish progression through hit frame, final frame and idle. No target
damage was measured. This is consistent with an ordinary unsuccessful
attack, without attributing a hit roll or interior native call. No mode6
block was observed during this attack. Diagnostic addresses are0/unarmed;
zero counts prove neither presence nor absence of calls. No diagnostic argv
or guest state was changed.

The next save advance observed player rawHP3840→3701, about60→57.83HP,
with mode7 reaction. Two additional negative occupancy reservations then
appeared at(72,63) and(73,63). No further attack was attempted.
**S5486** `melee-progress.wasnap` saved through DONE with SHA-256
`3cd3f0c936fc61332751a9fe4ad1d3cbac43a50f3782737ce431ced6e8e08dd8`.
Both saves verified23 chunks,19 parts, full512MiB and3×4411 globals.
Preferred healthy recovery is S5460; `recovery.json` records exact recipes
for both checkpoints and unchanged caps.

Original totals:44 advances,2 choices (retreat and attack),2 completed saves.
The original quit normally with both pipes atEOF and no leaked runtime.
Original supervisor sampled at least1,688,428,544 free bytes. Slot3 was
released. No workers, guest writes, broad dumps, repeated disassembly,
WARP, module/media copies, benchmark boxes or deployment occurred.
Box ID/state/expiry/stop receipt are null. Documentation only; no build
required. Evidence retains Git plus relevant dirty/new-file patches,
qualified queries, command ACKs, selected named screenshots, checkpoint
recovery metadata and postflight validation, with `result.json` written last.
