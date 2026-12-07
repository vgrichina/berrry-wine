# Resident Local API transactions

Worker arcanum1180, 2026-12-07. Run:
`scratch/runs/arcanum-resident-local-api-writer-integration-20261207T1180/`.
Windows 98 emulator allocator compatibility engineering, following
[Global allocation](arcanum-resident-global-allocation-writer-integration-20261207T0952.md),
[Global reallocation](arcanum-resident-global-reallocation-transaction-20261207T1056.md)
and [stable validation](arcanum-heap-validation-stable-view-integration-20261207T0668.md).
Original Arcanum loading remains **UNRESOLVED**. Production binding and
compactor admission remain **OFF**. CPU/FPS are null; no original is launched.

Actual call-path inspection found LocalAlloc/Free/ReAlloc already reached
participating inner allocator helpers. That did not protect LocalAlloc's
subsequent zeroing. LocalSize still read unchecked metadata, and LocalHandle's
plausible-header helper did not prove the entire stable allocator view. The
actual previously bound handlers now enter a dedicated Local transaction,
without changing the never-bound bodies or the Global transaction helpers.

Local allocations remain untagged. Allocation holds one writer interval across
complete proof, resident allocation and optional requested zeroing. Free holds
one writer interval across complete proof, the existing direct free planner,
list/bin/tail publication and exact charge/statistic updates. Reallocation holds
one writer interval across complete proof, destination allocation, entire old
usable-payload copy, optional extension zeroing, old free publication and its
actual arena's charge update. All fallible work precedes allocation commitment;
apply has no callbacks, imports, paging, pressure recovery or fallible old free.
There is no Global tag claim on an untagged Local object. Local writers refuse
tagged Global objects rather than stealing their identities.

LocalSize and LocalHandle hold a balanced exclusive reader interval across the
complete proof and header read. They retain this unified heap's prior checked
acceptance of live Global headers, but reject free members and forged interior
pointers. Nested readers preserve their depth. Queries refuse a caller's writer
or a peer reader/writer; Local writers refuse nested owners and reader upgrades.
LocalLock's raw pointer remains an identity value with **no durable lease**;
LocalUnlock's legacy fixed-object behavior remains unchanged.

The proof retains its single aggregate262144 visit ceiling, covering every
published arena/header including late successors, all bins, exact tails and
NULL termination, the complete ordinary list, aliases and exact live charges.
The existing allocation/free planner independently retains262144. At most1024
already-proved registry rows locate the authoritative old charge; the old
allocation need not belong to the current bump arena. Sparse/large/refill,
unsupported flags, late corruption, proof exhaustion and detached/poisoned/
retired identities refuse unchanged without legacy fallback.

Explicit private allocation ownership and serial instance execution are caller
preconditions. Tags, plausible headers and arena charges identify no owner.
Writer participation excludes readers, **not peer writers**, structural guest
stores or host/thread/render/snapshot lifecycle writes. Callers must also
exclude conflicting peer structural mutations; admission supplies no such lock. Unobservable peer-private
free blocks fail complete local accounting. This does not activate the allocator
protocol or establish concurrent shared allocation ownership.

