# SetPixelV literal 24-bit DIB bytes — 2026-12-04

One bounded Windows 98 emulator compatibility test using authored colors.
Production remained read-only; no defect was reproduced in the focused run.

Existing `test-gdi-pixel-clipping.cjs` and `test-gdi-setpixelv-result.cjs`
already check public pixel clipping, nonzero window/viewport origins, BOOL
results, whole 32-bit DIBs, and black/white controls. Their DIB headers specify
32 bpp (`0x200001`). This test adds only the uncovered 24-bit triplet and
padding consequence, without another clipping/color matrix.

The [public SetPixelV contract](https://learn.microsoft.com/en-us/windows/win32/api/wingdi/nf-wingdi-setpixelv)
uses logical coordinates and COLORREF, requires a point within the clip and
visible surface, and returns nonzero on success or zero on failure. Current
documentation's minimum OS table does not establish Windows 98 behavior;
the existing historical WIN32.HLP test comments identify Chicago support.
No Windows or Wine reference run was used.

Run `node test/test-gdi-setpixelv-colors-1252.js [module.wasm]`, defaulting to
`build/wine-assembly.wasm`. The existing authored PE fixture loads public GDI
exports with LoadLibraryA/GetProcAddress. Ordinary x86 PUSH/CALL/RET invokes
them; no private DC mutation, test-call adapter or host rendering supplies
the result or oracle. The harness constructs its usual canvas infrastructure,
but this test reads only the guest DIB and never repaints or reads a canvas.

The single top-down 3×2 BI_RGB 24-bpp DIB has stride 12, including three
distinct authored padding bytes per row. Public viewport origin `(4,-2)`
and window origin `(-3,5)` map logical `(-6,8)` to device `(1,1)`. A public
device-coordinate clip `[1,1,2,2)` accepts that point. SetPixelV with
COLORREF `0x00934b17` must return nonzero and write literal BGR bytes
`93 4b 17`. A second call at logical `(-5,8)` maps to device `(2,1)`, the
excluded right edge; its distinct color must return FALSE and preserve every
byte. Both checks compare all 24 DIB bytes, including all six padding bytes.

Every public call checks the complete 4096-byte stack with only authored
arguments and the CALL return address changed, exact stdcall ESP, preserved
EBX/ESI/EDI/EBP and zero retained guest spans. Complete BITMAPINFO input and
bits-pointer output allocations include guards. The two pixel calls leave
net live heap allocations unchanged. Cleanup removes the clip, restores the
original bitmap, deletes the bitmap/DC, unloads GDI, frees guest allocations
and closes harness disk/audio resources. Failures exit the bounded process.

Evidence: `scratch/runs/20261204-refill-1252-gdi-setpixelv-colors/`.
The initial and post-build focused runs each passed 26 public calls, two of
them SetPixelV. The required `flock /tmp/wine-build.lock bash tools/build.sh`
passed. Both runs loaded module SHA-256
`246b27744b4f20b91693d3de70e1dd9f14fe39e3428fdf64db9a46439aa49ddb`.
The existing browser fixtures were inspected, not executed; their large
rendering matrices are outside this task. Recovery inputs and exact
limitations are recorded in the run's `result.json`.

Limits: one top-down 24-bit BI_RGB DIB, one rectangular clip, one accepted
point and one excluded-edge point. No other depth, palette, mapping mode,
bottom-up, invalid-handle, gameplay, browser-rendering or performance claim.
No boxes, workers, reference binaries, deployment or module/media/source
copies were created. Foreign working-tree changes were preserved.
