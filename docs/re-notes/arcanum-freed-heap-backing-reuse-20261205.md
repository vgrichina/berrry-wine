# Retained carved backing: production reuse counterexample, 2026-12-05

No freed-heap backing reuse defect was proved. A real production-allocator
fixture at fixed 512 MiB distinguishes privately reusable carved storage from
unowned VM backing. This is a bounded counterexample to treating total empty
arena bytes as an immediately satisfiable allocation, not a complete explanation
of Arcanum's startup demand. No allocator policy, memory size or source layout
changed. There was no fresh original game run, because no meaningful allocator
fix was established.

Evidence: `scratch/runs/arcanum-freed-heap-backing-reuse-20261205T222149/`.
The scratch-only JavaScript fixture compiles the complete production closure
through the canonical WATX compiler, adding only read-only private-list/bin/arena
exports and a wrapper for the existing pressure-release routine. It initializes
the heap at the compiler-derived normal base and reaches sparse arenas through
ordinary allocations. It changes no source allocator, reservation cursor, arena
record or PTE to manufacture capacity. Guest memory reads solely establish the
Windows 98 emulator's allocator behavior.

## Exact counterexample

Twelve ordinary 262,140-byte allocations occupy the low heap before sparse
storage begins. Eight more allocations carve two one-MiB sparse arenas into
four 262,144-byte extents apiece. An independent live 128-byte allocation moves
the current bump tuple to a third arena, retiring the first two.

Sixteen cycles free those eight allocations in descending address order, then
allocate the same sizes again. All **128 allocations reuse the retired arenas**;
the sparse map count remains three. Selected live payload sentinels are checked
after every allocation. A final free transfers one authentic block to a second
instance's private list; the other seven remain on the first instance's list.

The observer walks both actual free lists, all 31 bin head/tail chains, and both
large lists, checking termination, duplicate ownership, aligned sizes and arena
extent containment. It then walks the actual headers of both chosen arenas,
requiring every boundary to occur exactly once among those private links.
All eight boundaries are accounted for; neither instance can release them as
dedicated whole-block arenas. This is a complete observation of the two authored
instances, not a census of an unobserved game process.

Ordinary `guest_stack_alloc` commits then consume the remaining unowned backing
in one-MiB, 64-KiB and four-KiB requests: **285 successful commits**, 288 maps
total. Another four-KiB commit fails. The real allocator then refuses payload
**`0x148000` (1,343,488 bytes)**, aligned extent **1,343,496 bytes**, although the
two retired arenas still hold **2,097,152 free bytes**. Each retained reservation
is only 1,048,576 bytes; none can contain that request. Private coalescing leaves
786,432- and 262,144-byte free extents in each arena, with one quarter privately
owned by the peer. No coalescing crosses a reservation boundary.

Under that same exhausted-backing condition, all seven local original-size
requests and the peer's original-size request succeed, with unchanged map count.
The peer gets its exact original pointer. All 512 PTEs for the two retired
arenas retain their backing identity. Thus these freed extents are available
for compatible heap requests; they are not unowned VM pages, nor one contiguous
two-MiB allocation. This fixture uses Arcanum's failed payload size but does not
reproduce its allocation history or identify its terminal surface dependency.

## Ownership and headers

`src/10-helpers.wat` keeps instance-private ordinary and large free-list heads,
31 private bins, and a private current sparse bump tuple. Shared sixteen-byte
arena records track base, reserved end, allocated end and charged live bytes;
they do not record every instance's link ownership. `heap_free_impl` transfers
ownership to the freeing instance. HeapCreate handles share this process
allocator rather than owning separate physical backing pools.

The existing safe reuse predicate exercised here is an already-owned free
header with validated residency, aligned extent and fit within its authoritative
arena. Allocation unlinks or splits that local extent, retains the necessary
size/remainder/link headers, charges the resulting allocation and zeroes reused
payload. The peer's links remain intact. Dedicated large-block reuse separately
claims the shared zero-live word atomically; its header spans the whole arena.

This does **not** justify releasing a carved arena. Zero live charge plus local
coverage cannot invalidate another instance's private heads. The current
`heap_sparse_rewind` proves complete local ownership of the current arena and
keeps its reservation and mapping; its existing descending-order proof remains
unchanged. Retired carved blocks remain addressable through their private
lists. Bounded compaction intentionally retains the final two extents rather
than manufacturing the whole-range shape accepted by the large-arena releaser.
VM backing holes are reusable only after a real mapping release, which clears
PTEs and reservations and returns backing through a hole or cursor rewind.

## Verification and limits

The extended fixture saves full 512-MiB memory through the maintained sparse
snapshot memory codec and every mutable global in both actual instances through
the official snapshot module transformation. After allocating the eight blocks,
it restores memory/globals, compares the full memory hash and private chains,
then repeats the exact pointer sequence and sentinel checks. This is allocator
snapshot round-trip coverage, not an original-game snapshot qualification.

Existing descending rewind, empty-arena churn, cross-instance release,
HeapCreate/API-handle, VM split rollback, snapshot codec and snapshot format
tests pass. An authored initial snapshot extension passed the saved-memory
wrapper object instead of its `.data` buffer to `restoreMemory`; it failed with
a TypeError and exited. The corrected isolated fixture passes. Both logs remain
retained; no game or external control scope was involved.

Compiler input hashes, exact Git identity and binary working-tree diff retain
the source recovery recipe, including foreign WIP. Helper resource-name/NC edits,
the existing rewind fix, and the active LF2 bitmap/metafile/DirectDraw work were
not edited. Only documentation is published. No Wine, WARP, benchmark, remote
box, worker or public deployment occurred. Box ID/state/expiry/stop receipt are
null; there is no gameplay, fatal surface HRESULT or speedup claim.
