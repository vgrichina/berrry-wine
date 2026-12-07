# Resident direct shrink/realloc writer participation

Worker arcanum0912, 2026-12-07. Run:
`scratch/runs/arcanum-direct-shrink-realloc-writer-integration-20261207T0912/`.
Windows 98 emulator allocator compatibility engineering toward Arcanum loading,
following [0668](arcanum-heap-validation-stable-view-integration-20261207T0668.md),
[0644](arcanum-bin-flush-and-free-list-reader-integration-20261207T0644.md),
[0624](arcanum-small-block-bin-writer-participation-20261207T0624.md) and
[0588](arcanum-allocator-header-writer-participation-20261207T0588.md).
Original loading remains unresolved. Production control binding and compactor
admission remain OFF. CPU and FPS are null.

Previously bound `heap_shrink` and `heap_realloc` now enter one balanced writer
interval for their entire synchronous transaction. They first call the existing
pure complete resident validation planner, without acquiring a reader or
upgrading reader ownership. It proves all published arena extents, exact target
membership, complete bins and ordinary list, aliases, termination and exact live
charges before any allocator mutation. Malformed headers after the target or
a prospective allocation fit still refuse. The planner and its aggregate262144
visit budget are unchanged; no prefix cache, counter adjustment or owner guess
is introduced. Locating the old charge then reads at most1024 already-proved
registry rows rather than assuming it belongs to the current bump arena.

Shrink rounds the retained extent as before and preserves subminimum padding.
A real split writes the old size, new tail size/link, instance-private bin/root,
live charge and free statistic in that writer interval. The tail joins its exact
bin, or prepends to the ordinary list when above the bin ceiling. The retained
payload and arena cursor do not change; tails are reusable allocator blocks,
not released arena storage. Repeated shrink does not insert a second tail.

Realloc preserves the whole old block for equal/smaller requests. Growth uses
the existing resident allocation planner, which independently completes its
own bounded262144 proof before its first write. This is a second complete
proof, not a budget restart for a partial view. Total proof work is bounded by
524288 visits plus1024 registry rows. If allocation refuses, old headers,
payload, bins, roots, cursors, charges and statistics remain unchanged. After
allocation succeeds there is no fallible free or second admission: direct
memory operations copy the entire old payload and publish the old block into
the resulting private list/bin. Reused allocation zeroing remains intact; the
ZEROINIT flag additionally zeros the requested new payload before copying its
old prefix. NULL realloc uses this same resident allocation/zeroing path.
Apply contains no imports, paging, callbacks, waits or pressure recovery.

Never-bound legacy bodies retain their bytes and behavior. Previously bound
detached, restored-detached, poisoned or retired identities cannot escape to
legacy code. Global-tagged targets, large targets, unsupported flags, sparse
arenas, control overlap, invalid/incomplete charges and requests needing refill
refuse unchanged. This does not integrate Global ownership claims, arena
registration/refill/recycle, sparse/large allocation, render/thread/host transfer,
attached snapshot lifecycles or compactor admission.

Allocation ownership is an explicit caller precondition: the resizing caller
must own the live allocation and execute its instance serially. Instance-private
free roots remain private. A header or arena charge does not prove which peer
owns a live allocation. Writer participation excludes readers, not peer writers
or direct guest structural stores. Complete local accounting conservatively
refuses unobservable peer-private free blocks; this work does not establish a
shared allocator lock or a general concurrent compactor protocol.

The focused test executes the actual production functions through test-only
exports, in two actual native instances sharing exactly512MiB, one on a native
Node24 Worker. Imports throw. Independent complete-memory digests and every
mutable global in BOTH instances verify expected successes and unchanged
refusals. Cases cover rounding, minimum/short tails, populated bins and ordinary
lists, realloc bin/ordinary splits and full removals, copy/zeroing, OOM, multiple
arenas, late malformed metadata, aliases/cycles, proof exhaustion, free/interior
pointers, Global/large/sparse/control exclusions, nested readers/writers, peer
reader contention, detach/restored-detach, poison and retirement. The peer quits
normally and is joined with no pending requests.

The first native scope failed an authored expected statistic: existing resident
allocation does not add bump-boundary membership visits to `heap_stat_steps`.
Memory matched. Its failure, logs and pre-correction test patch remain unchanged.
A new fixture scope corrects those three expected bump counters to zero, without
changing source behavior or contacting a closed endpoint. Final verification
counts and receipts are recorded in the run.

Final resize acceptance passes199 checks:18 exact complete-memory/both-global
mutation deltas and165 unchanged complete-memory/both-global cases, plus
structural and semantic checks. The worktree fixture observes4417 mutable
globals per instance; the staged-source fixture observes4415, excluding the
foreign WIP globals. Both execute the same owned resize transaction. The new
nested realloc case holds the caller's writer interval while allocation splits
a bin and old-block insertion uses that same bin, preserving the caller's depth.
The20 prior suite identities pass on the worktree:218 validation checks,
211 production checks,300 mixed operations with17 address reuses, primitive23,
reader25 and mapping20 groups/48 observations, with the remaining maintained
and legacy cases. The new resize suite makes21 worktree suites. Four staged
suites separately verify resize, validation, production allocation and writer
primitives. Both locked absolute Node24 builds pass. Compiler inputs and the
final normal-build module are pinned, and all477 recovery files reconstruct
in memory from Git and diffs without a second source tree. Historical first-scope
failure remains a failure; the later corrected scopes are separately identified.

No original is launched: disabled binding makes an unbound boot no proof of this
integration. No serialized original query/input/PNG, snapshot, WARP, profile,
benchmark, Boat box, Wine, Python, spawned agent or worktree is used. Frozen
LF20320 producers, rejected actions AND parts, foreign WIP and old evidence stay
read-only. A detached finite controller uses a900-second one-slot queue without
preemption. Normal quit, child joins, both EOFs, gzip finish/decode/fsync and slot
release precede sealing. Inputs are up and queues empty. The board watcher began
after the initial helper edit; the initial board tail was read before ownership.
Home free space stays above1.5GB.

Recovery uses the recorded Git base plus binary diffs and owned-file patches,
compiler/runtime hashes and retained tested modules. Reconstruct in memory and
verify each hash; do not overwrite the shared tree or create source-tree copies.
The unique per-app entry is
`scratch/perf-suite/arcanum_demo/direct-shrink-realloc-writer-integration-20261207T0912.json`.
Box ID/state/expiry/create/delete/stop receipt are null. Publication, locked
absolute Node24 build, focused/maintained verification, preservation and closure
receipts are in the run. `result.json` is written last.
