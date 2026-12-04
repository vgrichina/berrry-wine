# SetDIBits partial update into a live bitmap — 2026-12-04

No emulator defect was found. The new bounded public test
`test/test-gdi-setdibits-live-bitmap.js` covers a padded 24-bit partial update
into an existing bitmap, followed by actual BitBlt and exact pixel readback.
Production code, selected-font/bitmap lifetime guards, and union pins were
read-only throughout this task.

Equivalent coverage was checked first. The internal raster suite has a full
3×3 padded 24-bit roundtrip and partial 1×8 32-bit band intersections. The
public `test-gdi-dib-scanline.cjs` has monochrome partial roundtrips and
StretchBlt. Neither establishes this padded 24-bit public SetDIBits → BitBlt
contract with asymmetric colors and exact original rows. No broad pixel
variants were added or run.

The test uses the deterministic PE from `tools/kernel32-native-fixture.js`
and the production module in the Node render harness. LoadLibraryA and
GetProcAddress resolve public GDI entry points; calls execute x86 thunks with
finite instruction bounds, stdcall/argument-frame guards, nonvolatile register
checks, and zero outstanding guest spans at each public API return.

A 3×5 32-bit CreateBitmap receives fifteen independently specified colors.
Its first public BitBlt into a top-down DIB section proves the existing bitmap
works before mutation. The test restores the stock bitmap before SetDIBits,
then updates exactly two bottom-up scanlines starting at scan 1, using a 24-bit
BI_RGB header describing height 5. The supplied buffer contains just these
two DWORD-aligned rows, including deliberately different padding:

```
scan 1: c3 b2 a1  f6 e5 d4  3c 2b 1a  d1 7e 09
scan 2: 56 34 12  89 67 45  bc 9a 78  e2 8f 1a
```

After reselecting the same bitmap, the second public BitBlt must show those
colors at logical rows 3 and 2. Logical rows 0, 1, and 4 must retain all nine
original pixels exactly. Both blits poison destination storage beforehand,
check all fifteen canonical BGR pixels, and read every pixel through public
GetPixel. Reserved fourth bytes are not assigned an oracle. The source,
headers, band, and returned-pointer guards remain intact. Bitmaps are
deselected and deleted, both DCs deleted, the DLL unloaded, and guest
allocations freed.

The [SetDIBits documentation](https://learn.microsoft.com/en-us/windows/win32/api/wingdi/nf-wingdi-setdibits)
specifies the unselected-bitmap requirement, DWORD scanline alignment, and
bottom-up lower-left origin used here. No Wine or Windows reference run was
used.

Validation: the unchanged baseline passed 59 public calls, two BitBlts, and
thirty GetPixel reads. The existing selected-font and selected-bitmap lifetime
tests also passed. The mandatory locked full build and a fresh-module rerun
are recorded in the evidence directory.

Evidence: `scratch/runs/20261204-refill-0933-gdi-setdibits-live-bitmap/` retains
logs, supervised closure receipts, module identities, relevant Git binary
diffs, owned new-file patches, and final `result.json`. This proves the bounded
public GDI contract in the Node harness; no game, browser, performance,
format matrix, or native-display claim is made. No workers or Boat boxes
were created; final box ID/state/expiry/stop receipt are null.
