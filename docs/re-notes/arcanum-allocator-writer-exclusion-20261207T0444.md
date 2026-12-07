# Allocator writer exclusion prerequisite (unused)

Worker `arcanum0444`, 2026-12-07. Run:
`scratch/runs/arcanum-allocator-writer-exclusion-20261207T0444/`.
This is Windows 98 emulator allocator compatibility/performance engineering.
No original game ran; CPU/FPS are null. **This does not fix Arcanum.**

`src/03-registers.wat` now maintains eight private `hx_*` functions and five
instance globals. There are **no production exports, callers, control-block
allocations or writer integrations**. The production header reader and
compactor have no new admission path. Exact allocation-boundary membership
validation and the 262144 budget remain unchanged. The fallback deliverable
is a tested unused synchronization primitive, not another mutation census.

## Shared protocol

The caller supplies 16 resident bytes, aligned to eight, initialized to zero
before sharing and exclusively reserved for the protocol's entire lifetime.
The primitive validates address alignment and the complete memory32 range;
it cannot establish that the caller owns those bytes. Never put this state
in guest-writable payload, reset/recycle it over attached peers, or restore
it independently of its instances. No region, linear-memory declaration or
app memory setting was enlarged.

The first atomic i64 is idle zero, a positive participating-writer instance
count, an exclusive reader owner, or terminal poison. The second dispenses
unique monotonically increasing identity tickets. Identity exhaustion refuses;
there is no wrap, reuse or timestamp-based owner recovery. Tickets are owner
identities, **not** mutation epochs or membership evidence.

| Function | Contract |
| --- | --- |
| `hx_bind(control)` | Attach an unbound live instance using one ticket CAS; failure acquires no identity. A ticket consumed while poison races attachment is not reused. |
| `hx_writer_enter()` | One CAS increments the shared instance count; same-instance nested entry increments only local depth. Refuses exclusive/poisoned state, overflow and reader-to-writer entry. |
| `hx_writer_leave()` | Releases one local depth; the last depth atomically subtracts exactly this instance's shared count. It cannot decrement another instance's ownership. Concurrent poison survives the subtraction. |
| `hx_reader_enter()` | One CAS from idle to this instance's owner word; nested entry checks that exact shared owner. Active writers, another reader, poison, overflow and writer-to-reader upgrades refuse. |
| `hx_exclusive()` | Checks local reader mode/depth and the exact shared owner, including absence of poison. It is not evidence that unintegrated production writers participate. |
| `hx_reader_leave()` | Last depth CAS releases only the matching owner. A racing poison makes release fail without clearing it. |
| `hx_detach()` | Only an idle instance can detach. Later attachment gets a fresh ticket; detached/old owners cannot release a peer's lock. |
| `hx_abandon()` | Atomically poisons the whole attached domain and permanently retires the calling instance. An idle attached peer may poison after a holder dies. There is no force unlock or recovery/reset API. |

All protocol operations are bounded and nonwaiting: no retry loops, imports,
callbacks, translation/paging, allocation, indirect calls or waits. Writer
release needs no CAS retry while counted. Same-instance nesting assumes a
single executor per instance; it does not authorize host reentry or yielding
inside a structural transition. Neither mode may span imports, callbacks,
paging, waits or a host RPC. The complete writer transition must be split at
proved callback-free boundaries before production integration.

There is deliberately no in-place upgrade. A writer must release **all** its
depths, discard every structural observation, try exclusivity, and, after
leaving it, separately reacquire writer participation and revalidate before
further mutation. Contention returns failure; it must never become a reason
to perform an unprotected mutation or pass `quiescent=1`.

The linearization points are the shared CAS increment and idle-to-owner CAS.
A reader can win only when no writer owns a count; while that owner remains,
no writer can increment. Local nesting retains that outer count/owner.
Poison sets the sign bit without erasing any writer counts. It permanently
denies new admission; concurrent writer releases cannot turn it back to zero.

