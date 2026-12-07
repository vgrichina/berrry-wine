# Heroes III: prepared Highcastle reaches an actual siege; outcome unfinished

The defended Day 4 save restores exactly. Ordinary End Turn, with its movement
warning accepted, triggers Gem's siege of Highcastle: **22 Centaurs against
14 Pikemen behind the Citadel**. Combat progresses to 19 Centaurs and
12 Pikemen, but remains on the attacking side at the finite run limit.
**No victory, safe Day 5, income or completed defense is claimed.**
The prior defended Day 4 BEST remains preferred. Two separate siege saves
preserve the actual battle for a later authorized continuation.

Evidence: `scratch/runs/heroes3-prepared-highcastle-turn-and-defense-outcome-20261207T1344/`.
This is Windows 98 emulator compatibility engineering through ordinary
guest inspection and balanced input. No guest patch, right-button input,
new campaign, heavy capture, benchmark or worker spawn.
Predecessors: [1336 defended Highcastle](heroes3-owned-highcastle-defense-before-next-turn-20261207T1336.md)
and [1332 diagnostic town loss](heroes3-obelisk-map-settle-and-next-land-object-20261207T1332.md).

## Restore and source identity

Input is 1336's `original/best-earned-highcastle-pikemen-and-citadel.wasnap`,
S9545, 30,419,216 bytes, SHA-256
`52d760378de3cf2b88136616e369b8cbc32c20f9f7219a8292bc9c907d1dd9d6`,
earned by `2d30fde7e9d1c565b7cf5939f78c53402890ee31`.
Before STEP the unchanged explicit-crypto observer verifies all **512 MiB
including zero pages, all 47 instances × 4,415 globals, and all 19 canonical
host-part digests covering JSON and blobs**. Forty advances reach S9585.

Exact retained base module SHA-256 is
`46144a11e52cb8ff66f4e37b8ef321ab62c723a285ef89cc06507b257cf25c22`;
snapshot twin is
`c8965cc377438c2afa120c8964e88dc731bca3ab0d9452076e6d40292c9740f8`.
Runtime Git is `18f0750df965492f16adc0e9cef29d26ae1d0cc5`, with original
compatibility base `dd3a0b5b96f9513a40fa590bf02e212da1d59eac`.
Entry HEAD `fc7e3c33b638a35aae5f420e358d7028f3cb4e6f` additionally publishes
BG1320's bare SYSTEMMEMORY Lock bounds change. It is **not byte-identical**
to the earned module; this run makes no current-HEAD module compatibility
claim. The published delta is recorded, and the exact earned runtime is used.
Foreign WIP, including Cave/BG changes and rejected LF actions and parts,
is excluded and preserved.

Published scoped Git loader SHA-256
`8452643919bd79dbb0c326af847655764e2f58d02f8a3a063208078f9ac40716`
passes actual Node 24 CJS, sync/callback/promise, refusal, explicit-empty
Worker inheritance and helper/compiler scope tests. Sequential Git blob
inspection matches all 6,152 source pins. Inventories contain metadata only;
runtime reads are audited individually, without eager helper archives,
mutable fallback or source-tree copies. All 24 media pins and the old input
BEST match again after shutdown. Prior diagnostic S9880 is never resumed.

## Town inspection and actual turn

PNG01 shows Highcastle's Citadel, 14 Pikemen, 18,160 gold and Day 4.
The Hall opens from its visible building. PNG04 shows Archers' Tower and
the other construction cards unavailable after today's Citadel construction.
The town's recruitment strip exposes only Pikemen. Clicks on the town-panel
icon and two visible houses produce no recruitment or hero-hire dialog;
hovering the central house does not identify a Tavern. **Tavern/hero hire
remains unresolved**, and no additional recruitment or purchase is claimed.
This limited inspection must not be presented as proof that no hero exists.

Escape returns to the adventure map at S9951. The visible End Turn button
opens the actual unused-movement warning (PNG08), accepted by balanced Enter.
Gem is observed during the AI turn at (17,22), then (13,20), then (18,18),
where movement is zero. At S10679 PNG09 shows an actual siege, Gem's
22 Centaurs, Catapult and First Aid Tent, and the 14 defending Pikemen
inside the Citadel. The current action belongs to the attacking Catapult.

