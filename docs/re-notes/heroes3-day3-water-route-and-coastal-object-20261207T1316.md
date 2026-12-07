# Heroes III: strict sailed-save restore, buoy morale and western shore landing

The single restored original **visits an unvisited Buoy**, receives the actual
morale dialog, then **disembarks on the western shore at (21,25)**. FIRST and
BEST are saved at quiet boundaries and each continues at least 40 advances.
Orrin retains 12 Pikemen, 6 Archers, 20 wood and 20,500 gold; Highcastle stays
player owned. The game normally QUITs with an empty input queue.

This is Windows 98 emulator compatibility engineering through ordinary guest
inspection and balanced mouse/keyboard input. No production code is changed.
Evidence: `scratch/runs/heroes3-day3-water-route-and-coastal-object-20261207T1316/`.
The predecessor is [1312's published earned sailing note](heroes3-earned-boat-save-restore-and-water-route-20261207T1312.md),
published as `4626fa385a063a006be9d780e2d50d9702aad217`.

## Exact source and restored identity

The preferred input is the predecessor's original
`original/best-earned-water-flotsam-wood-and-gold.wasnap`, **S7413**,
24,892,948 bytes, SHA-256
`dcb2aba6a8ace05e85b5f9ab6e7015ec16670ba875532c0cdcd82796adb57830`.
No fallback or second original is opened.

Entry HEAD is `59418129237f921cdbfb0382755e21c2ea72bb48`. The actual earning
runtime base remains `18f0750df965492f16adc0e9cef29d26ae1d0cc5`, with the
historical original compatibility base
`dd3a0b5b96f9513a40fa590bf02e212da1d59eac`. These identities are not reminted.
The runtime/compiler/media source diff to entry HEAD contains only the
published scoped loader and its focused test. Thus the retained runtime is
compatible with **entry HEAD**; foreign working-tree changes and subsequent
commits are outside that claim.

Before any original/fixture, sequential one-blob-at-a-time Git inspection
matches all **6,152 original OID/size/SHA-256 pins** (107,253,117 bytes total).
Only metadata is retained in runtime/compiler/helper configurations. The
published `tools/h3-scoped-git-source.cjs` hash remains
`8452643919bd79dbb0c326af847655764e2f58d02f8a3a063208078f9ac40716`.
Actual Node 24 focused checks pass CJS, sync/callback/promise reads, missing/
unpublished/hash/object refusal, explicit-empty Worker inheritance and scope
isolation. All **247 original source read records** match their original pins.
The helper closure remains restricted to its five proved files. There is no
eager source-byte map, source-tree copy, mutable-source fallback or foreign
code adoption. Publication reads receive the same audit.

The retained base module remains
`46144a11e52cb8ff66f4e37b8ef321ab62c723a285ef89cc06507b257cf25c22`;
its snapshot twin remains
`c8965cc377438c2afa120c8964e88dc731bca3ab0d9452076e6d40292c9740f8`.
Both modules, the input save and all 24 original media pins match before
launch; the media/save match again after shutdown. The proved observer
explicitly imports `node:crypto` and only changes its twin output path from
the original proof. The actual observer hash is
`7f963ce2f5b896d70004d4a4cc633e00ecec8cab3b8ec2762116c3c44150691d`.
The existing observer/input/lifecycle/watchdog fixture proofs are reused;
this task does not claim another native fixture or compilation.

Before the first STEP, **all 512 MiB including zeros, all 31 × 4,415 global
values, and all 19 host-part digests** match at S7413. After 40 advances,
S7453 has Orrin at (24,23), Day 3, movement 1,159, unchanged resources/army,
owned Highcastle, empty path and input queue. Reviewed PNG01 confirms the
sailing scene and visible nearby objects.

## Grounded Buoy and coastal interaction

At camera origin **(15,15)**, consumed hover/click **(312,408)** identifies
**Buoy (Not visited)** at **(24,27)**. PNG02 shows the green water route:

`24,27 ← 24,26 ← 24,25 ← 24,24`.

The intermediate cells are clear water. Balanced M follows the actual offered
route. Orrin reaches (24,26) and interacts with the adjacent Buoy. Reviewed
PNG03 at S7643 is the real dialog confirming the men are on course and their
morale increases. Balanced Enter accepts it; queue zero is checked at S7647.
The very next request queues FIRST, saved at **S7648**, with no refusal.
The game continues through **S7688**, exactly FIRST +40. PNG04 is from S7687;
the extra advance and state query explicitly establish the full +40 boundary.
The settled state has movement 759, empty path/action/queue and intact resources.
No numeric morale modifier beyond the dialog is claimed.

The newly revealed western shore is then inspected. At camera **(15,18)**,
consumed hover/click **(216,248)** offers a three-node landing route to the
visible shore **(21,25)**:

`21,25 ← 22,26 ← 23,26`.

PNG05 shows the anchor cursor and green path. The intermediate tiles are clear
water and the landing tile has no guard object. Balanced M follows this route.
At S7838 Orrin reaches (21,25) while the arrival action is still running.
The next request queues BEST, saved at the first quiet boundary **S7839**.
It then continues **40 advances to S7879**. PNG06 shows Orrin mounted on land
and the empty boat beside the shore; the settled state has **zero movement,
empty path/action/input queue**, intact army and unchanged resources.

A quiet save is not equated with finished gameplay animation: BEST contains
559 movement during arrival, while its +40 continuation completes disembark
and consumes the remaining movement. No End Turn is needed for this task.
The visible Shipwreck, green boat and previously visited Flotsam are not used.

| Checkpoint | Batch | Bytes | SHA-256 |
|---|---:|---:|---|
| `original/first-earned-buoy-morale.wasnap` | 7648 | 24,841,721 | `512b6f28ef7e1da6f4aa6c79e2c5aa68c6e42b5978e67f924b258cf6a116e321` |
| `original/best-earned-buoy-and-western-shore-landing.wasnap` | 7839 | 24,933,796 | `886a5771984a4a3c29aa307964c6b8272f5195c224db55c9804cddd5dd1d1ef0` |

Independent sparse-container checks verify framing/digests, all 19 host parts,
both saves' **32 instances × 4,415 globals**, and canonical hero position,
army, player resources, owned Highcastle and removed prior Flotsam. Exact
compiler regions and the published packed-PTE present bit are used. A fresh
strict restore of either new checkpoint remains OPEN; no second game is opened.

## Custody and publication

Two weighted slots **1 and 2** are acquired with finite **900-second**
admission, live H3 priority and no preemption. The detached custody root,
keeper and independent finite watchdog are used; watchdog readiness precedes
admission. Exit/BOTH EOF/native-receipt/PID-start-token gates are installed
before requests and remain checked while idle. The original has a 2,400-second
guard. Actual use is **466/1,200 advances, 5/18 choices and 6/8 reviewed PNGs**.
All **12 input edges** are acknowledged, consumed, dispatched in order and
balanced; matching tuples are not claimed as unique enqueue identities.
Normal QUIT returns native exit **0**, queue zero.

The root/keeper/launcher/native supervisors/board watcher/watchdog are joined;
all known task PIDs are nonrunning, native receipts say `leaked:false`, and
BOTH EOF/gzip CRC/finish/fsync checks pass. Both slot FDs close. H3 priority
is explicitly cleared, with no further emulator admission needed. Minimum
game-sampled free /home is **4,744,437,760 bytes**. Helper RSS spans
**69,320,704–75,350,016 bytes**, observational only. Scope-local OOM-kill **5**
and `user.slice` aggregate **59** are unchanged; no historical kill is attributed.

Cave1308 regions/includes/CP932/GDI/fonts, BG1296's reverted candidate,
all foreign WIP and prior failed/rejected actions **and parts** remain untouched.
No workers are spawned. Only this unique note is committed with explicit
paths and immediate strict-SSH pull/push. No production code changes, new
build or performance measurements are claimed. The unique per-app record is
`scratch/perf-suite/heroes3_demo/day3-water-route-and-coastal-object-20261207T1316.json`.

**CPU/FPS are null, promotion is refused, and broader release gates remain
OPEN**: new-checkpoint strict restores, A/C/R equivalence, input-bearing strict
FULL WARP, browser/Worker input/audio, renderer parity, quiet repeated CPU
measurement and package/distribution qualification. No heavy capture, local
WARP, timed benchmark or temporary box is created. Box ID/state/expiry/create/
delete/stop receipt are all null. Evidence ends with `result.json`, ownership
release and this single-task worker stopping.
