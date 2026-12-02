# Arcanum carved-arena retention: static investigation, 2026-12-02

Current allocator policy can account for backing retained by historically empty
carved arenas. It does **not** establish current-build Arcanum allocation demand,
or prove a current game failure. The smallest supported next step is a bounded,
read-only per-instance ownership classifier for retired carved arenas, described
below; removing the whole-block release guard is unsafe.

This is Windows 98 WebAssembly emulator compatibility engineering. No game,
module, compiler, emulator, browser, native guest, replay, benchmark or worker was
run. No binaries were read/copied or guest state changed. The withheld
`c343bec4…` / `08c54b76…` artifacts were never executed. The Surface7 Unlock
reference request in [the startup note](arcanum-startup-current-20261202.md)
remains separate and unchanged; this investigation makes no contract inference.

Evidence: `scratch/runs/20261202-arcanum-carved-arena-retention-static/`.
`inputs.json` pins 30 documents, current source/test files and retained small
historical inputs by path, size and SHA-256, with read-time Git identity.
`allocator-working.patch` records relevant working-tree differences from that
Git identity. These sources include foreign WIP: this is a pinned source reading,
not a claim that HEAD or any existing module contains the same allocator.
`input-recheck.json` records final equality. Git plus that patch is the source
recovery recipe; no source-tree archive or module copy was made.

## Historical evidence and its limits

Read with [the game notes](arcanum-demo.md), [current-execution history](arcanum-current-gameplay-20261202.md)
and [heap investigation](arcanum-heap-20261202.md). The Dashboard requests in
`TODOS.md` ask for allocation lifetimes/free-space evidence before an evidenced
correction and eventually ordinary crash-site gameplay. Neither gameplay nor
performance is qualified here. Existing mapping totals are not recalculated as
a new demand estimate.

`historical-check.json` checks the retained default-memory census in
`20261202-arcanum-heap/baseline-output-8.txt`: 279 of 287 sparse arenas have zero
charged live bytes. All 279 reserve one MiB; 278 have allocated end equal to
reserved end. The other has 732,512 carved bytes and 316,064 unused tail bytes.
This distinguishes the release path's retired/full-extent test from merely
being empty. The census does not identify any instance's current sparse record.

The default census has **no `firstHeader` fields**. Its derived
`baseline/analysis.json` reports `emptySingleBlockShapes: 0`, but its analyzer
compares missing values with arena sizes. That zero cannot prove that all 279
failed the whole-block shape check. In contrast, the small `small19702` response
in `extended-output-10.txt` explicitly measures 835 empty of 865 sparse arenas
and zero empty whole-block shapes, with 875,560,960 retained empty-arena bytes.
It agrees with the retained `extended/analysis.json`. Its observation was made
on the historical larger-memory route that later had black rendering; it is
not a current-source measurement or a diagnosis of the rendering failure.

The large `extended-output-6.txt` has a truncation warning and cannot supply a
complete raw census. Earlier `baseline/census.json` and `extended/census.json`
are absent. No missing evidence was recreated. No retained input here records
all instances' free-list/bin links, so ownership coverage is unknown.

Capacity is the fixed linear-memory backing available to sparse mappings.
Committed arena reservation consumes that backing even when its charged live
bytes are zero. Live charge includes block headers, alignment and any absorbed
small remainder; it is not exact user payload. Carved-arena retention means free
blocks/tails remain mapped and privately reusable, but their backing is not
returned for unrelated sparse commits. Shared-instance stale links are a
separate safety issue: zero live charge does not say which instance owns the
free extents or whether old links could resolve after range reuse.

## Exact current paths

Locations below refer to the pinned working sources, not a historical module.

* `src/01-header.wat:2489,2867`: shared memory holds the process reservation
  cursor and arena table; mutable globals hold each instance's bump tuple,
  `free_list` and sparse-current tuple. The comment calling `free_list` a WASM
  head is misleading: the consumers in `10-helpers.wat` use guest header
  addresses and translate them with `g2w`.
* `10-helpers.wat:1846–1913`: the shared table has a count and at most 1,024
  sixteen-byte records: `+0 base`, `+4 reserved end`, `+8 allocated end`,
  `+12 live charged bytes`. Registration publishes base last. A released slot
  is reusable through an atomic claim of `HEAP_ARENA_RECYCLED`; this marker is
  not a persistent allocation generation or an instance-owner identifier.
* `:1998,3359–3453`: allocations charge their aligned block extent; valid frees
  link to the **freeing** instance's bin/list and atomically subtract charge.
  A peer can therefore own a free header in the producer's arena. Whole sparse
  blocks go to `heap_large_free`; small blocks up to 256 bytes use 31 exact
  eight-byte bins. Each bin's head/tail is another per-instance global
  (`:2930–3066`). No process-wide list of all these private heads is present in
  the arena record.
* `:2165–2184,2748–2756`: only after replacement registration succeeds does
  rollover publish the former current arena's unused tail. A valid aligned
  tail of at least 16 bytes gets a header, allocated end is advanced to reserved
  end, and charge-then-free leaves live charge unchanged. An eight-byte tail is
  padding and does not advance allocated end. A failed replacement leaves the
  previous tuple usable. Thus `allocatedEnd == end` is the release predicate's
  proxy for retirement, not an explicit universal retired flag.

