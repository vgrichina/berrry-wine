# Linear current-arena rewind implementation, 2026-12-04

The shared working tree now implements the narrowly justified descending proof
from [the cause note](arcanum-rewind-proof-cause-20261204.md), solely inside
`heap_sparse_rewind` in `src/10-helpers.wat`. During the existing full chain
preflight, validated current-arena extents must successively end at a frontier
starting at allocated end and finish exactly at arena base. That contiguous
partition establishes ownership without repeated searches. Any different order,
gap, overlap or extra interior header uses the original boundary-search proof.
The 65,536-link and 1,000,000 combined-visit bounds are unchanged, as are record
validation, live-charge rejection, bin flushing, purge, zeroing and bump reset.
Mappings remain reserved; other instances and retired arenas are not reclaimed.
The memory profile is unchanged.

`test/test-heap-descending-rewind.js` is the new maintained regression in the
shared tree. It compiles the actual production closure with only two test
exports added; it contains no allocator model or retained-run dependency. The
positive cases use original `guest_alloc`/`guest_free` calls and trigger rewind
through ordinary allocation without a prior direct proof call. It checks full
zeroed reuse, exact charged bytes, unchanged mapping records, purged bins/list
nonaliasing and every byte of an independent live peer allocation.

The unchanged source fails exactly the 2,048-by-512 descending and
4,096-by-256 binned cases: mappings grow from two to three. The candidate passes
all 11 cases with mappings remaining two. A 64-block permuted case exercises
the general fallback. Missing, overlap, interior, cyclic, peer-owned, charged
and uncharged-live-block controls refuse direct rewind. Corruption controls
use only 64 blocks so rejection cannot be masked by quadratic budget exhaustion;
the separate 2,048-block ascending case retains that budget refusal. The charge
control retains a real live allocation but forges complete list coverage; the
live-block control clears charge while leaving ownership incomplete.

Evidence: `scratch/runs/20261204-arcanum-linear-rewind-implementation/`.
`baseline.log` and `candidate.log` contain the same final maintained test's
results and compiled module hashes. `*-final-inputs.json` records actual source
inputs, test hashes and the baseline-only function override. Baseline recovery
uses the recorded Git version of this function, preserving current foreign
helper edits, through the canonical compiler's byte-to-text boundary. An initial
evidence harness compared normalized compiler text with raw UTF-8 bytes and
stopped before compilation; its failure log is retained. The corrected harness
authenticates raw source bytes before normalization.

Execution uses one weighted emulator slot and one fixed 512 MiB memory, cleared
between serial fixtures and in final cleanup. Existing empty-arena churn,
tail-reuse and cross-instance release regressions all passed once (102,000 exact
plus 20,000 varied pairs, 11 tail cases, cross-instance release). The full
`flock /tmp/wine-build.lock bash tools/build.sh` passed. These are authored allocator functional checks;
no original game, browser, benchmark, download, reference runtime, disassembly,
larger-memory route or remote box was run. Original Arcanum gameplay and any
historical attribution of this proof-limit cause remain **UNKNOWN**. Box ID,
state, expiry and stop receipt are all null.

The helper still has foreign resource-name and NC-message WIP. Only this note
is eligible for publication. The helper change and its dependent regression
remain tested, uncommitted WIP together; publishing the regression without its
source fix would introduce a failing test on main. `minimal-own.patch` contains
only the rewind change, and `owned-test.patch` recovers the new maintained test.
`preservation.json` verifies exact foreign before/after preservation and equality
with the prior minimal candidate. This is not a published emulator fix. The
existing foreign hunks were neither staged nor adopted. Recovery starts from
`head-before.txt` plus relevant binary Git diffs and owned new-file patches;
Git remains the source archive. `result.json` is written last after ownership
release and publication of this note.
