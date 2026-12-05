# Pinball: guest admission closed, 2026-12-05

**No new play action or visible consequence was obtained.** The sole fresh
scope closed before supervision, locks or guest execution: available space
was **6,023,049,216 bytes**, below **6,040,000,000 bytes** required by the
fresh 40 MB whole-batch reservation above the 6 GB floor. Later space recovery
was used only for finalization; admission was not retried. No closed endpoint
was contacted. Ordinary guest input would test Windows 98 emulator compatibility.

Evidence: `scratch/runs/pinball-progress-20261205T064811/`.
Reservation: `scratch/usage-watch/goal12-next-20261205T064811-pinball-reservation.json`.
The 10 MB cap includes 2 MB for finalization. Evidence is below 100 KB;
bounded finalization writes check the 6 GB floor. No continuous floor guarantee
is claimed for other writers on this shared filesystem.

Independently reconstructed all **237 original host files** in memory from
Git `6e743eb49b17d1ddad91ad85a9a8ec40c318c1f7` plus the opening run's
`relevant-before.patch` and `untracked-runtime.patch`, verifying every original
source hash. Independently reconstructed all **four current native safety
dependencies** from recorded Git plus the retained 062440 safety diff, and
the **two original native helper dependencies** from original Git. No supervisor
or recovered guest code was executed. Shared source files were not edited.
The verification recipe is retained as `recovery.cjs`; its inherited
`inMemoryGuestRecovery` field describes recovery capability, not a guest run.

Exact executable and argv0: **/usr/bin/node v20.20.2**, SHA-256
`6295488653f0d93b0a157841746fef7e72cc4328cfb60c4bbe0ca2668a836ffd`.
All **67 media files** matched original provenance. All **10 retained pins**
from 062440 and **11 inherited pins** from 0521 matched, including the original
module SHA-256 `1ed327e82428fed8930e503f2ad810db5740185089739ea0c3392cdcfe0ab3e9`,
opening patches, qualified checkpoint, and both protected unqualified inputs.
Original media recovery and mount/settings recipes remain in the
[opening note](pinball-score-progress-20261205T0025.md).

Qualified [044605 S3701](pinball-progress-20261205T044605.md), SHA-256
`b403c4a72ab741c53970618d5265883384abe6690dd687f1780d469ba75cbd56`,
remains preferred and unchanged. S4401 and S5101 remain **UNQUALIFIED**;
neither was loaded or promoted. The prior Ball 2 Space deployment and 251,000
score are inherited and receive no new credit. No new checkpoint or actual
short restore exists; **new durability is unproved**.

No locks, guest processes, WARP/CPU capture, staging bundle, cheat, memory
patch, forced call, workers, boxes or deployment. The finite board watcher is
released at closeout. Qualified/open comparison inputs, sqlite and rejected
cleanup remain untouched. Box id/state/expiry/stop receipt are all null;
automatic review rejection none. Only this owned documentation is committed
and published; ignored evidence includes the owned new-file patch and checks.
Outcome **harness-error**. Result metadata is written last after publication
and resource release; this single-task worker then stops.
