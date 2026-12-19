# Task 9240: bounded capacity inspection, 2026-12-19

The 1.7 GB available-space target was **not achieved**. At 08:49:36 UTC,
`statfs('/home').bavail * bsize` was **1,512,427,520 bytes**, leaving a
**187,572,480-byte shortfall**. Worker 9232 and the coordinator were notified
on the board that build/game headroom remained blocked. This is not runtime
admission or a claim that the remaining eligible files are disposable.

Evidence: `scratch/runs/game-run-headroom-9240-20261219/`.
The initial 08:46:18 sample was 369,836 available 4,096-byte blocks,
or **1,514,848,256 bytes**. Shared filesystem changes make the difference
between samples unsuitable as a reclaimed-byte claim. Existing-run files
deleted by this task: **zero**. Selected expired files for deletion: **none**.

## Policy and inspection

Read `AGENTS.md`, `CLAUDE.md`, `docs/agent-workflow.md`, the daily-prune section
of `ops/README.md`, `ops/prune-runs.js`, `RUN_PRUNE_ARGS` in
`ops/work-watchdog.js`, the current board and the parent's 08:41 scout.
The exact owner-policy arguments were:

```text
node ops/prune-runs.js scratch/runs --keep-ext=.wasm,.iso --min-age-days=1 --keep-latest-images=1 --old-keep-fields=screenshot,gameplayScreenshots --keep-read-days=3 --prune-text-ext=.json,.jsonl,.ndjson,.log
```

The existing pruner was evaluated read-only to inspect candidate metadata;
its classification and totals are retained in `exact-policy-dry-run.txt`.
`--apply` was never supplied. The parent's roughly 13 GB eligible total was
not treated as authorization: its leading Spelunky and Serious Sam snapshots
are explicitly protected recovery donors.

Candidate inspection checked modification/access times, allocated blocks,
device/inode identity and link counts. Shared inodes were excluded. The bounded
nonshared diagnostic shortlist still included source-consumption ledgers,
compiler provenance and historical proof records. Those were not established
as unneeded. Filtering out source/consumption/global/WARP/snapshot/pin names
left only 83,914,752 allocated bytes of log/JSONL candidates, **before** reader
and usefulness checks; that was not a safe deletion allowlist or enough space.

Read-only inspection also found old D3D6644 progress JSON whose `rows` equaled
the corresponding completed `pass` JSON. Known producer scripts and recipe
references were inspected, including dynamically constructed progress paths.
Some retained completed records have shared storage, and the task did not
establish a complete recovery-map/reader exclusion for this family. All these
files were retained. This bounded negative result does not prove that no safe
disposable material exists elsewhere.

## Temporary-write incident and closure

The first task-owned, reproducible full candidate listings occupied about
95 MiB and caused an observed floor breach: **1,414,868,992 available bytes**.
Writing those listings was a mistake. Both were removed immediately, then
the compact shortlist was also removed after retaining a small summary.
These temporary removals reclaimed only this task's own writes, not capacity
from existing evidence. The final retained run contains small evidence only.

The exact blocked resource is another **187,572,480 bytes of safely reclaimable
allocated space** at the recorded post-inspection sample. Protected recovery
roots, RAW donors, maps/helpers/archives, held scopes, media, selected/latest
images, result files, live worker paths, build outputs, Git and sessions were
left intact. Guards were unchanged. There was no code change, build, emulator
run, game run, performance measurement or subprocess lifecycle to retire.
Boat box ID/state/expiry/create/delete/stop receipt are all null.