## Traps and lifecycle

An unexpected caller trap retains its count or exclusive owner. Worker death
does not guess away that ownership. Both prevent later exclusive admission.
The embedding boundary must poison/retire the failed domain or discard it;
it must not resume structural work, reuse an instance, synthesize missing
releases or clear a dead worker's count. Automatic trap notification and host
lifecycle integration are **not implemented**. The primitive itself has no
trapping operation after successful address validation under its memory-lifetime
contract. The tests deliberately trap its callers to exercise retained state.

Clean peer handoff requires fully released ownership and confirmed producer
termination before adopting its lists. A poisoned domain stays poisoned even
when a fresh instance attaches unsuccessfully. A fresh domain for subsequent
tests is separate fixture storage, never a reset of failed shared state.

## Exact remaining integration boundaries

The [0360 mutation audit](arcanum-bounded-allocator-validation-fix-20261207T0360.md#actual-mutation-boundaries-that-a-correction-must-cover)
and [0404 reader contract](arcanum-nonfaulting-heap-header-reader-20261207T0404.md)
remain applicable. Actual source calls and publication bodies were reviewed.
**Every row below remains unintegrated**, so production stable-view/batched
compactor admission remains disabled:

| Boundary | Required integration before admission |
| --- | --- |
| `03-registers.wat` PTE publishers | `guest_page_publish_range`, `guest_page_clear_range`, `guest_page_protect_range`, and every direct table/backing publisher. PRESENT and uop-window invalidation do not exclude header writers. |
| `10-helpers.wat` mappings | Commit, partial commit and rollback, release/one/locked release, decommit/zero, protection and republication, backing claims and zeroing, mapping records/cursors/reservations and lifecycle reset. Existing virtual-map locking covers neither all headers nor all lifecycle publishers. |
| `10-helpers.wat` allocator | Bin pop/push/flush/tail links, alloc bump and both split directions, shrink, free/realloc, Global live-tag claim/mark, arena register/once/charge/high-water/tail/release/recycle, low reserve, large/sparse allocation and sparse rewind. |
| `09a0b-handlers-base-late.wat` compaction | Both bin and ordinary-list validation through flush, radix link rewrites, sorting, merge and every early exit. Preserve exact membership, size/tail checks, cross-chain alias/cycle/overlap negatives, node limits and aggregate work charging. |
| `09ai-d3d-render-lifetime.wat` | Render retirement, separate render coalescing and free-list adoption. Retirement calls bin flush and arena-tail free; those transitions are not one isolated header store. |
| `10i-thread-lifetime.wat` | Thread cleanup, TLS/free-tail calls and list take/adopt. Preserve producer termination and private-list ownership requirements. |
| Loader/init | `load_pe`, `dll_claim_low`, `d3dim_worker_init`, `init_thread`, heap initialization and process/instance reuse. Low DLL claims alter the shared heap cursor and invalidate local bump arenas; init can enter queue cleanup/allocator work before replacing cursors. |
| Guest/host publication | Guest structural stores, host memory writes, loader copies, deferred/render work and embedding callback/RPC boundaries must either participate or be independently excluded for the entire view. This primitive does not intercept them. |
| Runtime/snapshot lifecycle | Binding storage, complete peer registration, trap/death poisoning, orderly retirement, handoff, and restore of both shared state and all local ownership globals under real process-wide quiescence. |

Important concrete edges include `heap_arena_register` falling back through
`heap_arena_release_free`; release uses `g2w`, purges lists and calls mapping
release; arena-tail retirement calls `heap_free`; allocation can call sparse
allocation/compaction and the OOM host import. `g2w` macros can reach paging,
watched/lazy access and host code. Wrapping these complete functions with a
new lock would violate the import/wait constraint. The unused primitive
provides no claimed resolution of those integration boundaries.

## Native verification

`test/test-heap-writer-exclusion.js` compiles the full maintained source and
adds function-only test exports. Two actual instances execute against one
fixed 512 MiB shared memory, with the peer on a native Node24 worker. Test
imports throw if called. There is no host-mocked proof of production writer
participation; only the explicitly authored fixture participants are excluded.

The final fixture covers unique identities, nesting, foreign release refusal,
upgrade refusal, contention/aborted acquisition, balanced release/reentry,
peer handoff, identity/depth/count exhaustion, actual overlapping finite WASM
header mutations and 64 simultaneous reader/writer races. It checks writer
and reader traps, poison racing an outstanding writer release, rejection by
a fresh instance of poisoned storage, and actual native-worker exit holding
writer or reader ownership. Replacement instances run sequentially after
retirement: four instances are created, with at most two executors and one
shared linear memory at any time.

The maintained nonfaulting reader is called only after actual fixture-exclusive
admission. Participating header/PTE publish/clear/protect attempts refuse while
it is held. Fresh excluded reads cover removed backing, replacement backing,
noaccess and ABA republication. Bytes from an earlier interval are never a
membership certificate. Exact boundary validation remains a separate obligation.

Checks hash the complete memory image and compare all 4416 mutable globals
in both live instances. Only the five declared protocol globals and 100 bytes
of declared fixture protocol storage are exempt where those operations change
them; five control blocks occupy 80 bytes and scheduling seams occupy 20.
An independent 4096-byte live sentinel is also checked. Reader-only intervals
compare **all** memory and globals, including protocol state. Legitimate PTE
and uop-epoch mutations happen between preservation intervals. Header mutation
fixtures restore their bytes and are included in the complete preservation
hash. Abandonment additionally checks all other parent globals and memory
after the peer has exited.

Final fixture-v4 and fixture-v5 pass with the same retained module; v5 selects
`--abandon-reader`. The existing maintained nonfaulting-reader regression runs
separately as fixture-v6. Focused native receipts, exact module hashes and the
locked build logs are retained with the run. CPU/FPS remain null.

## Failures, recovery and closure

Historical failures are preserved. Offline-v1 used prohibited global exports;
the compiler's existing export policy rejected that authored overlay before
native execution. Offline-v2 corrected it using function-only accessors without
changing that policy. Native fixture-v1's authored call-graph regex included
closing syntax in a function name and failed before compilation/instantiation.
Fixture-v2 passed its earlier groups, then incorrectly expected detach success
from an already unbound replacement instance. New fixture directories contain
the corrections; no automatic-review rejection or closed endpoint was retried.

Each native scope uses finite 900-second flock admission, one weighted slot
for the single shared 512 MiB memory, a detached owned controller and independent
native supervision deadlines/disk monitoring. Peer quit/exit is joined, native
and outer supervisors are awaited, both output EOFs and gzip finish/fsync are
verified, and slots release after flock closes. No input is held. No original,
query/input/PNG serialization, snapshot, WARP, profile, benchmark, Boat box,
Wine, Python, agent spawning or source-tree snapshot is involved.

Recovery is concrete: retain the exact synthetic module and compiler-input
hashes; use `source-provenance.json`, its Git baseline, `relevant-dirty.patch`
and `owned-new-files.patch`. `recovery-verification.json` records an exact
offline recompile using `compileSrcWasm(transform)` then `gexport`. Reconstruction
must be coordinated in shared main; never overwrite foreign WIP. Any authorized
new execution needs a NEW fixture directory, absolute Node24, finite admission
and native supervision, not contact with a closed controller.

The per-app entry is
`scratch/perf-suite/arcanum_demo/allocator-writer-exclusion-20261207T0444.json`.
CPU/FPS and box ID/state/expiry/create/delete/stop receipt are null. LF20320
rejected actions **and parts**, frozen producers, foreign WIP and prior failures
remain untouched. `result.json` is written last after publication and closure.
