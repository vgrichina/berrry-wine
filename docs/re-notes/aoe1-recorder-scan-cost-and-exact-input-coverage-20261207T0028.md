# AoE1 recorder scan discovery and input coverage, 2026-12-07 task

One maintained recorder scan-cost change is proved with small offline fixtures:
full scans now test adjacent groups of sixteen 64 KiB chunks for equality,
checking every individual chunk whenever a group differs. Both the serial
recorder and its scanner workers use the same helper. Bounded scans retain
their exact original chunk list. No writer, crossing, mouse word, absorb,
allocator baseline, endpoint or FULL verifier is removed or trusted anew.

This is Windows 98 WebAssembly emulator compatibility/performance engineering.
Original-game inspection and input serve that purpose. This task sends no
guest input and runs no game, capture calibration, profile or benchmark.
Evidence: `scratch/runs/aoe1-recorder-scan-cost-and-exact-input-coverage-20261207T0028/`.

## What remains in the current recorder

The three requested historical entries and their linked diagnosis were read.
The 384434 ms / five-batch capture preceded the sparse byte-discovery repair
111cf742c and the later live-empty-MIDI contract 89506f2a9. Those historical
timings do not measure today's recorder. Its absorb path already copies dirty
chunks without byte-run discovery; its MEM search already uses native equal-span
comparisons. Neither repair is repeated here.

Current full dirty discovery still made one JS/native comparison per 64 KiB
chunk: 8192 per full 512 MiB comparison, split over four workers by default.
The new equality grouping reduces that to 512 calls when all groups are clean.
The small 65-chunk counter proves 65 to 5 calls. Unequal groups add a group
comparison before the original chunk checks (at most 17 versus 16 calls for a
complete dirty group). All covered bytes are still compared. This removes call
overhead; repeated whole-memory traffic remains. There is no measured CPU or
latency improvement claim, and the historical capture is not rerun.

The four lost DirectInput words remain a caller coverage error, not a missing
maintained default seed. Default export scanning is full memory. Explicit
`exportScanRanges` and import `scanRanges` remain independent. A wider import
absorb can still consume an external host write omitted by an export seed;
END cannot recover it. The corrected e29c68f11 recipe includes all 288 bytes of
`DI_MOUSE_INPUT_STATE` for its exact module. Do not copy those numeric offsets
to another module. Dynamic allocation coverage does not discover this existing
fixed input region. The tracked missing-range control must continue failing.

Later retained `scratch/perf-suite/aoe-corrected-input-gameplay-recording-20261205/aoe1/recipe.json`
already describes a different-module corrected technical replay (S6402..6562,
module bb1ea90e..., replay dcba65f4...). This task neither reruns nor requalifies
it. The earlier failed captures and their exclusions remain unchanged.

## Causal verification

`test/test-wasm-replay-absorb-copy.js` now compares the actual current recorder
against the identical source with ONLY serial dirty discovery replaced by its
original loop. Its new 33-page (2162688-byte) fixture uses two instances, all
four mutable globals per instance, independent four-word host input, nested
consumers, a host throw, a final partial group and an END-only write. Full,
corrected bounded and missing-input recordings are byte-identical across the
discovery variants; statistics and both original endpoint states also match.
Two actual workers match the original serial recording. Every byte and every
mutable global is checked at BOTH endpoints, followed by unchanged FULL hash
validation. Random slice and changed-last-word cases check exact coverage.

V8 15.7.57 and SpiderMonkey C158 both pass unchanged strict FULL replay with
both endpoints, two instances and every global. Both reject a separate log
with one terminal mouse word changed and the expected hashes untouched. The
Node test also rejects that changed word at the exact final endpoint. Missing
export coverage remains an expected FULL-hash failure, with complete END.
No loose comparisons, settings, guest hash or flush are used.

Initial authored-fixture errors (a missing nested-consumer seed and a negative
control targeting an input later overwritten) are preserved in causal-test
logs, then corrected. The first native verifier invocation omitted V8's `--`
argument delimiter and failed before loading the verifier; its closed failed
scope remains recorded. Separate correctly delimited synthetic scopes pass.
All native children are awaited through both EOFs; outputs are fsynced.

Focused absorb-copy, export-ranges, writers, retained-input, create-cleanup,
progress, segments and first-difference tests pass, as does
`flock /tmp/wine-build.lock bash tools/build.sh`. No interpreter/Wasm optimization
variant or final performance measurement is produced. The complete absorb-copy
suite also passes against the exact reviewed own Git blobs, loaded in memory
for both main and Worker modules without the foreign startup/cleanup edits.

## Scope and recovery

Only the dirty-discovery call sites, new helper and causal tests are code changes.
Foreign recorder/scanner startup and cleanup hunks remain byte-exact and outside
the commit. Recover from the recorded start commit, committed own patch and
`foreign-start.diff`; exact publication and preservation checks are in the run.
No source-tree, game-media, old WARP or checkpoint copies are created.

The current earned S16321 settlement checkpoint (SHA256 72550fc5...) and its
module d9c8673a.../facts b992412b.../fingerprint/ALL19 host-part recipe remain
by reference to `aoe1-earned-settlement-onward-shore-scout-20261207T0000/source-recipe.json`.
They are not restored, mutated or replayed. A future useful-gameplay capture
still needs exact pre-reset full-memory/all-global/ALL19-part identity, coverage
derived from its own module facts including the complete mouse region, bounded
streaming gzip, both original endpoint sidecars, normal closure and independent
strict FULL qualification. This short synthetic proof is not benchmark-ready.

The supplemental AoE1 perf entry explicitly excludes original gameplay and CPU
qualification. CPU/FPS are null. No emulator slots, game batches, snapshot
verifier, Boat boxes or workers were used; all box fields are null. Prior
rejected actions AND parts remain untouched. `result.json` is written last.
