# Public BitBlt source viewport reflection transition

Run: `scratch/runs/20261204-refill-1325-gdi-bitblt-source-transform/`.
Windows 98 emulator compatibility investigation; production remained read-only.
No defect reproduced, source function ownership claimed, or production patch made.

The [public BitBlt contract](https://learn.microsoft.com/en-us/windows/win32/api/wingdi/nf-wingdi-bitblt)
defines both rectangles' extents in logical units, SRCCOPY as copying the source,
and permits differing source/destination transformations. This investigation
uses integer axis reflection only, without rotation, shear, source clipping,
out-of-source samples, overlap, format conversion, or rounding ambiguity.
It is not a real Windows 98 VM reference result.

Inspected before authoring:

- `test-gdi-dib-blit-overlap.js`: signed extents and all viewport sign
  combinations call StretchBlt; its BitBlt controls use positive identity mapping.
- `test-wat-gdi-raster-handlers.js` and `test-wat-gdi-raster.js`: literal signed
  mirrors exercise StretchBlt or internal raster entry points.
- `test-gdi-bitblt-mapping.cjs`: public BitBlt with equal positive DC scales.
- `test-gdi-rop-source-coordinates-1308.js` and its note: fixed source extent
  calculation with nonzero origins and unequal positive scales using SRCINVERT.
- `test-bitblt-bounded-clipping.js`: positive BitBlt sizes, ROPs, overlap and
  destination translation; no reflected-source transition.

The new test has two separate top-down 4x3 BI_RGB 32bpp DIBs. Source row 1 is
literal A=0x112233, B=0x445566, C=0x778899, D=0xaabbcc. The source starts in
MM_ANISOTROPIC with window extents (1,1), viewport extents (1,1), and viewport
origin (2,1). The positive MM_TEXT destination receives BitBlt at (1,1), size
2x1, from source logical (0,0), SRCCOPY. The control must write C,D. Changing
only source viewport extents to (-1,1) and repeating must write C,B. The source
device samples are (2,1),(3,1) then (2,1),(1,1), all inside the bitmap. This is
one state transition with a preceding control, not a new sign/ROP matrix.

Both calls passed on module SHA-256
`421e4a5660a927ca34c60d5e26c7daf4f50258a3f04792d9bba1267ae1e2c4ae`.
The test resolves real public GDI entry points through LoadLibraryA and
GetProcAddress, executes guest x86 PUSH/CALL/RET, and checks all 4096 bytes of
both source and destination allocations after each copy. Only two destination
pixels may change; all other pixels and page tails retain their sentinels.
BITMAPINFO input and pointer output have full perimeter guards. Every call
checks the full 4096-byte stack, caller code, unrelated allocation, stdcall ESP,
callee-saved registers and zero span cursor. Cleanup unselects/deletes both
bitmaps, deletes DCs, unloads GDI, checks zero span overflow and frees guest
allocations: 35 public calls including resolution and cleanup.

The existing 1308 regression also passed on the same module (32 calls).
The mandatory locked full build passed before these runs. No source changes
followed, so no additional build was needed for the documentation edit.
Evidence retains build/runtime logs, Git identities, relevant uncommitted
binary diff and owned new-file patches. Recovery uses the recorded Git commit
plus diff and normal build; no module or source/media copies were retained.

Limits: Node render harness with production module and authored PE fixture;
no browser/compositor, game, Windows VM, full signed-mirror matrix, performance
measurement, other ROP, other scale or source boundary claim. The production
module includes existing shared-tree WIP, including the 1308 BitBlt fix; this
test does not establish that the Git HEAD alone passes. Publication receipts,
disk samples and resource closure are in the run's result.json. No Boat box
was created; box ID/state/expiry/stop receipt are null.
