# Heroes III: coastal preparation survives Day 6; Highcastle upgrades its Archers’ Tower

One ordinary End Turn returns to **Day 6**, player0, with **Highcastle owner0
and all player armies intact**. Income is **1,000 gold:13,260→14,260**.
Highcastle then builds the actual **Upg. Archers’ Tower**, whose reviewed
dialog says all prerequisites are met and enables Marksman recruitment.
Construction costs **1,000 gold,5 wood,5 ore**. Final resources are
**13,260 gold,10 wood,5 ore**. Existing Archers are not converted to Marksmen.
No battle occurs, and no victory or cause for the AI’s route is inferred.

Evidence: `scratch/runs/heroes3-prepared-day-six-and-town-development-20261207T1460/`.
Ordinary read-only guest inspection and balanced guest input are Windows98
emulator compatibility engineering. Read the [1448 legal split](heroes3-legal-split-army-and-full-state-gameplay-20261207T1448.md),
[1428 construction](heroes3-owned-highcastle-building-and-army-growth-20261207T1428.md),
[1384 turn](heroes3-valeska-reinforced-highcastle-defense-20261207T1384.md),
[1416 loss](heroes3-orrin-field-battle-and-settled-outcome-20261207T1416.md),
[1404 western route](heroes3-day5-safe-land-route-and-earned-progress-20261207T1404.md),
and applicable game/input/snapshot documentation. Earlier checkpoints and loss
diagnostics remain unchanged; no closed1400 endpoint or old finalizer is used.

## Exact original and full initial gate

The sole restored original is1448 FIRST, actual full path:
`scratch/runs/heroes3-legal-split-army-and-full-state-gameplay-20261207T1448/original/first-earned-three-harpies-to-valeska-one-with-dace.wasnap`.
It is **S13094**, **37,954,590 bytes**, SHA256
`f50e8cc595fc18262722d9e15843d0812692a52a363a730659b95c474459c9c1`.

Before STEP, actual historical `armRunLoop/onRestored` verifies **all512MiB,
including every zero page**, **all65 instances×4,415 mutable globals**, and
**all19 complete canonical JSON values and every byte of every blob**.
The observer calls actual `registry.get(id).save(ctx)` for every part, finishes
all serializers, and only then compares. This passes before diagnostic resets
or future input. Exactly40 input-free advances reach **S13134**.
The fresh native control uses the historical registry/codec/actual onRestored:
a changed run-loop apiCount with unchanged empty standard DIGS fails before
STEP; the intact retained payload passes. Both execute zero steps and serialize
all19 before comparing. The1440 standard-DIGS shortcut is not used.

Historical earning runtime Git is `18f0750df965492f16adc0e9cef29d26ae1d0cc5`,
original compatibility base `dd3a0b5b96f9513a40fa590bf02e212da1d59eac`.
Exact base module SHA256:
`46144a11e52cb8ff66f4e37b8ef321ab62c723a285ef89cc06507b257cf25c22`;
snapshot twin:
`c8965cc377438c2afa120c8964e88dc731bca3ab0d9452076e6d40292c9740f8`.
Entry HEAD is1448 publication `be035a01ed198a9bed695c708a91e1d4ba8a6a08`.
There is no current CP932 HEAD module claim or reminted provenance.
Published low-resident Git loader native FD/descriptor/refusal, explicit-empty
Worker and compiler/helper isolation checks pass. All6,152 source pins and
256 actual reads match recorded Git identities. All24 media pins and the input
save match before/after. Node is v24.22.1. Git is the source archive; no source
tree or media copies are made. Foreign runtime WIP is recorded and not loaded.

## Coastal preparation, turn and actual construction

PNG01 corroborates Day5 Highcastle’s armies: Valeska13 Archers,14 Pikemen,
32 Troglodytes,3 Harpies; Dace1 Harpy. Closing town produces PNG02’s black
transition. Ordinary advances finish loading. An early interface click at
(709,194) leaves Dace selected; PNG03 shows the map. The actual Orrin portrait
(640,228) is selected; PNG04 still shows the pending transition/selection.
Further advances drain the input and select Orrin at(21,24),movement396.
No duplicate selection is sent while that input is pending.

The initial grid is stale from another selection and is not used for movement.
Fresh ordinary hover(304,312), with camera origin(12,16), produces packed tile
**(21,25)**, action1 and a refreshed grid: **reachable1,cost100**. Directly east
(22,24) and(22,25) are water terrain8,unreachable0. PNG05 shows the actual coast
and the ordinary movement cursor. A balanced click offers exactly one node
(21,25); only after reading that path does balanced M execute it.
AtS13506 Orrin is **(21,25),movement296**,path0,destination−1/−1,army12/6,
queue/buttons0. FIRST is requested immediately and preserves the pre-turn state.
This is land movement onto the coastal tile, not a boat or water-crossing claim.

