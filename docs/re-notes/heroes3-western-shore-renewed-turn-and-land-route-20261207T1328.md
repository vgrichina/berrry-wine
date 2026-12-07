# Heroes III: shore restore, actual Day 4 income and new obelisk inscription

The sole restored original ends Day 3, receives **1,000 gold**, follows a
visible land route and reaches the **previously unvisited Obelisk at (20,28)**.
Its actual inscription dialog confirms copying part of a lost ancient map.
FIRST saves the first new land movement; BEST saves after balanced Enter
accepts that dialog. Both continue at least 40 advances. Orrin retains
12 Pikemen, 6 Archers, 20 wood and owned Highcastle, with **21,500 gold and
455 movement** at the final query. Normal QUIT returns native exit 0.

**The Puzzle Map and a settled adventure-map return remain OPEN.** BEST
retains the post-dialog transition, manager 1/action 7 and the old nine-node
path. PNG08 is the adventure map during that transition, not Puzzle Map
confirmation. No refreshed visited label or per-object visited bit is proved.

This is Windows 98 emulator compatibility engineering through ordinary guest
inspection and balanced mouse/keyboard input. No production code changes.
Evidence: `scratch/runs/heroes3-western-shore-renewed-turn-and-land-route-20261207T1328/`.
Predecessors: [1316 shore earning](heroes3-day3-water-route-and-coastal-object-20261207T1316.md)
and [1300 published source helper](heroes3-scoped-source-custody-and-earned-gameplay-20261207T1300.md).

## Exact original and strict boundary

The preferred input is 1316's original
`original/best-earned-buoy-and-western-shore-landing.wasnap`, **S7839**,
24,933,796 bytes, SHA-256
`886a5771984a4a3c29aa307964c6b8272f5195c224db55c9804cddd5dd1d1ef0`,
earned by publication `381f0506f368888cad2fd67c92f7f358706a8a65`.
The fallback is not used; no second original is opened.

Entry HEAD is that same publication. Historical earning runtime base remains
`18f0750df965492f16adc0e9cef29d26ae1d0cc5`, with original compatibility base
`dd3a0b5b96f9513a40fa590bf02e212da1d59eac`. These identities are not reminted.
The runtime/compiler/media source diff to entry HEAD contains only the
published scoped loader and its focused test. Foreign WIP is excluded from
the retained runtime; the compatibility claim covers Git HEAD at entry.

The published `tools/h3-scoped-git-source.cjs` hash is
`8452643919bd79dbb0c326af847655764e2f58d02f8a3a063208078f9ac40716`.
Actual Node 24 focused checks pass CJS/sync/callback/promise reads, missing/
unpublished/hash/object refusal, explicit-empty Worker inheritance and helper/
compiler scope isolation. Sequential one-blob-at-a-time inspection matches
all **6,152 original OID/size/SHA-256 pins** (107,253,117 bytes). Runtime,
compiler and helper inventories hold metadata only. Every actual source read
is audited; there is no eager source-byte map, mutable fallback or tree copy.

Retained base module:
`46144a11e52cb8ff66f4e37b8ef321ab62c723a285ef89cc06507b257cf25c22`.
Snapshot twin:
`c8965cc377438c2afa120c8964e88dc731bca3ab0d9452076e6d40292c9740f8`.
Both modules, the input save and all 24 media pins match before launch;
media/save match again after shutdown. The proved observer explicitly imports
`node:crypto`, hash
`7f963ce2f5b896d70004d4a4cc633e00ecec8cab3b8ec2762116c3c44150691d`.
Its earlier native fixture and the unchanged input/lifecycle/watchdog fixture
proofs are reused; no new native fixture or compilation is claimed.

Before the first STEP, **all 512 MiB including zeros, all 32 × 4,415 globals
and all 19 host-part digests match**. The first 40 advances reach S7879,
settling Orrin on land at (21,25), movement 0, queue/path empty, 20,500 gold,
20 wood, intact army and owned Highcastle. PNG01 confirms Day 3 and the shore.

## Actual next day and grounded land progress

Balanced left input at the visible End Turn button (726,374) is consumed.
No unused-movement warning appears, so no confirmation Enter is invented.
PNG02 is an early, byte-identical copy of PNG01 before consumption; PNG03
shows the real **Autosaving…** state. Intermediate queries observe AI side 3,
whose resources are kept separate from player income. At S8343 player 0
returns with **1,560 movement and 21,500 gold**, exactly +1,000. PNG04 shows
the actual **Day 4** banner and 21,500 gold. Highcastle and the army persist.

At camera (12,17), consumed hover/click (280,376) grounds the visible Obelisk
at (20,28). PNG05 explicitly says **Obelisk (Not visited)**. The actual offered
destination-first land route is:

