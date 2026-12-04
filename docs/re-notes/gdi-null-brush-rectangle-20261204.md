# Public Rectangle null-object contract

Run: `20261204-refill-0944-gdi-null-brush-rectangle`.

This checks the emulated Windows drawing API for original Windows games.
Existing `test-wat-gdi-shapes.js` private raster coverage and
`test-wat-gdi-geometry-handlers.js` handler coverage did not provide an
equivalent public SelectObject/GetStockObject/Rectangle/GetPixel contract
covering outline-only, fill-only and both-null on a preserved destination.

Primary contracts:

- [Rectangle](https://learn.microsoft.com/en-us/windows/win32/api/wingdi/nf-wingdi-rectangle)
  uses the selected pen and brush, excludes right/bottom endpoints, and
  reduces width and height by one pixel with PS_NULL.
- [GetStockObject](https://learn.microsoft.com/en-us/windows/win32/api/wingdi/nf-wingdi-getstockobject)
  defines NULL_BRUSH as HOLLOW_BRUSH and NULL_PEN as drawing nothing.

`test/test-gdi-null-brush-rectangle.js` resolves GDI32 exports publicly and
executes x86 stdcall calls. A 7×6 top-down 32-bit DIB uses alternating existing
colors A/B. Rectangle(1,2,6,5) deliberately has unequal dimensions and unequal
margins. Literal grids check all 42 pixels per case using GetPixel and DIB
readback. R is a red solid pen and G a green solid brush:

```text
outline-only   fill-only     both-null
ABABABA        ABABABA       ABABABA
BABABAB        BABABAB       BABABAB
ARRRRRA        AGGGGBA       ABABABA
BRBABRB        BGGGGAB       BABABAB
ARRRRRA        ABABABA       ABABABA
BABABAB        BABABAB       BABABAB
```

The baseline passes outline-only but paints an extra rightmost column and
bottom row with NULL_PEN. The first attempt also exposed a transcribed
outline-interior expected cell; that test error was corrected before the
null-pen defect was recorded. Failure logs and cleanup receipts are retained.

The repair only reduces the normalized device right/bottom bounds in
`gdi_rectangle_desc` when the selected pen is stock NULL_PEN or dynamic
PS_NULL. Existing dynamic-null, descriptor-bound and hatch Rectangle grids
are updated for that same contract. Other shape rasterizers, selected-object
deletion guards and the concurrent PolyPolygon implementation are untouched.

Every public call checks stack arguments, stack guards, stdcall cleanup and
EBX/ESI/EDI/EBP preservation. DIB output-pointer guards remain intact. The
fixture restores original pen, brush and bitmap, deletes dynamic objects and
the DC, releases GDI32, checks the guest-span cursor and frees its guest
allocations, including after a pixel mismatch. No Windows/Wine reference,
game/browser route, worker or remote box is used.

Validation: the public fixture passes 163 calls and 126 GetPixel/DIB checks
on committed `cbdd30b218ae00cee32cbd957602f015cd00048b` WAT plus only the
owned raster correction. Committed WAT without the correction reproduces
the fill-only failure at (5,2). These modules were compiled by replacing
dirty WAT fragments in memory with their committed versions; no checkout or
source-tree copy was created. Shape (29), geometry (9, plus 562 public polygon
mapping calls), path (28) and selected-brush lifetime (31 public calls)
regressions pass. Exact modules, source diffs and finite supervision receipts
are retained in the run folder. The mandatory locked full build passes, as
does the final fixture on the retained shared-build module. Preserved A/B
pixels have distinct nonzero high bytes, checked by full 32-bit DIB readback.

Reproduce: `node test/test-gdi-null-brush-rectangle.js`; optionally set
`GDI_NULL_RECTANGLE_MODULE` to a prebuilt canonical module. Tracked tests do
not consume retained run artifacts.
