# Public D3D9 viewport Capture/change/Apply depth competition

This Windows 98 emulator compatibility investigation found no production defect.
Production stayed read-only, including foreign WIP in `src/09ae-d3d9-resources.wat`.
Evidence: `scratch/runs/20261204-refill-1355-d3d9-stateblock-viewport-depthrange/`.

Inspected before adding coverage: `test-d3d9-stateblocks.js`,
`test-d3d9-viewport-stateblock.js`, `test-d3d9-shared-viewport.js`,
`test-d3d9-viewport-triangle-pixels.js`, `test-d3d9-viewport-depth-range-1308.js`,
`test-d3d9-target-viewport-reset.js`, and the recent texture-stateblock tests.
Existing viewport stateblock tests assert getters; existing depth-range pixels
change the viewport directly. None combines captured viewport restoration with
literal placement and depth competition, so the new test is one combined scene.

Contract references:

- [Capture](https://learn.microsoft.com/en-us/windows/win32/api/d3d9/nf-d3d9-idirect3dstateblock9-capture)
  refreshes values of selected states, without adding other states.
- [Apply](https://learn.microsoft.com/en-us/windows/win32/api/d3d9/nf-d3d9-idirect3dstateblock9-apply)
  restores the saved state to the device.
- [Viewports and clipping](https://learn.microsoft.com/en-us/windows/win32/direct3d9/viewports-and-clipping)
  defines viewport placement and depth scaling, rather than clipping by MinZ/MaxZ.

The public x86 COM test records only a full-target viewport, then sets and
Captures A = (2,1,4,4,.125,.625). It renders A, changes to
B = (1,2,4,4,.5,1), and finally Applies the block from B and renders A again.
Every frame clears the full 7x6 A8R8G8B8/D16 target and draws a red competitor
at depth .5625. Blue has guest Z=.75: A maps it to .5, B maps it to .875.
With LESS, A produces three blue pixels; B moves blue down/left, producing two
blue pixels and preserving red at the shared pixel. All 42 pixels per frame
are checked against literal arrays, independently of getters and rasterizer
implementation. Restoring only MinZ produces .78125; restoring only MaxZ
produces .59375. Both lose against red, distinguishing both endpoint restores.

The test uses the ordinary prebuilt module, generated tiny PE loader, public
LoadLibrary/GetProcAddress entry points and published COM slots. It checks full
output allocation guards, all six getter words, input payload immutability,
x86 code and stack guards, argument preservation, stdcall ESP, nonvolatile
registers and released guest spans. Cleanup uses public UnlockRect, EndScene,
Release, depth unbinding, backbuffer restoration, DestroyWindow, FreeLibrary,
then frees test allocations. No private state writes or production repair.

The initial run passed 89 calls, six draws, three clears and zero declines.
It preceded the final strengthening that explicitly reinstalls B immediately
before Apply and checks the whole presentation-parameter allocation. Final
validation passed 91 calls, six draws, three clears and zero declines, with
public cleanup complete. The locked full build passed; adjacent public
depth-range and shared-viewport stateblock tests also passed. All four native
scopes exited zero with `leaked:false`; the tested module SHA-256 was
`23af183798377320dd476597d208cf6ff9da134929b54df8ec4ad20b757b97de`.
Exact publication results and provenance limitations are recorded in result.json.

Scope: software GPS executor only. No native Windows reference, browser,
WebGL, original game, stencil, multisampling, or performance claim. No Boat
box was created (ID, state, expiry, create and stop receipts are null).
