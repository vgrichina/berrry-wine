# Heroes III: Valeska upgrades 13 Archers into 13 Marksmen

The ordinary troop upgrade succeeds in Day6 Highcastle: **13 Archers →13
Marksmen**, with **650 gold debited:13,260→12,610**. Wood10,ore5 and all
other resources remain unchanged. Valeska retains14 Pikemen,32 Troglodytes
and3 Harpies; visiting Dace retains1 Harpy. Highcastle remains owner0,
Valeska in garrison and Dace visiting. Orrin stays at(21,25),movement1560,
with12 Pikemen/6 Archers. Gem and all other observed hero/town fields remain
unchanged. No End Turn, building, recruitment, movement or battle occurs.

Evidence: `scratch/runs/heroes3-marksman-conversion-and-earned-defense-20261207T1472/`.
Read-only guest inspection and balanced ordinary input here are Windows98
emulator compatibility engineering. The [1460 development handoff](heroes3-prepared-day-six-and-town-development-20261207T1460.md),
[1448 legal split](heroes3-legal-split-army-and-full-state-gameplay-20261207T1448.md),
[1428 tower/recruitment](heroes3-owned-highcastle-building-and-army-growth-20261207T1428.md),
main game note and applicable input/snapshot/workflow docs were read.
Foreign WIP and automatic-review rejected actions **and parts**, including
LF20320 and Disciples1380 closeout, remain untouched. No old finalizer or
closed1400 endpoint is used.

## Exact initial restore

The sole restored original is1460 development:
`scratch/runs/heroes3-prepared-day-six-and-town-development-20261207T1460/original/earned-day-six-upgraded-archers-tower.wasnap`.
Its unchanged **S14757**, **41,750,505 bytes**, SHA256
`be2bd1087948b802cc308eb8df17acc537fdada04b0ebe3f686e1c6ed2b810f4`
are authenticated in `input-exact-path-manifest.json`.

Before STEP, actual historical `armRunLoop/onRestored` verifies **all512MiB,
including every zero page**, **all75 instances×4,415 mutable globals**, and
**all19 complete canonical JSON values and every byte of every blob**.
The observer calls actual `registry.get(id).save(ctx)` for each part, completes
all serializers, and only then compares. The native negative control uses
the actual historical registry/codec/onRestored: changed run-loop apiCount
with unchanged empty standard DIGS fails before STEP; intact retained state
passes. Both serialize all19 and execute zero steps. No1440 shortcut is used.
The initial game passes, then exactly40 input-free advances reach **S14797**.

Historical earning runtime Git remains
`18f0750df965492f16adc0e9cef29d26ae1d0cc5`, with original compatibility base
`dd3a0b5b96f9513a40fa590bf02e212da1d59eac`. Exact base module SHA256:
`46144a11e52cb8ff66f4e37b8ef321ab62c723a285ef89cc06507b257cf25c22`;
snapshot twin:
`c8965cc377438c2afa120c8964e88dc731bca3ab0d9452076e6d40292c9740f8`.
No current CP932 HEAD module or reminted provenance is claimed. Node is
v24.22.1. The published low-resident Git loader passes native FD/descriptor/
refusal, explicit-empty Worker and source/compiler/helper isolation checks.
Sequential authentication passes all6,152 source pins;252 actual read records
match Git OID/bytes/SHA256. All24 media pins and the source save match before
and after. Git is the source archive; no source-tree or media copies are made.
Relevant published changes and unused foreign runtime WIP are retained as diffs.

## Grounded upgrade and immediate FIRST

Reviewed PNG01 shows Day6 town, upgraded tower,13 Archers and13,260 gold.
Two balanced clicks on Valeska's actual first stack(334,420), then30 ordinary
advances, open PNG02's **Archers**,count13,with the enabled upgrade arrows.
Clicking those arrows(218,274) opens PNG03's explicit upgrade confirmation:
**650 gold**. This follows the already built upgraded tower; the ordinary
UI accepts its prerequisites without another construction.

Clicking the visible check(359,447) performs the conversion. At **S14863**,
literal canonical reads prove slot0 **type2→type3,count13 unchanged** and
**gold13,260→12,610**. All other observed fields agree with the initial state.
FIRST is requested immediately, before any further gameplay input. One advance
and snapshot-status prove the first quiet save at **S14864**,no refusal.
Exactly40 input-free advances reach **S14904**. PNG04 shows the changed stack
and “Select Marksmen (in garrison)” caption. Two balanced stack clicks open
PNG05,explicitly **Marksmen**,count13,24 shots,speed6(7),compared with the
Archer dialog's12 shots,speed4(5). The dialog is closed normally,then final
read-only queries prove queue/buttons0 and intact state before normal QUIT.

`original/first-earned-thirteen-marksmen.wasnap` is **41,865,650 bytes**,
**75 instances×4,415 globals**,SHA256
`c0c0196b216ac21d96e4c52a8a4065eb5aff49d95be93332f905eb98de7e811f`.
Offline inspection passes full512 framing,all global shapes,all19 full
canonical JSON/blob hashes,literal saved troops/resources,and actual saved
renderer queue/buttons0. All352 Highcastle town bytes match the source.
The complete observed hero/town/resource record differs only in the intended
stack type,gold and batch. Original continuation **14864→14904** passes.
Fresh native restore of this new FIRST remains **OPEN**; no second original
or extra restore is admitted. No BEST is manufactured.

## Closure and limits

ONE original uses **189/600 advances,7/10 choices,5/5 personally reviewed PNGs**,
within25minutes. Fourteen balanced mouse edges are consumed/dispatched in
order,with all inputs UP and final queue0. Normal QUIT returns0. Root,keeper,
independent tested finite watchdog,supervisors and board watcher join;
EOF/gzipCRC/fsync checks pass,all111 audited known PIDs are nonrunning,and
weighted slots1/2 release. Admission is finite900,live latest-Heroes priority,
global3 weighted slots,no preemption. Minimum game-sampled free/home is
**1,762,410,496 bytes**,above1.5GB. No further emulator admission follows.

A first **offline** saved-renderer decode lacked the codec token-revive option;
its error and first script are retained. The corrected offline check passes,
representing retained presentation tokens as inert data. No game failure,
UNKNOWN,runtime retry or stale-endpoint contact occurs.

No causal emulator defect or generic production fix is established; no new
locked-build claim is made. Only this unique note is committed by explicit
path and immediately strict-SSH pull/pushed. Own script/note recovery patches,
selected PNGs,checkpoint and per-app entry are retained;result.json is last.
CPU/FPS are null. A/C/R,input-bearing FULL WARP,browser/Worker input/audio,
renderer parity,quiet performance,new-save native restore and battle survival
remain OPEN. No heavy capture,WARP,benchmark,worker spawn or temporary box
occurs: boxID/state/expiry/create/delete/stop receipt are all null. Ownership
is released and this single-task worker stops after sealing.
