# GetCharacterPlacement bitmap/outline regression reconciliation

Run: `20261204-refill-1226-gdi-glyph-mapping-regression`.
Wine Assembly Windows 98 game/API compatibility; all calls and input belong
to the emulated guest, never real-user capture. Production stayed read-only.

## Exact original and prior evidence

The original is `test/test-character-placement-mapping.cjs`, introduced by
`e19eaa4d8cb991f2d9eb1ff1b2e2c89c8faa4173`. There is no
`test/test-gdi-character-placement` file. Its line 128 generates the sixth
array (`lpGlyphs`) from `o.codes[i]` for every selected font. Its fixture at
line 113 selects `Fixture Bitmap` at -12px: the authored TrueType font has
both outlines and an EBLC/EBDT 12ppem strike. It is not a stock FNT font.

Prior notes are `character-placement-shared-20261204.md` and
`placement-glyph-repair-20261204.md`. The prior run
`20261204-refill-1150-placement-glyph-repair/original-fresh.log` reports
20,067 queries, 1,034 failures (529 mapping, 505 control), zero decoy
corruptions, and examples of glyph 2/3/4 versus expected 65/66/67. The
aggregate log does not independently classify every failure. Neither that
result nor its 529 mapping failures is a passing original regression.

## Contract and unresolved boundary

[GCP_RESULTSA](https://learn.microsoft.com/en-us/windows/win32/api/wingdi/ns-wingdi-gcp_resultsa)
defines `lpGlyphs` as the selected font's glyph-index output.
[GetCharacterPlacementW](https://learn.microsoft.com/en-us/windows/win32/api/wingdi/nf-wingdi-getcharacterplacementw)
defines GCP_GLYPHSHAPE as alternative character shapes, not a requirement
for ordinary glyph-index output. The native Win98 Arial -16 probe described
in `black-white-2.md` records flags-zero A -> glyph 36. The separate pinned
`gdi-font-outline-win98.json` records counts, widths and carets; its probe
does not print glyph-array contents. These references establish outline
behavior, not the authored font's embedded-bitmap behavior.

`docs/scalable-font-design.md` and ordinary emulator behavior distinguish
installed FNT strikes (state 1) from synthesized TrueType strikes (state 2).
`tt_strike_ensure` marks the latter state 2 even when `tt_fnt_build` uses an
embedded bitmap at the requested ppem (embedded-size metadata at FNT +140).
Consequently the existing glyph repair returns indices for this authored
12ppem fixture as well as for its 24px outlines. Stock FNTs still return
character addresses. An implementation's state-2 label alone does not prove
native semantics at the embedded-bitmap boundary. Treating every rendered
bitmap as an FNT would also misclassify rasterized outlines.

**Missing Windows reference:** On a real Windows 98 VM, with the original
CC0 `test/fixtures/ttc-ebdt/bitmap.ttf` (SHA-256
`d3592211c34594d3bb37e72c987dd05cd01f2c47210f508639ad43d4f1ebc81d`)
installed and actually selected as `Fixture Bitmap`, does flags-zero
GetCharacterPlacementA/W for counted `A`, capacity 1, return `lpGlyphs[0]`
as 65 or 2 at height -12 (the embedded bitmap strike), versus -24
(outlines)? Please record the selected face, TEXTMETRIC font-type bits,
return value, nGlyphs and glyph WORD, plus a stock SYSTEM_FONT control.
The original mapping test's in-memory derivative adds only a kern pair;
its font hash can be obtained with `GCP_ORACLE_ONLY=1 node
test/test-character-placement-mapping.cjs` if that exact derivative is
needed. No Wine reference is acceptable.

No source ownership was claimed, no production or oracle edit was made,
and the earlier source repair and dependent tests remain foreign WIP.
Changing only the embedded-strike case without this reference would make
the implementation follow an unresolved oracle.

## Bounded verification and limits

Equivalent new coverage already exists in
`test/test-placement-glyph-repair-output.js`, delegating to
`test/test-character-placement-shared-output.js`. No duplicate
`test/test-gdi-glyph-mapping-regression-output.js` was authored.
Both existing focused entrypoints were run unchanged against the retained
module SHA-256
`58eb466cf0096832eef0a027504f4dc770cd093d1e338b1e72d6be36bd3340c6`.
All three relevant source files match its recorded input hashes exactly.
The eight-control test passed 65 public x86 calls: outline A/W alias -> 2,
stock bitmap A/W -> 65, ordinary and allocated HEAP_SHARED outputs, full
active/inactive allocations, unrelated allocation, input and 4096-byte
stack guards, stdcall/nonvolatile ABI, span closure and font/DC/heap/DLL/
guest cleanup. The earlier two-query focused test also passed (47 calls).

A fresh unchanged-original harness module was prepared with its input
manifest. The subsequent original test and mandatory
`flock /tmp/wine-build.lock bash tools/build.sh` attempt were terminated
by the finite supervisor's 6GiB free-space guard, with no completed result
and no output from either command. Original scope minimum: 6,420,418,560
bytes; build scope minimum: 6,439,972,864 bytes. Shared-box disk activity
crossed the bound despite this task retaining less than 3MiB. No passing
build or fresh completed original-test claim is made. Both scopes closed
with SIGTERM and `leaked:false`; no stale endpoints were used. Focused
scopes exited 0 with cleanup passing. No retries or alternative tasks.

Evidence retains exact source diffs, unchanged original-test hash,
owned-note patch, module identities, manifest, logs and scope receipts.
The focused module remains in the prior retained run; it was not copied.
This independent findings note is publishable; no code is ready to commit.
No workers, game/browser boot, Wine, deployment or Boat boxes. Box
ID/state/expiry/create/stop receipt are null.
