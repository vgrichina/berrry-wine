# Heroes III: reinforced Highcastle holds through the actual next turn

The actual End Turn reaches **Day 5 with Highcastle still owner 0**, Valeska
still in garrison with **14 Pikemen, 4 Archers and 32 Troglodytes**, and
visiting Dace still holding **4 Harpies**. Gold increases **13,160 → 14,160**.
No battle occurs during this AI turn. This proves an intact town and next-day
income, not a siege victory or a demonstrated reason for the AI's decision.
Whether visiting Dace would face a separate battle remains untested.

Evidence: `scratch/runs/heroes3-valeska-reinforced-highcastle-defense-20261207T1384/`.
This is Windows 98 emulator compatibility engineering through ordinary
balanced guest input and read-only inspection. No guest calls are forced,
guest state patched, clock clamped, extra purchases made or attacks invented.
Predecessors: [1372 reinforced town](heroes3-tavern-recruitment-and-stronger-town-defense-20261207T1372.md)
and [1360 smaller-army defeat](heroes3-live-highcastle-siege-resolution-20261207T1360.md).

## Exact restoration

The sole restored game loads 1372's
`original/best-earned-highcastle-three-stack-defense.wasnap`, **S9995**,
SHA-256 `ab7f4a47a12760d9d6b00e4eb89d8ed8c24a2eecd2faf63245bbd3cd437d6dd7`.
Before STEP the explicit crypto observer proves **all 512 MiB including every
zero page, all 49 instances × 4,415 globals, and all 19 canonical host-part
JSON/blob digests**. All pass. Exactly 40 advances reach **S10035**; this closes
the previous candidate's missing exact +40 gate without changing its bytes.

The exact historical base module is SHA-256
`46144a11e52cb8ff66f4e37b8ef321ab62c723a285ef89cc06507b257cf25c22`;
its snapshot twin is
`c8965cc377438c2afa120c8964e88dc731bca3ab0d9452076e6d40292c9740f8`.
Runtime Git is `18f0750df965492f16adc0e9cef29d26ae1d0cc5`, with original
compatibility base `dd3a0b5b96f9513a40fa590bf02e212da1d59eac`.
Entry HEAD `ea360d76b5ad3a19e2792d0934ca2ad63a063c19` contains published
BG and CP932 changes and is **not** this earned runtime. No provenance is
reminted and no current-HEAD module compatibility is claimed.

The published scoped Git loader SHA-256
`8452643919bd79dbb0c326af847655764e2f58d02f8a3a063208078f9ac40716`
passes fresh native CJS, sync/callback/promise, descriptor-sealing/refusal,
explicit-empty Worker inheritance and compiler/helper isolation checks.
Sequential one-blob inspection verifies all **6,152 source pins**,
107,253,117 bytes. Actual source reads match recorded Git identities.
There is no eager helper archive, mutable source fallback or source-tree copy.
All 24 media pins and the input candidate remain unchanged after shutdown.
The older safe BEST and `1fc5ca3c` defeat diagnostic remain preserved.

## Actual next-turn result

PNG01 shows the restored Day 4 town and both heroes' armies. The town's
checkmark closes it. The visible End Turn control opens the reviewed warning
that heroes can still move (PNG03); its ordinary checkmark confirms the turn.
No army transfer or additional preparation is needed.

Read-only queries observe the AI's player-3 turn at S10727. By **S10877**,
the actual player-0 turn has returned. PNG04 explicitly shows **Day 5**, Orrin's
12 Pikemen / 6 Archers, and 14,160 gold. Canonical town and hero reads show
Highcastle owner 0, garrison hero ID1 and visiting hero ID82, with both armies
unchanged. No combat stack is initialized in the sampled combat manager and
no battle UI or combat input occurs. This is a safe next-turn outcome, not a
completed battle. It does not establish Dace's behavior in a hypothetical siege.

