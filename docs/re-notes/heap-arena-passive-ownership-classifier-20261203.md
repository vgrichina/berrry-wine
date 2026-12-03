# Passive carved-arena ownership classifier, 2026-12-03

`tools/heap-arena-ownership.cjs` implements the bounded passive prerequisite in
[the retained-arena analysis](arcanum-carved-arena-retention-static-20261202.md).
It diagnoses one selected retired, empty, carved sparse arena in one instance.
It never reclaims, zeroes, coalesces, flushes or changes guest memory. This is
Windows 98 WebAssembly emulator compatibility memory diagnostics. It makes no
Surface7 Unlock contract inference and no current-game qualification claim.

The focused command is `node test/test-heap-arena-ownership.cjs`. All 101
self-contained authored synthetic cases pass, including zero diagnostic writes.
The ordinary full build passes under `/tmp/wine-build.lock`. No game, emulator,
browser, binary dump, download, snapshot, WARP, performance run, box or worker was
started for this task. Synthetic controls are not current-game qualification.

## Reader contract

CommonJS exports `classifyArenaOwnership(options)`. This is a synchronous library,
with no CLI attachment, runtime discovery, implicit defaults or memory ownership.
The caller supplies:

* `selectedBuild`: `identity` (selected module/source identity), `memoryBytes`,
  `arenaTable` (linear address), `arenaTableBytes`, `arenaCapacity`,
  `recordsOffset`, `recordStride`, `alignment`, `minBlock`, `binCount`, `binMax`,
  `virtualAllocMin` and `nullSentinel`. These must describe the selected build,
  not copied region addresses from a historical build. This implementation
  supports exactly the read allocator schema: 1,024 records, 16-byte table
  prefix/record stride, eight-byte alignment, 16-byte minimum block and 31 bins
  covering 16 through 256 bytes. Missing or unsupported metadata refuses.
* `selectedRecord`: the selected record's linear address, inside the published
  count of that table. There is no selection heuristic or historical census input.
* `boundary: { kind: 'quiescent', identity: 'caller boundary identity' }`:
  **the caller must establish and maintain a stable/quiescent observation
  boundary across all relevant instances, shared metadata and translations.**
  This field records a caller assertion; the classifier cannot authenticate it.
  Equal reads alone are not a concurrency proof and cannot detect ABA changes.
* `limits`: positive integer `maxRecords <= 1024`, `maxLinks <= 65536`,
  `maxHeaders <= 65536`, `maxSteps <= 1000000`, all explicitly supplied.
  The last bounds reader calls, translations and record lookup comparisons,
  including the final observation pass. Exhaustion refuses, even after otherwise
  complete coverage. Set/map storage is also bounded by these limits.
* `readers.readWord(linearAddress)`: a synchronous passive unsigned 32-bit read.
  It must read the selected memory and return an integer, or throw/refuse.
* `readers.translate(guestAddress, 4)`: a synchronous passive mapping lookup
  returning a valid aligned linear address for the entire four-byte span, or
  refusing. It must validate actual selected mappings, including page boundaries;
  return neither the null sentinel nor an unchecked arithmetic guess. Header
  and next words are translated separately, allowing non-affine mappings.
* `readers.readInstance()`: a passive observation of the **same instance**:
  `{ heapBase, heapPtr, heapEnd, heapArenaRecord, sparsePtr, sparseEnd,
  sparseRecord, freeList, largeList, bins }`. `bins` is exactly 31
  `{ head, tail }` entries, decoded from each raw i64 global's low/high words.
  All fields are unsigned 32-bit values; zero is explicit, never substituted
  for an unavailable field. The reader must not invoke allocator helpers.

Only those three reader methods are called. Readers are trusted infrastructure:
the library cannot make a callback that writes memory passive. The fixtures
expose throwing writer/flush methods and compare every memory byte and instance
field before/after every case. The classifier itself performs no writes through
the interface and takes no guest-memory buffer or runtime exports object.
Neither `get_free_list` nor `heap_free_census` is used: both flush bins.

## Proof scope and results

All published table records are observed; active extents must be aligned,
ordered and non-overlapping. The selected record must be sparse, empty,
fully carved to its reserved end, distinct from the instance's current arena
records and have more than one actual block. Retirement is this conservative
predicate, not a universal retired flag or persistent allocation generation.
The base-to-allocated-end walk validates each mapped header and exact boundary
coverage. Raw free-list, all 31 bin head/tail chains and large list are then
walked to null. Each link must have an aligned, mapped header and a valid size
within an authoritative allocated extent. Bins additionally require exact
class sizes and a matching terminating tail; large links require a whole empty
arena. Duplicates/cycles across any chains and extra interior target links
refuse. Every actual selected boundary must appear exactly once locally.
Unrelated arena links receive residency/size validation; their full boundary
coverage is outside this one-arena classification.

Before a successful result, the classifier re-observes every translation and
word read, including the shared arena tuple/live words, then the private roots,
all bin head/tails and bump tuples. Changed observations, invalid translations,
exceptions, unavailable data, malformed metadata and exhausted bounds return
`status: 'UNKNOWN', localCoverage: 'UNKNOWN'`. Missing local coverage also
returns UNKNOWN: a missing header could be owned by a peer. Exception messages
are suppressed; reader exceptions cannot impersonate a positive proof.

Success is `status: 'LOCAL_COMPLETE', localCoverage: 'COMPLETE'`, meaning exact
coverage in this one instance under the caller's boundary assertion. Both
success and refusal retain `peerOwnership: 'UNKNOWN', releasePermitted: false`.
Local completeness never proves absent peer links, published handoffs or stale
ownership, and never authorizes release or range reuse. Results contain only
fixed-size counts (including 31 bin counts), a reason, stability indicator and
first offending address. Header/translation offenses use guest addresses;
shared-record/raw-word offenses use linear addresses. A tuple/reader/schema
refusal may have no offending address. Stability can be true with a missing
local header; early refusal makes no completed stability claim.

## Evidence, recovery and remaining integration prerequisite

Evidence is in `scratch/runs/20261203-heap-arena-passive-ownership-classifier/`.
It retains focused/build logs, source and module hash identities, relevant
working-tree binary diffs, owned new-file patches, and final artifact hashes.
`result.json` is written last. Git plus the recorded diffs is the recovery
recipe; no source-tree snapshot or guest binary is retained. The selected
allocator reading includes existing foreign WIP in `src/01-header.wat` and
`src/10-helpers.wat`, pinned explicitly, not attributed to this change.

The precise remaining prerequisite is a real passive live-reader adapter that
can expose all private globals for the selected instance, the current shared
record table, selected-build bounds and authoritative translations **while a
caller-established process-wide stable/quiescent boundary is held**. Existing
historical censuses have no private links and cannot supply it. This task does
not add runtime exports, stop protocols or attachment machinery. No live
ownership observation was performed. An allocator change and current original
game qualification remain separate future work requiring their own evidence;
safe general release still requires a cross-instance ownership protocol.

No box was created: box ID, state, expiry, creation/deletion times and stop
receipt are all null. Only the tool, focused test and this note are committed.
