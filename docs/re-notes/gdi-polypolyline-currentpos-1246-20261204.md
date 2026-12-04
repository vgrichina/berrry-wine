# PolyPolyline disjoint segments and current position

One bounded Windows 98 emulator GDI compatibility fixture. Production stayed
read-only; no defect was reproduced and no handler ownership was requested.

Existing coverage was inspected first:

- `test/test-gdi-public-seven.js:357` draws two groups on an 8x8 memory DIB,
  samples disconnected raster pixels, and checks invalid-count atomicity.
  It does not seed or query the current position for PolyPolyline.
- `test/test-wat-gdi-path.js:664` checks separate recorded path figures.
- `test/test-gdi-line-position.cjs` and
  `test/test-gdi-position-validation.cjs` cover other line APIs, not PolyPolyline.

The distinct gap is a real public x86 call followed by GetCurrentPositionEx
with full literal DIB checking. The new
`test/test-gdi-polypolyline-currentpos-1246.js` loads an authored PE from
`tools/kernel32-native-fixture.js`, resolves GDI32 exports using LoadLibraryA
and GetProcAddress, and executes the public thunks through the interpreter.
It uses the ordinary prebuilt module, 512 MB harness, no fonts and no media.

[Microsoft's PolyPolyline contract](https://learn.microsoft.com/en-us/windows/win32/api/wingdi/nf-wingdi-polypolyline)
specifies HDC, const POINT array, const DWORD counts array, DWORD group count,
BOOL result; each group contains at least two points. The current pen draws
each group; current position is neither used nor updated. The current docs'
minimum-client table starts at Windows 2000; this task did not obtain a
historical Windows 98 reference run.

The sole draw uses a top-down 8x6 32-bpp DIB, a solid width-one pen, points
`(1,1)..(4,1)` and `(2,4)..(6,4)`, and literal counts `[2,2]`. Seven painted
pixels are expected, with excluded terminal endpoints. The complete 48-DWORD
literal checks all 192 bytes, including the reserved byte, every background
pixel, the possible bridge between groups and a possible lead-in from the
seeded current position `(6,2)`. Guarded GetCurrentPositionEx calls before and
after the draw require `(6,2)` and unchanged flanking DWORDs. POINT/count
inputs and guards remain unchanged. The DIB pointer output is guarded too.

Every public call checks stdcall ESP, stack guards and argument words,
EBX/ESI/EDI/EBP, bounded return and released guest spans. Temporary heap
balance is checked across the draw, excluding explicitly owned call stubs.
The selected pen and bitmap are restored before deletion; the memory DC,
library reference and all guest allocations are released. On assertion
failure the standalone process exits; it has no external endpoints or child
resources. This is not a general invalid-pointer, mapping, clipping, styled
pen, ROP2 or path test matrix.

Evidence: `scratch/runs/20261204-refill-1246-gdi-polypolyline-currentpos/`.
The prebuild fixture passed with 25 public calls. The final focused run and
required locked build are recorded there, along with exact module identity,
Git identity and relevant working-tree diffs. The shared tree contains foreign
WIP, so the module result applies to its recorded hash rather than a clean
main build. No Wine reference, game run, screenshot, benchmark, remote box,
deployment or production edit was used.
