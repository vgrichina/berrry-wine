# Colored pattern brush origin pixels — 2026-12-04

This verifies emulated Win32 rendering compatibility for original games. Evidence:
`scratch/runs/20261204-pattern-brush-origin-pixels/`.

The initial source review found no complete maintained assertion for the requested
case. `test/test-brush-origin-mapping.cjs` resolves public APIs and dispatches
`CreateBitmap` → `CreatePatternBrush` → `PatBlt` → `GetBitmapBits`, with distinct
4×2 pattern colors and signed origins. Its render function fills the entire
16×12 compatible bitmap and computes expected phase using modulo arithmetic;
it does not assert preservation outside a partial fill in a DIB section.
`test/test-gdi-patblt-mapping.cjs` uses public guest APIs and compares whole
32bpp DIBs, but creates a solid brush, without `SetBrushOrgEx`.
`test/test-gdi-patblt-brush.js` previously asserted solid green through
`test_call_*` wrappers, also filling its entire compatible bitmap.
Those suites were inspected, not redundantly executed.

Added one `publicPatternOrigin` fixture to `test/test-gdi-patblt-brush.js`.
`--pattern-origin-only` runs only this case. It loads the deterministic tiny PE
from `tools/kernel32-native-fixture.js`, resolves GDI entry points through public
`LoadLibraryA`/`GetProcAddress`, and executes their real x86 thunks with `e.run`.
There are no test-only WAT exports, DC setters, host raster replacements, or
copied sampling algorithms. Calls check stdcall stack cleanup and frame canaries.

The target is a 7×5 top-down 32bpp BI_RGB memory DIB. `CreateBitmap(3,2,1,32,...)`
supplies six literal asymmetric BGRX colors, then `CreatePatternBrush` and
`SelectObject` select it. With public `SetBrushOrgEx(dc,2,1,NULL)`, public
`PatBlt(dc,1,1,5,3,PATCOPY)` must produce this literal layout:

```text
U U U U U U U
U C A B C A U
U F D E F D U
U C A B C A U
U U U U U U U
```

The words are A=`00112233`, B=`00445566`, C=`00778899`, D=`00aabbcc`,
E=`00ddee11`, F=`00244668`; U=`7b395173`. These are little-endian storage
words, not COLORREF arguments. All 140 guest-visible DIB bytes are compared:
15 filled pixels and 20 surrounding pixels, including their nonzero unused
high bytes. The expected array is literal, without origin/modulo calculations.
Objects are deselected and deleted through public APIs.

Validation: `flock /tmp/wine-build.lock bash tools/build.sh` passed (the wrapper
also retained the exact module and compiler facts while holding the lock).
`PATTERN_BRUSH_MODULE=<retained tested.wasm> node test/test-gdi-patblt-brush.js
--pattern-origin-only` passed, 24 public calls including resolution/cleanup,
under emulator slot 1 with a 120-second timeout. See `build.log`, `focused.log`,
`slot.log`, and `provenance.json`. No production defect or source fix was
demonstrated. The relevant pre-existing foreign production diff is retained
separately and remains uncommitted by this task.

Proof is limited to this one ordinary colored bitmap pattern, origin, PATCOPY,
partial rectangle, and DIB format. It does not establish other ROPs, origins,
formats, clipping/mapping modes, browser presentation, original game behavior,
or native Windows conformance. No game, browser, download, performance run,
worker, or Boat box was used; box ID/state/expiry/stop receipt are all null.
