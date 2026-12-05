# Pinball ordinary score progress, 2026-12-05

One fresh original opening produced useful gameplay progress through ordinary
plunger and flipper keys: **0 → 9,250 → 31,750**. The final table panel showed
**Field Multiplier 2x** and **“Launch Ramp To Accept Re-Entry Training.”**
This is original Windows 98 emulator rendering/input compatibility work. No
private guest-memory inspection, patch, cheat, WARP recording or CPU
measurement was used. Re-Entry Training was offered, not accepted or completed.

Evidence: `scratch/runs/20261205T0025-pinball-score-progress/`. Personally
reviewed `before.png` (batch 1000, Ball 1, score 0, Awaiting Deployment),
`after-launch.png` (1600, 9,250, Hit Mission Targets To Select Mission),
`after.png` (2300, 31,750, multiplier and ramp prompt), and `restored.png`.
The score and objective panel, rectangle `(405,220,200,220)`, is pixel-identical
between the final opening capture and the restored continuation. The full
canvas differs by 334 pixels; it is not an exact whole-frame roundtrip claim.

## Route and normal restoration

No retained Pinball checkpoint was found in the current scratch/run inventory.
The latest relevant board note, `20261127-pinball-mission-fresh-root`, records
earlier scoring but its evidence/checkpoint is absent here. Historical failed
capture scopes and endpoints were left closed. This task used the explicitly
authorized bounded original opening instead.

Execution flags: `--app=pinball --args=-quick --no-build
--wasm=<run>/tested.wasm --batch-size=50000 --tick-ms-per-batch=10
--quiet-api --quiet-blocks --stuck-after=0 --no-close --max-seconds=150`.
The retained `opening-command.json` and `opening-input.txt` specify the exact
command and ordinary key schedule. Space was held at batches 1010–1210;
Z and `/` (VK 90 and 191) alternated short presses through batch 2000, with
all keys released. The final input-file newline was interpreted as part of the
last capture path; the resulting owned `after.png\n` was renamed `after.png`
after the run. The original input bytes are retained.

`--snapshot-save=2301+30:<run>/progress.wasnap --snapshot-save-exit
--max-batches=2335` saved at 2301: 2,655,013 bytes, one instance, 19 host
parts. SHA-256:
`d3396e4d0655f1a05655205dc815ae52a0ff0af057579153274b15c67285866a`.
One small second process used the same execution flags and module with
`--snapshot-load=<run>/progress.wasnap --max-batches=2302
--png=<run>/restored.png`. Normal restore verified the saved host-part
digests, continued a batch, and retained score 31,750, multiplier 2x and the
same ramp prompt. Both native-supervisor receipts report exit 0 and
`leaked:false`. No strict A/C/R memory or import-crossing comparison was run.
No further guest run is needed to establish this task's score increase.

## Media and source recovery

`test/binaries/pinball/` was empty at admission. The documented source
`https://archive.org/download/pinball_202110/Pinball.zip` supplied the original
67-file XP Pinball set: 1,329,514-byte archive, 2,566,399 bytes expanded.
Archive SHA-256:
`526a6e9de3acbbe8ec95198df7d79e2f3d22b4f639d23983c4a3a0529dba2ee1`.
Recover with that URL, verify the archive, and extract its `Pinball/` members
flat into `test/binaries/pinball/`; verify all names, sizes and hashes in
`provenance.json`. The temporary archive was removed; media was not duplicated
into evidence. All 67 recovered files remained unchanged after both runs.
The source notes already disclose the XP data/hotfix executable date mismatch.

Inspected Git base: `6e743eb49b17d1ddad91ad85a9a8ec40c318c1f7`.
Actual retained module `tested.wasm` SHA-256:
`1ed327e82428fed8930e503f2ad810db5740185089739ea0c3392cdcfe0ab3e9`.
It is a prebuilt module, not a claim that the current dirty source built it.
`watx-facts.json`, the relevant binary Git diff, untracked runtime patch and
four runtime-source pin manifests preserve the tested host state. All pinned
host files matched before/after both executions. Git plus those patches is the
source recovery recipe; the exact module is retained separately. The first
ancillary postflight script exceeded the default output buffer while listing
all tracked paths; the narrowed metadata-only listing succeeded. No guest
process or failed historical capture was repeated.

## Resources and preparation

One finite 580-second budget-lock wait ran under `tools/native-supervise.cjs`;
the lock was acquired at 00:28:07 UTC, before media recovery and guest launch.
Admission observed 9,370,431,488 free bytes on `/home` (required 6.5 GB).
Each guest took only `/tmp/wine-emu-slot-1.lock`; no slot was held while
waiting for the budget. The inactive corpus forecast was not added to this
serialized ordinary reservation.

The budget supervisor monitored `/home` at 250 ms with a 6.1 GB early-stop
threshold, above the 6 GB floor. Guest supervisors additionally sampled
task-owned allocated bytes (run directory plus recovered media), stopping at
90 MB, below the 100 MB total-new-allocation cap. The sampled guest minimum
was 9,356,619,776 free bytes; sampled allocation peak through restore was
12,795,904 bytes. Sampling is not a continuous disk-space guarantee; final
allocation/cleanup observations are in `result.json`. No resource guard fired.

The honest preparation entry is
`scratch/perf-suite/pinball/score-progress-20261205T0025/suite/pinball/recipe.json`,
also retained as `preparation.json` inside the run. Perf-suite validation
accepts one preparation and zero measurements, with `targetMet:false`.
No production defect was demonstrated, so no production code was changed.
Only this note and the canonical EOF pointer are published. All owned guest
processes and locks are closed at handoff; no network control endpoint,
worker, benchmark box or deployment was created. Box id/state/expiry/stop
receipt are all null.
