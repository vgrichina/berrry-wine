# AoE1 ordinary food-delivery continuation, 2026-12-05

The requested Granary delivery was not established. Ordinary hunting and a
Town Center delivery raised food **300 to305**; the new **S3685** checkpoint
passed normal restore and one further batch.

Evidence: `scratch/runs/aoe1-food-delivery-20261205T003731/`.
This task uses original Windows 98 game controls solely for emulator
compatibility engineering. No cheats, private guest patches or guest-memory
operations are used.

The retained completed Granary checkpoint S2452 restored normally with all
19 parts and two instances. Its SHA-256 is
`23e4fbb19a6171d30f54db1d9c6befb90b17e2a2f9fab979c2f312d1150279d6`;
exact base module
`scratch/runs/20261204-aoe1-bounded-granary/current.wasm`, SHA-256
`1ed327e82428fed8930e503f2ad810db5740185089739ea0c3392cdcfe0ab3e9`.
All 129 predecessor media pins matched. Execution settings are app aoe1,
640x480, batch 200000, batch clock, 50 ms/batch. The current build was not
substituted. The first new frame shows selected Granary 350/350, food300,
wood130.

Ordinary selection identifies the eastern target as Tree Forest. A villager
at (251,220) receives a westward ground order; a left-arrow camera pan reveals
a Gazelle, selected with 8/8 HP and 150 food. The selected villager receives
an ordinary right-click hunting order. By S2872 the selected Hunter is
visibly carrying1 food beside the corpse; global food is still300.

The Hunter carries5 at S3032. After an ordinary right-click at the completed
Granary (473,233), it walks across the settlement with the load still5 at
S3212, reaches the Granary at S3372 and remains beside it at S3420 with
food300 and load5. That is **not a Granary deposit**. A subsequent ordinary
right-click at the Town Center (320,180) produces **food300 -> 305** and an
empty carried-food panel at S3520. This verifies a real Town Center delivery;
the requested Granary delivery remains **unverified**. No emulator defect
was established. A final northern reveal identified another Tree Forest,
not a berry target. No claim is made that the scenario lacks berries.

New authentic gameplay snapshot **S3685** is retained as this run's
`progress.wasnap`, **18654384 bytes**, SHA-256
`754f841f628fabacb1c75cdbf6fe65fcb848e6edf05abea34ffd51c99f6da727`.
The final selected Granary is350/350, with food305, wood130 and three villagers.
Full container validation passes, retaining19 parts/two instances and the
same module/fingerprint. Snapshot-control reports done at3685 with no refusal.
The gameplay process quits normally: code0, both EOFs; native0, leaked:false.

One request-client process exited143 with unknown sender during request5;
the healthy detached controller continued acknowledging the original steps
and published its complete reply. No request or gameplay was repeated.
The first small-restore120-second slot wait expired75 before any guest;
that closed scope was preserved. A fresh600-second finite admission is for
the sole actual small restore, without restarting gameplay.

No WARP, replay, local CPU claims, production change, build or code tests
were needed. No benchmark box was created: ID/state/expiry/stop receipt are
all null. Both native scopes enforce the actual6GB sampled disk floor;
gameplay minimum sampled free space8807641088 bytes. The reserved100MB
local cap is retained, and no obsolete progress-budget lock is used.
All129 media match postflight. Prior/current/unique and open-comparison
inputs are untouched; no owned replaced closed input requires archiving.
The exact base module and snapshot are pinned; shared JavaScript source
stability is not claimed (recorded Git plus tracked binary diffs are retained).

Normal restore passed from S3685 through S3686: all19 parts/two instances,
CLI0 with both EOFs, native0/leaked:false, slot3 released. The restore frame
visibly retains food305, wood130 and selected Granary350/350. The default
CLI PNG captures the800x600 DirectDraw slot4; controlled gameplay PNGs capture
the640x480 renderer canvas. No pixel-identity, strict-memory or crossing
equivalence claim is made. The final native sampled minimum is8603803648 bytes.
All tracked runtime PIDs are absent. Prior failed admission scopes stay closed;
no failed guest or stale endpoint was contacted. The requested Granary-delivery
goal remains partial, despite verified food progress and snapshot recovery.
