# Pinball ordinary continuation, 2026-12-05

One new ordinary continuation produced **251,000**, adding **151,500** points
from the actual **99,500** visible in the latest qualified S3701 image.
The prior note reports 99,000; personally viewing its retained PNG corrects
that baseline. Prior Mission Accepted is not counted again. The new image
shows **Ball 2** and **Crash Bonus 10000**. No mission completion is claimed.
Ordinary guest flipper controls and read-only inspection serve Windows 98
emulator compatibility testing.

Evidence: `scratch/runs/pinball-progress-20261205T0459/`.
Latest input: [044605 note](pinball-progress-20261205T044605.md), retained
`progress.wasnap`, S3701, SHA-256
`b403c4a72ab741c53970618d5265883384abe6690dd687f1780d469ba75cbd56`.
All 32 direct Z/slash key events from 3740 through 4360 were consumed.
The continuation exited normally; personally viewed `reference.png`.

A normal checkpoint saved at **S4401**, **2,698,130 bytes**, SHA-256
`67bd49213cf065b9dee2d1462635d2c6bf7cf594bc654508e503ce9b1f9f533d`.
**Durability remains unverified.** No restore guest could be admitted. This
new checkpoint is **UNQUALIFIED**; retain the earlier qualified S3701 input.

Exact executable and argv0 are **/usr/bin/node v20.20.2**, executable SHA-256
`6295488653f0d93b0a157841746fef7e72cc4328cfb60c4bbe0ca2668a836ffd`.
The original [opening recipe](pinball-score-progress-20261205T0025.md)
retains the exact module, SHA-256
`1ed327e82428fed8930e503f2ad810db5740185089739ea0c3392cdcfe0ab3e9`.
Git base `6e743eb49b17d1ddad91ad85a9a8ec40c318c1f7` plus its
`relevant-before.patch` and `untracked-runtime.patch` reconstructs all
237 original host hashes. Guest thread-manager is recovered in memory at
its original path. All 67 original media files match retained provenance.
The current three native safety files also reconstruct exactly from the
recorded Git base and `safety-recovery.patch`; verified before the guest
while its global-slot flock was waiting. No shared source was changed.

The 10 MB cap includes 3 MB final reserve; ordinary evidence is guarded at
7 MB before writes. The negative cap test passed. The pinned whole 0459
reservation remains **235,000,000 bytes**, with **6 GB** free-space floor.
Initial preparation waited for headroom. The original guest used a blocking
900-second flock on global slot 1 and finite native 900-second supervision.
It exited 0 with leaked:false; every tracked PID is absent. Its lowest disk
sample was **6,087,823,360 bytes**. Disk sampling is not a continuous guarantee;
small quiet native stdout writes use a direct descriptor.

The first restore admission failed before creating a command, supervisor or
guest. A finite headroom wait then expired without a guest; a final bounded
360-second admission wait polled at 250 ms and expired before a guest.
Final outcome is **harness-error**: useful score progress personally viewed,
but the requested actual-restore proof is incomplete. These are preparation gates, with
no failed guest retry or stale endpoint contact. No qualified/open inputs
were archived or deleted. No source fix, WARP/CPU capture, cheat, forced call,
workers, boxes or deployment occurred. Box id/state/expiry/stop receipt are
all null; automatic review rejection none. Only this owned note is published;
run artifacts and final metadata stay in the ignored evidence directory.
