# FillPath nested ALTERNATE hole — 2026-12-04

One emulator Windows GDI compatibility regression lives in
`test/test-gdi-fillpath-nested-hole.js`. No production changes were needed.

The requested existing-coverage inspection found no equivalent complete case:
`test-wat-gdi-path.js` checks selected-brush FillPath and consumption on one
rectangle with sampled pixels; its other consumers cover curves and widening.
`test-wat-gdi-geometry-handlers.js` checks a single Polygon figure through a
public dispatcher, including whole-surface coverage and caller spans.
`test-wat-gdi-bitmap-text-compat.js` fills recorded text paths with sampled
coverage. `test-gdi-get-path-output-span.cjs` reconstructs two disjoint
rectangles, filling each in a separate path. None checks nested ALTERNATE
figures together against a literal whole-image oracle. The double-winding
Polygon mode checks in `test-gdi-mode-validation.cjs` are a different contract.

The new test loads the existing authored PE fixture and resolves GDI APIs
through public LoadLibraryA/GetProcAddress x86 thunks. Bounded execution checks
stdcall cleanup, argument preservation and stack guards on all 41 calls.
CreateCompatibleDC/CreateDIBSection create a top-down 8×7 32bpp BI_RGB DIB.
Three nonuniform RGB colors and distinct fourth-byte sentinels initialize it.
A selected solid brush uses COLORREF 0x00912bd7 (RGB d72b91).
SetPolyFillMode(ALTERNATE), BeginPath, MoveToEx/three LineTo/CloseFigure for
each of two same-direction rectangles, EndPath and exactly one FillPath
exercise the production route without private DC mutations or test adapters.

Established half-open axis-aligned scan rules give outer [1,7)×[1,6) and
hole [3,5)×[2,5). A literal independent array checks all 56 RGB pixels:
24 painted pixels, six hole pixels and 26 exterior pixels. All 128 bytes of
the hole/exterior pixels remain untouched, including their fourth bytes;
painted BI_RGB alpha is unconstrained. Recording must preserve the whole DIB.
Public GetPath reports eight points before filling and -1 afterward. Object
selection is restored and created brush, bitmap and DC are deleted.

Run `node test/test-gdi-fillpath-nested-hole.js`. Optional environment variable
`GDI_FILLPATH_NESTED_HOLE_TEST_MODULE` selects an ordinary compiled module;
the default compiles the canonical closure without source transformations.
The tracked test never reads scratch evidence.

Evidence: `scratch/runs/20261204-gdi-fillpath-nested-hole/`. Focused regression
and required locked full build passed. The retained build module is also
checked by the focused regression. Each emulator execution holds one free
weighted slot and has a 180-second external timeout; the locked build has a
240-second timeout. Evidence records exact Git, relevant binary diff, owned
new-file patches, module hash and publication receipt. Foreign WIP remains
unmodified and uncommitted by this task; no dependency was adopted.

This establishes one synthetic DIB/path contract, without browser, game,
native ground-truth, Wine reference or performance claims. No downloads or
workers were used. No Boat box was created; ID/state/expiry/stop receipt are
null. Free /home space stayed above 6 GiB; subprocesses exit and locks release.
