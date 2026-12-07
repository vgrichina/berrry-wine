# Heroes III: Day 5 chest gold and Hut of the Magi visit

Orrin earns **1,000 gold from the previously uncollected chest at (16,26)**,
then reaches and visits the **Hut of the Magi at (21,24)**. Gold rises
**14,160 → 15,160**. He finishes at (21,24), movement **396**, with his
12 Pikemen and 6 Archers intact. Highcastle stays owner 0, Valeska retains
14 Pikemen / 4 Archers / 32 Troglodytes, and visiting Dace retains 4 Harpies.
No End Turn, attack, combat or recruitment occurs.

Evidence: `scratch/runs/heroes3-day5-orrin-chest-and-land-adventure-20261207T1392/`.
This is Windows 98 emulator compatibility engineering using ordinary guest
input and read-only inspection. No guest patch, forced call, timing clamp,
right-button input, new campaign, heavy capture, WARP or timed benchmark.
Predecessors: [1384 intact Day 5](heroes3-valeska-reinforced-highcastle-defense-20261207T1384.md)
and [1332 grounded chest route](heroes3-obelisk-map-settle-and-next-land-object-20261207T1332.md).

## Exact held-Day-5 restore

The single restored game loads 1384's unchanged
`original/best-earned-highcastle-day-five-intact-garrison.wasnap`, S11331,
33,695,611 bytes, SHA-256
`788b5f57a2c1bc7720f13d1599c609b8e5e1e59256415c2bf4c31b5eebd3132d`.
Before STEP the explicit crypto observer proves **every saved and zero page
across 512 MiB, all 57 instances × 4,415 globals, and all 19 complete
canonical host-part JSON/blob digests**. All pass. Exactly 40 advances reach
S11371, before any input.

The earning runtime remains Git `18f0750df965492f16adc0e9cef29d26ae1d0cc5`,
original compatibility base `dd3a0b5b96f9513a40fa590bf02e212da1d59eac`.
Exact base module SHA-256:
`46144a11e52cb8ff66f4e37b8ef321ab62c723a285ef89cc06507b257cf25c22`;
snapshot twin:
`c8965cc377438c2afa120c8964e88dc731bca3ab0d9452076e6d40292c9740f8`.
Entry HEAD `ea6cea6e8647ed0d83d5bddf24efc916dc1c36a3` includes separate
published BG/CP932 changes. No current-HEAD module compatibility or reminted
runtime provenance is claimed.

The published scoped Git loader, SHA-256
`8452643919bd79dbb0c326af847655764e2f58d02f8a3a063208078f9ac40716`,
passes fresh native CJS, sync/callback/promise, descriptor sealing/refusal,
explicit-empty Worker inheritance and compiler/helper isolation checks.
Sequential one-blob inspection verifies all 6,152 source pins; actual runtime
reads match Git OID, byte count and SHA-256. No eager helper archive, mutable
fallback or source-tree copy is used. Exact module and 24 media pins pass;
the input save and retained older defeat diagnostic remain unchanged.

## Grounded gameplay

PNG01 shows the restored Day 5 town and intact armies. Exiting town needs
ordinary loading work. A premature later click opens Kingdom Overview;
PNG02 is a black transition and PNG03 is the overview, not adventure
progress. Its reviewed checkmark closes it. PNG04 shows the adventure map;
the visible Orrin portrait selects hero ID0 and recenters to camera (11,20).
No army transfer or resource change occurs in these UI transitions.

At (176,216), the actual hover says **Treasure Chest**. PNG05 and read-only
path inspection offer four nodes, ending at (16,26), cost **482**, against
1,560 renewed movement. Balanced M moves Orrin. PNG06 is an intermediate
arrival frame, not a reward. PNG07 shows the actual Chest dialog offering
**1,000 gold or 500 experience**. Balanced left input selects gold and
confirms. At S11925 gold is 15,160 and the chest's tile word changes
101 → 3. Orrin stays adjacent at (17,26), movement1,078; interaction consumes
the final 100 movement without moving onto the chest tile.

