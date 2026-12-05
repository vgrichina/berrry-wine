# Pinball: Ball 2 deployment, 2026-12-05

One new ordinary play action is personally verified: **launching Ball 2 with
Space**. The panel changed from **Awaiting Deployment** to **Hit Mission
Targets To Select Mission**, with the ball visibly advancing from the plunger
lane to the upper table. Score stayed **251,000**. The earlier 99,500 → 251,000
transition and Mission Accepted are not counted again; no mission completion
is claimed. Guest input and read-only inspection test Windows 98 emulator
compatibility.

Evidence: scratch/runs/pinball-progress-20261205T0521/.
Started from [qualified 044605 S3701](pinball-progress-20261205T044605.md),
SHA-256 b403c4a72ab741c53970618d5265883384abe6690dd687f1780d469ba75cbd56.
[0459 S4401](pinball-progress-20261205T0459.md) remains **UNQUALIFIED**, retained
unchanged; it was not loaded or claimed restored.

The first continuation reproduced the prior score with 32 consumed flipper
events. Space 4440–4640 was too early during the crash-bonus transition:
S4701 still says Awaiting Deployment. That attempt is not counted as a launch.
This scope exited normally, native exit 0, leaked:false. The second ordinary
continuation loaded that retained S4701, held Space at **4740–4940**, and
consumed both events. Personally viewed launch-after.png at S4980 and
launch-reference.png at S5102: the new mission-selection prompt and moving
ball prove deployment. This scope also exited 0, leaked:false.

A normal checkpoint saved at **S5101**, **2,702,347 bytes**, SHA-256
5a2190873b13561b175678de4b4052f457b0054264f6df8a178926698a8a50c4.
**Actual restore was not achieved: S5101 is UNQUALIFIED.** Its sole restore
scope waited on the global lock, then the Node recovery preloader failed with
DISK_FLOOR_BEFORE_WRITE before test/run.js loaded. No snapshot-load message or
restored PNG exists. The native terminal receipt write was also refused;
receipt.json.pending is empty. Tool exit was 1; native exit, full tracked PID
list and leak receipt are unknown. All 44 known owned PIDs, including the
restore supervisor, lock process and all board watchers, were absent after
closure. No failed-runtime retry or stale endpoint contact occurred. Qualified
044605 S3701 remains preferred; both new checkpoints are retained unqualified.

Exact executable and argv0: **/usr/bin/node v20.20.2**, SHA-256
6295488653f0d93b0a157841746fef7e72cc4328cfb60c4bbe0ca2668a836ffd.
Exact retained module from the [opening recipe](pinball-score-progress-20261205T0025.md):
1ed327e82428fed8930e503f2ad810db5740185089739ea0c3392cdcfe0ab3e9.
Before guest execution, recovery.cjs independently reconstructed all **237**
historical host files from Git 6e743eb49b17d1ddad91ad85a9a8ec40c318c1f7 plus
the opening relevant-before.patch and untracked-runtime.patch. Guest
thread-manager recovery runs in memory at its original path; shared files
were not modified. All **67** original media pins matched. All three native
safety helpers were independently reconstructed from recorded Git plus
safety-recovery.patch before supervision. Inherited module, patch, checkpoint,
image and provenance pins matched again after closure. Owned new scripts are
preserved as owned-newfiles.patch; exact argv is in the three command JSONs.
No fingerprint override, patch, cheat or forced guest call was used.

The explicitly authorized **0521 remaining reservation, 106,623,825 bytes**,
replaced older totals for these admissions. The 10 MB cap includes **3 MB final
reserve**, with routine writes guarded at 7 MB and free disk guarded at **6 GB**;
the negative cap test passed. Evidence is under 7 MB. Successful native sample
minima were 6,123,724,800 and 6,108,540,928 bytes. The restore guard refused below
its floor; its numeric minimum is unknown because the terminal receipt could
not be written. A later finalization write was also refused, and completed
only after space recovered. Sampling does not bound free space between samples;
small quiet native stdout uses direct descriptors.

Each scope used blocking flock -w 900 on global slot 3 and finite native
900-second supervision with cleanup; Pinball takes one weighted slot. Resources
and watchers are released. Qualified/open evidence and rejected cleanup are
untouched; no archive or cleanup deletion occurred. No source fix, WARP/CPU
capture, staging bundle, workers, boxes or deployment. Box id/state/expiry/stop
receipt are all null; automatic review rejection none. Only this owned note is
committed. Overall outcome is **harness-error**, with new gameplay personally
verified but requested durability incomplete. Result metadata is written last.
