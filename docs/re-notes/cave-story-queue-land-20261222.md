# Cave Story completed queue archive landing — 2026-12-22

This task completes the released WIP for the emulator's guest input helper.
It does not capture real-user input. The opt-in completed-exchange archive
preserves original command/reply bytes, IDs and order, syncs before retiring
completed IPC names, and keeps cancellation and default retention behavior.

The strict initial pull was current at `b35fdbe13`. All five physical source
hashes and all 8,898 artifacts in the prior finisher's manifest matched.
The helper/test hashes match the final-source 512-pair and seven native cases,
including initial parent-directory fsync and its injected failure. The four
original atomic/control/driver/topology regressions and eight relevant source
dependencies match the prior tested Git revision. Those passes are carried by
reference without needless reruns. Both earlier failed 6,000/full-build scopes
remain closed and immutable; neither is a code acceptance result.

Evidence: `scratch/runs/P0-P2-cave-story-queue-land-20261222/`.
The original admission/completion endpoint remains **14:07:08 UTC**. The two
remaining checks wait for an actual capacity-changing event and recovered
headroom, expected from the automatic watchdog prune due 13:37:37 UTC. No
manual prune, configuration change or historical evidence removal is allowed.

The 6,000 default/archive exchange cap remains 53,923,840 bytes. Re-deriving
the normal full-build bound against the actual include closure found
29,069,318 source bytes versus the old plan's 29,063,975. This increases the
full-build cap from 43,888,640 to **43,896,832 bytes**; it never shrinks the
work or output allowance. The planning assertion that discovered this change
preceded all native runtime. Admission requires real heavy/three-emulator
leases, 8,000,000,000 free bytes plus the stage's actual cap, and an immediate
locked recheck. The live disk guard stays at 8 GB every 250 ms, alongside RAM,
RSS, output and absolute deadline bounds. No historical-variation reserve,
fixed stability gate or blanket extra minimum is added.

The build command must be exactly
`flock /tmp/wine-build.lock bash tools/build.sh`, with normal environment and
all gates. Publication requires both remaining checks to pass. No game or
performance acceptance follows from authored fixtures. No worker, remote box
or deployment is part of this task; box ID/state/expiry/stop receipt are null.
The full owner goal remains active.

## Completed checks and landing

Automatic watchdog pruning completed with 14,628 files removed and 1,560 MB
freed. Actual free space recovered from 8,040,456,192 to 9,640,992,768 bytes.
The fresh 6,000 scope's locked immediate recheck admitted at 9,640,988,672
bytes. It completed at 13:40:26 UTC with **6,000 default and 6,000 archived
exchanges PASS**, exact reconstructed bytes and ordered IDs, durable-before-
retirement ordering, and all six write/fsync/deadline fault checks passing.
Default files allocated 49,156,096 bytes versus 1,728,512 bytes for archive
files (96.5% lower). This measures authored fixture filesystem allocation.
Maximum observed stage output was 51,515,392 bytes, below its unchanged cap.

The exact normal locked full build then admitted at 9,470,115,840 bytes and
**PASSed every gate**, without preload, output override or skipped gates.
The compile emitted both normal and compatibility modules; test discovery
passed for all 3,917 entries, including the new unit regression. Both fresh
native scopes exited 0 with no cancellation, disk/observer failure or leaks.
Both stdout/stderr streams reached real EOF, finished gzip and were fsynced;
recorded gzip byte counts were verified. The actual admission tool joined 0.

No implementation correction was needed. The released helper and test remain
byte-identical to their verified final-source passes. The feature, regression,
lifecycle documentation and all three notes are ready for explicit-path
publication together. Earlier failed scopes and historical accounts above
remain intact. Final publication and lock-release receipts are recorded in
this run's `result.json`, written last after the strict pull/push.
