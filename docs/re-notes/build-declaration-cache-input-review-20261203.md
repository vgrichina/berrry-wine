# Declaration-cache input review — 2026-12-03

Bounded conclusion: no stale-declaration invalidation defect demonstrated in
committed tree `aa0e726f1d5cc63d22dd75d0430e1bd4d1f49d89`. This is a review of
the existing declaration consumers, not a proof that legacy facts establish
current built-module provenance. No production or test changes are needed.

Review used immutable Git blobs, not the shared working source. Read the
CLAUDE index, build/source-parts and facts documentation, and
`build-facts-canonical-metadata-fix-20261203.md`. The requested
`strict-build-generator-provenance-fix-20261202.md` is absent from both this
committed tree and the working notes inventory. The completed helper
fingerprint behavior is documented in `docs/watx-facts.md` and the committed
reader; this review does not repeat that fix or reconsider canonical/shake
policy. Evidence and recovery pins:
`scratch/runs/20261203-build-declaration-cache-input-review/`.

## Returned answer and its inputs

`tools/gen-layout-offsets.js:102` and `tools/union-gate.js:263` are the two
production declaration-cache callers. They call `loadFreshFacts()` and
`loweredDeclarations()`. On a miss, both load the same four compiler files,
read `watxSourceClosure()`, parse, resolve includes, expand macros and call
`lowerIR(..., { layouts: new Map() }, { layoutsOnly: true })`. The first
consumer uses lowered layouts; the second indexes layouts, unions and views.
The helper rebuilds layout `fieldByName` and enum `members` maps from JSON.

| Input | Effect on declarations | Cache coverage |
|---|---|---|
| `src/main.watx` bytes | Include selection/order and root forms | Hashed with every other top-level WAT/WATX file; fixed entry checked |
| Included WAT/WATX bytes | Layout field names/types/counts/strides, enum values, union tags/variants, views and macro definitions/uses | Each original byte buffer hashed by closure reader and rehashed by cache reader |
| Source inventory and include aliases | Available include targets; missing includes refuse compilation | Exact top-level `.wat`/`.watx` filename set checked; VFS maps each file under `f`, `src/f`, `./f` |
| Parser, include/macro resolver, type-width table, lowering and facts serialization | Define declaration interpretation and record shape | Content fingerprint of `compiler-parser.js`, `compiler-stages.js`, `compiler-codegen.js`, `compiler.js` |
| Closure/loader/build transformations and option selection | Supply decoded source and compiler configuration | Present `build` pins all seven maintained helpers; absent `build` is the documented legacy declaration-only allowance |
| Layout baseline, FROZEN/site comments, union-gate attribution/configuration | Affect consumer comparisons, sites or diagnostics, not the cached lowered answer | Consumer reads these separately; original source comments are conservatively hashed too |

`watx-closure.js:36-62` reads every top-level WAT/WATX file, including unused
ones. The reader checks additions and removals as well as edited bytes. An
include-order change changes the hashed root. Changes to macro bodies or
declarations in an existing include change that include's hash. Generated
source is covered by its actual compiled bytes; a generator input that has
not regenerated those bytes has not changed the declaration input. There is
no filesystem include lookup beyond this supplied VFS and no nested-directory
source discovery in the maintained closure.

`compiler-codegen.js:10-376` computes declarations from expanded forms. Field
widths come from `compiler-stages.js`; unions depend on lowered enums and
views on the completed layout namespace. The declaration phases run before
the `layoutsOnly` return. The destructured `checkResult.layouts` does not
drive these phases. No declaration width/offset comes from the region
allocator, runtime builtins, a game/config JSON file, environment variable,
or emitted module. `compiler.js:397` serializes these lowered records rather
than deriving a different declaration model.

The production frontend streams functions but parses/expands nonfunction
declarations with module macros (`compiler.js:83-265`). The four compiler
hashes cover both this path and the fallback. Frontend reuse retains lexical
ranges by exact source text, with fresh semantic state. Tail calls, optional
names, output paths and facts opt-in do not supply declaration values.
`WINE_WATX_FACTS=0` bypasses the cache. Region-shaken eligibility remains the
existing policy, outside this review's scope.

## Legacy compatibility versus strict provenance

`loadFacts()` checks schema/version, entry, existing eligibility policy,
compiler fingerprint and exact source inventory/hashes. If `build` exists,
its version/shape and current helper fingerprint must also match; stale or
invalid presence cannot become legacy absence. `artifact` is not part of
declaration-cache acceptance.

Legacy absence of `build` intentionally does not attest unchanged helpers.
In the reviewed implementations the loader supplies the four pinned compiler
scripts and normal host intrinsics; source decoding only normalizes ignored
line-comment bytes (falling back to untouched UTF-8 for non-ASCII code/data).
Protected-writer preparation rewrites function exports and adds function
wrappers, leaving the layout/enum/union/view declarations and macros intact
(`protected-writer-entries.js:224-345`). The compatibility overlay is compiled
for the other artifact, whereas facts come from the tail-call closure
(`build-compile-wat.js:162-194`). None supplies an additional mutable
declaration parameter in this committed path.

Consequently, a helper edit can be irrelevant to legacy declaration answers
while invalidating strict provenance. Conversely, if a future helper starts
transforming declarations, loading external declaration inputs or selecting
declaration-affecting options, the present legacy rationale must be revisited:
the four-file/source identity alone would no longer establish equivalence.
This is a future contract obligation, not a demonstrated current omission.

`verifyBuildProvenance()` requires the build fingerprint and the final module's
size/SHA-256 in addition to cache freshness. Neither legacy cache acceptance
nor matching declarations establishes module identity, current gameplay,
snapshot compatibility or performance. The completed generator-provenance
fix already covers current helper changes; no duplicate correction is made.

## Bounds and publication

No additional hypothesis justified a synthetic control. No tracked tests,
compilation, module execution or full build were run for this note-only
change. Static review is bounded to the committed producer, reader, two
consumers and their compiler/source-loading dependencies. It does not claim
arbitrary hand-edited facts are authentic, concurrent filesystem reads form
an atomic snapshot, or future helper implementations preserve declarations.

The run retains committed blob IDs/SHA-256, relevant working binary diff,
owned new-note patch and publication receipt; Git remains the source archive.
Publication uses an explicit own-path commit followed immediately by strict
SSH pull `--no-rebase --no-edit origin main` and push. Evidence is small,
free disk stays above 6 GiB, and `result.json` is written last. No source
lease, game/browser route, fixture recovery, replay, timing, downloads,
workers, deployment, rejected-action retry or box/key access is involved.
Box id/state/expiry/create/delete/stop-receipt are all null. Ownership and the
board watcher are released when the task ends.
