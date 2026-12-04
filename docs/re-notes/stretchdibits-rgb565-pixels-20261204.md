# Public RGB565 StretchDIBits upload — 2026-12-04

Added `test/test-stretchdibits-rgb565-pixels.js` for emulator Windows bitmap
rendering compatibility for original games. Production dependencies remain
read-only; no production defect or change was needed.

Coverage inspection found no equivalent allocated public-path whole-color
RGB565 upload oracle. `test/test-gdi-stretchdibits-mapping.cjs:86` covers a
public padded **24bpp** upload; `test/test-dibits-stack-mapping.cjs:131` covers
public **GetDIBits** readback. `test/test-wat-gdi-bitmap.js:229` tests RGB565
through internal bitmap resource/parser exports and one red pixel, while
`test/test-wat-gdi-raster-handlers.js:1047` tests internal 24bpp stretching.

The new single case compiles the unmodified production source with
`compile-src`, boots `render-helper`, loads an authored tiny PE, resolves GDI
entrypoints through public LoadLibraryA/GetProcAddress x86 thunks, allocates a
5x4 top-down 32bpp DIB with CreateDIBSection, and selects it into a public DC.
One identity-sized SRCCOPY StretchDIBits places a bottom-up padded 3x2 16bpp
BI_BITFIELDS source at (1,1), using literal f800/07e0/001f masks. Logical rows
are red/blue/green and cyan/yellow/magenta, all full intensity.

The independent literal oracle checks all 20 visible RGB values, all four
bytes of each of the 14 untouched perimeter pixels, two returned scanlines,
source pixels and padding, header/masks and caller allocation guards.
Uploaded destination high bytes are unspecified and unconstrained. Public
calls also check bounded return, stdcall cleanup and the complete argument
frame. No decoder-derived expectations, scaling, clipping or mask matrix.

Focused check passed: 14 public x86 calls, one upload, six colors. Required
locked full build passed. Evidence is in
`scratch/runs/20261204-stretchdibits-rgb565-pixels/`; the retained exact module
SHA-256 is `72a8bff257864ac03c354b5130f56c2c3dbd5e8b62215e735e172c4619bb8f70`.
The focused check also passed against retained `canonical.wasm`, SHA-256
`356b5c1cee17c3ad04a77a12168729462209d26d760bb208dea67abf04dd1287`.
Appending the canonical layout metadata stamp to the direct compile produces
exactly that module; `module-equivalence.json` records the byte comparison.
The initial test failed because the fixture encoded magenta as f8ff rather
than f81f; the log is retained, and the corrected fixture passed in a fresh
process. This was a fixture error, not an emulator defect.

Reproduce with `node test/test-stretchdibits-rgb565-pixels.js` (compiles current
source), or set `STRETCHDIBITS_RGB565_MODULE` to a retained compiled module.
No games, browser, downloads, performance measurements, workers or Boat boxes;
native Windows output and browser presentation were not tested. Box ID,
state, expiry and stop receipt are all null.
