# Heroes III: strict purchased-boat restore, embark and Flotsam reward

The single restored original **boards the purchased boat**, ends Day 2 normally,
sails a grounded water route and collects **10 wood + 500 gold** from Flotsam.
It saves FIRST and BEST, continues 40 advances after each, and normally QUITs.
This is Windows 98 emulator compatibility engineering through ordinary guest
inspection and balanced input. No production code changes are made.

Evidence: `scratch/runs/heroes3-earned-boat-save-restore-and-water-route-20261207T1312/`.
The predecessor is [1300's published source-custody and earned-gameplay note](heroes3-scoped-source-custody-and-earned-gameplay-20261207T1300.md).

## Identity and strict restoration

The preferred input is the retained original
`original/best-shipyard-boat-and-town-hall-day-income.wasnap`, **S6713**,
24,148,067 bytes, SHA-256
`b26af254a80b44c510e9ad90b49d97dacc156714df3ed45684f169c7b191cec2`.
The S6362 purchase-only save is preserved as fallback and is not loaded.

Entry HEAD is `c0bedd47b47124532680de0fa1498f315e87689b`.
The actual earning runtime inventory remains based at
`18f0750df965492f16adc0e9cef29d26ae1d0cc5`, with the original 1260 compatibility
identity `dd3a0b5b96f9513a40fa590bf02e212da1d59eac` retained. These historical
identities are not reminted. Before launch, the Git diff from that runtime base
to entry HEAD contains only the newly published scoped loader and its focused
test. All pre-existing runtime/compiler/media source paths are unchanged;
foreign working-tree changes are excluded. This establishes compatibility with
**entry HEAD**, not an unbounded claim about later commits or foreign WIP.

The retained base module has SHA-256
`46144a11e52cb8ff66f4e37b8ef321ab62c723a285ef89cc06507b257cf25c22`;
its snapshot twin is
`c8965cc377438c2afa120c8964e88dc731bca3ab0d9452076e6d40292c9740f8`.
Both modules, the save and all 24 original media pins match before launch;
the media and input save match again after shutdown. No media or source-tree
copy is created. Recovery uses the predecessor's retained modules and Git
objects referenced by the run's source metadata.

The published `tools/h3-scoped-git-source.cjs` matches its published hash
`8452643919bd79dbb0c326af847655764e2f58d02f8a3a063208078f9ac40716`.
Its actual Node 24 focused checks pass for CJS, sync/callback/promise reads,
absent/unpublished/hash/object refusal, explicit-empty Worker options, and
compiler/helper isolation. Runtime and helper source configurations carry
metadata only; requested blobs are checked lazily. All **245 actual read
records** match their original object IDs, sizes and SHA-256 pins. Helpers use
only the restricted five-file closure, without mutable-source fallback or an
eager 6,152-blob map. This task reuses the already proved observer and ordinary
input/lifecycle fixtures; it does not claim another native input fixture run
or a new compilation. The observer changes only its verified twin output path
and explicitly imports `node:crypto`.

Before the first STEP, the observer compares **all 512 MiB including every zero
page, all values of 21 × 4,415 globals, and all 19 host-part digests**. All pass
at S6713. After 40 advances, S6753 still has player 0's Orrin at **(22,21)**,
**1,560 movement, 19,000 gold, 10 wood, 12 Pikemen and 6 Archers**, with owned
Highcastle and the boat visible in reviewed PNG01.

## Grounded embark and water interaction

At camera origin **(13,13)**, consumed hover at **(376,280)** identifies the
boat at **(24,21)**. Balanced left input offers the actual path
`24,21 ← 23,22`; PNG02 shows the green route and Boat label. Balanced **M**
follows it. The game first moves onto shore tile (23,22), then reaches boat
tile (24,21) at S6867. The next request queues FIRST, saved at the first quiet
loop top **S6868**. That boundary still carries the embark animation/action 7
and 1,419 movement; after **40 advances**, S6908 has the fully settled sailing
hero, **zero movement**, empty path and input queue, unchanged resources/army,
and newly revealed shore. A quiet snapshot boundary is not equated with a
completed gameplay animation.

The existing End Turn button at **(726,374)** advances to Day 3 without a
warning, since Orrin has no movement left. At S7094 player 0 already has
**1,500 movement and 20,000 gold**, another 1,000 town income. The Day 3
transition still delays input consumption: the balanced hover/click for
Flotsam remains queued at S7124. No further input is sent until the queue drains.
After 100 advances, S7224 has queue zero and the actual offered water path:

`25,24 ← 24,23 ← 24,22`.

Camera **(15,13)** maps reviewed hover **(344,376)** to **(25,24)**. PNG05
labels it **Flotsam** and shows the green path. Saved/live tile inspection
records object type 29 on water terrain 8; the intermediate cells are clear
water. Balanced M follows the route. Orrin reaches **(24,23)** and interacts
with the adjacent object; PNG06 is the real reward dialog showing **10 wood
and 500 gold**. Balanced Enter accepts it. S7412 has **20 wood, 20,500 gold,
1,159 movement**, unchanged 12/6 army and owned Highcastle. The next request
queues BEST, completed at **S7413**, then continues 40 advances to S7453.
The final reviewed PNG07 shows Day 3, the sailing hero and retained rewards;
the path and input queue are empty. Flotsam type changes **29 → 0**.

| Checkpoint | Batch | Bytes | SHA-256 |
|---|---:|---:|---|
| `original/first-earned-embark.wasnap` | 6868 | 24,256,391 | `4a9c50287e05357f0c169c5a473845c7b5280f7c8608c6f65dcaa1196774ae72` |
| `original/best-earned-water-flotsam-wood-and-gold.wasnap` | 7413 | 24,892,948 | `dcb2aba6a8ace05e85b5f9ab6e7015ec16670ba875532c0cdcd82796adb57830` |

Independent sparse-container checks verify framing/digests, all 19 saved host
parts, **22 and 31 instances respectively**, every row's 4,415 globals, and
canonical saved guest literals including positions, army, resources, town
ownership and Flotsam removal. They use the predecessor's exact compiler
regions and published packed-PTE present bit. They do not claim a fresh strict
restore of either new save; that gate stays OPEN. No second original is opened.

## Custody and limits

Two weighted slots **2 and 3** are acquired through finite **900-second**
admission, with live H3 priority and no preemption. The detached keeper's
independent finite watchdog acknowledges readiness before admission. Native
identity/start-token, durable-receipt, exit and BOTH EOF gates are installed
before requests and checked while idle. The game has its own 2,400-second
guard. Actual use is **740/1,200 advances, 6/18 choices and 7/8 reviewed PNGs**.
All **15 acknowledged input edges** are consumed and dispatched in order and
balanced; ordered tuple evidence is not claimed as a unique enqueue identity.
The game normally QUITs native exit **0**, input queue zero.

The root, keeper, launcher, native supervisors, board watcher and independent
watchdog are joined. All known task PIDs are nonrunning, native receipts say
`leaked:false`, and BOTH EOF/gzip CRC/finish/fsync checks pass. Both slot FDs
close. The board explicitly clears H3 admission priority for waiting BG/D2.
Minimum game-sampled free /home is **4,817,350,656 bytes**. Helper RSS samples
span **57,593,856–75,923,456 bytes**, observational only. Scope-local OOM-kill
count **5** and `user.slice` aggregate **59** are unchanged; no historical kill
is attributed. A run-local preparation syntax error is corrected before any
custody/game launch; no failed emulator endpoint exists or is reused.

Foreign BG1296, Cave1308 Japanese/font/regions/helpers/includes and rejected LF
blit work, earlier failed scopes and rejected actions **and parts** remain
untouched. No workers are spawned. Only this unique note is committed, with
explicit own paths and immediate strict-SSH pull/push; no code/build change is
claimed. The unique per-app record is
`scratch/perf-suite/heroes3_demo/earned-boat-save-restore-and-water-route-20261207T1312.json`.

**CPU/FPS are null, promotion is refused, and broader release gates remain
OPEN**: new-checkpoint strict restores, A/C/R equivalence, input-bearing strict
FULL WARP, browser/Worker input/audio, renderer parity, quiet repeated CPU
measurement and package/distribution qualification. No heavy capture, local
WARP, timed benchmark or temporary box is created. Box ID/state/expiry/create/
delete/stop receipt are all null. Evidence ends with `result.json`, ownership
release and this single-task worker stopping.
