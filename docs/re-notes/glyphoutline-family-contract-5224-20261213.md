# GetGlyphOutlineA/W bounded contract pass (GlyphOutline5224)

Evidence: `scratch/runs/glyphoutline-aw-whole-api-contract-20261213T5224/`.
Authored public Windows 98 GDI emulator compatibility only. No original games,
private binaries, Wine, remote boxes, performance measurements or deployment.

Two independently demonstrated defects are repaired in two functions:

- `handle_GetGlyphOutlineA` translated a valid shared output buffer with `g2w`,
  throwing `ESHAREDHEAP_LINEAR_ACCESS` after eight literal controls passed.
  Shared buffers now use the existing bounded payload gather/scatter path.
  The initial nonshared translation, backend sizing, short-buffer policy,
  matrix/metrics gathering and LIFO release, invalid nonshared page handling,
  publication order, EAX/ESP and W delegation remain in place. Shared byte
  accesses use the existing authority operations; there is no new preflight,
  global reader, span helper or stronger atomicity promise.
- `gdi_bitmap_glyph_outline_a` omitted an already-recorded synthetic strike's
  signed left bearing. The original CC0 rectangle at 20ppem has points
  `(2,0),(8,0),(8,14),(2,14)`, advance `(12,0)` and metrics
  `[6,14,2,14,12,0]`. A identity bitmap reported x-origin 0, while metrics,
  native contours and W bitmap used 2. The helper now adds its existing scaled
  bearing metadata to the scanned x-origin. Raster strikes have zero metadata
  bearing; bitmap pixels, extents, advance and provider selection are unchanged.

The retained `gdi-font-outline-win98.json` and its provenance test establish
Win98's format distinctions: metrics, monochrome bitmap, quadratic native,
inclusive gray maxima 4/16/64, unhinted flags and rejection of GGO_BEZIER.
They do not establish pixel parity between substituted or authored fonts and
Microsoft Arial. The new test independently pins every struct and payload byte
for its literal FNT rows and original CC0 contour, including a name-only
PMingLiU derivative and a second family with literal advance 16 instead of 12. The legal native polygon stream is an emulator encoding
regression, not a claim that Windows coalesces segments identically.

Qualification covers A/W through a small authored imported PE and
`checkLoadPeEntry(e.load_pe(n))`; all six GLYPHMETRICS fields (including signed
origins and advance), four FIXED MAT2 inputs, metrics/bitmap/gray/native/indexed
and unhinted supported formats, NULL output size queries, zero/exact/short/
oversized capacities, all split positions 1..19, entire backing guards and
untouched MAT2 bytes. Ordinary and nonadjacent sparse pages and distinct valid
adjacent shared grants are exercised. Actual TIDs 1..16 run in two independent
512 MiB memories; TID16 rejoins and writes from one memory to the other memory's
shared authority preserve the owner's entire private memory hash. Provider
controls cover dynamic scalable and raster, stock Fixedsys, CP932/950 ASCII,
CP950 PMingLiU embedded metrics/bitmap and full-WORD W cmap input, SaveDC/
RestoreDC and an independent DC. Non-ASCII CP932 policy is not inferred.
Stock Fixedsys scaling here is a retained emulator provider control, not a new
Windows scaling-policy claim.

Nine fresh baseline/candidate fault pairs inject read failures at metrics
bytes 0/1/19 and matrix bytes 0/1/15, and metrics write failures at 0/1/19.
All ordered authority traces and publication prefixes are byte-identical.
Failed runtime scopes receive no subsequent export calls. The complete exact
two-function reversion compiles byte-identically to the original baseline and
turns both defect probes RED; each individual function reversion and three
mutants (lost bearing, raw shared translation, missing final scatter byte)
also turn RED. Initial fixture scaling/count mistakes and unavailable/contended
launch attempts are retained as failures, not counted as production defects.

## Native reference request and explicit remaining RED

A separate rotation probe found that a 90-degree MAT2 gives correct metrics
and native points but an empty monochrome bitmap. Inspection finds horizontal
edges discarded before the rasterizer applies MAT2. No rasterizer change is
made here: transforming and subdividing contours in the common rasterizer is
outside the two proven local repairs, and this pass does not guess the exact
native transformed raster contract. `--rotation-bitmap-probe` deliberately
retains this RED expectation; default qualification covers rotation through
metrics/native only. It must not be reported as a passing bitmap case or full
MAT2 completeness. No empty-success behavior was added to hide the failure.

Owner request: run the retained `rotation-probe.c` on a real Windows 98 VM,
with the original CC0 `test/fixtures/ttc-ebdt/bitmap.ttf` (SHA-256
`d3592211c34594d3bb37e72c987dd05cd01f2c47210f508639ad43d4f1ebc81d`)
beside it. It installs and selects `Fixture Bitmap` at -20, prints selected
face, and calls GetGlyphOutlineA/W on character 65 with formats 0/1/2 for
identity and MAT2 `{0,1,-1,0}` (FIXED integer parts; all fractions zero).
Return the compiled probe/source hashes and complete stdout with sizing,
GLYPHMETRICS bytes, payload bytes and canaries. Expected authored geometry for
the rotated case is `(0,2),(0,8),(-14,8),(-14,2)`, with metrics
`[14,6,-14,8,0,12]`. This request is prepared only; no Windows execution,
request delivery or parity is claimed. Dependent bitmap rotation repair stops.

## Source identity and validation

Only the two named functions, this note, the new focused test and removal of
the old ANSI-mono x-origin-zero override in `test-glyph-buffer-mapping.cjs`
are published. That override explicitly pinned the independently proven bug;
the existing literal geometric origin now applies to both A and W.
The tested full module includes frozen foreign resource WIP, preserved without
continuation, retry, editing, reverting, committing or cleanup. Build facts and
source hashes identify physical tested inputs; the module is never described
as clean published source. The run retains exact own-path Git diffs/new-file
patches and a byte check of all bytes outside the two owned functions.

Canonical and compatibility full-module runs each pass 22,429 cases and
1,190,615 checks, including 32 actual PID/TID pairs, two rejoins and twelve
cross-authority calls. Twelve focused glyph/outline/font/provider suites, the
LoadPE caller gate and a Node 24 locked full build pass. The corrected existing
glyph-buffer suite supersedes its retained failure against the old bug-pinning
expectation. Final counts and native process closure appear in
`result.json`, written last after publication and hash sealing. CI, Windows
parity, unsupported argument precedence and the rotation bitmap case remain
unverified. Box ID/state/expiry/create/delete/stop receipt are all null.
