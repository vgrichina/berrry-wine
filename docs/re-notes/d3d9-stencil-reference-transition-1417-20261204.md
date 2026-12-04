# D3D9 stencil reference transitions, 2026-12-04

No production defect reproduced. Production remained read-only. The missing
public-COM regression passed against the prebuilt software module, but remains
uncommitted WIP because the required locked build was terminated by the disk
guard. No build pass or post-build test pass is claimed. Stop after this task.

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

Evidence: `scratch/runs/20261204-refill-1417-d3d9-stencil-reference-transition/`.
Initial focused test: 153 public calls, five draws, one clear, zero declines,
six complete literal images, cleanup PASS. Module SHA-256:
`f09e084381fabd13fc7f8c6a3357821ec3fe23f5842888306991317331b4c88c`.
The locked build scope ran with an independent finite supervisor and disk guard;
at 2026-12-04T14:20:20Z it sampled 5,986,385,920 free bytes, below the required
6,000,000,000, sent SIGTERM and closed with `leaked:false`. It produced no build
output. No retry or additional emulator run followed. The original mask test
was inspected but not executed in this task. The source checkout is shared and
dirty: prebuilt module/source correspondence is not established, and the saved
relevant diffs are non-atomic observations. No source/module/media copies.

This establishes only the prebuilt software public-call behavior. It does not
validate native Windows, browser/WebGL, game behavior, performance or arbitrary
reference/mask combinations. No native reference run was used. No Boat box was
created: box ID/state/expiry/create/stop receipt are all null. Both native scopes
closed without tracked leaks; emulator locks were process-owned and released.
