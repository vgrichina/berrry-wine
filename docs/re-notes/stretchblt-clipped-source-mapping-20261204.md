# StretchBlt clipped destination retains source mapping, 2026-12-04

One ordinary memory-DC regression supports visible scaled game rendering in
the emulator. No production defect was observed or fixed.

## Coverage reviewed before adding the case

`test/test-stretchblt-bounds.js` had a literal 32bpp 3x2-to-5x4 control without
an explicit clip. Its destination-clipped scaling cases calculate expectations
with BigInt and belong to the broad bounds/format/ROP matrix.
`test/test-gdi-dib-blit-overlap.js` also covers public clipped non-unit scaling,
including `stretch partial` and mapped cases, but calculates source positions
and copies expected bytes from a source snapshot. Neither supplies the complete
literal clipped byte oracle requested here. `test/test-gdi-stretch-nearest-map.js`
uses an internal raster export and synthetic descriptors with calculated
sampling; `test/test-gdi-mode-validation.cjs` has literal expansion expectations
without cutting away the destination's left/top. Pixel-clipping tests exercise
GetPixel/SetPixel and use StretchBlt for presentation/readback, not this boundary.
Those neighboring tests were inspected, not executed or edited.

## Exact public pixel boundary

Added one case to `test/test-stretchblt-bounds.js`, selectable alone using
`--clipped-color-only`. The normal entrypoint also includes it; the existing
`--valid-color-only` entrypoint keeps its original meaning. Both selected DIBs
are production-allocated top-down 32bpp BI_RGB memory-DC surfaces. Public
SetStretchBltMode/GetStretchBltMode select and confirm COLORONCOLOR (3).
Public CreateRectRgn(3,3,6,5) and SelectClipRgn select a simple destination clip.
Exactly one SRCCOPY StretchBlt requests destination (1,1,5,4) from source
(0,0,3,2). All extents are positive and in bounds.

Literal source BGRX words, in row order:

```text
A=00112233 B=00445566 C=00778899
D=009abcde E=002468ac F=00e1b357
```

Literal complete 7x6 destination oracle, with U=`7b395173`:

```text
U U U U U U U
U U U U U U U
U U U U U U U
U U U E E F U
U U U E E F U
U U U U U U U
```

Visible destination x=3,4,5 has ORIGINAL requested x offsets 2,3,4, selecting
source columns 1,1,2. Destination y=3,4 has ORIGINAL y offsets 2,3, selecting
source row 1. Clipping must not restart at source A or rescale the source to
the surviving 3x2 rectangle. The literal oracle has no sampling formula or
runtime source reads; it encodes fixed words as little-endian bytes. It checks
all 168 destination bytes: six colored pixels and all 36 preserved outside
pixels, including both clipped-away requested pixels and the exterior border.
All 24 source bytes are independently compared with their literal input.

The harness loads the tiny authored `makeFixture()` PE, resolves gdi32.dll
exports with public LoadLibraryA/GetProcAddress thunks, sets up guest stdcall
frames, and executes the resolved entries through e.set_eip/e.run in the
untransformed compiled production module. It checks bounded return, argument
preservation, stack guards and stdcall cleanup. This is public compiled dispatch
with a synthesized caller stack, not a complete game call sequence. Bitmap/DC/
region creation and scaling use production WAT, not synthetic descriptors or
an internal test raster export. Harness host/Canvas infrastructure is present;
the oracle reads guest DIB bytes and does not use Canvas rendering.

Source inspection: `$handle_StretchBlt` in `src/09a4-handlers-gdi.wat:3835`
maps original endpoints before `$gdi_raster_stretch_blt` in
`src/10g-gdi-raster.wat:5441`. Its eligible fast32 path intersects clip bounds
into traversal offsets while retaining dx/dy/dw/dh, then samples using those
original offsets. The generic path likewise advances source sampling across
invisible pixels. This task asserts public output, not which internal path ran.

## Validation and recovery

Evidence: `scratch/runs/20261204-stretchblt-clipped-source-mapping/`.

- `node --check test/test-stretchblt-bounds.js`: PASS.
- `flock /tmp/wine-build.lock bash tools/build.sh`: PASS (`build.log`).
- `STRETCH_BOUNDS_MODULE=scratch/runs/20261204-stretchblt-clipped-source-mapping/tested.wasm.gz flock /tmp/wine-emu-slot-1.lock timeout 90s node test/test-stretchblt-bounds.js --clipped-color-only`:
  PASS (`focused.log`), one case, 30 public calls including symbol resolution.
- Module SHA-256: `356b5c1cee17c3ad04a77a12168729462209d26d760bb208dea67abf04dd1287`;
  retained compressed module and compiler facts identify the tested artifact.

Git supplies owned test/note recovery; evidence retains exact base commit,
owned patches and relevant foreign binary diffs. Foreign production WIP was
read-only and is not adopted by this commit. No broader test matrix, game,
browser, Windows VM reference, download, performance experiment or Boat run
was executed. Other formats, ROPs, mirrors, complex regions, non-default logical
mapping and browser/native presentation remain outside this proof.

Finite build and test processes exited, emulator/build locks released, board
watcher stopped and ownership released. Disk remained above 6 GiB. No boxes
were created: box ID/state/expiry/stop receipt are all null. `result.json` is
published last after source publication and cleanup.
