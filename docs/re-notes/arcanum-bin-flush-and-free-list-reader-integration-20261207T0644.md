# Resident production bin flush and free-list inspection

Worker arcanum0644, 2026-12-07. Run:
`scratch/runs/arcanum-bin-flush-and-free-list-reader-integration-20261207T0644/`.
Windows 98 emulator allocator compatibility engineering toward Arcanum loading
and gameplay, following [0624](arcanum-small-block-bin-writer-participation-20261207T0624.md)
and [0588](arcanum-allocator-header-writer-participation-20261207T0588.md).
The original Arcanum loading failure remains unresolved. CPU/FPS are null.

The checked production `heap_bins_flush()` export returns1 on success and0
on refusal. Participating flush reuses the actual allocator's complete bounded
bin/ordinary-list plan before publishing any tail or private root. Empty bins
and an empty ordinary root are valid. Nonempty bins prepend in ascending class
order, exactly as the legacy flush did; each exact tail links to the previous
ordinary root and its head/tail pair becomes zero. No cursor, arena charge,
allocation statistic, header size or payload is changed by a flush.

The plan checks every bin's paired head/tail, exact class, authoritative arena
and header membership, exact final tail and NULL termination. It also checks
the entire ordinary list, including nodes after any prospective fit. Different
bins cannot alias because their required sizes differ; matching-class ordinary
nodes are compared against the validated bin chain. Repeated nodes in a
single chain create a cycle and exhaust the bounded proof. All membership,
registry and cross-chain walks share the same aggregate262144 visit budget.
There is no prefix cache, counter reset, owner guess or weakened compactor
validator. The common nonfailing apply has no imports, paging, callbacks,
waits or lock acquisition; it balances only its own writer interval.

Bound `heap_free_census(bucket)` now acquires exclusive reader admission and
counts both bins and the ordinary list without flushing or writing allocator
state. A valid empty census returns0; refused or incomplete views return-1.
Bucket32 counts all free nodes; other buckets retain the floor(log2(size))
selection. Every list is checked even when it cannot contribute to that bucket.
Nested calls preserve the caller's reader depth. Readers refuse own/peer
writer ownership, competing readers, detach, poison and retirement. A failed
reader release invalidates the answer without repairing a poisoned domain.

Bound `get_free_list()` validates under its own balanced reader interval and
returns the ordinary root only when bins are empty. With bins present it
returns0 unchanged: a single ordinary pointer cannot represent the complete
free set. Zero is also the empty-list result, so it is not an admission token.
Call the checked writer flush separately and check its result if an ordinary
list is needed. A returned pointer carries NO durable stable-view capability:
an idle caller's protection ends before control returns. Only an independently
held exclusive reader interval can protect subsequent synchronous traversal;
after its release, ordinary allocation may make the same address live.
Existing thread/render/host ownership-transfer users must not interpret this
export as an integrated lifetime protocol.

Never-bound legacy census, getter and internal flush retain their previous
bodies and side effects. A previously bound detached, restored-detached,
poisoned or retired identity never falls back to those bodies. The old internal
void flush boundary routes participating calls through the checked operation,
but legacy callers that ignore its status are not thereby safe transactions.

## Remaining integration boundaries

The existing HeapValidate helpers, HeapCompact entry and other validation
callers live in `src/09a0b-handlers-base-late.wat`, outside this task's
explicit source ownership. They remain unintegrated; this task does not
claim that their validation transactions acquire a stable view. The
source scope excludes their transaction entry points. Native EDIT/input
observers and protected UTinput/LF20320 producers are untouched. Global,
registration/refill/recycle, sparse/large allocation, purge/rewind, render,
thread and attached snapshot lifecycle also remain incomplete. Production
control binding and compactor admission remain OFF. Writer participation
excludes readers, not peer writers or guest structural stores; allocation
ownership, instance-private lists and single-executor requirements still apply.

## Verification and recovery

The maintained production-export fixture runs two native instances on one
fixed shared512MiB memory, one on a native Node24 Worker, with throwing imports.
It compares the entire memory image and every mutable global in BOTH instances
against independent expected deltas, or exact unchanged state on refusal.
The prior allocator105checks,300mixed operations/17reuses, primitive23,
reader25, mapping20groups/48observations and17maintained suites are retained.
New cases cover explicit production flush, nonmutating census/getter, multibin
order with either ordinary root, late malformed nodes, cross-chain aliases,
cycles, shared budget exhaustion, nested/exclusive ownership, competing reader,
detach/poison and raw-pointer lifetime. Final results belong in the run.

No original is launched: an unbound original boot cannot prove this integration.
No serialized game query/input/PNG, snapshot, WARP, profile, benchmark, Boat
box, Wine, Python, agent spawning or worktree is used. Frozen/rejected actions
AND parts, historical failures and foreign WIP remain unchanged. Controllers
are detached, independently supervised and finite, use a900-second slot queue
without preemption, and retain normal peer quit, child joins, both EOFs, gzip
finish/decode/fsync and slot release before sealing. Inputs are up and queues
empty. Home free space stays above1.5GB.

Recovery uses the recorded Git base plus binary source diffs and owned-file
patches, exact compiler/runtime input hashes and retained tested modules.
Reconstruct in memory and verify every hash; do not overwrite this shared
checkout or copy source trees. The unique per-app entry is
`scratch/perf-suite/arcanum_demo/bin-flush-and-free-list-reader-integration-20261207T0644.json`.
Box ID/state/expiry/create/delete/stop receipt are null. `result.json` is
written last after tests, locked absolute Node24 build, publication, recovery
verification and closure.

The worktree fixture passes211 checks and300 deterministic mixed production
operations with17 address reuses, comparing all4417 mutable globals per
instance and the complete512MiB memory. Normal peer quit joins the native
Worker with zero pending requests. The added production operations do not
change allocation charges, counters, cursors or payloads. Both locked absolute
Node24 builds pass; build-v2 includes the final reader-release check.

The first maintained suite preserves one static-contract failure: primitive
coverage had prohibited every production reader before inspection existed.
Only the exact pure `hp_inspect` function is now excluded from that prohibition,
with its precise enter/apply/leave call list and absence of stores, imports,
loops, indirect calls and waits checked. All other production reader and
compactor admission remains forbidden; a new explicit no-production-bind
assertion protects control binding. Primitive runtime cases are unchanged.
The original failed scope is retained unchanged; verification uses a fresh
fixture directory, without contacting any closed process or endpoint.

The fresh staged-source fixture also passes211checks and300mixed operations/
17reuses, comparing all4415 mutable globals in each instance. Its corrected
primitive23 passes. Together with the16passing worktree suites, all17
maintained suite identities have passing native verification; reader25 and
mapping20groups/48observations are retained. The earlier primitive static
failure remains a failure in its original scope. Locked absolute Node24
build-v3 passes. No implementation changed after the passing build/fixtures.
Only the owned helper/getter hunks, two focused tests and this unique note
are staged; all foreign helper bytes match the initial baseline exactly.
Both production fixture peers quit normally with zero pending requests.
The primitive fixture's deliberate dead-holder tests remain explicitly
distinct from ordinary peer shutdown. All controller EOF/gzip/fsync and
publication/closure receipts are sealed in the run.
