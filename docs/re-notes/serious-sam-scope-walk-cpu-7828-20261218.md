# Serious Sam scope walk, CPU7828 (2026-12-18, unadopted)

Windows 98 emulator performance tooling for the exact Serious Sam CPU A/B.
Evidence: `scratch/runs/serious-sam-scope-walk-cpu-20261218T7828/`.
No full corpus attempt, game, full60, candidate1094 adoption or CPU gain.
No benchmark box was created.

Released CPU7812 source/helper pins and both compressed/raw binary Git patches
were authenticated before editing. Its sealed 355/378 deadline failure remains
UNADOPTED, as do the earlier retained scopes. Current main was pulled first;
peer WIP was preserved.

`checkAllocations` now computes requested ancestor topology once per synchronous
operation. Traversals carry active scopes and enter nested scopes at exact paths.
Every operation and ENOENT retry still creates fresh allocation/inode state;
every physical write must still obtain current actual lstat/statfs admission.
Independent per-scope inode sets preserve hardlinks across nested and unrelated
boundaries. Unrelated requested roots remain conservatively additive. Symlinks
and FIFOs are counted with lstat and never followed or opened by the walk.

A source-only operation-count control compared the released function reconstructed
in memory from its authenticated patch with the current function. Both visited
exactly the same 12,447 actual paths/inodes/block counts across three censuses
and performed the same three physical writes, 51 bytes, to the same output inode.
Both returned identical allocations and output SHA. Released code performed
112,023 root-membership comparisons and 111,996 prefix tests. Current code
performed 12,483 active membership visits and 12,447 exact-entry lookups, with
zero per-inode prefix tests. This establishes a mechanism reduction, not elapsed
or CPU performance improvement. Both arms retained fresh outer write guards.

Source-only extraction of the maintained allocation boundary tests passed:
independent nested/deep and unrelated hardlinks, `a`/`ab` prefix collisions,
symlink/dangling-symlink no-follow, FIFO metadata, fresh stats on repeated calls,
unvisited scopes below symlinks, actual cap and simulated floor refusals,
atomic-rename ENOENT rescan, bounded persistent ENOENT and immediate EACCES.
These tiny controls stayed within the initial 512 KiB allocation ceiling.
The maintained file is discovered in the unit tier; the complete suite was not
successfully run for this candidate.

Two authorized focused attempts failed before their first test. The first
incorrectly charged peer future headroom to the worker allocation cap as well
as the independent disk floor. A read-only causal control reproduced the false
refusal and proved the corrected composition accepts the same tree while true
worker-cap and peer-floor negatives still refuse. The second generated launcher
nevertheless referenced the old guard and a nonexistent script. Both process
scopes exited 1 with both EOFs, no termination or leaks, unchanged pinned source,
and all tracked PIDs subsequently absent. A separate handoff-parser preflight
refusal started no child. All failures and their source recovery are retained;
there was no further focused runtime attempt or deadline extension.

The full maintained async growth/retry/vector/close/quarantine controls and
current legacy-default byte proof remain unearned. CPU7812's historical
682c88593 default-byte proof is retained but is not new candidate acceptance.
No build or code commit was attempted. Both maintained files remain uncommitted
UNADOPTED WIP, recoverable from the recorded Git base plus exact binary patch.
Only this dated disposition is published.

The existing complete plan requires 128,413,696 new bytes before charging all
four retained scopes. At the recorded planning census, all current peer and
root/Git allowances left only 65,007,872 bytes above the owner floor; that plan
would put free space at 1,436,594,176, below 1,500,000,000. The old 176 MiB plan
was not reused and no full retry was launched. A later coordinator clarification
allows proposing a different bounded producer with honest refusal on unknown
growth; this task did not earn focused acceptance or such a reviewed plan.

Remaining cost is source-backed in `remaining-cost.json`: the closed CPU7812
355-object prefix contains 355 separate cold CLI and 355 cold Node recoveries,
1,420 original-source opens implied by its producer, and 2,204 dictionary
recoveries with 32.01 seconds of overlapping shared-box diagnostics. Its literal
journal contains 2,095,923 bytes, including 1,650,598 bytes of close/proof fields.
`memoryBase` rehashes and decodes each dictionary; `decodeMemory` calls it for
every original-source decode; each cold recovery fsyncs and rehashes its output.
`save` fsyncs both every receipt and its parent. These costs remain after the
membership change; their diagnostics do not establish full-run timing.

A concrete next source-only cause control is a literal receipt pack with an
explicit path/offset/length/SHA map, durable fsync, then separately cold recovery
and comparison of every original receipt byte, retaining all unknown metadata
and actual stream closures. Only a new complete producer/transient plan and
unchanged sixfold next-write allocation guards could justify a smaller enforced
scope. This is a proposal, not an implemented layout, metadata-bound relaxation,
permission for a full run, or permission to remove/offload old evidence.

Terminal auditing matched all 843 originals to the independent sealed inventory,
all CPU7804/7812 sealed files including physical blocks, and every CPU7784/7796
entry including physical metadata. All original scopes, failed partials and
closures remain. Four protected outer dependencies were not edited.
Box ID, state, expiry and stop receipt are null.
