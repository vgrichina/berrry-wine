# D3D9 texture transform captured by stateblock (2026-12-04)

Windows 98 emulator compatibility, production read-only. One public x86 COM
sequence in `test/test-d3d9-texture-transform-stateblock-1349.js`.

Inspected existing texture, fixed-function/cache, texgen, stateblock, viewport
stateblock, GPS texgen/projected, point-textured pixel and stateblock texture
lifetime suites. `test-d3d9-stateblocks.js` already checks texture matrix slot
23 restoration through getters; GPS texgen changes matrices but does not apply
a stateblock. Neither supplies this combined literal rendered oracle.
Prerequisites (compiled module, public methods, software GPS executor) exist.

Microsoft contracts consulted:
- [Texture coordinate transformations](https://learn.microsoft.com/en-us/windows/win32/direct3d9/texture-coordinate-transformations): TEXTURE0 matrix and COUNT2 enablement; use XYZ, not pretransformed vertices.
- [Capture](https://learn.microsoft.com/en-us/windows/win32/api/d3d9/nf-d3d9-idirect3dstateblock9-capture): refresh the states selected in an existing block.
- [Apply](https://learn.microsoft.com/en-us/windows/win32/api/d3d9/nf-d3d9-idirect3dstateblock9-apply): restore recorded states to the device.

A custom Begin/SetTransform(TEXTURE0)/End block selects only that matrix.
Set asymmetric A, Capture, draw A; set identity B, draw B; Apply, draw restored
A. A maps `(u,v)` to `(v,.75*u)`. Managed 2x2 A8R8G8B8 texels are distinct
red/green/blue/yellow. POINT min/mag, CLAMP U/V, mip NONE, set zero and COUNT2
are explicit. Integer sample centers yield `.125,.375,.625,.875` on each axis:
A has literal rows `RRRB, RRRB, GGGY, GGGY`; B has `RRGG, RRGG, BBYY, BBYY`.
All 16 pixels per draw and the clear control are checked without tolerances,
recorded-oracle data or deriving expectations from the executor. The unchanged
shape and flags exercise matrix-value refresh after Apply.

Public DLL loading, export resolution and published COM slots execute through
bounded x86 calls. Every call checks stdcall ESP, nonvolatile registers, full
stack/code perimeter and released guest spans. Pointer and LOCKED_RECT outputs
have complete allocation guards; GetTransform checks all 64 bytes plus guards.
Matrix/vertex inputs have whole allocation checks. Cleanup releases block,
texture binding and caller reference, target/backbuffer/device/parent/window,
DLL references and all fixture guest allocations, including generated calls.

Evidence: `scratch/runs/20261204-refill-1349-d3d9-texture-transform-stateblock/`.
Initial focused run passed: 3 draws, 4 clears, zero GPS declines, all three
literal frames, ABI/guards and cleanup. Exact loaded module hash is in the log;
it is a shared prebuilt module, not proof that every foreign WIP change was
compiled into it. No defect reproduced; no production function claimed or edited.
Native Windows, WebGL, browsers, games, other matrices/stages and performance
are untested. No Boat box created (ID/state/expiry/stop receipt all null).

Required `flock /tmp/wine-build.lock bash tools/build.sh` passed (exit 0;
wall-time budget warning only). The final focused run after the build passed
85 public calls, all pixel expectations, full output allocation guards and
cleanup. Loaded module SHA-256 remained
`23af183798377320dd476597d208cf6ff9da134929b54df8ec4ad20b757b97de`.
