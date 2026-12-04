# GetDIBits padded color readback — 2026-12-04

Windows game bitmap rendering compatibility: one ordinary production public
x86 GetDIBits readback now proves six asymmetric colors in a bottom-up 3×2
24bpp BI_RGB DIB, with DWORD stride 12. No emulator defect was observed;
production code was read-only.

Coverage inspected before adding the case:

- `test/test-dibits-stack-mapping.cjs` already checks public dispatch, complete
  headers, stack mapping, black/white 32bpp orientation and monochrome output.
  Its existing cases have no 24bpp color output.
- `test/test-wat-gdi-raster-handlers.js`, “GetDIBits and SetDIBits convert
  canonical scanline slices”, requests padded 3×3 24bpp output but calls the
  internal `test_gdi_get_dibits`, checks one blue triple, then roundtrips the
  result through SetDIBits. It does not assert both complete public color rows.
- `test/test-gdi-dib-scanline.cjs` checks guarded public monochrome readback;
  `test/test-gdi-transparentblt-public.js` checks public 32bpp readback.
- `test/test-gdi-stretchdibits-mapping.cjs` and
  `stretchdibits-padded-color-rows-20261204.md` prove public padded 24bpp
  **upload**, which does not establish readback.

The new `publicPaddedColor` in the existing stack test loads the deterministic
PE from `tools/kernel32-native-fixture.js` into the compiled production module.
LoadLibraryA/GetProcAddress resolve GDI32 exports. Every call executes actual
x86 public thunks with bounded emulator execution, stdcall cleanup, complete
argument-frame preservation and stack guards. There are fourteen public calls,
including exactly one GetDIBits call.

CreateCompatibleDC/CreateDIBSection create a top-down 3×2 32bpp source; the
test selects it, initializes its raw storage with six literal known colors,
then restores the previous bitmap before GetDIBits. Direct source storage
avoids an upload/readback roundtrip oracle. The requested positive-height
24bpp BI_RGB output has these literal visible BGR rows:

```
bottom: de bc 9a  ac 68 24  57 b3 e1
top:    33 22 11  66 55 44  99 88 77
```

Each row occupies twelve bytes. The three padding bytes in each row are
unspecified and have no value or preservation assertion. The test checks the
two-scanline return, the complete 40-byte output header (including image size
24), sixteen-byte guards around the header/output/source-header allocations,
the guarded returned-bits pointer, and unchanged source pixels/header. Public
DeleteObject/DeleteDC clean up after the deselected bitmap.

Validation: `flock /tmp/wine-build.lock bash tools/build.sh` passed, then
`GETDIBITS_PADDED_MODULE=<retained module> node
test/test-dibits-stack-mapping.cjs --padded-color-only` passed under emulator
slot 1 with a 60-second timeout. Module SHA-256:
`356b5c1cee17c3ad04a77a12168729462209d26d760bb208dea67abf04dd1287`.
The focused selector runs only this one readback; normal test execution also
runs it before the existing mapping sweeps, while `--expect-parent` retains
the original mapping-only behavior. Existing broad sweeps were inspected,
not executed in this task.

Evidence: `scratch/runs/20261204-getdibits-padded-color-readback/` retains
build/focused logs, the exact module, baseline Git identity, relevant foreign
runtime binary diff, source hashes and stability check, and the owned patch.
Recovery uses Git plus that diff; no source-tree snapshot is retained. Foreign
WAT/audio/runner/census WIP was neither changed nor adopted.

This proves public dispatch and canonical bitmap readback in the Node render
harness. It is not a Windows reference run, browser/native-display result,
game acceptance, performance measurement or format/invalid-argument matrix.
No games, browser, download, workers or Boat boxes were started; box ID,
state, expiry and stop receipt are null. Own processes/locks were released;
free disk remained above 6 GiB.
