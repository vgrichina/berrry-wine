# Total Annihilation battlefield follow-up, 2026-12-04

Evidence: `scratch/runs/20261204-ta-battlefield/`. This task uses ordinary guest
input solely to test Windows 98 emulator compatibility. No guest patch or
cheat was used, and no demonstrated emulator defect required a code change.

The original installer (21,540,864 bytes), installer-produced `tademo.exe`
(809,984 bytes), and `tademo.hpi` (20,474,804 bytes) are present and match all
three SHA-256 pins in `total-annihilation.md`. Recovery was unnecessary.
The older missing-media preparation is superseded by this inventory.

The frozen corpus `scratch/perf-suite/total_annihilation_demo/recipe.json`
already describes the reviewed 2026-12-02 batch-5000..5625, 10,000-guest-ms
capsule. Its module, snapshot, input and replay hashes were inventoried without
changing that recipe or its artifacts. This historical capture is not current
gameplay evidence. The retained snapshot's full container checks pass, but its
saved module is `c7d901a17a2c9f4ab013cce07ea00e6e36ee6aab7f5cced0df803414a40eee95`
and VFS part version is 1. This task's retained module is
`1ed327e82428fed8930e503f2ad810db5740185089739ea0c3392cdcfe0ab3e9`
and current VFS version is 2. No incompatible restore or override was tried.

One normal opening used the documented warning dismissal, Single, New
Campaign, Arm/Medium, and briefing Start. It used 20,000-block batches with a
16-ms guest tick throughout. At batch 4900 I personally viewed the battlefield;
ordinary left-click selection and ground-click movement took the Stumpy from
approximately (212,228) to (430,390), with Standby at batch 5726. The HUD
resources increased from 697 to 1000 and combat was visible in the upper field.

A Guard attempt against the upper field did not establish a useful strategic
consequence. A subsequent Patrol-button and ground-click sequence moved the
selected tank across the lower field: approximately (356,414), then (340,340),
then (280,340). These captures alone do not prove a continuing patrol loop.
Current snapshots were saved at batches 6368 and 7113. The opening exited 0
with the native supervisor reporting no tracked leaks. Its saved memory has
9301 pages; subsequent runs request two weighted emulator slots.

## Precise remaining blocker

The detached restore scope started at 23:38:32 UTC with a finite 900-second
two-slot admission wait, finite outer deadlines, file stdio, and a
6,000,000,000-byte `/home` disk guard. At **23:53:06.955 UTC** the guard
observed **5,992,390,656 bytes** free and terminated admission with SIGTERM.
The supervisor finished at 23:53:07.049, reporting `leaked:false`. No restore
guest or endpoint had started, so neither the snapshot verifier nor recorder
ran. Later recovery of disk space does not reopen that closed scope. There
was no unchanged retry, compatibility override, or repeated opening.

Consequently, a continuing patrol loop, a useful strategic consequence beyond
the observed repositioning, verified current restore, and a new strict
approximately ten-guest-second WARP are **not established**. This is a resource
blocker before runtime, not evidence of an emulator defect. The recovery
checkpoint is `scratch/runs/20261204-ta-battlefield/patrol.wasnap`, batch 7113,
with the retained `base.wasm`, original media pins and ordinary control journal.
A future authorized task can validate compatibility and restore that save
without replaying the opening. The queued verification/capture scripts were
syntax-checked only; they are not passing runtime evidence.

The distinct nested entry
`scratch/perf-suite/total_annihilation_demo/battlefield-20261204/suite/total_annihilation_demo/recipe.json`
is preparation-only. The frozen parent remains the historical strict
10,000-guest-ms capsule, with input SHA
`6688a4893389661a7e75a8c2dc7b5e3aacd7d0e1cb0fb5b969cf929ba3f156f6`,
snapshot-twin module SHA
`57a92e5e160ad3d1e86254390cec717f17c123f3206531d57a4601b306816bdd`,
and replay SHA
`175ea92d26ac52e181f6536fe48e70b3b4ca9066ecdb1a8aaeeb9c85b3e6d99b`.
Its prior replay/restore results are historical; no new CPU/FPS or engine
performance measurement was made. No benchmark box was created (box ID,
state, expiry and stop receipt are all null).
