# Public texture environment mode transition (2026-12-04)

This bounded Windows 98 emulator compatibility task checks whether later draws
observe REPLACE → MODULATE → REPLACE on one already-bound RGB texture.
Production stayed read-only; no defect reproduced in the initial focused run.

Inspected before adding coverage: `test-opengl-texture-state-query.js`,
`test-opengl-color-priority.js`, `test-opengl-typed-texcoord-family.js`, and
the relevant environment cases in `test-gl-software-raster.js` and
`test-gl-software-multitexture.js`. Existing coverage includes individual
mode rendering, RGB alpha retention, queued state snapshots and asymmetric
sampling. It does not duplicate this public three-draw sequence with one
asymmetric RGB image, nonwhite color, full literal outputs and cleanup.

The contract is OpenGL 1.1 §3.8.5, table 3.10, and table 6.12:
[OpenGL 1.1 specification](https://registry.khronos.org/OpenGL/specs/gl/glspec11.pdf).
Texture environment mode is current environment state. For RGB internal
format, REPLACE takes texture RGB and preserves incoming alpha; MODULATE
multiplies texture RGB by incoming RGB and also preserves incoming alpha.
No binding change is required. The registry XHTML reference was unavailable
through the browsing tool; the specification PDF was accessible.

`test/test-gl-texture-env-mode-transition-1409.js` loads a synthetic PE and
resolves actual DLL exports through GetProcAddress. It makes 119 public
calls, checking bounded x86 return, stdcall ESP, EBX/ESI/EDI/EBP, the full
caller stack, and every immutable input/code allocation with guards.
It uses one generated texture name, one bind, and one 2×2 RGB upload:
bottom row `(64,128,192), (200,80,40)`; top row
`(32,160,96), (240,48,128)`. NEAREST filtering and an identity quad map it
onto a 4×2 framebuffer. Current color remains `(.5,.25,.5,.5)` throughout.
There are no intervening clears, binds, uploads, attribute operations, or
context switches between the three draws. Each draw checks the queried mode,
unchanged binding, and all 32 readback bytes against literal RGBA buffers,
surrounded by 16-byte guards. Alpha is 128 in every pixel.

Generation and integer query outputs have exact-width guards. A finally block
deletes the texture and verifies its name retired and binding zero, detaches
and deletes the context, releases the DC, destroys the window, unloads DLLs,
frees guest allocations, and checks guest-span cursor/overflow counters.
The test uses the production software renderer via the existing headless host
helper; it does not call internal GL state or raster functions directly.

Run with `node test/test-gl-texture-env-mode-transition-1409.js` after building.
Evidence: `scratch/runs/20261204-refill-1409-gl-texture-env-mode-transition/`.
The initial focused run passed on module SHA-256
`a704709e36d1b782940d7dec3e84f4892f2870d771bd220e1dfc70fa54d50329`.
The mandatory `flock /tmp/wine-build.lock bash tools/build.sh` passed (native
supervisor exit 0, leaked false), followed by the unchanged focused test
passing again on the same module hash. Both focused scopes exited 0 with
leaked false. All three images, guarded queries, 119 ABI-checked public calls,
and cleanup passed on each run. No production edits were needed. The build's
disk guard sampled a minimum of 6,032,359,424 free bytes, above the owner's
6,000,000,000-byte floor. Runs used one emulator slot; the build held none.

Limitations: this is one software-rendered public API case, not Windows
reference behavior, browser/GPU validation, gameplay or performance evidence.
The shared checkout has foreign WIP; module/source provenance is not atomic.
No module/media/source copies, Boat boxes or workers were created.
