# Heroes III: legal split gives Valeska three Harpies and leaves Dace one

Ordinary town UI successfully transfers **3 Harpies to Valeska**, leaving
**1 Harpy with Dace**. Valeska keeps **13 Archers, 14 Pikemen and
32 Troglodytes**. Day5 Highcastle remains owner0, Valeska in garrison and
Dace visiting. Resources remain **13,260 gold, 15 wood, 10 ore**, with all
seven resource counters unchanged. Orrin stays at(21,24), movement396,
with12 Pikemen/6 Archers. All other observed hero/town fields remain unchanged.

Evidence: `scratch/runs/heroes3-legal-split-army-and-full-state-gameplay-20261207T1448/`.
Read-only guest inspection and balanced ordinary input here are Windows98
emulator compatibility engineering. The [1440 limitation](heroes3-town-army-transfer-and-prepared-defense-20261207T1440.md),
[1428 BEST](heroes3-owned-highcastle-building-and-army-growth-20261207T1428.md),
[1372 hiring](heroes3-tavern-recruitment-and-stronger-town-defense-20261207T1372.md)
and applicable game/input/snapshot documentation were read. Safe1428/1392
checkpoints and1416 loss remain unchanged. No forced calls, guest patch,
right-button input, EndTurn, attack or second Day5 building is used.

## Full initial gate, before gameplay

The single original restores the unchanged1428 BEST:
`scratch/runs/heroes3-owned-highcastle-building-and-army-growth-20261207T1428/original/best-earned-highcastle-tower-and-thirteen-archers.wasnap`,
**S12995**, **37,690,186 bytes**, SHA256
`3e4665a1003cdc0ff54372c5240e95f753de1a0bf34a1918b7acb7528ac9ef06`.

The run-owned observer replaces1440's incomplete DIGS-based gate. It wraps
the actual historical `armRunLoop` and supplies its actual `onRestored`
callback. At that boundary the original run-loop sets its live state to
the restored counters/queues, before future input or diagnostic policy is
reapplied. `getSnapshotParts` calls `registry.get(id).save(ctx)` for **every
one of19 registered parts**. Only after **all19 serializers complete** does
comparison begin: full canonical JSON strings, versions, blob counts and
every byte of every blob are compared against retained HOST values. This
does not use standard DIGS or any part's shortcut digest callback. Per-part
full JSON/blob hashes and lengths are retained in the native boundary proof.

A focused native control uses the same historical registry, codec and actual
`armRunLoop/onRestored`, with the retained original run-loop payload. Changing
the full serialized run-loop `apiCount` while its standard digest remains
empty **fails before STEP**. The unchanged retained payload passes. Both
controls serialize all19 parts before comparison and execute zero steps.
This is a non-game native control, not a second Heroes original.

The actual game passes full **512MiB including all zero pages**, **all65
instances ×4,415 mutable globals**, and the complete19-part gate before STEP.
Exactly40 input-free advances reach **S13035**. `initial-strict-beforeStep.json`,
`initial-exact40.json` and `full-gate-control.json` record these separate facts.
The1440 observation remains preserved and is not retroactively called a pass.

Historical runtime Git is `18f0750df965492f16adc0e9cef29d26ae1d0cc5`, with
original compatibility base `dd3a0b5b96f9513a40fa590bf02e212da1d59eac`.
The exact retained1300 base module SHA256 is
`46144a11e52cb8ff66f4e37b8ef321ab62c723a285ef89cc06507b257cf25c22`;
its snapshot twin is
`c8965cc377438c2afa120c8964e88dc731bca3ab0d9452076e6d40292c9740f8`.
These are historical earning modules, with no current-HEAD compatibility
claim or reminted provenance. Node is v24.22.1. The published low-resident
Git loader passes native FD/descriptor/refusal, explicit-empty Worker and
source/compiler/helper isolation checks. Sequential authentication verifies
all6,152 source pins;248 actual reads match recorded Git identities. All24
media pins and the source save match before/after. No mutable source fallback
or source-tree archive is used.

## Legal ordinary split and immediate checkpoint

PNG01 shows the restored Day5 town and intact armies. Selecting Dace's Harpies
at(395,514), holding ordinary Shift, selecting Valeska's actual empty fourth
slot at(518,420), then releasing Shift opens **Split Harpies**. PNG02 shows
4 on the left and0 on the right. Three balanced clicks on the visible right
slider arrow(447,222) produce PNG03's **1 left /3 right**. The visible check
at(228,300) accepts the split.

At **S13093**, literal live reads confirm Dace1 and Valeska3 Harpies, with
all other observed fields unchanged. FIRST is requested immediately, before
any further gameplay input. One advance and snapshot-status prove the first
quiet save at **S13094**. Exactly40 further input-free advances reach
**S13134**; literal reads still agree, and reviewed PNG04 shows3 Harpies
in Valeska's upper row and1 with Dace below. Queue/buttons are0.

`original/first-earned-three-harpies-to-valeska-one-with-dace.wasnap`:
**37,954,590 bytes**, SHA256
`f50e8cc595fc18262722d9e15843d0812692a52a363a730659b95c474459c9c1`.
Sparse container inspection proves full512 framing,65×4,415 global shapes,
all19 full HOST JSON/blob hashes and the saved literal troop/resource/hero/town
state. The checkpoint's original continuation passes **13094→13134**.
Fresh native restoration of this newly earned save remains **OPEN**; no
second original or extra restore is admitted. No BEST is manufactured because
there is no second meaningful healthy consequence. This FIRST is the new
earned legal-transfer recovery candidate.

## Closure and limits

ONE original uses **139/1,200 advances,7/16 choices,4/10 reviewed PNGs**,
within40minutes. Fourteen balanced mouse/key edges include Shift DOWN/UP;
ordered dequeue/dispatch audit passes, with queue/buttons0. Normal QUIT
returns0. Root, keeper, independent ready finite watchdog, supervisors and
board watcher join; EOF/gzipCRC/fsync checks and all known process closure
checks pass. Weighted slots2/3 release. Admission is finite900 with a live
latest-Heroes ownership gate, global3 weighted slots and no preemption.
Minimum game-sampled free/home is2,131,738,624 bytes. No runtime failure or
UNKNOWN occurs, and no further emulator admission follows.

There is no causal emulator defect or generic production fix, and no new
locked-build claim. Only this unique note is committed by explicit path and
immediately strict-SSH pull/pushed. Own script/note recovery patches, source
identity/diffs, checkpoint, selected PNGs and per-app entry are retained;
result.json is written last. CPU/FPS are null. A/C/R, input-bearing FULL WARP,
new-save native restore, browser/Worker input/audio, renderer parity, battle
survival and quiet performance remain OPEN. No heavy capture, benchmark,
WARP, spawn or temporary box occurs: box ID/state/expiry/create/delete/stop
receipt are all null. All foreign WIP and automatic-review rejected actions
**and parts**, including Disciples1380 closeout, remain untouched. No old
finalizer or closed1400 endpoint is used. Ownership is released and this
single-task worker stops after sealing.
