# Pinball short flipper rally, 2026-12-05

Personally viewed a distinct ordinary rally outcome: **99,500 → 154,000**,
with **Ball 2, Player 1, Awaiting Deployment** at S4302. This is a different
continuation from qualified S3701, not progress beyond the already observed
251,000 route. Prior Mission Accepted and the earlier Ball 2 launch are not
new achievements here. No mission completion is claimed. Ordinary guest
flipper input and read-only inspection serve Windows 98 emulator compatibility.

Evidence: `scratch/runs/pinball-progress-20261205T062440/`.
The qualified [044605 S3701](pinball-progress-20261205T044605.md) remains the
preferred input, SHA-256
`b403c4a72ab741c53970618d5265883384abe6690dd687f1780d469ba75cbd56`.
Personally viewing its image confirms **99,500**, correcting its old prose.
[0459 S4401](pinball-progress-20261205T0459.md) and
[0521 S5101](pinball-progress-20261205T0521.md) remain UNQUALIFIED and untouched.

## One fresh gameplay scope; durability incomplete

The sole gameplay scope alternated slash/Z every 60 batches, holding each for
35 batches, from 3720 through 4235. All **18** scheduled events have matching
guest `check_input` records. Exact argv and schedule are retained in
`ordinary-command.json` and `input.txt`. The guest loaded S3701, saved normally
at **S4301**, and exited at 4302 with a reviewed 640×480 `reference.png`.

New checkpoint: **2,701,125 bytes**, SHA-256
`779dbdb9dc266e355fe4f846caf1345e49ee154f310eb264428b85cfdc12c95b`.
It is **UNQUALIFIED**. At the sole restore admission check, free disk was
**5,970,821,120 bytes**, below both the 6 GB floor and the whole-reservation
requirement of 6,038,000,000 bytes. That preparation scope closed without a
restore command, supervisor or guest. No retry or stale endpoint contact.
Space later recovered for finalization only. No restored PNG exists, so the
requested actual short-restore comparison and durability remain **unproved**.

## Recovery and resource evidence

Executable and argv0: **/usr/bin/node v20.20.2**, SHA-256
`6295488653f0d93b0a157841746fef7e72cc4328cfb60c4bbe0ca2668a836ffd`.
The original [0025 module and mounts](pinball-score-progress-20261205T0025.md)
were retained: module SHA-256
`1ed327e82428fed8930e503f2ad810db5740185089739ea0c3392cdcfe0ab3e9`.
No rebuild or fingerprint override occurred. Git base
`6e743eb49b17d1ddad91ad85a9a8ec40c318c1f7` plus its retained
`relevant-before.patch` and `untracked-runtime.patch` independently reconstructed
all **237** original host pins before supervision and inside the guest.
Guest thread-manager recovery compiles original bytes in memory at the
original path. All **67** original media files matched provenance.

All four current native safety/helper files were independently reconstructed
from recorded Git plus `safety-recovery.patch` **before loading the supervisor**.
The original supervisor's native-proc and its cli-child-observation dependency
also matched original Git bytes independently (`original-helper-provenance.json`).
Postflight recovery and retained input/module pins matched. Shared sources
were not edited. Recovery recipes and owned script patches are retained;
Git remains the source archive.

Fresh reservation: `scratch/usage-watch/goal12-next-20261205T062440-pinball-reservation.json`,
valid **38,000,000 bytes** for the whole active batch. Launch admission checked
that entire amount above 6 GB. The **8 MB** evidence cap includes **1 MB** final
reserve; the routine write guard at 7 MB passed its negative test. Evidence is
under 3.1 MB. The finite native supervisor used a 900-second deadline and
blocking `flock -w 900` on global slot 2; Pinball takes one weighted slot.
Native exit **0**, `leaked:false`, sampled disk minimum **6,088,855,552**.
Later observed free disk fell below 6 GB; continuous floor compliance is not
proved. Native quiet stdout uses a direct log descriptor.

All 15 tracked PIDs and the board watcher were absent after closure; all three
global locks were available. Qualified/open evidence, sqlite and rejected
cleanup were untouched. No WARP, CPU measurement, large staging, cheat, guest
patch, forced call, worker, box or deployment. Box id/state/expiry/stop receipt
are all null; automatic review rejection none. Only this owned documentation
is published. Overall outcome **harness-error**: distinct rally consequence
viewed, normal checkpoint saved, requested durability incomplete.
`result.json` is written last.
