# Monochrome BitBlt destination color mapping, 2026-12-04

The requested ordinary boundary is already adequately asserted. No production
defect was found in the reviewed mapping, and no new test or runtime was needed.
This is rendering compatibility for original Windows games and UI inside Wine
Assembly. Evidence: `scratch/runs/20261204-monochrome-bitblt-color-mapping/`.

Microsoft's [CreateBitmap remarks](https://learn.microsoft.com/en-us/windows/win32/api/wingdi/nf-wingdi-createbitmap)
identify the returned object as a device-dependent bitmap and specify that
monochrome zero bits use the destination foreground color and one bits use its
background color. The [CDC::BitBlt remarks](https://learn.microsoft.com/en-us/cpp/mfc/reference/cdc-class#bitblt)
corroborate that conversion. Thus zero maps to destination text color, one to
destination background color. This is a monochrome DDB contract; an indexed
1bpp DIB's explicit color table is a different source representation.

The existing exact assertion is
`test/test-wat-gdi-raster-handlers.js:448-465`:

- `guest_write16(bits, 0x0040)` supplies two MSB-first pixels, zero then one,
  in an ordinary WORD-aligned row.
- Public `CreateBitmap(2, 1, 1, 1, bits)` creates the monochrome DDB, selected
  into a public `CreateCompatibleDC(0)`.
- `makeDib` at lines 86-109 creates and selects a public 32bpp top-down
  `CreateDIBSection` destination. `packed` reads its actual backing bytes.
- Destination DC fields 20 and 24 are deliberately set to text COLORREF
  `0x000000FF` and background COLORREF `0x0000FF00`. This test sets DC state
  through the harness field setter, rather than exercising the color setters.
- Public `test_call_BitBlt(dst.hdc,0,1,2,1,mono,0,0,0x00CC0020)` must return
  one and produce literal RGB pixels `[0xFF0000, 0x00FF00]`. The immediately
  preceding StretchBlt assertion uses the same source and colors.

These are real compiled production handlers, not a copied raster model.
`src/09b2-dispatch-table.generated.wat:809` marshals BitBlt's stack arguments
and calls `$handle_BitBlt`; its line 858 wrapper calls `$handle_CreateBitmap`.
`test/render-helper.js` delegates compilation to `test/render-artifact.js`,
which uses `test/compile-src.js` and the canonical WATX source closure. The
test's extra WAT concerns DrawDib lifetime only and does not replace BitBlt.

The production BitBlt handler is `src/09a4-handlers-gdi.wat:465`, calling the
canonical raster path. In `src/10g-gdi-raster.wat`, the generic
`$gdi_raster_read_blt_source` at line 4499 checks the actual bitmap record and
clear DIB flag, then selects destination field 20 for zero and field 24 for
one, swapping COLORREF channels for raster storage. The fast32 path at lines
4922-4948 makes the same DDB distinction and resolves both colors on each call.
The reviewed code therefore does not retain those colors across separate
BitBlt invocations. No additional stale-conversion fixture was introduced.

Scope and validation: source/documentation review only; the maintained test
was read exactly, not rerun. No claim of a fresh runtime pass, Windows VM
comparison, gameplay, or broader palette/ROP coverage is made. Per the task's
existing-coverage stop condition, no production/test edits, build, emulator
slot, game, browser, download, worker, benchmark, or Boat box were used.
TransparentBlt worker871953's nearby raster area remained read-only. Only
this independent findings note is published; foreign WIP remains unadopted.
Box ID, state, expiry, and stop receipt are all null.
