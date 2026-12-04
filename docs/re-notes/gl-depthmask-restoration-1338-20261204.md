# GL depth-write restoration — 2026-12-04

This is Windows 98 emulator OpenGL compatibility work. Production files remained
read-only; no defect was reproduced and no production fix was needed.

Coverage inspected first: `test-gl-software-raster.js` has ordinary near/far
occlusion, `test-wgl-copy-context.js` renders with a copied FALSE depth mask,
`test-opengl-raster-pixels.js` tests pixel-transfer depth, and the attribute,
boolean and double-query suites cover state. None establishes the public
FALSE → near triangle → TRUE → middle triangle → farther rejection sequence.
Glide and D3D9 depth-write tests exercise different APIs.

The contract is `void WINAPI glDepthMask(GLboolean)`: zero disables depth
writes and nonzero enables them. It does not select the depth comparison.
`glDepthFunc(GL_LESS)` accepts incoming depth strictly below stored depth when
`GL_DEPTH_TEST` is enabled. Both setters here occur outside Begin/End.
Sources: [Microsoft glDepthMask](https://learn.microsoft.com/en-us/windows/win32/opengl/gldepthmask)
and [glDepthFunc](https://learn.microsoft.com/en-us/windows/win32/opengl/gldepthfunc).
Locally, `src/api_table.json` declares the one-argument stdcall exports;
`src/09a8g-gl-raster.wat` stores the low-byte boolean at state offset 24 and
`src/09a8e-gl-state.wat` exposes it as GL_DEPTH_WRITEMASK.

`test/test-gl-depthmask-restoration-1338.js` loads the existing built module,
boots an authored PE, resolves exports through LoadLibraryA/GetProcAddress,
and executes x86 calls through the public thunks. A real STATIC window/DC/WGL
context provides a 4×4 back buffer; the host selects WAT software rendering.
There are no private raster calls or added probe exports.

Identity matrices map the four triangle NDC depths .5, -.5, 0, .25 to window
depths .75, .25, .5, .625. All triangles use vertices (-1,-1), (.875,-1),
(-1,.875). Their diagonal x+y=-.125 misses every pixel center. In lower-left
readback order the six-pixel footprint is `CCCK/CCKK/CKKK/KKKK`, with opaque
black K. The four complete literal color images are blue, red, green, green:

1. Blue writes .75 against the cleared depth 1.
2. With writes disabled, nearer red .25 changes color and retains .75.
3. After reenabling writes, green .5 passes against .75 and writes .5.
4. Yellow .625 fails against .5, proving the restored mask actually wrote.

Every checkpoint checks all 64 RGBA bytes and 16-byte guards on both sides.
Mask queries check their complete four-byte output and both guards. Every
invocation checks argument count, export identity, bounded return, stdcall ESP,
EBX/ESI/EDI/EBP, the full 4096-byte caller stack, and all authored input/code
buffers with guards. GL errors are checked after each image. Cleanup unbinds
and verifies current context/DC zero, deletes the context, releases the DC,
destroys and checks the window, unloads DLLs, frees authored allocations, and
checks span cursor/overflow counters, attempting all cleanup on failure.

Evidence: `scratch/runs/20261204-refill-1338-gl-depthmask-restoration/`.
The initial focused run passed 100 public calls on module SHA-256
`23af183798377320dd476597d208cf6ff9da134929b54df8ec4ad20b757b97de`.
The required `flock /tmp/wine-build.lock bash tools/build.sh` passed (wall-time
warning only); the focused test passed again afterward on the same module hash.
Syntax and whitespace checks passed. No runtime failure or production defect
was observed.

Limitations: one synchronous WAT software route, one context, one depth function,
four triangles and four complete 4×4 readbacks. No WebGL/GPS/browser, threading,
game, native Windows, Wine reference, timing or performance claim. Successful
cleanup API calls and released authored allocations do not establish an
exhaustive internal allocator leak census. No Boat box was created (box ID,
state, expiry and stop receipt are null).
