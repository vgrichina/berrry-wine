# Public GDI TA_UPDATECP sequence pixels — 2026-12-04

This is Windows game rendering API compatibility coverage inside Wine Assembly.
It proves deterministic bundled-font emulator behavior, not native Windows
Terminal artwork or any game's behavior. No production change was needed.

## Coverage inspection

No equivalent public literal whole-image plus public current-position sequence
was found before adding this test. Relevant existing coverage is distinct:

- `test/test-gdi-text-alignment-pixels.js:10` supplies the public x86 harness;
  lines 63–67 use TA_RIGHT | TA_BASELINE | TA_NOUPDATECP and one Terminal A.
  Its literal whole-image mask starts at line 75; it does not query current position.
- `test/test-gdi-exttextout-spacing.cjs:38` starts 72 helper spacing cases;
  lines 51–69 use private alignment/current-position fields and compare two
  renderings, with a measured advance. They do not use literal whole-image rows.
- `test/test-gdi-glyph-index.js:30` configures helper TA_UPDATECP state;
  lines 33–41 compare glyph-index rendering/advance with another rendering.
- `test/test-gdi-exttextout-clipping.js:217` starts optional-rectangle
  TA_UPDATECP coverage; lines 221–234 use private fields and captured pixels.
- `test/test-draw-text-updatecp.js:91` covers DrawText using a generated solid
  block FNT, sample pixels, private alignment and current-position fields.
- `test/test-wat-gdi-bitmap-text-compat.js:201` and `:331` cover helper
  TA_UPDATECP with ETO_PDY; `:343` covers a helper scalable TextOut advance.
- `test/test-codepage-big5-gdi.js:168` compares text advances through helpers,
  widths, and alternate rendering. `test/test-gdi-position-validation.cjs:114`
  checks the public POINT query, with line rasterization later, not text.

## Added sequence

`test/test-gdi-updatecp-sequence-pixels.js` compiles the canonical full source
without test-only WAT exports, loads the deterministic PE fixture, resolves
GDI32 exports through public LoadLibraryA/GetProcAddress, and executes the
compiled x86 API thunks through `run`. Every call checks return, stdcall ESP,
argument preservation and stack guards. Host text imports throw if used.

One top-down 24×18 32-bit DIB uses public OEM_FIXED_FONT, transparent background,
text COLORREF 0x00563412 and TA_LEFT | TA_TOP | TA_UPDATECP (1). MoveToEx sets
(3,3). Public GetCurrentPositionEx checks (3,3), then (11,3) after TextOutA of
`A` with explicit (14,1), then (19,3) after TextOutA of `B` with explicit (2,5).
Both explicit locations could fit complete cells in this DIB; neither is the
correct draw location. POINT output has guards on both sides. Alignment remains 1.

Independent literal whole-image masks after each draw require the first glyph
at cell (3,3), then the second at (11,3). The pinned bundled source
`fonts/anakron/ANAKRON-v0.3.3.bdf:482` gives A rows 10 28 4C FC CC CC CC;
line 496 gives B rows F8 CC CC D8 CC CC D8. Both have DWIDTH 8 and
BBX 6 7 1 0. With ascent 10, ink starts three rows below each cell top.
See `docs/bitmap-font-review.md` for font provenance and substitution limits.
The test never parses font tables or measures text to produce expectations.

All 432 pixels are checked twice: 24 exact BGR ink pixels and 408 preserved
pixels after A; 53 ink and 379 preserved after B. Every preserved pixel must
retain all four initial bytes [73,51,39,7b] (hex). Ink's BI_RGB unused high byte
is unconstrained. This checks surrounding space, glyph holes, and preservation
of A across B. Public object reselection, bitmap deletion and DC deletion pass.

## Validation and evidence

Run: `scratch/runs/20261204-gdi-updatecp-sequence-pixels/` (ignored).

Canonical focused command: `node test/test-gdi-updatecp-sequence-pixels.js`.
Full build command: `flock /tmp/wine-build.lock bash tools/build.sh`.
The focused command and locked full build passed; a second focused execution
uses the retained exact build with `GDI_UPDATECP_MODULE` and also passed.
Logs, module hash, exact Git identity, relevant foreign diff and owned new-file
patches are retained in the run. Runtime takes one weighted emulator slot;
free disk stays above 6 GiB. No games, browser, download, performance run,
Boat box, worker or native Windows run was used. Box ID/state/expiry/stop
receipt are all null.
