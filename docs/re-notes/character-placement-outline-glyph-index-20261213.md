# GetCharacterPlacementA/W selected outline glyph indexes (PlacementGlyph5156)

This repairs authored public-PE Windows 98 GDI compatibility. No original-game
or private-binary investigation, Wine, Windows VM, browser, performance run,
WARP, Boat box or deployment was used. Evidence is retained in
`scratch/runs/character-placement-outline-glyph-index-fix-20261213T5156/`.

The root cause is the value supplied to the canonical placement loop's glyph
output store: it was the input WCHAR, even when the selected scalable face's
cmap identifies a different glyph. The committed CC0 fixture independently
maps A and U+4E46 to glyph 2, B to glyph 3, and absent Z to glyph 0. Baseline
returns 65, 20038, 66 and 90 instead. This is separate from the complete
[5144 caller-output mapping repair](character-placement-whole-output-mapping-20261213.md).
The [December 4 repair](placement-glyph-repair-20261204.md) explicitly remained
uncommitted and was absent; this change was derived from the current provider.

Microsoft's [GCP_RESULTS documentation](https://learn.microsoft.com/en-us/windows/win32/api/wingdi/ns-wingdi-gcp_resultsa)
defines lpGlyphs as glyph indexes, including when optional language processing
is unnecessary. [GetCharacterPlacement](https://learn.microsoft.com/en-us/windows/win32/api/wingdi/nf-wingdi-getcharacterplacementw)
describes GCP_GLYPHSHAPE as requesting alternate shapes. Consequently a
flags-zero call still requires the selected face's ordinary glyph indexes.
This documentation is API contract evidence, not a Windows 98 parity capture.

Inspection of the current mapper established that selected strike state 2
means scalable, including embedded strikes in a TrueType face; state 1 means
installed FNT. `tt_gdi_index_face` resolves the selected LOGFONT, style,
Japanese mapper substitution and CP950 scalable stock path. Its packed low
WORD is face+1. `tt_face_wide_glyph` preserves the full WCHAR and delegates to
the existing cmap chooser: Microsoft Unicode BMP first, then symbol, then
other supported encodings. Symbol-only faces try the F000 private-use alias
for byte-range input before raw lookup. No provider or cmap code changes.

Only `gdi_character_placement_w` changes: at the existing glyph publication
position, a scalable strike resolves its selected face and computes the glyph
index; installed bitmap strikes retain character addressing. The unchanged
checked WORD store publishes that value. All 5144 WORD/LONG call targets,
justification readback, array order, fault prefixes, final scalar stores and
the entire ANSI adapter remain intact. Widths, kerning, shaping, fallback,
conversion, counts, capacity, flags, LastError, packed return and stdcall
policy are unchanged.

The new tracked regression uses only tracked dependencies. It pins the exact
original CC0 sfnt and literal format-4 cmap bytes. Two deterministic CC0
derivatives author a second face (A/alias to 3, B to 4) and a symbol-only cmap
(A/F041 to 2); both rebuild sfnt checksums. Expected glyphs are literals,
never results from the production mapper. It covers outline A and W ASCII,
full-WORD Unicode and symbol aliases, different and missing glyphs, repeated
face changes, a scalable embedded strike, stock bitmap A/W, flags zero and
representative flags/capacities. All six arrays, header, surrounding buffers,
input, stack guards, nonvolatile registers, spans, return, LastError and
font/DC/heap/ordinary-allocation cleanup are checked. Ordinary, contained
shared and valid adjacent-allocation split WORD/LONG outputs run alongside
actual TIDs 1–16 in two independent 512 MiB memories, two rejoins and two
cross-process calls. Admission takes two emulator locks jointly.

The completed baseline has 73 cases / 6,692 checks: 66 glyph-value cases fail
while the remaining contracts pass. The candidate passes all 73. Exact
function reversion rebuilds the byte-identical baseline module and reproduces
RED. Six mutants are killed: flag-gated mapping, low-byte lookup, constant
glyph 2, wrong selected face, shortened glyph store and altered bitmap value.

An initial optional GetGlyphIndicesW cross-check hit its existing unimplemented
stub. That direct Node process closed; the regression uses literal cmap bytes
instead. The initial harness attempted finally-cleanup exports after the trap;
its replacement marks trapped runtimes terminal and makes no further guest
calls. Early fixture attempts also exposed embedded-strike missing-glyph
advance, CLASSIN preservation and missing thread VFS setup; those harness
issues were corrected before the completed baseline. A first mutation runner
requested emulator locks already held by its parent; no fixture ran in that
denied child. Subsequent children inherit the admitted pair.

The final locked Node 24 full build passes with no gate waiver. Canonical and
compatibility modules pass the new regression and the unchanged historical
glyph-repair controls; the historical shared-output test also passes.
Focused 5144 controls, a valid split glyph WORD, final-field and combined A/W
fault prefixes, and a glyph authority-tail fault pass. LOGFONT shared output,
selected-font lifetime, text mapping, stock bitmap, font objects and the LoadPE
caller gate pass. The entire already-qualified 5144 matrix was not repeated.

The unchanged old `test-character-placement-mapping.cjs` remains RED:
20,067 queries / 20,132 calls, 361,213 comparisons, 15 renders, 1,034 failures
(529 mapping / 505 controls), zero decoy corruptions. Read-only in-memory
instrumentation retains its original expectations and final failing assertion.
It checks every differing backing byte against the independent original cmap
and reports all 1,034 backing failures (35,541 bytes) as glyph-only obsolete
character-code expectations, with zero other backing failures. This is a
classified obsolete oracle, not a passing-original-oracle claim. All three
foreign placement tests remain byte-identical to their 5144 recorded hashes.
The classification was also verified using a prepared, identity-checked
custom harness module (`a44f39de…`) so its actual module bytes and full input
receipt are retained; its aggregate outcome is identical.

Final canonical module SHA-256 is
`8849b026cedb091f60fd2c732764dbaedc74ef7ba0d7e85fa08bc4d8ca3422d7`.
It differs from baseline `340c582e…` in only function 15121,
`gdi_character_placement_w` (576 to 632 bytes); every non-code section is
identical. All 160 baseline compiler inputs match subsequently published
SimGolf5148 commit `59d4a9d785e4269d4a271cebbe9a5515bb91a651`; that code was
foreign WIP during the initial build and was neither changed nor committed
by this task. All candidate compiler inputs match the recorded source plus
this task's narrow patch. Exact modules, compiler facts, binary diff,
recovery recipes, commands and closure receipts are retained in the run.

No external box exists: ID, state, expiry, creation,
deletion and stop receipt are all null. These direct Node harnesses have no
Worker Stop(memory) endpoint. CI and real Windows parity are unverified.