The explicit strategic choice is to keep Orrin on that reachable coastal tile,
away from the earlier western loss route, while retaining Highcastle’s stronger
garrison. This does not establish safety in advance. The visible End Turn control
opens PNG06’s movement warning; its reviewed checkmark confirms the sole turn.
AtS14025 Gem is(17,24),destination(20,28); later she is(19,28),movement0,
22 Centaurs. No cause for her route is proved. At **S14365**, player0 has
returned, Orrin remains owner0 at(21,25),movement1560,army12/6, and gold14,260.
Highcastle remains owner0,garrisonValeska1,visitingDace82,with all armies intact.
No battle modal or initialized combat stacks occurs in the sampled observations.
BEST is requested immediately. PNG07 explicitly shows **Day6** and14,260 gold.

Town portrait(770,228),balanced Enter and250 ordinary advances open Highcastle.
Hall(120,280) yields PNG08: **Upg. Archers’ Tower is green**. Selecting its
visible card(300,389) yields PNG09: **all prerequisites met**,Marksman recruitment,
**5 wood/5 ore/1,000 gold**. The visible handshake(279,502) builds it.
AtS14756 resources are **10 wood,5 ore,13,260 gold**; all other resource counters
and all player troop counts are unchanged. The development checkpoint is
requested immediately. PNG10 shows the new upgraded tower and intact armies.
Independent saved-town comparison records changed bytes at offsets2,331,332,340;
these raw differences are retained without guessing undocumented flag names.
No unit recruitment, creature conversion, second construction or further turn occurs.

## Earned checkpoints and closure

| Save under `original/` | Batch | Bytes | Instances | SHA256 |
| --- | ---: | ---: | ---: | --- |
| `first-earned-coastal-step-pre-turn.wasnap` | 13507 | 38592655 | 66 | `7741d59d131a3848feb58e43dbcf2d3d51fc097469abf1a2872295e3a6894e52` |
| `best-earned-day-six-income-intact-armies.wasnap` | 14366 | 38533554 | 70 | `41804f563d80b02a2447ffeb29b0ba19ea45eaaaf561f01bc492fdbb2a60e7d6` |
| `earned-day-six-upgraded-archers-tower.wasnap` | 14757 | 41750505 | 75 | `be2bd1087948b802cc308eb8df17acc537fdada04b0ebe3f686e1c6ed2b810f4` |

Each request is followed by one advance and snapshot-status proving its actual
quiet save, then exactly40 input-free advances to13547/14406/14797. Container
inspection verifies full512 framing, every saved-global shape, all19 full
canonical JSON/blob hashes, and literal armies/town/resources. These are original
continuations and offline checks. Fresh native restores of the new saves remain
**OPEN**; no second original is admitted. Future restore requires the exact
historical modules, full512 including zeros, the listed instance count×4,415,
all19 parts before STEP, then exact40. The final development save is the latest
healthy recovery candidate; the separately named BEST preserves the second
meaningful consequence, intact Day6 income.

The sole game uses **1,703/1,800 advances,13/18 choices,10/10 personally reviewed
PNGs**, within40minutes. Twenty-four balanced edges plus one explicit hover
are consumed/dispatched in order; final queue/buttons0. Normal QUIT returns0.
Root,keeper,independent tested finite watchdog,supervisors and board watcher
join; EOF/gzipCRC/fsync and all known process closure checks pass. Weighted
slots1/2 release, priority clears, and no further admission occurs. Finite900
admission honors live latest-Heroes priority,global3 weighted slots,no preemption.
Minimum game-sampled free/home is **1,861,431,296 bytes**.

No causal emulator defect or generic production fix is established; no new
locked-build claim is made. Only this unique note is committed by explicit path
and immediately strict-SSH pull/pushed. Own script/note recovery patches and
per-app entry are retained; result.json is last. CPU/FPS are null. A/C/R,
input-bearing FULL WARP,browser/Worker input/audio,renderer parity,quiet
performance,new-save native restores and battle survival remain OPEN.
No heavy capture,WARP,benchmark,worker spawn or temporary box occurs:
boxID/state/expiry/create/delete/stop receipt are all null. All foreign WIP and
automatic-review rejected actions **and parts**,including LF20320 and
Disciples1380 closeout,remain untouched. Ownership is released and this single
task worker stops after sealing.