Microsoft's [LocalAlloc](https://learn.microsoft.com/en-us/windows/win32/api/winbase/nf-winbase-localalloc)
documents fixed pointers and ZEROINIT; movable allocation handles remain outside
this slice. Bound allocation accepts flags0/64 only. Fixed size0 allocations
retain this emulator's minimum aligned allocation. Microsoft's
[LocalReAlloc](https://learn.microsoft.com/en-us/windows/win32/api/winbase/nf-winbase-localrealloc)
requires LMEM_MOVEABLE to relocate a fixed object: bound flags0/64 conservatively
refuse growth, and flags2/66 permit movement while returning a fixed pointer.
MODIFY/discard and other flags refuse. A fixed fitting request, including size0,
retains the whole extent and payload. NULL realloc refuses; the never-bound
heap's legacy NULL allocation shortcut remains unchanged. NULL free remains a
no-op. Successful operations preserve last error; conservative query/free/
realloc refusals report error6 with ordinary return/stack cleanup. Allocation
failure preserves last error, matching this runtime's existing contract.

The new focused entry is `test/test-heap-local-writer-transactions.js`, reusing
the existing Global fixture's independent full-memory delta oracle. Actual
native instances share exactly512MiB; one runs on an absolute Node24 Worker.
All imports throw. Every assertion checks complete memory and every mutable
global in BOTH instances, allowing only declared API/stack/error changes.
Meaningful cases cover bump/bin/ordinary allocation, dirty payload zeroing,
move/copy/zero, address reuse, noncurrent arena charges, flags/NULL/zero,
late metadata, malformed tails, cycles/aliases, free membership, invalid
pointers, proof exhaustion, contention, nesting, detached/restored-detached,
control overlap, poison and retirement. Retained Global and legacy Local
consumers are selected from the known26 suites according to these call paths.

The first native scope failed an authored legacy oracle: unlike GlobalAlloc's
mark, nonzeroing LocalAlloc does not update heap_arena_hint. Full memory matched.
That failure, source patch, tested module and logs remain unchanged. The new
fixture corrects the hint expectation at actual LocalHandle traversal; source
behavior was not changed to satisfy the oracle. No closed endpoint is contacted. A second closed fixture exposed an unsigned
JS expectation for an invalid LocalFree pointer: the actual Wasm i32 return
is signed. Its passing earlier groups and failure remain unchanged; a new
fixture normalizes expected i32 results and exercises Local handlers on the
primary instance too. Neither correction changes allocator source.

Detached owned controllers use a finite900-second one-slot admission queue,
after the actual H31176 priority release, without preemption. The two instances
share one fixed512MiB memory. Normal peer quit, joined children, both EOFs,
gzip finish/decode/fsync and slot release precede sealing. Inputs are up and
queues empty. Home free space stays above1.5GB. A board watcher starts after
initial edits; that timing limitation is explicit. No Wine, Python, spawned agents or agent workers, worktrees, heavy
captures/profiles/benchmarks or Boat boxes are used. Frozen LF20320 producers, perf1144/perf1168 sources,
automatic-review rejected actions AND parts, foreign WIP and old failures remain
unchanged.

Recovery uses exact recorded Git commits, binary dirty diffs and owned new-file
patches, runtime/compiler hashes and retained native modules. Reconstruct in
memory and verify the manifest without overwriting shared WIP or copying source
trees. The per-app entry is
`scratch/perf-suite/arcanum_demo/resident-local-api-writer-integration-20261207T1180.json`.
Box ID/state/expiry/create/delete/stop receipt are null. Final counts, locked
absolute Node24 build, selected owned-source testing, publication and closure
receipts are in the run; `result.json` is written last.

The third fixture passes376 Local checks, including350 independently predicted
complete-memory/both-global deltas and16 complete unchanged queries, observing
4417 mutable globals per instance. It executes Local handlers on BOTH the primary
and native peer instances. The subsequent GlobalReAlloc static assertion failed
before compilation: its old delimiter included the newly adjacent Local helpers.
That closed failure is retained. The corrected assertion selects only the actual
Global reallocation body; no allocator source changes follow the passing Local
run. Focused retained suites run in a new scope.

Admission limitation: the selected-source controller's latest-H3 regex accepted
only lowercase run ids and missed the uppercase timestamp separator in the new
H31204 assignment. Its earlier H31196 two-slot admission receipt gate passed,
but that does not prove priority for the latest assignment. The one-slot
fixture was already active when this was discovered; it finishes normally
without preemption. No further native fixture is planned. The original controller,
priority receipts and `selected-priority-limitation.json` preserve this defect.

Final validation passes six relevant worktree suite identities: Local376,
Global reallocation497, Global flags, Global lock/handle, Global reuse and
heap API handles. The exact selected owned source separately passes Local376
and Global334, observing4415 mutable globals in each native instance, with
foreign WAT excluded. All153 compiler inputs are pinned and verified; Local
and Global reallocation worktree modules are byte-identical. The locked
absolute Node24 build passes with canonical SHA-256
`5a0dac7493ff77ee7d6cee08ea8d8460922bf995b6d8fd2c226095942bf99862`.
The final selected controller closes normally and releases its one slot.
The known26-suite baseline is reused; unchanged planner/resize families are
not redundantly rerun. Concrete recovery roundtrips all485 recorded inputs
in memory; the publication patch contains only the five owned paths, with
only the new Local helper block selected from the shared dirty helper file.
