# BitBlt through two destination clip islands — 2026-12-04

This checks the emulator Windows graphics API used by original-game rendering.
Production files remain read-only during the original LF2981213 dependency pins.

Existing coverage was inspected first: `test/test-bitblt-bounded-clipping.js`
uses real public thunks and whole-allocation checks for a rectangle with a hole,
but computes its expected pixels through coordinate predicates and a ROP helper.
`test/test-wat-gdi-region.js` checks region bands through test exports;
`test/test-wat-gdi-state.js` checks saved clips through private helpers.
`test/test-getdcex-region.js` has public literal region masks, but no BitBlt
destination RGB oracle. `test/test-gdi-dib-blit-overlap.js` has a literal ordinary
2×2 copy oracle without a complex destination clip. None supplies the requested
independent literal whole-destination RGB check for two disjoint clip islands.

Added only `test/test-bitblt-complex-clip-pixels.js`: two selected top-down 7×5
32bpp BI_RGB DIBs, asymmetric source colors and a sentinel destination. Actual
compiled public x86 thunks perform CreateRectRgn(1,1,3,3),
CreateRectRgn(4,2,6,4), CombineRgn(RGN_OR), SelectClipRgn and exactly one ordinary
SRCCOPY BitBlt over the whole destination. A separately written literal 35-pixel
RGB array proves eight copied pixels across both islands and 27 preserved pixels,
including the intervening gap and perimeter. All 140 source bytes stay unchanged.
The fourth destination byte has no asserted alpha contract. No private DC/region
setters, production edits, reference Wine run or native display claim.

Validation: focused test PASS (30 public x86 calls, guarded arguments/stack and
stdcall cleanup); locked `flock /tmp/wine-build.lock bash tools/build.sh` PASS.
The default test-tier discovery includes the new test. Evidence lives in
`scratch/runs/20261204-bitblt-complex-clip-pixels/`; `result.json` is written last.
The tested module SHA-256 is
`356b5c1cee17c3ad04a77a12168729462209d26d760bb208dea67abf04dd1287`.
Recovery uses the recorded Git commit, relevant binary working-tree patch and
owned-file patch; the tested module is retained in that run. No games, browser,
downloads, performance work, workers or Boat boxes (ID/state/expiry/stop receipt
all null). No production defect was observed.
