# Public OpenGL depth-function restoration, 2026-12-04

Windows 98 emulator compatibility task; production stayed read-only. No defect
was reproduced. Added only `test/test-gl-depth-function-restoration-1430.js`.

Existing depthmask-restoration-1338, depth-clear-mask-1404,
polygonoffset-restoration-1346, attrib-viewport-depthrange, stipple, stencil,
raster-pixels, and wgl-copy-context suites cover related state or equality with
fixed LEQUAL. None supplies the public x86 LESS → LEQUAL → LESS temporal draw
with identical coplanar geometry and complete guarded image assertions.
Glide's D16 comparison check is a different API and is not equivalent.

The contract is `glDepthFunc(GLenum)`, one 32-bit stdcall argument (API 2891).
With GL_DEPTH_TEST enabled, LESS accepts incoming depth strictly below stored
depth; LEQUAL additionally accepts equality. The setter changes comparison,
not existing depth-buffer contents. `gl_sw_cmp` maps GL_LESS 0x201 to D3DCMP 2
and GL_LEQUAL 0x203 to 4; the raster state setter stores the depth-function field;
`gl_native_query_value` exposes GL_DEPTH_FUNC 0xb74. The test uses public
LoadLibraryA/GetProcAddress thunks, validates export identity and argument
counts, and does not call internal raster or state exports.

One 4×4 drawable, identity matrices, depth writes enabled, one clear to depth
1, and four identical triangles at z=0 (window depth .5): blue baseline under
LESS, rejected equal red under LESS, accepted equal green under LEQUAL, then
rejected equal red under restored LESS. No clear, matrix, depth-mask or geometry
change intervenes. Each read checks all 16 literal RGBA pixels including black
background and 16-byte guards on both sides. The six covered pixels have no
pixel-center edge ties. Each setter queries the complete guarded GLint output.

Every public invocation checks bounded guest return, exact stdcall ESP, the
entire 4096-byte caller-stack allocation, EBX/ESI/EDI/EBP, all input/code bytes
and guards, and zero active guest spans. Cleanup unbinds and verifies current
context/DC zero, deletes context, releases DC, destroys and checks window,
frees DLLs and guest allocations, and checks span overflow zero. The test's
host callback rejects GL batches: rendering is WAT software (`gps:0`).

Validation: new test passed before and after the locked full build, 100 public
invocations each; original depthmask-restoration-1338 also passed after build.
`flock /tmp/wine-build.lock bash tools/build.sh` passed. All used module SHA-256
`945c15bf374bb0d846d064b6fa4276eee88d77c87ace43790b45c68e3403bbdb`.

Evidence: `scratch/runs/20261204-refill-1430-gl-depth-function-restoration/`.
Receipts retain bounded native supervision, disk-floor sampling and cleanup.
Additional task storage is below 8 MiB; fleet reservation 80 MiB. No module,
source-tree, media copies, workers, game runs, benchmark boxes or deployment.
Boat ID/state/expiry/create/stop receipt are all null. Disk observations are
sampled, not a continuous guarantee. Shared working-tree source and module
identities are recorded separately: atomic build provenance is not asserted.
This proves the finite software-renderer route only; it makes no browser/GPU,
performance, Windows-reference or game-playability claim.

The repository-wide evidence checker exceeded its 128 KiB captured-output bound
with existing foreign evidence errors (ENOBUFS/SIGTERM); no global evidence-check
pass is claimed. This task’s artifacts are regular files within its run folder.
