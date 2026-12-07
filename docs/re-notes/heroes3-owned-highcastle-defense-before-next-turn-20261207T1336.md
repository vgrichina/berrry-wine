# Heroes III: Day 4 Highcastle garrison and Citadel prepared

Highcastle now has **14 Pikemen in its garrison and a newly built Citadel**.
Recruitment costs 840 gold; construction costs 2,500 gold and 5 ore.
Day 4 remains unadvanced, Highcastle remains owner 0, and Orrin retains
12 Pikemen + 6 Archers at (20,28), movement 455. Final resources are
**18,160 gold, 20 wood and 15 ore**. The new preferred BEST is S9545,
continued exactly 40 advances through S9585 before normal QUIT, native exit 0.

Evidence: `scratch/runs/heroes3-owned-highcastle-defense-before-next-turn-20261207T1336/`.
This is Windows 98 emulator compatibility engineering through ordinary
guest inspection and balanced mouse/keyboard input. No production code,
guest patch, new campaign, End Turn, combat, heavy capture or benchmark.
Predecessors: [1332 Puzzle Map and unsafe turn diagnostic](heroes3-obelisk-map-settle-and-next-land-object-20261207T1332.md)
and [1328 Day 4 earning](heroes3-western-shore-renewed-turn-and-land-route-20261207T1328.md).

## Exact restoration and source custody

The sole restored original is 1332's preferred
`original/first-earned-obelisk-puzzle-map.wasnap`, **S8884**, 26,213,121 bytes,
SHA-256 `f64493dbf722d10fae0dea6c355265d2e03ac6e24e4e964ba7a89668703563e4`,
earned by publication `aee54b2a4955d7a88c2b3f37c9a9ac425487560f`.
Its canonical literals are Orrin (20,28), movement 455, army 12/6;
21,500 gold, 20 wood, 20 ore; Highcastle owner 0 with empty garrison.
The later S9880 town-loss diagnostic is never resumed. Prior FIRST and BEST
remain unchanged.

Before STEP the explicitly imported `node:crypto` observer proves **all
512 MiB including zeros, all 42 instances × 4,415 globals, and all 19
canonical host-part digests covering JSON and blobs**. The first 40 advances
reach S8924. Retained exact base module SHA-256 is
`46144a11e52cb8ff66f4e37b8ef321ab62c723a285ef89cc06507b257cf25c22`;
snapshot twin is
`c8965cc377438c2afa120c8964e88dc731bca3ab0d9452076e6d40292c9740f8`.
Runtime Git remains `18f0750df965492f16adc0e9cef29d26ae1d0cc5`, with original
compatibility base `dd3a0b5b96f9513a40fa590bf02e212da1d59eac`.
Entry HEAD `198af97a0e8d96056e6bc1b0757d77ff4b06942c` differs in runtime/
compiler paths only by the published scoped loader and its focused test.

Published loader SHA-256
`8452643919bd79dbb0c326af847655764e2f58d02f8a3a063208078f9ac40716`
passes actual Node 24 CJS/sync/callback/promise, refusal, explicit-empty
Worker inheritance and helper/compiler scope checks. Sequential one-blob
inspection matches all **6,152 source pins**, 107,253,117 bytes. Source
inventories are metadata only; runtime reads are individually audited.
There is no eager source archive, mutable fallback or source-tree copy.
All 24 media pins and the input save match again after shutdown.
Unchanged native input/observer/lifecycle/watchdog fixture proofs are reused,
not relabelled as fresh tests. Foreign work is excluded from the runtime.

## Ordinary town interaction and defensive result

Balanced left input at the Puzzle Map's visible checkmark (702,554) closes
it. S9028 has action -1, queue 0; old nine-node path storage remains.
The Highcastle portrait (770,228) selects the town and recenters its camera
to (9,9). A second click leaves the adventure view selected; balanced Enter
opens the actual town screen. PNG03 shows no garrison, income 1,000/day,
and 14 Pikemen available.

Clicking the actual Guardhouse (330,145) opens Recruit Pikemen. PNG04 gives
14 available, cost 60 each. The visible maximum button (309,345) selects
14 for **840 gold**, explicitly reviewed in PNG05. Clicking the enabled
recruit button (386,345) purchases them. At S9352 the canonical Highcastle
army changes from empty to **14 type-0 Pikemen**, and gold falls
21,500 → 20,660. FIRST is requested immediately after this verified result,
saves at quiet **S9353**, and execution continues beyond 40 advances.

