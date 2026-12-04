# InvertRgn under a rectangular DC clip (2026-12-04)

This is Windows 98 emulator GDI compatibility coverage for guest programs.
Production stayed read-only; no defect was reproduced.

The existing `test/test-gdi-public-seven.js` checks an unclipped region at a
few pixels and a second inversion. `test/test-win16-invert-rgn.js` exercises
the separate Pascal Win16 entry. `test/test-gdi-complex-clip-box.js` draws
with PatBlt. None covers this exact Win32 InvertRgn/clip intersection with
full DIB bytes, padding and region preservation. No broader matrix was added.

`test/test-gdi-invertrgn-clip-1307.js` resolves GDI32 exports using public
LoadLibraryA/GetProcAddress thunks and executes x86 CALLs through the emulator.
InvertRgn is existing API 2356, stdcall with two arguments; its handler advances
ESP by 12 bytes including the return address. The test checks final ESP,
EBX/ESI/EDI/EBP, the entire 4096-byte stack allowing only the emitted pushes
and CALL return address, an unrelated allocation and zero guest-span usage.

The one case authors a top-down 5×4 BI_RGB 24bpp DIB: BGR `33 22 11`, stride
16, and one `7d` padding byte per row. Region `[0,1,4,4)` and DC clip
`[2,0,5,3)` intersect at precisely four pixels, x=2,3 and y=1,2. One InvertRgn
call must return nonzero and produce BGR `cc dd ee` at those pixels. All 64
DIB bytes are compared, including unchanged exterior pixels and four padding
bytes. GetRegionData before and after checks all 48 region bytes against a
literal header/bounds/rectangle oracle, with eight-byte guards on both sides.
The DIB header and pointer output also have full-buffer guards and checks.

Cleanup deletes the region, restores the old bitmap, deletes the bitmap and
DC, unloads GDI32, checks span cursor/overflow and frees guest allocations.
The focused run passed 25 public calls with cleanup on module SHA-256
`687e671f72ba66b822e40570d1146457ec0787bc96510153cd5b41486b76cfd7`.

The [public InvertRgn contract](https://learn.microsoft.com/en-us/windows/win32/api/wingdi/nf-wingdi-invertrgn)
specifies logical region coordinates and nonzero success; its remarks make
color inversion device-dependent. This literal RGB DIB case is deliberately
narrow. No real Windows reference run, other depths, bottom-up DIBs, mapping
transforms, complex clips or other device technologies were tested here.

Evidence: `scratch/runs/20261204-refill-1307-gdi-invertrgn-clip/`. Logs and
`result.json` record build/original-test outcomes and publication. Source
inspection hashes and the relevant binary Git diff preserve the observed
shared-tree state, without claiming an isolated or exactly reconstructed
runtime source closure. No game binaries or module copies were retained.
