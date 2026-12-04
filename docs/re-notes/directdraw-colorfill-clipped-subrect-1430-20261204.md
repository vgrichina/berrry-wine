# DirectDraw clipped subrectangle colorfill, 2026-12-04

This is Windows 98 emulator compatibility coverage. Production files remained
read-only; no defect was reproduced in the initial run.

Coverage inspected before editing:

- `test-directdraw-blt-pixels.js`: public COM fills across depths/interfaces and
  surface-bound rectangles; no explicit attached clip list.
- `test-directdraw-key-clip-sprites.js`: explicit disjoint clip lists, guarded
  caller storage, copies/keys/overlap/stretch; no COLORFILL transition.
- `test-directdraw-clipper-hwnd.js`: moving/resizing HWND clipping for full
  fills; resets surface pixels between cases, no requested subrectangle or
  disjoint explicit-list replacement.
- `test-directdraw-surface-clipper.js`: attachment/reference ownership.
- Duplicate-surface and VB surface tests cover other fill/alias contracts.

The missing case is one temporal sequence, without a new depth/interface matrix.
`test/test-directdraw-colorfill-clipped-subrect-1430.js` uses the shipped module
and compiled x86 calls through published COM vtables. DirectDrawCreateEx selects
IDirectDraw7; CreateSurface returns Surface7, using DDSURFACEDESC2 (124 bytes).
The fixed 7x6 32-bit caller-backed system-memory surface has a 36-byte pitch.

The public calls are CreateClipper(flags=0, outer=NULL),
SetClipList(RGNDATA, flags=0), SetClipper, and
Blt(RECT=[1,1,6,5], source=NULL, sourceRECT=NULL,
DDBLT_COLORFILL|DDBLT_WAIT=0x01000400, DDBLTFX).
RGNDATA has a 32-byte header, RDH_RECTANGLES=1, two sorted disjoint rectangles,
and a 32-byte rectangle payload. DDBLTFX is 100 bytes with dwFillColor at +80.
RECT right/bottom endpoints are exclusive. The resulting writes must be the
intersection of the request, surface bounds, and the union of clip rectangles.
Local contract inspection covered `dx_clipper_contains`,
`handle_IDirectDrawClipper_SetClipList`, `handle_IDirectDrawSurface_Blt`,
`dx_fill_surface_desc_native`, Lock/Unlock, SetClipper, and COM release paths in
`src/09a8-handlers-directx.wat`.

First list: [0,0,4,3] and [3,4,7,6], color 0x00b4512d.
Replacement on the same attached clipper: [4,0,7,2] and [2,3,5,6],
color 0x002e83c7. Initial pixels are 0x00192735. Three literal whole-surface
images check initial state, first fill, then second fill without reseeding.
The final image contains initial pixels, first-color survivors, second-color
pixels over both initial and first-color pixels, and untouched clip-list gaps.

Each image is read under public Lock/Unlock. Assertions cover the complete
124-byte Lock output, both guards on all input/output allocations and call
result buffers, every surface pixel, all eight padding bytes per row, unchanged
complete input structures, method identity, HRESULTs, bounded guest return,
exact stdcall ESP cleanup and EBX/ESI/EDI/EBP preservation. Cleanup detaches the
clipper, releases surface/clipper/DirectDraw to zero, and runs on assertion
failure through finally. Harness guest allocations live only for this process.

Evidence: `scratch/runs/20261204-refill-1430-directdraw-colorfill-clipped-subrect/`.
Initial focused test: PASS, 19 public calls, three full images, two fills,
guards/ABI/COM cleanup PASS; module SHA-256
`945c15bf374bb0d846d064b6fa4276eee88d77c87ace43790b45c68e3403bbdb`.
`flock -w 120 /tmp/wine-build.lock bash tools/build.sh`: PASS under the native
supervisor (exit 0, leaked=false). The test ran under one nonblocking emulator
slot; the build held no emulator slot. The build supervisor sampled a minimum
6,167,093,248 free bytes, with no disk trigger. After the build scope had ended,
a separate df observation found only 5,982,543,872 free bytes. This violates the
owner's 6,000,000,000-byte floor for the whole task. Further runtime validation
and publication were stopped; no post-build test or adjacent-suite pass is
claimed. Both owned files remain uncommitted persistent WIP. No production
repair, code commit, pull or push was attempted. Sampling cannot establish
continuous free space between observations.

Limitations: this is a software offscreen Surface7 regression, not browser/GPU
presentation, gameplay, performance, other depths/interfaces, sparse pointers,
HWND clipping or Windows reference evidence. calc.exe is only the existing PE
bootstrap; no game/media/module copies, Wine reference, boxes or deployment.
Shared source WIP prevents attributing the loaded module to clean HEAD alone;
the run retains Git identity and relevant binary diffs rather than source copies.

## Completion, 17:30 refill

The latest board releases and Git history contained no published successor for
this temporal case. Adopted the released fixture byte-for-byte, including its
independent literal whole-image oracle; the matrix was not expanded. The earlier
disk stop above remains historical incomplete evidence.

Fresh evidence: `scratch/runs/20261204-refill-1730-directdraw-colorfill/`.
The mandatory `flock /tmp/wine-build.lock bash tools/build.sh` passed (the
controller bounded lock acquisition with `-w 240`). After that build, the focused
test passed on both canonical and compatibility modules: 19 public calls, three
whole images, two fills, complete guards/ABI checks and final COM cleanup each.
Canonical SHA-256:
`29bb6f7440bebd14fe88c474bb9957f5e76d0f129da7a45b1b12cb751f93d5b8`.
Compatibility SHA-256:
`1902f5ff3d98ae0c1c69050b9efd1b4660a2feb0c3151dba3b20a78680891dd8`.
Fresh adjacent tests passed: `test-directdraw-blt-pixels.js`,
`test-directdraw-key-clip-sprites.js` (default suite), and
`test-directdraw-surface-clipper.js`.

All six native supervisor scopes exited zero with `leaked=false`. Builds held
no emulator slot; each runtime held one of the three global slots. The minimum
supervisor disk sample was 6,360,051,712 bytes, above the 6,000,000,000-byte floor;
sampling does not establish a continuous free-space bound. Compiler input
hashes matched the working sources after the build and after testing; both
module hashes and the adopted fixture stayed unchanged throughout validation.
Git identities, production WIP binary diffs and owned-file patches are retained
in the run, with `result.json` written last. No source/module/media copies were
made. Production remained read-only; no defect was reproduced and foreign WIP
was preserved. The global evidence checker reported unrelated existing run
errors; no global checker pass is claimed. No Boat box was created (box ID,
state, expiry and stop receipt are null). The original scope limitations above
continue to apply.
