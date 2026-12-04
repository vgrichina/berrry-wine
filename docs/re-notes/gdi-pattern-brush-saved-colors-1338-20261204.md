# Monochrome pattern brush colors across RestoreDC

This is Windows 98 emulator GDI compatibility coverage. Production source remained
read-only; no defect was reproduced. The single transition is implemented in
`test/test-gdi-pattern-brush-saved-colors-1338.js`.

## Coverage inspection and selected transition

Before writing the test, inspected:

- `test-gdi-patblt-brush.js` and `test-gdi-brush-origin-previous-1258.js`: public
  color bitmap pattern, literal pixels and brush origin, without saved mono colors.
- `test-brush-origin-mapping.cjs`: public signed origins and SaveDC/RestoreDC
  drawings with a color bitmap; no monochrome color mutation.
- `test-wat-gdi-raster-handlers.js`: monochrome brush mapping and changing colors
  through private field setters and sampler exports, without public saved draws.
- `test-wat-gdi-state.js`: private DC fields and nested save/restore state assertions.
- `test-gdi-selected-brush-lifetime.js`: public saved brush selection/deletion
  lifetime with solid brushes, not monochrome pixels and color restoration.
- Other CreatePatternBrush users, including bounded clipping and MaskBlt tests:
  no equivalent public monochrome draw with both colors changed before restore.

All prerequisites exist. The production path is public `CreateBitmap` ->
`CreatePatternBrush` -> `SelectObject` -> `PatBlt(PATCOPY)`. Bitmap creation clones
the brush's pattern in `$gdi_bitmap_create_pattern_brush`; `$gdi_brush_sample`
in `src/10g-gdi-raster.wat` reads the destination text/background fields for mono
style 3. `$gdi_dc_save`/`$gdi_dc_restore` copy the DC fields and auxiliary state
(including brush origin). Public wrappers live in `src/09a4-handlers-gdi.wat`.

The new test uses one 8x8, 1-plane, 1-bpp WORD-stride DDB and one top-down 7x5
32-bpp DIB. Its 5x3 fill is at (1,1). Initial text/background COLORREFs are
`00332211`/`00665544`, and origin is (2,1). SaveDC is followed by colors
`00998877`/`00ccbbaa` and origin (1,2), then a changed draw. RestoreDC(-1) must
leave those existing pixels untouched. It must restore both color getters,
the selected brush, and guarded GetBrushOrgEx output (2,1). A final draw must
match the original literal pixel array, without resetting or clearing the DIB.

The two phase arrays are handwritten, not computed from rasterizer arithmetic.
All 140 destination bytes are compared after each draw: 15 filled pixels and
80 bytes outside the fill. The source rows begin `40 b0 88 20 d0 18 a4 68`,
each followed by zero padding. They distinguish both axes and both bit colors.

## Public contracts and checks

Microsoft's [CreatePatternBrush contract](https://learn.microsoft.com/en-us/windows/win32/api/wingdi/nf-wingdi-createpatternbrush)
assigns zero bits to current text color and one bits to current background color.
[CreateBitmap](https://learn.microsoft.com/en-us/windows/win32/api/wingdi/nf-wingdi-createbitmap)
requires WORD-aligned scanlines.
[PatBlt](https://learn.microsoft.com/en-us/windows/win32/api/wingdi/nf-wingdi-patblt)
with PATCOPY copies the selected brush pattern.
[SaveDC](https://learn.microsoft.com/en-us/windows/win32/api/wingdi/nf-wingdi-savedc)
and [RestoreDC](https://learn.microsoft.com/en-us/windows/win32/api/wingdi/nf-wingdi-restoredc)
define saved DC state and relative restore -1.
[SetBrushOrgEx](https://learn.microsoft.com/en-us/windows/win32/api/wingdi/nf-wingdi-setbrushorgex)
defines origin in device units. Origins here stay within the pattern dimensions;
this test makes no normalization or platform-specific out-of-range claim.

Every public API is resolved through LoadLibraryA/GetProcAddress and executed by
guest x86 PUSH/CALL/RET code. Each call checks a finite return, stdcall ESP,
unchanged arguments, stack canaries, EBX/ESI/EDI/EBP and released guest spans.
The complete 4-byte DIB pointer output and 8-byte POINT output have 16 surrounding
guard bytes each. The complete BITMAPINFO and mono input allocations, including
their guards, remain unchanged. No writes beyond the DIB allocation are probed.

Finally, independent cleanup attempts restore saved state if needed, deselect
owned objects, delete brush/source/destination bitmaps, delete the DC, unload
GDI32, verify no span overflow, and free all explicit guest allocations. The
process exit releases harness-owned host memory; this is not a host leak test.

## Evidence and limits

Run: `scratch/runs/20261204-refill-1338-gdi-pattern-brush-saved-colors/`.
The initial existing module passed 48 public calls, literal arrays, ABI, guards,
and cleanup. Its SHA-256 was
`23af183798377320dd476597d208cf6ff9da134929b54df8ec4ad20b757b97de`;
its precise source provenance is unknown and it is not attributed to current HEAD.
`flock /tmp/wine-build.lock bash tools/build.sh` passed (exit 0), followed by
the focused test against its output (exit 0, same module hash, 48 public calls).
The build reported 55 processes and 21.7 seconds wall time; these are build
diagnostics, not emulator performance results. Syntax checking also passed.
The global evidence checker exited 1 on foreign historical evidence records;
no global evidence-validation pass is claimed. This API fixture has no game
candidate ID and is not attached to an unrelated dashboard candidate.

This is one public API transition, not a duplicate matrix. It does not establish
native Windows 98 reference parity, gameplay, rendering to a window, alternative
ROPs, DIB pattern brushes, palette/ICM mapping, nested saves, sparse/shared pointer
boundaries, or a full GDI regression pass. No Wine reference, game media, module
copies, workers, browser, deployment or benchmark box were used. Boat box ID,
state, expiry, creation and stop receipt are all null.