`heap_arena_release_free` (`:2076–2131`) scans only a valid count (at most
1,024). Its candidate gates are: base at or above `virtual_alloc_min`, allocated
end equals reserved end, live word zero, and record differs from the calling
instance's `heap_sparse_record`. It then requires the first header to equal
`end-base`. Only after those tests does it CAS live `0 -> RECYCLED`; losing the
claim leaves it alone. The winner purges **its own** bins/list and large list,
unpublishes the allocated end/end/base, and calls `virtual_map_release`.
This is the actual implemented shape test; there is no dedicated carved/large
kind field. The routine drops the mapping release return, so its returned byte
count alone is not a passive proof that backing was reclaimed in every state
(the current mapping layer also has lease refusal checks).

Release is pressure driven: failed sparse reserve/commit, failed large
reserve/commit, failed nonheap committed allocation, or arena-table registration
failure can invoke it (`:1865,2135,2538,2704`). An ordinary free does not release
its arena. The older comment calling sparse spill the only caller is stale.
Successful mapping release (`:2277–2470`) clears translations, recovers map
slots and returns backing through top rewind or a reusable hole; this mechanism
cannot reclaim a carved arena that never passes the heap-level shape guard.

`heap_large_alloc` (`:2538–2625`) validates a private large-list link against
the shared record: it must still be the record's base with live word zero.
Reuse claims that live word atomically, competing with release. Small requests
do not normally split that list. By contrast, ordinary free-list validation
(`:1963,2774,3160`) proves aligned residency and size bounds, not link generation
or per-block ownership. If a carved range were released and reused, an old
interior link could again look resident and plausible inside a different live
allocation. Purging one instance cannot remove the peer's global head or its
links. This is why zero charge plus range validation is insufficient.

`heap_sparse_rewind` (`:2633–2699`) avoids range reuse. It runs only when a
request misses the current sparse bump tail. It checks the current record,
base/high/end consistency, zero live charge, enough total capacity for the
request, and exclusion of whole-range first-header shape. It flushes **local**
bins, validates the complete terminating local chain (65,536-link bound), counts
entries in `[base,high)`, then walks actual header boundaries from base exactly
to high. Each boundary must appear on the local chain; the combined search is
bounded at 1,000,000 steps. Header count must equal in-range list-entry count,
excluding extra interior links. Missing peer-owned headers, malformed metadata,
cycles and exhausted proof bounds retain the arena. On success it purges local
links, zeroes the previously carved guest span, and resets allocated end and
local sparse pointer to base, **keeping the mapping and record**.

This can prevent repeated fresh arenas for balanced, completely locally owned
churn while that arena is still current. It does not scan retired records or
return backing; replacing `heap_sparse_record` removes the old arena from this
rewind path even if its live count later becomes zero. It cannot retroactively
reclaim the historical population. Current pressure coalescing
(`09a0b-handlers-base-late.wat:1558–1689`, budgeted caller at
`10-helpers.wat:3266`) recovers adjacent local spans in the same record; its
nonzero-budget branch deliberately preserves the final two carved sparse
extents rather than manufacturing the whole-range shape a peer releaser would
accept. Coalescing is not a cross-instance ownership protocol.

## Focused evidence, and one next prerequisite

Existing tests were **read, not run**. `test-heap-empty-arena-reuse.js` checks
current-owner rewind with bins, live-block refusal, peer-owned-header refusal,
zero semantics, map preservation and long churn. `test-heap-arena-cross-instance-release.js`
checks a stale worker large-list link cannot alias a newly live guest block;
its range-not-reused branch can skip that specific witness. Tail-reuse tests
cover successful/failed rollover and subminimum padding. Release/large-block/
slot-reclaim tests cover dedicated whole arenas; bin tests cover cross-instance
frees and live-byte preservation. The pressure-recovery test covers bounded
local compaction and keeping carved whole-arena shapes ineligible to a peer.
None is a test of reclaiming arbitrary retired carved arenas.

`synthetic-controls.cjs` passes 21 tiny positive/negative controls for a direct
JavaScript transcription of release gates and rewind ownership preflight on
single-arena, valid-memory fixtures after conceptual local-bin flush. These are
**synthetic, not WAT execution**; translation, atomic racing, real bin mutation
and multi-arena validation are outside the model. In particular, zero live
with a missing peer-owned header fails, complete local coverage passes, and an
extra interior link fails even when every real boundary is listed.

**Next prerequisite: implement a bounded, read-only per-instance classifier for
one retired empty carved arena, using the existing exact-boundary ownership
proof without reclaiming, zeroing, coalescing or flushing anything.** Traverse
that instance's raw `free_list`, all 31 bin head/tail chains and its large list
under a stable/quiescent observation boundary. Report exact header coverage,
missing/extra/interior links, chain termination, proof-limit refusal, tuple and
live-word stability; preserve the distinction between local completeness and
unknown peer ownership. Read all bounds from the selected build, and report a
small summary plus first offending header, rather than dumping whole memory.
Do not use `get_free_list` or `heap_free_census` as passive readers: they flush
bins. The retained Arcanum censuses cannot answer this prerequisite.

A complete local proof would support evaluating owner-local retired reuse in a
later task, with dedicated WAT positive/negative tests before original-game
qualification. It does not authorize arbitrary cross-instance release. If
coverage is distributed across peers, safe general reclamation first needs an
ownership protocol that retires/invalidates every instance's links (including
bins and published handoffs) before range/record reuse, or validates a retained
identity on every link consumer. The present sixteen-byte record and private
address-only links cannot supply that proof. No choice of such a protocol or
allocator fix is established here.

Only this note is committed. No shared source/test/TODOS/media/config changes,
build, network operation except required Git publication, runtime, closed-scope
contact or public deployment. No box was created: box ID/state/expiry/create/
delete/stop receipt are all null. Final run metadata is published last; ownership
is released on the board after publication.
