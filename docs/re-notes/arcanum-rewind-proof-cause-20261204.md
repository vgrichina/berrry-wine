# Arcanum heap: bounded rewind proof loses reusable backing, 2026-12-04

Task `ARCANUM-HEAP-20261202`. A production-allocator reproduction establishes
one cause of unnecessary carved-arena retention: the current-arena ownership
proof can exhaust its quadratic search budget even when every carved block is
free and owned by the calling instance. A minimal candidate eliminates that
failure for contiguous descending free chains, retaining the general proof for
other orders. **The candidate is a retained patch, not an installed correction.**

This is Windows 98 WebAssembly emulator compatibility engineering. No original
loading, game binary inspection, larger memory profile, browser route, snapshot,
replay, reference Wine run, benchmark or worker launch was performed. The completed
passive adapter/binding controls were read, not repeated. The original task's
gameplay done condition remains open.

Evidence: `scratch/runs/20261204-arcanum-rewind-proof-cause/`. Start with
`retained-causal-summary.json`, `regression.json`, `minimal-own.patch` and
`investigate.cjs`. All authored allocator instances use fixed 512 MiB memory.

## Live charge, carved reuse and backing fragmentation

The retained default-memory census in `20261202-arcanum-heap/baseline-output-8.txt`
contains 296 mappings totaling 301,977,600 bytes. Sorted backing intervals have
no overlap and **no interior gaps**; only 12,288 bytes remain above them in the
primary pool. This is backing capacity exhaustion, not a fragmented collection
of free backing holes that a different placement search could combine.

The same census records 287 sparse heap arenas reserving 300,535,808 bytes,
with 2,436,384 live charged bytes. All arenas together charge 15,288,832 bytes.
Charge includes headers, alignment and absorbed padding, so it is not exact user
payload. There are 279 empty sparse arenas reserving 292,552,704 bytes. Of that,
292,236,640 bytes were carved and 316,064 bytes remain unused bump tail; 278
empty arenas have allocated end equal to reserved end. These bytes remain
mapped; empty does not mean available backing for a separate VirtualAlloc.

The retained larger-memory summary, read without executing that profile, reports
835 empty arenas retaining 875,560,960 bytes and zero empty whole-header shapes.
The default census lacks first headers, so its whole-block-shape count is
**unknown**. Neither compact census records private free-list/bin roots, exact
allocation ordering or per-instance ownership. They cannot establish how many
empty arenas the candidate below would have saved, or prove that its specific
proof-limit failure occurred in the original run.

## Reproducible allocator cause

In `src/10-helpers.wat`, `heap_sparse_alloc` invokes `heap_sparse_rewind` when
the current sparse bump tail cannot fit a request. Rewind first requires a valid
current record with zero live charge. It flushes local bins, validates the
terminating local list with a 65,536-link bound, then walks actual block
boundaries. Each boundary starts another search from the free-list head. The
combined proof stops above 1,000,000 visits. Failure keeps the old arena and
ordinary allocation reserves another mapping. Once replaced, that old arena is
outside the current-arena rewind path; carved shape also prevents whole-arena
release. Retention can therefore outlive the transient proof failure.

The authored regression fills one one-MiB sparse arena using ascending ordinary
allocations, then frees them in allocation order. This produces a descending
private list and zero live charge. For 2,048 blocks of 512 bytes, the full proof
requires 2,100,224 list visits including preflight. For 4,096 blocks of 256 bytes,
including the real bin/flush path, it requires 8,398,848. Both exceed the limit.
An independent live dedicated arena owned by a peer supplies corruption guards.

| Actual compiled closure | 2,048 × 512 | 4,096 × 256 |
|---|---|---|
| Before | refuses rewind; mappings 2 → 3 | refuses rewind; mappings 2 → 3 |
| Only proof bound changed to 12,000,000 | rewinds; mappings stay 2 | rewinds; mappings stay 2 |
| Minimal candidate, original bounds | rewinds; mappings stay 2 | rewinds; mappings stay 2 |

The raised-bound variant is a causal control, not the proposed correction. The
candidate's ordinary `guest_alloc(300000)` route is tested separately without
first calling the test-only rewind export and yields the same mapping result.
All three variants are compiled through the canonical full WAT source closure;
no JavaScript allocator model supplies these outcomes. Module hashes are in
`regression.json`; no historical game module was executed.

## Minimal candidate and limits

`minimal-own.patch` changes only `heap_sparse_rewind`. During the existing full
chain preflight it tracks a frontier starting at allocated end. Every in-arena
free extent must end at that frontier, then move it down to its own header.
If the terminating chain partitions exactly back to arena base, the validated
extents already prove complete boundary coverage in linear visits. A missing
header, overlap, extra interior link or different ordering fails that shortcut
and uses the unchanged general proof. All original bounds remain in force.

The candidate retains mappings and the shared record. It neither releases
retired arenas nor manufactures the whole-header shape a peer releaser accepts.
The existing local purge precedes zeroing and bump reset. It adds no general
cross-instance reclamation protocol. The passive classifier's local coverage
and `releasePermitted: false` contract is unchanged. The current reader still
needs caller-established participant exclusion; selected import binding alone
does not supply it.

There are 22 authored variant/case combinations: before/candidate descending,
binned, permuted-small fallback, large ascending fallback refusal, missing
peer-owned header, live block, extra interior header, cycle, and two ordinary
allocation routes, plus the two raised-bound controls. The tests assert actual
live charge, mapping preservation during proof, zeroed reused payload and live
peer bytes. Direct cyclic-list proof refuses. Ordinary allocation's existing
cycle cut can subsequently make that chain provable; this is explicitly tested.
An initial fixture wrongly expected the ordinary path to retain that cycle;
its assertion failure is preserved in `initial-fixture-failure.log`.

With the candidate overlaid only in the compiler's VFS, the existing
`test-heap-empty-arena-reuse.js` passes its 102,000 exact pairs, 20,000 varied
pairs and ownership controls. Existing cross-instance release and tail-reuse
tests also pass. `overlay.cjs` authenticates the candidate source hash before
these tests. These are functional regressions, not performance measurements.

## Delivery and recovery

The production helper already contains foreign resource-name and NC-message
WIP. No production file was edited, staged or adopted. The required own-path
commit cannot publish a whole dirty helper while preserving those changes as
foreign WIP, so this task delivers the requested minimal-patch fallback. Only
this new note is committed. A full candidate `tools/build.sh` was not run and no
installed allocator fix or original-game success is claimed.

`head.txt`, before/after relevant binary Git diffs, input hashes, the owned
new-note patch, exact candidate patch, authored regression and logs provide the
recovery recipe. The foreign allocator diffs compare byte-for-byte equal.
There is no source-tree snapshot or copied game/module bundle. Run the finite
authored regression under one emulator slot:

```sh
flock -w 120 /tmp/wine-emu-slot-1.lock timeout 240 \
  node --expose-gc scratch/runs/20261204-arcanum-rewind-proof-cause/investigate.cjs
```

The next source integration must apply the own hunk after resolving helper-file
ownership, add the authored regression to the maintained suite, run the full
locked build, and preserve the original game's unqualified status until a
separately authorized runtime test. Historical private-link ownership remains
unavailable; increasing memory is not this correction.

No external box was created: box ID, state, expiry and stop receipt are null.
No public deployment or automatic-review rejection occurred. Evidence
`result.json` is written last after publication and ownership release.