By S10779 the Centaur stack is 19 with one HP lost on its top creature,
while all 14 Pikemen remain. No human attack or defense command is sent.
By S10921 the defenders fall to 12. PNG10 at S10944 shows the Centaurs
advancing, 19 versus 12, and the explicit status text **“The Magic Arrow
does 20 damage.”** Gem's spell points fall 20 → 15. Combat `finished` remains
0 and the active side remains attacker 0; no player decision is offered
within this window. Town owner remains 0 in the adventure structure, whose
army still says 14: during live combat use the battle stacks (12), not that
unsettled adventure army, for casualty claims. Orrin stays at (20,28),
movement 455, army 12 Pikemen + 6 Archers; player-0 resources stay unchanged.

## Separate siege checkpoints

| Checkpoint | Batch | Bytes | Instances | SHA-256 |
| --- | ---: | ---: | ---: | --- |
| `original/first-actual-highcastle-siege-in-progress.wasnap` | 10740 | 32551532 | 48 | `c7c5ba3ccd6fc9f72690b24b4e901b8a8ceb2586c682bd4e7169469f12155eb8` |
| `original/continuation-highcastle-siege-nineteen-centaurs.wasnap` | 10881 | 32797828 | 51 | `d370980b162d16d60caf27f668a9bae82a6879845445f07128ea6afdf5851eaf` |

Both save at the first next quiet loop top, without refusal. The first is
continued through S10944 (204 advances); the second is continued exactly
40 through S10921, then another 23. The first contains 22 Centaurs/14 Pikemen;
the second contains 19 Centaurs/14 Pikemen, before Magic Arrow's damage.
Independent sparse-container inspection verifies framing, all saved globals,
all 19 parts, own resources, Orrin, town ownership and live battle literals.
Fresh strict restores of these two new saves remain OPEN. A continuation
must prove FULL512 including zeros, all **48 or 51 × 4,415 globals** as
appropriate, and all 19 canonical host parts before STEP, then continue 40.
Neither save replaces 1336's safer BEST. No successful-defense BEST is made.

## Closure and limits

A task-owned launcher initially failed parsing a literal newline before
admission or game spawn. Its closed logs and native exit 1 receipt remain
under `pre-admission-syntax-failure/`; fixing the launcher starts fresh
custody, with no endpoint reuse or second game. The archive's outer wrapper
exit 0 does not erase the actual driver failure. Audit initially over-applied
that expected exit 1 to an outer receipt; its final check distinguishes the
failed driver from successful outer cleanup.

The sole restored game uses **1,399/1,400 advances, nine deliberate choices
(five left clicks, three key pairs, one move), and ten personally reviewed
PNGs**. Sixteen input edges form eight balanced pairs; one explicit move
and five renderer-generated moves give 22 consumed/dispatched messages,
plus five separate hit tests. Final queue/buttons are zero. Normal QUIT
returns native exit 0. Root, keeper, independent finite watchdog, watcher,
supervisors and game all join; BOTH EOF, gzip CRC/finish/fsync and nonleaking
native receipts are verified. Two weighted slots 1/2 release, priority clears,
and sampled minimum free /home is 4,083,064,832 bytes. Admission is finite
900 seconds, no preemption, with a 40-minute game guard.

Only this unique note is published with explicit own paths and immediate
strict-SSH pull/push. No production code change or new locked-build claim.
Own input/note patches and recovery checks are retained; result metadata is
sealed last. Per-app entry:
`scratch/perf-suite/heroes3_demo/prepared-highcastle-turn-and-defense-outcome-20261207T1344.json`.
CPU/FPS are null. Completed defense, day income, Tavern/hero hire, new-save
strict restores, current-HEAD module restoration, A/C/R, input-bearing FULL
WARP, browser/Worker input/audio, renderer parity, quiet CPU and distribution
remain OPEN. No temporary box is created: ID/state/expiry/create/delete/stop
receipt are all null. Ownership is released and this single-task worker stops.
