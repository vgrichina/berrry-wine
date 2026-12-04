# Pattern brush source lifetime: stopped at existing coverage

2026-12-04. Task 1355; production read-only. Evidence:
`scratch/runs/20261204-refill-1355-gdi-patternbrush-source-lifetime/`.

The requested behavior already has an explicit test case in
`test/test-wat-gdi-raster-handlers.js:186`, named
`CreatePatternBrush snapshots and repeats canonical bitmap pixels`.
It creates a 2×2 red/green/blue/white pattern, creates the brush, asserts
successful source bitmap deletion, selects the brush, sets origin `(1,0)`,
draws a 4×2 PATCOPY, and checks literal green/red and white/blue pixels.
This is the same intended lifetime-plus-origin behavior, so the task stops
under the owner's existing-equivalent-test rule. No duplicate test was added.

Limitations of that existing case matter: it uses `test_call_*` exports,
checks four pixels rather than the whole destination, and does not check
the public x86 ABI or full output guards. Its `makeDib` helper selects the
source bitmap into a DC and does not deselect it before the deletion
assertion; the case also deletes the selected brush. This is static
inspection, not evidence that these assertions pass on current main.
The case is outside this task's file ownership and was not changed or run.

Adjacent coverage inspected:

- `test/test-gdi-patblt-brush.js:17`: public thunk lookup, stack/argument
  checks, six distinct colors, origin `(2,1)`, and all 35 literal destination
  pixels; source deletion occurs only after drawing.
- `test/test-gdi-brush-origin-previous-1258.js`: public previous-POINT guards,
  nonvolatile register checks, six literal pattern pixels, and cleanup;
  source deletion again follows drawing.
- `test/test-gdi-selected-brush-lifetime.js` and
  `test/test-gdi-selected-bitmap-lifetime.js`: selected-object deletion
  refusal coverage, distinct from deleting an unselected brush source.
- `test/test-gdi-pattern-brush-saved-colors-1338.js`: monochrome brush colors
  and origin across SaveDC/RestoreDC, full destination and input guards,
  public ABI checks, and resource cleanup; source remains alive while drawing.
- `test/test-brush-origin-mapping.cjs`: public pattern origin/state coverage;
  source remains alive until cleanup.

`docs/software-gdi-design.md` describes brush-owned pattern snapshots.
The public CreatePatternBrush handler delegates to
`gdi_bitmap_create_pattern_brush(bitmap, 1)` and advances ESP by eight bytes
(return address plus one argument); DeleteObject also advances by eight.
These observations do not establish Windows behavior or a runtime ABI pass.
No external API contract was adjudicated, no Windows VM or Wine reference was
used, and no public source-delete-before-draw proof was obtained in this task.

No emulator, build, game, browser, benchmark, or test was run. No defect was
reproduced. Only this note is committed; production and foreign WIP remain
untouched. No Boat box was created (ID, state, expiry, stop receipt: null).
