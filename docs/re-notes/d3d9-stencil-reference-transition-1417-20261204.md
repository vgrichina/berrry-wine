# D3D9 stencil reference transitions, 2026-12-04

No production defect reproduced. Production remained read-only. The released
public-COM regression is completed with its exact fixture and independent literal
whole-image oracle unchanged. A fresh mandatory locked build and subsequent
focused and adjacent tests passed in the 17:14 refill task. No duplicate test or
additional rendering cases were added.

Inspected before creating the test: `test/test-d3d9-stencil-mask-pixels.js`,
`test/test-d3d9-stateblocks.js`, `test/test-d3d9-viewport-stateblock.js`, and the
stateblock viewport-depthrange, texture-transform and texture-lifetime suites.
The mask fixture has one reference and a single color selection; the stateblock
fixtures exercise capture/restoration of other state. The backend line test
counts stencil fragments with one selection through a direct JS backend call.
None proves this successive public-COM reference-only round trip.

The new fixture is `test/test-d3d9-stencil-reference-transition-1417.js`.
Generated loader PE only; no game binary is required. Public LoadLibraryA /
GetProcAddress resolve entry points; compiled x86 calls published COM vtables.
The 7x6 A8R8G8B8 target and D24S8 attachment are created and bound publicly.
One initial clear sets color 0xff010203, depth zero and stencil zero. Depth
testing and writing are disabled. Color-disabled ALWAYS/REPLACE geometry seeds
reference 1 at (2,2), (3,2), (4,2), (2,3), (3,3), and reference 2 at
(5,4), (6,4), (5,5), (6,5). Whole-target reads prove the seed draws leave color
unchanged.

Selection uses EQUAL, KEEP on every outcome and fixed additive ONE/ONE blending.
All three selection draws use the same vertex pointer, geometry and diffuse
color 0xff102030. Only STENCILREF changes 1 -> 2 -> 1 between them. Twenty
relevant render states are read through GetRenderState; all except reference
remain equal. Every one of the 42 pixels is checked literally after each draw:
first A becomes 0xff112233, then B becomes 0xff112233 with A unchanged, then A
becomes 0xff214263 with B unchanged. All 33 unseeded pixels remain 0xff010203.
The repeated additive visit makes restoration visible without changing color,
geometry, blending, target or stencil, and without another clear.

Public contract checked against Microsoft documentation:
[render states](https://learn.microsoft.com/en-us/windows/win32/direct3d9/d3drenderstatetype),
[SetRenderState](https://learn.microsoft.com/en-us/windows/win32/api/d3d9/nf-d3d9-idirect3ddevice9-setrenderstate),
[GetRenderState](https://learn.microsoft.com/en-us/windows/win32/api/d3d9/nf-d3d9-idirect3ddevice9-getrenderstate),
[stencil operations](https://learn.microsoft.com/en-us/windows/win32/direct3d9/d3dstencilop),
[blend factors](https://learn.microsoft.com/en-us/windows/win32/direct3d9/d3dblend),
and [surface LockRect](https://learn.microsoft.com/en-us/windows/win32/api/d3d9/nf-d3d9-idirect3dsurface9-lockrect).
The reference and stored stencil are compared under the read mask; REPLACE
stores the reference and KEEP preserves entries. GetRenderState returns a DWORD;
LockRect returns the 32-bit pitch/pointer pair. Successful HRESULTs are checked.
Readbacks honor the returned bounded pitch and unlock each surface.

Each public call checks stdcall ESP, preserved arguments, EBX/ESI/EDI/EBP,
the complete unused stack, call code and its perimeter, and released spans.
Pointer/DWORD/LOCKED_RECT outputs have complete allocation guards. Presentation
parameters permit documented in/out mutation within 56 bytes, with guards on
both sides. Transform, viewport and vertex inputs and perimeters stay unchanged.
Finally cleanup unlocks, ends a live scene, unbinds depth, restores the retained
backbuffer, releases surfaces/device/parent, destroys the window, unloads DLLs
and frees fixture allocations. Public surface/device Release counts passed.

Earlier evidence remains in
`scratch/runs/20261204-refill-1417-d3d9-stencil-reference-transition/`.
That initial prebuilt-module test passed, but its locked build was stopped by a
5,986,385,920-byte disk sample. It did not establish a current build pass.

Completion evidence:
`scratch/runs/20261204-refill-1714-d3d9-stencil-reference-transition/`.
`flock /tmp/wine-build.lock bash tools/build.sh` passed before the fresh tests.
The focused test passed on both normal and compatibility modules: 153 public
calls, five draws, one clear, zero declines, six complete literal 42-pixel images,
ABI/output/input guards and resource cleanup. The original
`test/test-d3d9-stencil-mask-pixels.js` passed with 63 public calls; adjacent
`test/test-d3d9-stateblock-viewport-depthrange-1355.js` passed with 91 calls and
cleanup. Normal module SHA-256:
`29bb6f7440bebd14fe88c474bb9957f5e76d0f129da7a45b1b12cb751f93d5b8`;
compatibility module SHA-256:
`1902f5ff3d98ae0c1c69050b9efd1b4660a2feb0c3151dba3b20a78680891dd8`.
The unchanged fixture SHA-256 is
`2a0840f7a486c24e1537214b051d2886efbfde801d512976ac10083de2794bd1`.

Source and host input hashes matched before the build and after all tests;
compiler input hashes, exact Git identities and relevant binary diffs are retained.
These are observations of a shared dirty checkout, not an atomic source snapshot.
No source/module/media copies were made. Five finite supervised scopes exited
zero with `leaked:false`; the minimum scope disk sample was 6,561,583,104 bytes,
above the 6,000,000,000-byte floor. Sampling does not prove space between samples.
Emulator slots were held only during tests, never while waiting for the build.
The global evidence inventory reported 176 historical errors in other records;
no repository-wide evidence pass is claimed.

This establishes software public-call behavior for the existing fixture. It does not
validate native Windows, browser/WebGL, game behavior, performance or arbitrary
reference/mask combinations. No native reference run was used. No Boat box was
created: box ID/state/expiry/create/stop receipt are all null. All native scopes
closed without tracked leaks; emulator locks were process-owned and released.
