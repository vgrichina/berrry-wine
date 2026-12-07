# Resident HeapValidate stable view transactions

Worker arcanum0668, 2026-12-07. Run:
`scratch/runs/arcanum-heap-validation-stable-view-integration-20261207T0668/`.
Windows 98 emulator allocator compatibility engineering toward Arcanum gameplay,
following [0644](arcanum-bin-flush-and-free-list-reader-integration-20261207T0644.md),
[0624](arcanum-small-block-bin-writer-participation-20261207T0624.md) and
[0588](arcanum-allocator-header-writer-participation-20261207T0588.md).
Original Arcanum loading remains unresolved. CPU/FPS are null.

Previously bound HeapValidate now owns one balanced exclusive reader interval
across private-handle validation, optional live-pointer validation, all published
resident arena extents, every small-block bin, the complete ordinary list and
live-byte accounting. Invalid flags refuse before admission. Return registers
and stdcall stack cleanup retain their API semantics; last error is unchanged.
Previously bound shared-authority heap handles conservatively refuse without a
host call. Never-bound shared-authority routing and legacy traversal remain.

The participating validation helpers use the same read-only transaction. Exact
block validation retains its structural size result, including a free block;
live-block and exclusion operations reject the requested free header. An arena
accounting request must name an actual published arena record. All participating
helpers conservatively require the entire locally accounted resident view, even
when their legacy counterpart examines only a target arena. Unobservable
peer-private free blocks cause an accounting refusal rather than an invented
live membership. Private heap magic alone remains insufficient: the handle
must be an exact live allocation in the same complete view.

Legacy live/accounting/exclusion helpers call the internal void bin flush.
Inside a reader that writer would refuse, leaving bins absent from their
ordinary-list traversal. Participating calls therefore never enter those
legacy bodies; they inspect bins directly and never flush. Never-bound bodies
and their valid flush side effects remain intact. No raw returned list pointer
is treated as a durable lease.

One aggregate 262144 visit budget covers target/handle membership, registry
and overlap checks, all extent walks, every bin and ordinary member, and
ordinary/bin alias comparisons. Exact membership uses the unchanged resident
`hp_member` proof; whole spans use its pure direct translator. Complete arena
walks include malformed headers after a requested pointer. Bin head/tail pairs,
class sizes, exact final tails and NULL termination are checked. Cycles exhaust
the bounded proof. Different classes cannot alias; matching ordinary/bin nodes
are compared explicitly. The planner has no stores, global scratch, imports,
callbacks, paging, allocation, waits or pressure recovery. Reader release
failure invalidates its answer without repairing poison or another owner.

HeapCompact's public entry explicitly refuses every previously bound identity
before validation or mutation, with error87 and its ordinary return/stack
cleanup. Reader validation is not compactor admission; there is no upgrade or
validate-release-mutate gap. Production control binding and compactor admission
remain OFF. Global/refill/recycle/sparse/large/render/thread/host and attached
snapshot lifecycles are outside this change. Writer participation still excludes
readers rather than peer writers or direct guest stores. Instance-private list
ownership and single-executor requirements remain.

The native focused fixture uses two actual instances, one on a native Node24
Worker, sharing exactly512MiB with throwing imports. Independent expected
complete-memory digests and every mutable global in BOTH instances distinguish
API return-register deltas from allocator mutation. It covers success, bins,
ordinary lists, exact/free/live/private-handle semantics, late malformed nodes,
aliases/cycles, nested reader depth, own/peer writer and peer reader contention,
empty/full arenas, holes, detach/restored-detach, poison/retirement and bounded
acyclic exhaustion. Static gates admit only the precise pure validation reader
boundary; no production bind or compactor reader is allowed.

No original is launched: disabled production binding means unbound boot is no
proof. No serialized game query/input/PNG, snapshot, WARP, profile, benchmark,
Boat box, Wine, Python, agent spawning, worktree or public deployment is used.
All frozen/rejected actions AND parts, LF20320 producers, historical failures
and foreign WIP are preserved. The board watcher began after initial edits;
this limitation is recorded. Native controllers are detached, finite and
supervised, with a900-second slot queue and no preemption. The fixed shared
512MiB fixture takes one slot. Normal peer quit, child joins, both EOFs, gzip
finish/decode/fsync and slot release precede result sealing. Inputs are up and
queues empty. Home free space stays above1.5GB.

Recovery uses the recorded Git base plus binary source diffs and owned-file
patches, exact compiler/runtime input hashes and retained tested modules.
Reconstruct in memory and verify every hash; never replace the shared checkout
or copy source trees. The unique per-app entry is
`scratch/perf-suite/arcanum_demo/heap-validation-stable-view-integration-20261207T0668.json`.
Box ID/state/expiry/create/delete/stop receipt are null. Final verification,
maintained suite results, locked absolute Node24 build, publication, recovery
and closure receipts are recorded in the run. `result.json` is written last.

The native worktree validation fixture passes218 checks with every one of4417
mutable globals compared per instance. The fresh staged-source fixture passes
the same218 checks with4415 globals per instance. Both prove complete512MiB
memory equality or independent API/legacy expected deltas, with normal peer
quit and zero pending requests. The refined fixture explicitly uses the actual
shared-authority handle tag and a nonzero last-error sentinel. The earlier
passing native scope remains unchanged. Staged production211 checks plus300
mixed operations/17reuses and primitive23 also pass. Final review then charged the bounded outer arena-registry traversal to the
same aggregate budget; fresh locked-build and native fixtures verify that
stricter accounting. Earlier passing scopes remain unchanged. The staged-source
fixture is compiled from Git's index in memory, without foreign source WIP or
a second checkout.

Final-source verification passes all20 worktree suites: the17 maintained suite
identities, focused validation, legacy HeapValidate and legacy heap API handles.
It retains211 production checks,300 mixed operations/17reuses, primitive23,
reader25 and mapping20groups/48observations. The final staged-source validation,
production and primitive suites all pass. Both final validation fixtures retain
218 checks, including44 independent complete-memory/both-global delta cases and
167 full-memory/both-global preservation cases. Locked absolute Node24 build-v2
passes. All153 WAT inputs match their respective final build/worktree or staged
fixtures. All peers quit normally with zero pending requests; controllers close
with both EOFs, gzip finish/decode/fsync and released slots. No source changes
follow these passing final runs. Publication and final closure are sealed in
the run.
