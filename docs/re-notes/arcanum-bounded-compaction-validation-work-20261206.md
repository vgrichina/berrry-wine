# Bounded compaction validation: prefix-cache safety blocker, 2026-12-06

No production allocator change is justified by this investigation. Reusing an
earlier exact-boundary proof needs an invalidation guarantee that the current
shared allocator does not provide. A production two-instance counterexample
removes a proved boundary while leaving its old header and every arena-record
field unchanged. The fresh production validator correctly rejects it.

Evidence: `scratch/runs/arcanum-bounded-compaction-validation-work-20261206T001108/`.
This is Windows 98 emulator heap/DirectDraw compatibility engineering. No
original guest binary or guest memory was patched, and no allocation was
forced. The counterexample uses authored allocator fixtures, not Arcanum media.

## Why the tempting reuse is unsound

`heap_validate_exact_block_work` walks forward from the authoritative arena
base for every target. Remembering only the greatest validated address cannot
prove that a smaller address was a boundary: that smaller address might have
been skipped by an extent. Remembering actual intermediate boundaries avoids
that immediate error, but those proofs can become stale.

The allocator has per-instance lists and shared arena records. Ordinary frees
transfer blocks to the freeing instance. There is no common heap lock around
`heap_compact_free_list_bounded`, `heap_alloc`, `heap_shrink` and peer compaction,
and the arena record has base, reserved end, allocated end and live bytes, with
no structural generation. A callback-free validator cannot reenter itself;
that does not serialize another native instance sharing its memory.

`cache-boundary-proof.cjs` compiles the full production source with test-only
exports. It creates two actual instances over fixed 536,870,912-byte memory:

1. Four ordinary 1,024-byte allocations create two adjacent middle extents
   of 1,032 bytes, surrounded by live allocations.
2. The peer frees the middle pair through ordinary production APIs. Exact
   production validation and an independent arena-base walk both prove the
   second extent's boundary; the reference takes three visits.
3. The peer's production bounded compactor merges that pair. The arena's four
   words remain byte-identical, and the second extent's old header still
   reads 1,032. This is a legitimate ownership transition, not fabricated
   metadata. The peer returns a largest usable extent of 2,060 bytes.
4. The independent reference now finds the target inside the merged extent
   after two visits. A fresh production exact validation returns zero. A
   checkpoint cache that merely rechecks the arena tuple and cached header
   would still see its previous plausible 1,032-byte header.

The proof checks the entire 512 MiB image: only six bytes change, all within
the peer's two free nodes' header/link fields. All 4,067 mutable globals in
the other instance remain unchanged across peer compaction. Only the peer's
free-list head and compaction-work counter change. Both surrounding live
payloads retain all 2,048 sentinel bytes. Raw compiler-input hashes and the
test module SHA-256 are retained in `cache-boundary-proof.json`.

This deterministically demonstrates a legal state transition between acquiring
and reusing a proof. It is not a concurrent native-race reproduction, a new
defect in the existing fresh validator, or a proof that every alternative
bounded algorithm is impossible. In particular, arena-tuple equality and a
fresh read of the cached header are insufficient invalidation predicates.

## Boundedness and decision

Re-reading each complete prefix while charging only its first visit would
hide real work from the unchanged header-visit budget. The existing node cap
does not make that equivalent to the current 262,144-visit work limit. Sorting
the guest lists first would mutate unvalidated links. Treating a validated
prefix endpoint, an arena's aggregate free bytes, or list membership alone as
boundary/contiguous-fit evidence would weaken the requested checks.

A sound reuse design must establish that its particular saved boundaries
remain authoritative despite peer structural changes, or arrange fresh
bounded validation without those cached assumptions. Shared serialization or
a complete mutation/invalidation protocol would require a separately proved
allocator-wide design, including peer splitting, merging and arena recycling;
no such protocol is added speculatively in this bounded task. No production
source, budget, arena, memory size or observer expectation is changed.

## Verification and original-game limit

The unchanged maintained `test/test-heap-compaction-observer.cjs` passes again:
ten full-512-MiB/all-instance-private-global comparison checkpoints, independent
323,600-visit reference, 323,599 refusal versus exact-cost success, production
262,144 exhaustion, and distinct undersized, tagged, interior and forged-tail
controls. Baseline and observer results/globals/memory match. This preserves
the existing fixture's expectations; it does not qualify a new algorithm.

The first counterexample run had an overly narrow memory-delta assertion:
it omitted the second free node's next-link, which radix sorting legitimately
clears. Its failed native receipt/log are retained. The corrected assertion
allows only the two peer nodes' actual header/link fields, checks the entire
memory image again, and passes. No production behavior was changed to pass it.

All three finite fixture scopes use a global emulator slot, native supervision
and a sampled /home floor of 1.5 GB. They close without leaked tracked
processes. There is no production source change, so no new full build or
Arcanum launch is claimed. In particular, the required sound-fix/fixture/build
gate for the single original run was not met. The prior terminal 960,072-byte
surface request, HRESULT `0x8876017c`, pending final ACK UNKNOWN and unvisited
global-coalescing ability remain exactly as recorded in
[the predecessor investigation](arcanum-pressure-compaction-refusal-branch-20261205.md).
Whether original Arcanum progresses past that allocation remains UNKNOWN.

Only this note is committed and published. The Arcanum index receives an
uncommitted append with its foreign prefix preserved. No new snapshots,
media/module copies, WARP, CPU measurements, workers or remote boxes are
created. Box ID/state/expiry/create/delete/stop receipt are null. Final closure
records the owned watcher/process/slot cleanup; `final.txt` precedes
`result.json`, written last.
