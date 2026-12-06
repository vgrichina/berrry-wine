# Native profile cumulative cap: unresolved enforcement prerequisite

The requested opt-in 6,000,000,000-byte cumulative batch cap is **not
implemented**. This task produced finite synthetic counterexamples and a
read-only filesystem capability inspection. It did not change collector,
storage planner, postprocessor, limits, or native binding behavior.

Evidence is in `scratch/runs/native-profile-cumulative-cap-20261206T2100/`:
`probe.cjs`, `probe.json`, `environment.json`, `focused-tests.log`, and each
synthetic writer's closed receipt and original output files. The inspected
source revision is `6059e42261c5c4221d349efcee8716fa66d4b4c5`; source SHA-256
identities are in `environment.json`. The run contains no game media, real
profiles, engine downloads, snapshots, WARP recordings, or source snapshots.

## Concrete gap and bound requirement

`runBounded` bounds stdout/stderr and optionally inherits `RLIMIT_FSIZE`.
`postProcess` applies that optional per-file limit to injection. `collect`
starts an engine/perf process scope, saves live maps/JIT dumps, and writes
additional evidence. The storage planner explicitly leaves enforcement to
writers. None of these interfaces currently provides an aggregate kernel
quota, a bound on lifetime file creation, or a writer bandwidth bound.

The counterexample invokes the maintained `runBounded`, without perf or an
engine. One external Node process writes 16 files across two roots, each
2,048 bytes, with a 4,096-byte inherited per-file limit and no pipe output.
Its successful closed receipt accompanies 32,768 direct bytes, exceeding a
synthetic 8,192-byte cumulative allowance. Another invocation succeeds and
leaves 34,816 bytes: subsequent-trial refusal is also absent. These are
demonstrations of missing enforcement, not passing cap acceptance tests.

A separate process creates 128 files of 1,024 bytes each while subject to
`RLIMIT_NOFILE=32` and `RLIMIT_FSIZE=4096`. It closes each file before opening
the next. Thus multiplying an open-descriptor limit by a per-file limit is
not a valid bound on files created between observations. The same issue
applies with one writer process. A process-count limit alone does not solve
it. A polling interval is not a guaranteed maximum scheduling delay, and
neither an estimate nor a between-trial check establishes a live bound.

The inspected `/home` filesystem is ext4 mounted
`rw,noatime,lazytime,commit=30`. Read-only `tune2fs -l /dev/vda1` reports no
quota/project-quota feature; the mount has no active quota option. There is
no available batch quota in the current writer topology to supply the
required enforcement bound. This is not a claim that the host lacks the
privilege to build a different topology. Enabling or remounting quotas on
the shared root filesystem was not attempted.

A complete implementation still needs a kernel-enforced aggregate backing
limit or a proven lifetime writer/file budget, covering collection, engine
JIT output, injection-created ELF files, and postprocessing. It must route
all actual writers into that budget, preserve same-PID external map access,
and specify the maximum overshoot from enforced limits. Simply adding a
recursive poller to the present directories would leave that prerequisite
unresolved. No such poller was added or presented as a cap.

## Accounting and closure observations

The run-only inventory demonstrates accounting requirements, without claiming
enforcement: overlapping roots and hardlinks are deduplicated by device and
inode; directories are visited once; symlinks are not followed. A sparse
1,048,576-byte regular file has zero allocated blocks on this filesystem.
Charging apparent size counts its hole; charging only allocated blocks would
understate the possible captured logical bytes. A future cumulative ledger
also needs to define truncation/unlink treatment and avoid granting credit
for paths that disappear between observations. This inventory does not
observe transient creation/deletion and is not sufficient for that ledger.

The under-cap direct writer succeeds unchanged. An external descendant
writes directly, inherits the per-file limit, exits, and is awaited by its
parent. Both recorded PIDs are absent after the parent closes. All synthetic
invocations have finite 3-second deadlines and closed receipts. No unrelated
process groups were signalled. Existing postprocessor timeout and descendant
limit tests also pass; exceed-triggered batch termination and refusal remain
unimplemented and unproved.

Five existing focused test files pass, reporting eight tests: postprocessing,
storage planning, retention, V8 binding, and stripped SpiderMonkey binding.
No maintained code changed, so the full build was not run and no code commit
is claimed. No guard was reduced. The actual free-space observations remain
above 1,500,000,000 bytes; the synthetic probe observed 6,582,575,104 bytes
before and 6,581,899,264 bytes after its initial cases. Existing 128 MiB
per-file, injection, 1,560,000,000-byte remote/packer floor, and 100 MB archive
limits are unchanged. Strict native BEGIN/complete-END and engine/module/JIT
binding code is untouched.

No workers, game/emulator/engine/profile captures, Boat boxes, broad cleanup,
or protected rejected actions were performed. CPU and FPS are null, with no
speed claim. Box ID, state, expiry and stop receipt are null. Original
synthetic evidence is retained; `result.json` is written last.
