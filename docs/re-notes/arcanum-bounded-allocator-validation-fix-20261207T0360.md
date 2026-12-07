# Arcanum bounded validation: stable batching experiment, concurrency gate unmet

2026-12-07; worker `arcanum0360`; run
`scratch/runs/arcanum-bounded-allocator-validation-fix-20261207T0360/`.
Task ARCANUM-HEAP-20261202 / T-c2cdfca7 remains unresolved. No maintained
allocator correction, original run, gameplay claim or performance measurement
was published. The scratch prototype is explicitly **unqualified WIP**.

This is Windows 98 emulator compatibility/performance engineering. The native
fixture uses authored allocation patterns and ordinary allocator APIs; it does
not inspect or modify an original game's state or executable.

Start from [the latest bounded-work note](arcanum-bounded-compaction-validation-work-20261206.md),
[pressure refusal](arcanum-pressure-compaction-refusal-branch-20261205.md) and
[allocation history](arcanum-released-surface-allocation-history-20261205.md).
The recorded original's 960072-byte surface request remains blocked by exact
validation exhausting 262144 header visits after 297 successful nodes. This
task neither reran nor altered that historical failure. The 800-node authored
fixture independently reproduces its 323600-visit reference; generic OOM is
not the diagnosis advanced here.

## Native result

`fixture-v1/fixture.cjs` compiles the full current source through
`test/compile-src.js`. The test-only overlay exports private-global readers,
allocator wrappers and a deterministic scheduling seam. Two real WebAssembly
instances share one 512 MiB memory; the peer runs on a native Node worker
thread. Host imports are stubs, so this is allocator evidence, not game or
host-integration qualification.

The scratch batching helper stores up to 64 target addresses in fixed i32
locals, selects them in ascending address order, and traverses each arena
fresh for each chunk. It retains no proof between calls and adds no linear
memory. It charges every collected header read and every arena header read to
the existing counter. It does not replace the production compactor.

| Check | Observed result |
| --- | --- |
| Production bounded compaction, 800 nodes, budget 262144 | Refuses; independent exact reference 323600 reads |
| Stable fixed-64 batching | 6260 header reads: 800 collected headers plus 5460 traversal headers |
| Budget 6259 / 6260 | Refuses / succeeds, both ending at zero work |
| Undersized, Global-tagged, reserved-tagged, overflowing, interior, forged-tail and missing-arena targets | All refuse |
| Stable calls and refusals | Entire 512 MiB and all 4067 mutable globals in each instance preserved, except the expected work counter |
| Native peer merge during a fresh traversal | Prototype returns two nodes although one boundary has been removed |
| Fresh production exact check after that merge | Rejects the removed boundary |
| Legitimate peer split and remerge | Boundary restored, then removed; fresh production checks agree |
| Dedicated large arena release/reallocation by peer | Same guest address, record slot and complete four-word tuple reused |

The chunk maximum ranks are
`804,740,676,612,548,484,420,356,292,228,164,100,36`.
These are work counts, not CPU/FPS or proof that Arcanum's actual terminal list
would fit the unchanged budget after integration. The native fixture preserves
4096 bytes of live sentinels. Around the merge it hashes the entire memory
outside the two legitimately changed header/link pairs and compares both
instances' globals with the explicitly expected exceptions.

The peer counterexample is specific: main's **read-only test wrapper** observes
the peer's free chain. After the traversal reads the predecessor's old size,
the peer's ordinary compactor merges two blocks. The old successor header and
arena tuple remain unchanged, and the resumed traversal accepts that successor.
There is no cross-call cache. This disproves unconditional structural stability
of a fresh traversal over shared allocator state. It does **not** establish
that two production compactors legitimately own that same free chain; no
claim of a production private-list false acceptance follows from this fixture.
An ownership-based safety proof would have to cover that distinction and all
arena/mapping transitions before replacing serialization with an assumption.

The recycled tuple was
`[2130051072,2130653184,2130653184,602112]` both before release and after
reallocation. Tuple identity is therefore not a generation, even for an
ordinary allocator transition. No proof cache or partial epoch fix was added.

## Actual mutation boundaries that a correction must cover

The source audit is retained in `offline-audit-v3/mutation-audit.json`. It is a
census, not a complete concurrency proof. It includes direct WATX macro edges;
the first census omitted them. A failed offline v2 authoring attempt and its
assertion receipt remain unchanged. No native run was retried for that error.

| Source | Required review/mutation scope |
| --- | --- |
| `src/10-helpers.wat` | `heap_alloc` bin pop/high-end split/ordinary split/bump; `heap_shrink`; `heap_free_impl`; Global tag claim/mark; bin tail links/flush; arena register, charge, tail publication, release, sparse rewind and large/sparse allocation |
| `src/09a0b-handlers-base-late.wat` | Bins validation, flush, ordinary-list validation, radix link rewrites and coalescing; stability must last through use of the proof |
| `src/09ai-d3d-render-lifetime.wat` | Render retirement, separate render coalescer, and free-list adoption |
| `src/10i-thread-lifetime.wat` | Thread retirement, list take/adopt and nested allocator calls |
| `src/03-registers.wat`, `src/10-helpers.wat` | PTE publication/clear and mapping commit/release/rollback/decommit/republish; backing translation cannot change under an exclusive traversal |
| Loader/init paths | `load_pe`, `dll_claim_low`, `d3dim_worker_init`, `init_thread`: prove lifecycle quiescence or include their relevant mutations |