The actual hall (120,280) opens construction. PNG06 shows green Citadel,
Brotherhood of the Sword, Blacksmith, Marketplace, Mage Guild Level 1,
upgraded Guardhouse and Archers' Tower cards; other cards carry unavailable
markers. Selecting Citadel opens PNG07: all prerequisites met, cost
**2,500 gold + 5 ore**, defensive keep/terrain obstacles and 50% increased
base creature growth. Balanced Enter builds it. PNG08 shows the new moat,
the 14-unit garrison and growth indicator 14 → 21. Canonical resources
independently fall to **18,160 gold and 15 ore**; wood stays 20.

BEST is requested after this new meaningful result, saves quietly at
**S9545**, and continues exactly 40 advances through **S9585**. Queue and
buttons are zero. Town selection is sentinel 255, so safeState correctly
returns null selected hero; independent saved literal reads prove Orrin's
unchanged position, movement and 12/6 army. No other unit recruitment,
hero hire, garrison transfer or building purchase is claimed.

## Strategic limit and next continuation

Read-only inspection of the original S8884 guest hero structures places
**Gem, hero ID 27, owner 3, at (20,25), movement 0**, with one **22-unit
stack, raw creature type 14**. This is saved-state evidence, not newly
observed enemy pixels. The predecessor's actual next-turn capture proves
the previously empty town was endangered. Orrin is remote at (20,28),
while Highcastle is (18,17); no return route affordable within 455 movement
was established. No blind chest route or guard attack is attempted.

The prepared defense has not been tested against Gem. Citadel construction
and 14 defenders establish a real improvement, not a proven survivable
turn. **End Turn remains unissued.** Enemy combat strength/effects, hero hire
and remaining town options need ordinary review before risking this save.
No battle or safe-next-day result is claimed.

| Checkpoint | Batch | Bytes | Instances | SHA-256 |
| --- | ---: | ---: | ---: | --- |
| `original/first-earned-highcastle-pikemen-garrison.wasnap` | 9353 | 29,748,003 | 47 | `4dd2837901b037b74aaa6359b37b28ec04c5ceb8aaed5b660af90643a0cd13d2` |
| `original/best-earned-highcastle-pikemen-and-citadel.wasnap` | 9545 | 30,419,216 | 47 | `52d760378de3cf2b88136616e369b8cbc32c20f9f7219a8292bc9c907d1dd9d6` |

Independent sparse-container checks cover framing, all saved globals,
all 19 host parts, canonical Orrin army/movement/resources and Highcastle's
14-unit garrison. Fresh strict restores of these two new saves remain OPEN.
A future authorized continuation must prove full 512 MiB including zeros,
**all 47 × 4,415 globals and all 19 canonical host parts before STEP**,
using the exact modules and scoped source loader, then continue 40.

## Closure and limits

Two weighted slots **2 and 3** are acquired with finite 900-second admission,
live Heroes priority and no preemption. Detached custody and independent
finite watchdog are ready before admission. Priority is cleared once no
further admission is needed. The single original uses **701/1,200 advances,
10 deliberate choices and 8/8 personally reviewed PNGs**. The inherited
driver's narrow counter records two key choices and excludes eight left
click decisions; both counts are retained truthfully. Twenty acknowledged
input edges form ten balanced pairs; all are consumed and dispatched in
order. Seven renderer-generated mouse moves produce 27 non-hit-test
messages; eight hit tests are separately counted. No explicit move command
is sent, and final queue/buttons are zero.

Normal QUIT returns native exit 0. Root, keeper, supervisors, watchdog,
board watcher and native game join. BOTH EOF, gzip CRC/finish/fsync and
nonleaking native receipts pass; all known task PIDs are nonrunning and
both slots release. Game-sampled minimum free /home is **4,260,687,872 bytes**.
Exact Git identities, source audit, observational foreign diff, own input/
note patches and recovery checks are retained; `result.json` is written last.

Only this unique note is published with explicit own paths and immediate
strict-SSH pull/push. No production code changes or new locked-build claim.
Cave1308, BG1320, all other foreign WIP, and automatic-review rejected
actions **and parts** remain untouched. No agents or workers are spawned.
Per-app entry:
`scratch/perf-suite/heroes3_demo/owned-highcastle-defense-before-next-turn-20261207T1336.json`.
CPU/FPS are null; broader release gates remain OPEN, including fresh-save
strict restores, input-bearing strict FULL WARP, A/C/R, browser/Worker
input/audio, renderer parity, quiet CPU measurement and distribution.
No temporary box is created: box ID/state/expiry/create/delete/stop receipt
are all null. This single-task worker releases ownership and stops.
