# Mandatory source-read gate: clean locked build passes

Run: `scratch/runs/20261204-build-source-read-gate-fix/`.

Read `CLAUDE.md`, build/source-parts/agent-workflow docs, the exact
`check-build-budget.js`, read counter, runner and `build-budget.json` before
considering edits. No build/tool or production source was changed.

The foreground worker's 09:07:24 build report and 09:07:39 failure are retained
as `reported-steps.json` and `reported-build.log`: 1,399,074,200 source bytes /
27,591,816 tree bytes = x50.706, 55 processes. The unchanged hard cap is
50.207 + 0.25 = x50.457.

One fresh `flock /tmp/wine-build.lock bash tools/build.sh` completed with exit
0. The shell retained the report and calibration before releasing the lock.
`baseline-build.log`, `baseline-steps.json`, `baseline-calibration.json` and
`baseline-exit.txt` record x47.932, 55 processes, compiler peak RSS 364.4 MB,
100.24 compile calibration units. The wall-time warning is advisory. This
was the current shared checkout, including other workers' existing changes;
"clean" here means a fresh ordinary build invocation, not a clean Git tree.

`comparison.json` isolates the earlier extra reads: layout-offsets +25,493,848
bytes, concat-wat +25,493,527, union-gate +25,487,590 relative to this build.
Other steps differ only by small source growth. The concat implementation
compares source streams to combined.wat, then reads them again if different;
both logs say Wrote. Layout/union gates hash compiler inputs and fall back to
reading/lowering the closure when facts are stale. These existing paths
explain how concurrent source changes can produce this pattern without a new
process or persistent extra gate. The historical report has no per-file read
trace, so the exact historical invalidating edit is unproven. Do not attribute
it to a particular worker. Current source growth alone is not the extra work.

The failed measurement is retained as a real failure, not discounted or
relabelled as a pass. The fresh complete locked build demonstrates that the
failure is no longer reproducible. Per the task's stop condition, no redundant
repair, budget adjustment, gate bypass, additional build, emulator run or broad
review was performed. Foreground worker notified on the append-only board.
Only this note is committed. No boxes or emulator slots were used.