FIRST saves immediately after that actual reward, at S11926. The API accepts
a hermetic quiet save while the guest arrival action is still7. Exactly
40 input-free advances reach S11966: arrival action -1, path empty, queue0.
PNG08 shows the chest gone and 15,160 gold. FIRST is a valid immediate reward
checkpoint, with the arrival continuation retained, not labelled an already
idle guest at the saving boundary.

At camera (8,18), actual hover (432,216) says **Hut of the Magi**. PNG09
shows its six-node green route to (21,24), cost **682**, against1,078
movement. Balanced M reaches the site. PNG10 explicitly shows the visit
dialog: the magician tells Orrin of places near and far. Balanced input
acknowledges its visible checkmark; 120 ordinary advances settle the arrival.
At S12360 action is -1, destination unset, path empty and queue/buttons zero.
This proves the site visit; the individual remote reveal targets are not
independently inventoried or claimed explored by Orrin.

Gem is queried as literal **hero ID27**, name Gem, owner3, at (14,20),
22 Centaurs. ID26 Elleshar is not used for a Gem claim. Her route choice
remains unknown. No extra turn is taken near this threat.

## Earned checkpoints and closure

| Checkpoint | Batch | Bytes | Instances | SHA-256 |
| --- | ---: | ---: | ---: | --- |
| `original/first-earned-day-five-chest-gold.wasnap` | 11926 | 34550068 | 59 | `167558307f0e22f94e3ac47dc718ab36c195336022d32bb51195e3142c6046a4` |
| `original/best-earned-day-five-chest-and-magi-visit.wasnap` | 12361 | 34727740 | 62 | `02381bd8e7acadc5336a7a99108b195bcbe37b686a2bb5b79a32384cf25fb0bd` |

Save ACK, one advance and snapshot-status prove each actual saved batch,
then exactly40 further input-free advances reach **11966 / 12401**.
BEST preserves the settled visit, 15,160 gold, Orrin movement396 and every
army/town invariant. Sparse container inspection verifies framing, all saved
globals and all19 complete canonical JSON/blob hashes. Fresh native restores
of these new saves remain OPEN: a future restore requires the exact historical
modules, full512 including zeros, respectively59/62 ×4,415 globals and all19
host parts before STEP, followed by exact40. No second game is started.

The single game uses **1,070/1,400 advances, 13/18 deliberate choices and
10/10 personally reviewed PNGs**, within40 minutes. Twenty-two balanced
input edges comprise nine mouse pairs and two M pairs; two explicit moves
and seven synthesized moves produce31 ordered consumed/dispatched messages.
Nine hit tests are separately counted. Final queue/buttons are zero.

Normal QUIT returns exit0. Root, keeper, independent ready finite watchdog,
supervisors and board watcher join. EOF, gzip CRC/finish/fsync and nonleaking
native receipts pass; known task PIDs are nonrunning. Weighted slots2/3 are
released, admission is finite900, priority clears with no preemption, and
sampled free/home stays above3.0GB. No failed/unknown runtime or automatic
review rejection occurs.

Only this unique note is published with explicit own paths and immediate
strict-SSH pull/push. No production code change, generic defect/fix or new
locked-build claim is made. Foreign WIP and automatic-review rejected actions
**and parts** remain untouched. Owned input/note recovery patches, per-app
entry and sealed evidence are retained; result.json is written last.
Per-app entry: `scratch/perf-suite/heroes3_demo/day5-orrin-chest-and-land-adventure-20261207T1392.json`.

CPU/FPS are null. New-save native restores, A/C/R, input-bearing FULL WARP,
browser/Worker input/audio, renderer parity, quiet performance and distribution
gates remain OPEN. No temporary box exists: box ID/state/expiry/create/delete/
stop receipt are all null. Ownership is released and this single-task worker
stops after sealing.
