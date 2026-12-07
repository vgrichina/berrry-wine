# Resident Global allocation, tag, query and free transactions

Worker arcanum0952, 2026-12-07. Run:
`scratch/runs/arcanum-resident-global-allocation-writer-integration-20261207T0952/`.
Windows 98 emulator allocator compatibility engineering toward Arcanum loading,
following [0912](arcanum-direct-shrink-realloc-writer-integration-20261207T0912.md),
[0668](arcanum-heap-validation-stable-view-integration-20261207T0668.md),
[0644](arcanum-bin-flush-and-free-list-reader-integration-20261207T0644.md),
[0624](arcanum-small-block-bin-writer-participation-20261207T0624.md) and
[0588](arcanum-allocator-header-writer-participation-20261207T0588.md).
Original loading remains unresolved. Production control binding and compactor
admission remain OFF. CPU and FPS are null.

Previously bound GlobalAlloc now holds one balanced writer interval across
complete resident proof, resident allocation, deterministic zeroing and tag
publication. The never-bound legacy body retains its bytes and behavior.
Resident mark and atomic claim helpers participate in the same writer protocol.
The actual GlobalFree path holds one writer interval across its complete proof,
atomic GLOBAL_LIVE claim and nonfailing bin/ordinary-list publication, live
charge decrement and free statistic. It does not claim a helper interval alone
integrates its caller. The tag CAS retains cross-instance single-winner behavior.

Every path first uses the existing pure complete resident validation planner.
It proves exact header boundaries, every published arena, full extents including
headers after the target, complete bins and ordinary membership, exact tails,
NULL termination, aliases and live charges before any allocator mutation. One
aggregate262144 visit budget remains unchanged. Allocation then uses the
existing independently bounded resident allocation plan; total proof work is
bounded by524288 visits plus1024 previously proved registry rows. Free locates
the target's authoritative charge before claiming; it never assumes the current
bump arena owns the target. No fallible operation follows successful allocation
or claim+free. Apply has no imports, paging, callbacks, waits or pressure recovery.

Query-only GlobalSize and shared query helpers use a balanced exclusive reader
interval around the full proof and tagged-header read. A caller's nested reader
depth is preserved. Queries cannot upgrade a writer; writers cannot upgrade a
reader. GlobalLock's returned raw pointer has no durable lease after release.
GlobalLock/Unlock obtain helper query protection only, not a handle lifetime.

Standalone mark requires an explicitly owned live allocation, not merely a
plausible header. Claim alone preserves its existing primitive semantics and
is not an integrated realloc or lifecycle transaction. The bound GlobalReAlloc
handler now refuses before touching its tag: its composite claim/realloc/remark
operation remains unsupported. Without this narrow guard, admitting the claim
helper would accidentally route that unsupported caller into resize support.
Other OLE, clipboard, common-control, Win16, thread, render and host lifecycle
composites remain explicitly outside this integration. Sparse/nonresident,
large, refill and attached snapshot lifecycle support remain incomplete.
Previously bound detached, restored-detached, poisoned or retired identities
cannot fall back to legacy code. Never-bound legacy bodies are unchanged.

Allocation ownership and serial instance execution are explicit caller
preconditions. Instance-private free lists remain private. Neither a header,
a tag nor an arena charge identifies a live allocation's owner. Writer
participation excludes readers, not peer writers or direct guest structural
stores. Complete local accounting conservatively refuses unobservable peer
private free blocks rather than inventing ownership. This work does not create
a shared allocator lock or admit concurrent structural guest/lifecycle writes.

The native focused fixture executes actual production handlers and helpers in
two actual native instances, one on an absolute Node24 Worker, sharing exactly
512MiB. Imports throw. Independent complete-memory digests and every mutable
global in BOTH instances check successful deltas and complete unchanged
refusals. Cases cover allocation+mark, query, atomic claim, composite free,
double free, same-address reuse, successor preservation, bins/ordinary lists,
late malformed metadata, aliases/cycles, exact charges, bounded proof exhaustion,
nested ownership, peer reader contention, detach/restored-detach and poison.
A real two-instance claim race proves one winner with both writer holders active;
that deliberate duplicate claim test does not infer general shared ownership.
Final counts and retained-suite identities are recorded in the run.

The first native scope failed an authored legacy GlobalAlloc counter expectation:
its unchanged legacy bump path increments heap_stat_misses. Complete memory
matched. Its logs and pre-correction fixture remain unchanged. A new task-local
fixture predicts that exact diagnostic counter and distinguishes the void mark
return from a default numeric zero. Source behavior is unchanged by that
correction, and no closed process or endpoint is contacted.

No original is launched: disabled binding makes an unbound boot no proof.
No serialized game query/input/PNG, snapshot, WARP, profile, benchmark, Boat
box, Wine, Python, agent spawning or worktree is used. Frozen LF20320 producers,
rejected actions AND parts, foreign WIP and old evidence remain read-only.
Detached finite native controllers use a900-second one-slot queue without
preemption. Normal peer quit, child joins, both EOFs, gzip finish/decode/fsync
and slot release precede sealing. Inputs are up and queues empty. Home free
space remains above1.5GB.

Recovery uses the recorded Git base plus binary diffs and owned-file patches,
compiler/runtime hashes and retained tested modules. Reconstruct in memory and
verify each hash; do not overwrite the shared tree or create source-tree copies.
The unique per-app entry is
`scratch/perf-suite/arcanum_demo/resident-global-allocation-writer-integration-20261207T0952.json`.
Box ID/state/expiry/create/delete/stop receipt are null. Final verification,
locked absolute Node24 build, own selected-hunk publication and closure receipts
are retained in the run. `result.json` is written last.

The retained direct suite initially failed an obsolete blanket Global-free
unsupported assertion in native-v3. That closed failure is preserved unchanged.
The same211-check identity now tests incomplete live charge rejection in a new
fixture/native-v4, with source unchanged.

Final validation: 334 Global checks passed in both worktree and
selected staged source. Each uses actual full shared512MiB and both instances'
4417 worktree / 4415 staged mutable globals.
Real claim and composite-free contention each produced exactly one winner,
with both writer holders active. Exact successful deltas and full unchanged
refusals passed, including non-current arena charge ownership and dirty-payload
zeroing on allocation and same-address reuse.

All22 worktree suite identities passed (direct allocator in fresh native-v4;
other21 in native-v3), preserving all21 prior identities:199 resize,
218 validation,211 production with300 mixed operations and17 address reuses,
23 writer primitive,25 reader,20 mapping groups and48 observations, plus the
maintained legacy suites. Seven selected-index native suites passed: Global,
resize, validation, production direct allocator, writer primitive, GlobalLock
handle and Global allocation/reuse. Locked absolute Node24 build-v3 passed.
All153 compiler inputs are independently pinned for worktree and staged tests;
all40 files containing pre-existing foreign WAT WIP appear only in the
worktree closure; each nonowned staged file matches its Git parent. All480 recorded
source/test inputs reconstruct in memory from Git and binary diffs.

The first final input-audit script expected only the helper source to differ
between worktree and index, overlooking39 other pre-existing foreign WAT files.
That audit failure is preserved unchanged; new input-proof-v2 verifies every
foreign file against both initial worktree hashes and its Git parent. All153
actual native compiler hashes matched their respective closures throughout.
No source or native fixture was changed for this audit correction.