`20,28 ← 19,28 ← 18,27 ← 17,26 ← 16,25 ← 17,24 ← 18,24 ← 19,24 ← 20,24`.

Its path-grid cost is **1,105**, within 1,560 movement. Intermediate cells
have object types zero or ordinary path decoration (3), with no guard object.
The visible chest, other objects and enemy boats are not attacked or used.
Balanced M follows this route. At S8441 Orrin first reaches (20,24), arrival
action running, queue zero. The very next request queues FIRST, saved at the
next quiet boundary **S8442**, then continued exactly 40 to **S8482**.
Quiet snapshot eligibility does not imply completed arrival animation.

Orrin reaches (20,28); PNG06 at S8678 still shows arrival. Movement settles
to 455. PNG07 at **S8718** is the actual **Obelisk inscription dialog**:
the hero copies a piece of a lost ancient map and the inscription vanishes.
Balanced Enter is consumed, queue zero at S8722. The next request queues
BEST at **S8723**, without refusal, then continues 40 to **S8763** and a
further 80 to **S8843**. PNG08 shows the intervening adventure-map scene.
The final query retains manager 1/action 7, nine old path nodes, queue zero,
455 movement and the intact resources/army/town. The persistent cached
“Not visited” hover is not claimed as a refreshed post-visit observation.

| Checkpoint | Batch | Bytes | SHA-256 |
| --- | ---: | ---: | --- |
| `original/first-earned-day-four-land-route.wasnap` | 8442 | 25,979,408 | `741bcbd9fef86ef1f437c84d443a8c949cf7acff98c8ee1d3b0d12f40e159007` |
| `original/best-earned-day-four-obelisk-visit.wasnap` | 8723 | 25,767,619 | `89cca47c53dc44a4c4d9090b7e3372dff7d9bb4bc25613b46f493272c9288ae3` |

Independent sparse-container checks verify framing/digests, all 19 host parts,
**40 and 41 instances × 4,415 globals**, and canonical hero position, army,
resources and owned Highcastle. Exact compiler regions and the published
packed-PTE present bit are used. Fresh strict restores of these two new saves
remain OPEN. No additional original is opened for acceptance.

## Custody and publication limits

Admission acquires two weighted slots **1 and 2**, finite **900 seconds**,
live H3 priority and no preemption. The detached custody root/keeper and
independent finite watchdog are ready before admission. Identity, exit,
BOTH EOF and durable-native-receipt gates precede requests and remain checked
while idle. The game has a finite 2,400-second guard. Actual use is
**1,004/1,200 advances, three budgeted move/key choices, four deliberate UI
decisions and 8/8 reviewed PNGs**.

Nine acknowledged commands comprise eight balanced button/key edges and one
explicit mouse move. Ten non-hit-test messages are consumed and dispatched
in order: the renderer also generates a move for the first click. Two hit
tests are separate. An inherited offline audit initially assumed one message
per command and failed `10 != 9`; its retained correction checks the eight
edges separately and preserves both move records. No runtime failed or was
reopened. Matching tuples are not unique enqueue identities.

Normal QUIT returns native exit **0**, queue zero. Root, keeper, launcher,
native supervisors, board watcher and watchdog join; all known task PIDs
are nonrunning, receipts say `leaked:false`, and BOTH EOF/gzip CRC/finish/
fsync checks pass. Both slot FDs close; H3 priority is explicitly cleared
with no further emulator admission needed. Game-sampled free /home stays
above **4,581,404,672 bytes**. Helper RSS/cgroup observations have no timed
performance or historical kill attribution.

Cave1308's CP932/font/GDI/regions/includes and BG1320's Lock predicate remain
foreign-owned; rejected LF blit parts, every other rejection and foreign WIP
remain untouched. No workers are spawned. Only this unique note is committed
with explicit paths and immediate strict-SSH pull/push. No production code
change or new locked-build claim is made. Exact Git identity, foreign diff
(observational, never adopted), own note/input patches and recovery checks
are retained. Per-app record:
`scratch/perf-suite/heroes3_demo/western-shore-renewed-turn-and-land-route-20261207T1328.json`.

**CPU/FPS are null, promotion is refused, and broader release gates remain
OPEN:** new-checkpoint strict restores, Puzzle Map/settled return, A/C/R
equivalence, input-bearing strict FULL WARP, browser/Worker input/audio,
renderer parity, quiet repeated CPU measurement and package/distribution.
No heavy capture, WARP, timed benchmark or temporary box is created: box
ID/state/expiry/create/delete/stop receipt are all null. Evidence ends with
`result.json`, ownership release and this single-task worker stopping.
