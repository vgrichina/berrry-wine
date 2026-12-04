# StretchDIBits padded color rows — 2026-12-04

Original Windows game bitmap rendering compatibility: one ordinary bottom-up
24bpp BI_RGB source now has a literal whole-destination assertion through the
compiled production public StretchDIBits dispatch. No production defect was
reproduced; only the test and this note change.

Existing coverage was inspected first:

- `test/test-gdi-stretchdibits-mapping.cjs:17-24,65-75` uses 4×3 **32bpp**
  sources, public calls, mapping comparisons and literal whole-DIB assertions.
  It does not exercise 24bpp row padding.
- `test/test-dibits-stack-mapping.cjs:34-54,132-140` checks GetDIBits output
  and stack mapping, using a black/white 32bpp bitmap and monochrome outputs.
  It does not upload a padded color DIB through StretchDIBits.
- `test/test-wat-gdi-raster-handlers.js:1047-1076,1166-1205` has actual WAT
  raster pixel assertions for padded 24bpp data, but calls
  `test_gdi_stretch_dibits` directly. The former scales a square top-down
  source; the latter checks one column of repeated-color bottom-up strips.
  Neither proves the requested single public-dispatch upload and perimeter.

The new `publicPaddedColor` control in the existing mapping test loads the
deterministic PE from `tools/kernel32-native-fixture.js`, resolves GDI32 exports
through LoadLibraryA/GetProcAddress, and executes the public x86 thunks with
ordinary guest stdcall frames. CreateCompatibleDC/CreateDIBSection/SelectObject
select a top-down 5×4 32bpp destination. Exactly one StretchDIBits call uploads
the entire 3×2 bottom-up 24bpp source at (1,1), unit scale, DIB_RGB_COLORS,
SRCCOPY. Each physical source row has nine BGR color bytes and three distinct
nonzero padding bytes. Six asymmetric colors distinguish both columns and
rows. A literal 20-word oracle checks all 80 destination bytes: six converted
pixels and fourteen preserved perimeter pixels, including their high bytes.
All 24 source bytes and the 40-byte source header stay unchanged. The return
is two scanlines; every public call checks stdcall cleanup and its stack frame.
The selected bitmap and DC are restored/deleted through public calls.

Validation: `flock /tmp/wine-build.lock bash tools/build.sh` passed, then the
focused selector `node test/test-gdi-stretchdibits-mapping.cjs
--padded-color-only` passed against the retained exact build, via
`STRETCHDIBITS_PADDED_MODULE`. Fourteen public thunk calls, one upload; slot 1
was held for the bounded process and released on exit. Module SHA-256:
`356b5c1cee17c3ad04a77a12168729462209d26d760bb208dea67abf04dd1287`.

Evidence: `scratch/runs/20261204-stretchdibits-padded-color-rows/` contains
the focused/build logs, build identity, retained module, runtime hashes,
baseline Git identity, foreign runtime diff and owned patch. Production was
read-only and shared foreign WIP remains uncommitted by this task; runtime
tracked-source hashes were unchanged across build and test. Recovery uses the
recorded Git commit plus diffs, not a source-tree snapshot.

Proof is limited to this production public dispatch and canonical selected-DIB
memory in the Node render harness. It is not a Windows reference run, browser
or native-display result, game acceptance, performance measurement, general
format/scaling/orientation test, or invalid-argument matrix. Existing browser
mapping and large stack sweeps were inspected but not executed. No game,
download, browser, worker or Boat box was started; box ID/state/expiry/stop
receipt are all null. Free disk remained above 6 GiB.
