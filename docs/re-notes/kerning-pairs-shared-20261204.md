# GetKerningPairs shared output: public getter prerequisite missing

Bounded Windows 98 emulator API compatibility inspection, 2026-12-04.
Run: `20261204-refill-1150-kerning-pairs-shared`.

Existing tests were checked before authoring a new test. No equivalent public
compiled-x86, allocated `HEAP_SHARED` `KERNINGPAIR` output test was found.
`test/test-wat-truetype-metrics.js` checks internal legacy-kern helpers against
Liberation Sans; `test/test-win98-gdi-font-outline-reference.js` checks a pinned
native Win98 Arial reference. Neither is the requested authored-font getter test.

An independent authored pair does exist in
`test/test-character-placement-mapping.cjs`: its existing `kernFixture()` adds
one horizontal format-0 pair to the original CC0 `bitmap.ttf` artwork.
Literal `A` (U+0041, glyph 2) and `B` (U+0042, glyph 3) have adjustment
−167 font units at 1000 units/em. The authored construction documents −2 pixels
at 12 ppem. A finite JavaScript-only inspection reused that construction and
checked its table bytes, pair count, glyph mapping, signed adjustment, and em size.
No font download or new font generator was added or invoked.

However, `src/api_table.json` contains neither `GetKerningPairsA` nor
`GetKerningPairsW`, and `src/` has no `handle_GetKerningPairs*` function.
`docs/scalable-font-design.md` explicitly lists the separately demanded public
imports as future work. Thus the authored pair contract is available, but the
public getter required to exercise it is unsupported. Adding that API would
exceed the authorized getter-output-handler repair scope.

Stopped at this prerequisite. No guest or emulator was started, no linear/shared
output was compared, no output defect was reproduced, and no production function
was claimed or changed. The new tracked test was deliberately not created.
Allocation/inactive-buffer/stack guards, ABI, span closure, and font/DC/heap/DLL/
guest cleanup remain untested because no runtime resources were acquired.

Evidence retains source hashes, the relevant working-tree binary diff, the finite
inspection and its output, and this note's creation patch. The first inline
inspection incorrectly treated `rg`'s expected no-match exit 1 as a process error;
the corrected inspection asserts that status explicitly. No runtime failure is
hidden by that correction. No tested module exists for this static stop, so its
identity is null. No Boat box was created; box ID/state/expiry/stop receipt are null.

Validation: corrected static inspection passed. The mandatory
`flock /tmp/wine-build.lock bash tools/build.sh` passed (the invocation bounded
lock acquisition to 120 seconds); only the wall-time budget warning was emitted.
That build was not executed as a guest. The repository-wide evidence checker
reported 176 pre-existing foreign containment errors; this run references only
its own local artifacts. Production and foreign working files were preserved.
