# LF2 next-match preparation, 2026-12-05

**No new match was started: disk admission refused before guest execution.**
The requested useful player-controlled combat outcome, new progress save and
normal restore, and new strict representative capsule remain unverified.
Evidence: `scratch/runs/20261205-lf2-next-match/`.

This continues [the completed prior match](lf2-match-progression-20261204.md),
published as `77817c0d3e990beb1808a6b2f8f2de332c663119`. That match ended
with Com credited two kills and Win (Alive), both Johns Lose (Dead), and
P3 credited zero kills. Its strict1214..1264 PASS is preserved; it was not
rerun or relabelled as evidence for another match.

## Offline recovery checks

The current base module still hashes to
`1ed327e82428fed8930e503f2ad810db5740185089739ea0c3392cdcfe0ab3e9`,
with layout `fdcc71c454050a29`. All517 retained media identities and the four
manifest/installer/executable/reduced-index pins match. All393 inventoried
runtime source paths match the predecessor inventory. The current uncommitted
runtime diff and untracked library patches are retained for recovery; this
task makes no production code change or build claim.

Both predecessor checkpoints1390 and1540 pass the production container
reader's chunk/trailer digest checks, expected SHA256, module identity and
metadata checks. Both contain19 host parts, one main instance and a decodable
VFS version2 host record. Their memory headers have131072 codec pages of4096
bytes: **536870912 bytes, exactly512MiB**, requiring one weighted emulator
slot. Nonzero page counts are checked against the bitmap and payload length.
These are offline checks, not a new successful production restore.

Summary1540 is the intended next starting point. Its fingerprint remains
`--app=little_fighter_2 --batch-size=100000 --clock=batch --screen=800x600
--tick-ms-per-batch=200`. `recovery-plan.json` retains a frozen, bounded
production-restore command referencing the existing exact module and Summary
checkpoint, without copying unique game assets or checkpoints. The retained
1490 Summary image was personally reviewed: its footer says to press Attack
or Jump to continue. P3 Attack is Enter13 in the qualified predecessor. A new
restored image still needs review before sending that ordinary key, and the
following menu is unobserved. Input serves Windows98 emulator
compatibility engineering; only ordinary menu/keys are authorized, with no
guest patches or cheats.

The first offline collector used the inner HOST decoder without stripping
the version envelope. It stopped before any runtime or endpoint. The corrected
collector follows the production envelope parser and passes. This was an
evidence-reader mistake, not an emulator defect.

## Resource blocker and remaining work

Initial actual free space was6080131072 bytes. It fell below the explicit
6000000000-byte floor while this worker had no emulator running. Admission
requires7900000000 bytes: the6GB floor,1.4GB corpus reserve,300MB peer forecast
and200MB ordinary-run forecast. `admission.json` records the measured refusal;
`resource-samples.json` records the follow-up observations. A final120-second
admission window ended at6811045888 bytes free, below the required7900000000.
The storage worker's completed recovery did not supply the missing headroom.
No slot,
guest, browser, controller endpoint or benchmark box was created. No foreign
files were cleaned, guard weakened or closed failed process contacted.

The new nested entry at
`scratch/perf-suite/lf2/next-match-20261205/suite/lf2/recipe.json`
is explicitly preparation only. The maintained loader accepts it with
preparations enabled and refuses it as a measurement. It contains no invented
snapshot/replay/end hashes or CPU numbers.

After material storage recovery, the outstanding work is to restore Summary1540
normally, inspect the menu, begin another ordinary match and demonstrate
movement, attacks and defense with a useful controlled outcome. Save earned
progress and verify normal restore. A new roughly10-guest-second capsule must
compare FULL memory, crossings and every mutable global of every actual
instance at both original endpoints. The preserved prior capsule cannot
substitute for this new interval. Final CPU figures require a quiet box.

Publication and frozen-evidence postflight precede `result.json`, written last.
All owned emulator processes, slots, endpoints and workers remain zero. Box ID,
state, expiry and stop receipt are all null.