Simply placing the existing cross-instance mutex around whole heap functions
is not an acceptable correction. `src/01-header.wat` explicitly forbids holding
such a mutex across a host import, because a worker can await a main-thread RPC
while the main thread spins for that mutex. It also restricts nested locks.
Allocation has an OOM import and virtual-map locking; free/rewind can enter
watched-memory and translation paths. `g2w` expands `g2w-fast`, which can reach
`g2w_slow`, a pager/host import or lazy DIB access. Checking `guest_addr_mapped`
and then calling `g2w` does not itself prove a callback-free critical section
when a peer can change the mapping between them. The generic call graph is
conservative: not every host path is reachable for a valid heap address. That
range-specific fact must be proved, not inferred from a missing direct call.

Arena release deliberately permits foreign stale large-list links and uses an
atomic live-word claim to arbitrate reuse. Sparse rewind instead requires proof
that every carved free header belongs to the current instance. These existing
ownership distinctions must survive any new protocol.

## Concrete next implementation step and exact blocker

Before integrating the fixed-local batching helper, implement and test the
**complete** stable-view protocol. One candidate design to evaluate is a shared
writer-participant count and a bounded exclusive compactor interval:

1. Establish a checked, non-faulting heap-header translator and audit every
   mapping/backing mutator it depends on. No host import, lazy materialization,
   guest callback or allocation may occur while the exclusive interval is held.
2. Make every affected writer participate across its whole structural
   transition, including peer merge/split/rewind/recycle and render/thread
   handoffs. Cover nesting, same-instance reentry, early returns, native traps
   and abandoned worker lifecycle. A count around just generic alloc/free or
   an epoch increment after a merge is insufficient.
3. Use a non-waiting exclusive attempt: pressure validation must refuse if an
   active writer exists, rather than wait while that writer may need a host
   RPC. A caller already participating in allocation needs a proved upgrade
   boundary that drops its participation before CAS, uses no stale structural
   reads, and restores participation on every exit. Writers may wait only for
   a bounded, pure exclusive holder. This is a proposed design, not an
   implemented or proved protocol.
4. Hold stability from validation through bin flush, sort and merge. Integrate
   validation of all bin chains and the ordinary chain before destructive
   writes. Preserve expected bin sizes, exact tail identity, cross-chain
   alias/cycle/overlap negatives and the aggregate node cap. The current
   prototype only checks one supplied chain and does not solve this integration.
5. Add maintained fixtures for every protocol boundary, two native shared
   instances, host-RPC/reentry/trap cleanup, mapping changes, legitimate peer
   transitions, all negative targets and independent work/memory/global/live
   payload comparisons. Run focused tests and the locked build before the
   one-original Arcanum gate. Do not increase memory or the 262144 budget.

The exact blocker is that steps 1–4 have not been implemented and proved as a
complete mutation protocol. Shipping the faster helper alone would substitute
an unproved concurrency assumption for exact membership. Production source
was therefore left untouched; no broken source WIP was committed. The owned
scratch prototype and its explicit unqualified status are retained for the
next implementation, with editing ownership released at task end.

## Evidence, recovery and closure

Native fixture admitted slot 1 once under a finite 900-second queue. Its shared
512 MiB memory costs one weighted slot; no bigMemory original was admitted.
The detached task-owned controller survived the foreground launcher return.
Worker normal quit, both native supervisors exit 0, no termination signals or
leaked children, both stdout/stderr EOF, gzip finish/verification/fsync and
slot release are recorded in `controller-close.json` and the two receipts.
No input was held; no serialized CLI query/input, endpoint or PNG was used.
There was no original process, retry of a closed endpoint, heavy capture,
profile, benchmark, Wine, Python, Boat box or spawned agent.

The tested synthetic module is retained as `fixture-v1/tested-module.wasm`,
2858910 bytes, SHA-256
`7d4eda9825b942f3dc862a216ab46f8cea6294bfee3b6ec5948fbf760aab613f`.
An offline recompile reproduced those exact bytes without instantiating a
module. `recovery-verification.json` pins all 153 raw compiler inputs, compiler
stages and unique overlay. `source-provenance.json` records the Git baseline,
relevant binary diff and owned-new-file patches. These are recovery recipes,
not permission to overwrite shared WIP. Restore only with coordination in the
main checkout; never replay the closed controller directory. For a fresh
authorized fixture, retain the pinned module/overlay and use a NEW fixture and
controller output directory with finite slot admission and supervision.

No maintained code changed, so no production focused-test/build gate was
claimed. The native fixture is the only emulator execution. The per-app entry
is `scratch/perf-suite/arcanum_demo/bounded-allocator-validation-fix-20261207T0360.json`;
CPU/FPS, snapshot and all bench-box lifecycle values are null. Original media
was not opened or repinned because the implementation gate failed. LF20320
recorder/transport/scan/qualifier producers, rejected actions and their parts,
foreign WIP and prior failures remain untouched. `result.json` is written last.
