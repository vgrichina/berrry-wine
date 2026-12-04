# Public x86 shade-model restoration, 2026-12-04

This is Windows 98 emulator OpenGL compatibility coverage. Production remained
read-only: no shade-model defect was reproduced in the assigned transition.

Inspected before adding coverage: `test-gl-exact-source-native.js` provoking
group (flat integer-source triangles, then setter reset without a smooth draw),
`test-gl-software-lines.js` (internal encoder, lines and sampled pixels),
`test-gl-fan-edge-raster-contract.js` (internal encoder fan gradients and flat
fans), `test-opengl-command-stream.js`, `test-opengl-wat-encoder.js`,
`test-opengl-wat-worker.js`, `test-wgl-copy-context.js`, and the recent public
polygon-mode and light-position tests. These cover related behavior, but not
this same-triangle public x86 temporal whole-image route.

[Microsoft's glShadeModel contract](https://learn.microsoft.com/en-us/windows/win32/opengl/glshademodel)
specifies a void WINAPI call, default SMOOTH, interpolation in smooth mode,
and the third vertex's computed color for an independent flat triangle.
With lighting disabled, vertex colors come from the current color when each
vertex is specified. The test does not assert an EAX value for this void call.

`test/test-gl-shade-model-restoration-1430.js` resolves exports through guest
LoadLibraryA/GetProcAddress and executes real x86 push/call/ret instructions.
One context draws the identical unclipped red/green/blue triangle three times:
SMOOTH, FLAT, SMOOTH. Each draw clears and reads all sixteen RGBA pixels in a
4x4 target. Fixed literals include background and alpha; smooth interpolation
uses barycentric weights at fragment centers. Flat coverage must be blue,
excluding first-vertex red, second-vertex green and a post-End yellow current
color decoy. Restored smooth must equal the first entire image.

Every public call checks argument count, stdcall ESP, EBX/ESI/EDI/EBP, the full
4096-byte caller stack, and all input/code allocations with guards. Queries
and pixel readbacks compare complete output allocations and both guards.
GL errors, span cursor and overflow are checked. Finally detaches and deletes
the context, verifies no current context/DC, releases the DC, destroys and
checks the window, unloads DLLs and frees every guest allocation.

Evidence: `scratch/runs/20261204-refill-1430-gl-shade-model-restoration/`.
The initial fixture extended a vertex beyond the clip volume and failed three
smooth bytes by one. Cleanup passed. That process ended; no endpoints were
reused. This was not a demonstrated shade-model restoration defect: the test
had not reached the FLAT draw. The final fixture removes incidental clipping;
its independently authored literals passed all three images and 100 public
calls. Clipped interpolation precision is explicitly outside this task.
`flock /tmp/wine-build.lock bash tools/build.sh` passed afterward and retained
the tested module SHA-256
`945c15bf374bb0d846d064b6fa4276eee88d77c87ace43790b45c68e3403bbdb`.
All three supervised process scopes exited with no tracked resource leaks;
the initial assertion-failing scope is retained as a failure, not a pass.

The route is synchronous WAT software rendering (`gps:0`), with the host helper
rejecting unexpected GL command batches. No browser/GPU, Windows reference,
gameplay, performance or general OpenGL-conformance claim is made. Shared
source/build provenance is sampled, not atomic. No module or source-tree copy
was retained. Result metadata records the actual module hashes, build outcome,
publication, resource receipts and disk observations; read it for final status.
