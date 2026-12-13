# GetCharacterPlacementA/W caller-output mapping (Placement5144)

This is Windows 98 GDI compatibility engineering using authored public-import
PEs. No original game, Wine, Windows VM, browser, performance experiment or
external box was used. Evidence is in
`scratch/runs/character-placement-aw-whole-output-mapping-20261213T5144/`.

The baseline locked Node 24 build produced module `82dc4630…`, matching the
released GetTextFace build. Ordinary and sparse placement passed the existing
20,067-query mapping test. However, valid adjacent live HEAP_SHARED allocations
failed when a single output WORD/LONG crossed their boundary. Independent
outString/order/advance/caret/glyph cuts failed; ANSI byte and class output,
between-element cuts, and contained controls passed. Six A results-header cuts
failed inside nGlyphs/nMaxFit; the two between-field cuts passed.

Only two existing functions change. In `gdi_character_placement_w`, the failing
WORD/LONG output callsites delegate to unchanged `computer_name_store` with
width 2/4. The justification advance readback uses unchanged
`computer_name_load32`, and its rewrite uses the same checked LONG store. In
`handle_GetCharacterPlacementA`, the final nGlyphs and nMaxFit stores use that
checked LONG helper. W's gathered-header writeback already works for these
final-field cuts and remains unchanged. ANSI outString and class remain byte
stores. Glyph *values*, the selected provider, ANSI conversion, capacity,
counts, flags, extent, kerning, justification, packed return, LastError and
stdcall behavior are unchanged.

The new compact tracked regression uses public PE imports, literal expectations
and named available Fixedsys, Terminal and authored Fixture Bitmap faces. It
checks all six optional arrays and both scalars: separate and combined splits,
last entries, aliases among arrays and with the final fields, ordinary and
discontinuous sparse backing, full surrounding canaries, NULL/count/size and
capacity controls, CLASSIN, MAXEXTENT and justification. Actual TIDs 1–16,
two independent 512 MiB memories, two rejoins and two cross-process cases run
in one representative matrix. Fresh terminal cases cover authority tail and
pool-end rejection, injected preflight/write failure, failure after one final
field, combined per-character output prefixes and ordinary unmapped suffixes.
Shared WORD/LONG preflight protects one scalar; a later refused scalar leaves
earlier arrays/characters published, and an injected later byte-write failure
leaves its completed bytes. No all-array atomicity is claimed. A finalizes its
two result scalars before copying ANSI outString; W finalizes after its arrays.

Validation: the final suite passes 200 cases / 20,334 checks in 19 fresh child
processes, including all actual TIDs. Exact function reversion rebuilt the
byte-identical baseline and reproduced the split refusal. Seven selected
mutants are killed: wrong string/order values, reverted justification read,
short caret store, reverted glyph store, reverted A final store and reversed A
final-field order. The locked full build and LoadPE caller gate pass. Focused
placement/font regressions and detailed native closure receipts are retained
with the final evidence. Candidate module: `faaec73a…`. A subsequent locked
build incorporated another owner's uncommitted, default-off SEH diagnostics
(`c1b5812b…`); the same 200-case placement suite also passes that shared build.
Those foreign source edits are preserved and excluded from this commit.

Two preexisting **untracked** glyph-index tests fail both before and after this
mapping change. The historical [glyph repair note](placement-glyph-repair-20261204.md)
explicitly describes an uncommitted repair; current tracked source writes the
character code (A:65, W alias:20038) instead of the authored cmap's glyph 2.
No such repair is present in this checkout. Those foreign tests remain
byte-for-byte untouched, and this pass does not invent a replacement font
semantic change. The new scalable control checks the other five arrays; it
does not encode the known wrong glyph index as a new expectation. This is not
a claim that the existing glyph-index tests pass.

The W adapter's initial `gl32(cbSize)` still precedes header gathering. Its
input/admission transport is outside this output-store repair; it was not
broadened to global gathering. Build changes are confined to the two bodies;
no shared access primitive or font provider is modified. Box ID/state/expiry/
create/delete/stop receipt are all null. These direct Node harnesses have no
Worker Stop(memory) endpoint; process closure is recorded by the finite native
supervisor. CI and Windows parity are unverified.
