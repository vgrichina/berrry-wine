# Public RGB565 Flip presentation pixels — 2026-12-04

This is original Windows game rendering compatibility engineering inside the emulator. No production or existing test files were changed.

Coverage inspection found no equivalent public RGB565 Flip whole-frame literal presentation test. Existing references:

- `test/test-directdraw-indexed-flip-pixels.js`: public compiled-x86 allocated 640×480×8 primary/back-buffer Flip, literal palette RGBA upload and public index-byte storage exchange.
- `test/test-directdraw-flip-chain-pixels.js`: public allocated 640×480×32 chain, two literal frames and public storage exchange.
- `test/test-directdraw-gdi-16bpp-layout.js`: helper-bound surface layout cases, including RGB565; sampled GDI presentation, no public allocated Flip.
- `test/test-directdraw-palette-format.js` (16bpp section), `test/test-directdraw-pixel-format-output.js`, and `test/test-directdraw-surface-desc-output.js`: supported RGB565 masks `f800/07e0/001f`, format/descriptor coverage.
- `test/test-directdraw-lock-boundaries.js` and `test/test-directdraw-keyed-sprite-pixels.js`: RGB565 public locks and sprite blits; no Flip presentation.
- `test/test-wat-gdi-directdraw-surface.js`: helper-driven DIB rebinding and sampled cache pixels. `test/test-directdraw-surface47-abi-candidate.js` real flip-chain control selects 32bpp and checks lifetime, without Flip pixel presentation.

The new `test/test-directdraw-rgb565-flip-pixels.js` uses the established public harness with the shipped module (no extra WAT). It creates a guest cooperative window, selects ordinary 640×480×16 exclusive mode, and allocates one primary with one attached back buffer. Authored x86 calls the published COM vtables with bounded execution and exact stdcall stack checks.

One asymmetric 5×3 tile repeats over all 307,200 pixels. Little-endian RGB565 bytes and expected RGBA are separate literals: red, green, blue, cyan, magenta, yellow, white, black. Channels are only zero or full intensity, so the oracle assumes no intermediate-bit rounding. The back buffer receives 614,400 packed bytes; the primary starts black. One public Flip must exchange their allocations.

The production DirectDraw adapter remains attached to the renderer's actual owner canvas. Its normal lazy flush calls `GdiSurface.rgbaRect` and `putImageData` in `lib/host-imports.js`; the test intercepts the latter, checks the complete 1,228,800-byte RGBA payload at origin (0,0), delegates to the original upload, and checks the whole canvas readback. Public Lock then checks every packed byte in both exchanged allocations. Attached COM identity, vtables and front/back role caps remain stable. Public teardown releases the chain, display mode, DirectDraw and window. Total: 27 public calls, one Flip, one observed conversion.

Validation: `node test/test-directdraw-rgb565-flip-pixels.js` and `flock /tmp/wine-build.lock bash tools/build.sh` passed. Evidence: `scratch/runs/20261204-directdraw-rgb565-flip-pixels/`; focused logs, build log, exact Git/diffs, tested module and hashes are retained there. Tested module SHA-256: `356b5c1cee17c3ad04a77a12168729462209d26d760bb208dea67abf04dd1287`.

This proves the production conversion/upload payload and renderer-owned Node canvas for this one route. It does not prove a native Windows reference, browser display or game behavior. No production defect was found. No games, browser, download, performance, Boat boxes or workers were used. Box ID/state/expiry/stop receipt: null. Prior rejected grouped cleanup, watcher972778 and `/tmp/directdraw-flip-board-tail.txt` were untouched.