Selecting the town portrait twice leaves the adventure view selected, matching
the earlier documented contract. Balanced Enter starts the town transition.
PNG07 still shows the map and PNG08 is a black transition frame; pending keys
remain in the input queue during loading. Ordinary advances finish the load,
consume both keys and produce PNG09: **Day 5 Highcastle, intact Citadel,
Valeska's three stacks, Dace's four Harpies and 14,160 gold**. No duplicate
input is sent to force the transition. These intermediate images are retained
as transition evidence, not labelled settled gameplay.

Independent saved-state inspection identifies **Gem as literal hero ID27**,
owner3, at **(14,20)** with **22 Centaurs**, movement0. The live query's field
named `gem` mistakenly reads ID26 and itself says **Elleshar**. That label is
explicitly excluded from all Gem claims; raw logs and a correction receipt are
preserved. The actual saved ID27 name and data support the Gem observation.
No cause for her route choice is inferred.

Orrin remains (20,28), army12/6, with renewed movement **1,560**. Valeska's
movement is1,560; Dace's is1,700. Wood20 and ore15 remain unchanged.

## Earned checkpoints

| Checkpoint | Batch | Bytes | Instances | SHA-256 |
| --- | ---: | ---: | ---: | --- |
| `original/first-earned-highcastle-day-five-held.wasnap` | 10878 | 31801226 | 54 | `4dc727397167dbf3914158099faf4274542c9b841d6ea8246ff3eae6d0872a15` |
| `original/best-earned-highcastle-day-five-intact-garrison.wasnap` | 11331 | 33695611 | 57 | `788b5f57a2c1bc7720f13d1599c609b8e5e1e59256415c2bf4c31b5eebd3132d` |

FIRST saves immediately after the Day 5 result. Each save request is followed
by one advance and a status check proving its actual saved batch, then exactly
40 further advances: FIRST **10878→10918**, BEST **11331→11371**. There is no
input in either interval. Final queue/buttons are zero and the army stays intact.
BEST is the successful settled Day 5 outcome; no loss is promoted.

Independent sparse-container checks cover framing, all saved-global shapes,
all 19 complete canonical JSON/blob hashes and canonical hero/town/resources.
These are not fresh native restores. Future restoration of FIRST or BEST
requires the exact historical modules, full512 including zeros, respectively
**54 or57 ×4,415 globals**, all19 host parts before STEP, then exact40.
No second restore or second game is started in this task.

## Closure and limits

The single restored game uses **1,376/2,400 advances, 6/28 deliberate choices
and 9/12 personally reviewed PNGs**, within the 40-minute guard. Twelve input
edges form five balanced mouse clicks and one balanced Enter pair. All12 edges
and four synthesized moves are consumed and dispatched in order; five hit tests
are counted separately. The board's early count17 is corrected to **16** by
the input audit. No failed/unknown runtime or automatic-review rejection occurs.

Normal QUIT returns native exit0. Root, keeper, independent finite watchdog,
supervisors, game and board watcher join. EOF, gzip CRC/finish/fsync and
nonleaking native receipts pass; all known task PIDs are nonrunning. Weighted
slots **2/3** release, priority clears, and minimum game-sampled free /home is
**3,336,871,936 bytes**. Admission is finite900 with no preemption.

Only this unique note is published with explicit own paths and immediate
strict-SSH pull/push. No production code change, generic fix or new locked-build
claim is made. Foreign WIP and automatic-review rejected actions **and parts**
are preserved. Own input/note recovery patches, per-app entry and sealed evidence
are retained; `result.json` is written last. CPU/FPS are null. Fresh new-save
native restores, A/C/R, input-bearing FULL WARP, browser/Worker input/audio,
renderer parity, quiet performance and distribution gates remain OPEN.

No heavy capture, local WARP, timed benchmark, temporary box or worker spawn.
Box ID/state/expiry/create/delete/stop receipt are all null. Ownership is
released after final sealing and this single-task worker stops.
