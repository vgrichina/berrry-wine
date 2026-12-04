# Public border flood-fill pixel contract — 2026-12-04

`test/test-gdi-border-floodfill-pixels.js` adds one ordinary compiled x86
`ExtFloodFill(..., FLOODFILLBORDER)` case for Windows API compatibility in the
emulator. No production files were changed.

Coverage inspection found only `test_call_ExtFloodFill` adapter cases in
`test/test-wat-gdi-raster-handlers.js`: the border case samples three pixels.
`test/test-mspaint-tools.js` mentions the API but supplies no equivalent public
whole-image literal oracle. The new fixture follows the maintained public
setup in `test/test-bitblt-complex-clip-pixels.js`.

The test loads the authored PE fixture, resolves gdi32 entrypoints through
public LoadLibraryA/GetProcAddress x86 thunks, and executes bounded x86 calls
with stdcall stack/argument guards. It creates a compatible DC and a top-down
7×6 32bpp BI_RGB DIB, selects it and a solid brush, then performs exactly one
border flood fill from (2,2). Caller-owned DIB initialization supplies a closed
non-white border around six pixels with three initial RGB colors. Those colors
also occur outside the border. The independent literal expected image checks
all 42 RGB pixels: all six interior pixels become RGB d72b91, while the border
and exterior remain intact. All 144 bytes of the other 36 pixels, including
their sentinel fourth bytes, must remain unchanged. Painted alpha is
unconstrained. The original bitmap and brush are restored, both created objects
deleted, and DeleteDC must succeed.

Run with `node test/test-gdi-border-floodfill-pixels.js`; optional
`GDI_BORDER_FLOODFILL_TEST_MODULE` selects an already compiled ordinary module.
The default compiles the canonical source closure without test exports or
source transformations. The test never reads run evidence.

Evidence: `scratch/runs/20261204-gdi-border-floodfill-pixels/`. The focused
case passed all 19 public calls. The required locked full build also passed;
its ordinary module is retained with provenance in the run folder. Commands,
tested Git identity and dependency patch, hashes, limits and publication
receipt are recorded there, with result.json written last. Each focused
execution uses one free emulator slot, 512 MiB shared memory and a 180-second
outer timeout; each thunk is bounded to 64 runs of 64 steps. Build lock/wait
and build use a 240-second outer timeout. Free /home space stayed above 6 GiB.

This establishes the specified synthetic GDI contract only. There are no game,
browser, performance, native Windows ground-truth, or Wine-reference claims.
No Boat box was created (ID, state, expiry and stop receipt are null).
