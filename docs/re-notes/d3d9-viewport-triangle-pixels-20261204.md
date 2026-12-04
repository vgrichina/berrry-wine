# D3D9 nonzero viewport triangle pixels — 2026-12-04

This is visible 3D game rendering compatibility in the Windows emulator.
One maintained fixture, `test/test-d3d9-viewport-triangle-pixels.js`, proves
the public viewport transform with software render-target readback. No
production change was needed.

## Prior coverage boundary

- `test/test-d3d9-viewport-stateblock.js` checks viewport/scissor state,
  validation, recording and Capture/Apply through handler wrappers, without a draw.
- `test/test-d3d9-valid-alpha-blend.js` uses real public x86 COM and complete
  software target expectations, but its vertices are already transformed
  XYZRHW and it does not install a nonzero viewport.
- `test/test-d3d9-scissor-clear-pixels.js` proves literal whole-target pixels
  for scissored Clear, without a triangle or viewport transformation.
- `test/test-d3d9-triangle-edge-native.js` and
  `test/fixtures/d3d9-triangle-edge-cases.js` do include offset viewport and
  changing viewport raster coverage, with an independent complete Boolean
  red-channel mask. They call the backend Device with snapshots, including
  direct shader programs for clip coordinates, rather than public SetViewport,
  ordinary fixed-function XYZ DrawPrimitiveUP and surface LockRect. They do
  not assert complete ARGB words against a distinct preserved background.
- `test/test-d3d9-fixed-position-types.js` compares backend renders across
  encodings against a FLOAT3 render, rather than a literal nonzero viewport
  public-call pixel oracle. POSITIONT coverage tests deliberately bypass the
  viewport transform and cannot prove that transform.

Thus existing coverage did not close the requested public-call and exact
whole-pixel boundary; this fixture adds one case, without a state/format matrix.

## Independent pixel oracle

Public CreateDevice/CreateRenderTarget allocate a lockable 7×6 A8R8G8B8 target.
Public Clear establishes `0xff25496d` in all 42 pixels before SetViewport.
Public WORLD, VIEW and PROJECTION transforms are explicitly identity. FVF is
XYZ + DIFFUSE (`0x42`), lighting/depth/blending/scissor disabled, culling NONE,
all color channels enabled, stage zero selecting diffuse and stage one disabled.
All three vertices have opaque diffuse `0xffca3917` and Z=0.5:

```
(-0.75,  0.75), (0.75, 0.75), (-0.75, -0.625)
```

SetViewport installs X=2, Y=1, Width=4, Height=4, MinZ=0, MaxZ=1.
The independent equations are `screenX=2+(ndcX+1)*2` and
`screenY=1+(1-ndcY)*2`, giving screen corners
(2.5,1.5), (5.5,1.5), (2.5,4.25). Integer pixel centers strictly inside
are exactly (3,2), (4,2), (3,3). The sloping edge is
`11*x+12*y=78.5`; no integer center lies on any edge, so no uncertain
top-left edge tie determines the result. Every expected ARGB word is literal
in the test: three changed, thirteen unchanged elsewhere within the viewport,
and twenty-six unchanged outside it. There is no tolerance or render-derived
expected image.

Using the full target's 7×6 transform and merely clipping to the inset viewport
would paint (2,2), which this oracle requires to remain background. Scissor is
explicitly disabled. Interpreting raw XYZ as screen coordinates would also
fail the three interior expectations. This proves viewport mapping rather
than a transformed XYZRHW or scissor-only result. The triangle is wholly
inside the clip volume; this does not separately exercise a triangle crossing
a viewport/clip boundary.

## Validation and recovery

Run `node test/test-d3d9-viewport-triangle-pixels.js [module.wasm]` under one
`/tmp/wine-emu-slot-{1,2,3}.lock`; the default module is the shipped build.
The optional `D3D9_VIEWPORT_EVIDENCE` directory receives `pixels.json`;
the test never reads retained run evidence. It loads existing
`test/binaries/calc.exe` only to initialize the normal guest PE environment,
not to run a game or use a renderer substitute. Recovery requires that existing
PE input (SHA recorded in evidence), the Git source plus relevant recorded
foreign WIP diff, and `bash tools/build.sh`, or the retained tested module.

Evidence: `scratch/runs/20261204-d3d9-viewport-triangle-pixels/`.
Focused check PASS: 41 public x86 calls including resource release and window
destruction; one real ring draw, one Clear, two readbacks, zero declines.
The locked full build PASS is recorded in `build.log`; module identity and
Git recovery information are recorded in the run's final `result.json`.

The proven output is software LockRect pixel data through public COM vtables
with checked bounded guest returns and stdcall stack cleanup. Native display,
browser/WebGL, original games, depth/stencil, other formats and performance
remain untested. No workers, downloads or Boat boxes were used; box ID, state,
expiry and stop receipt are null. Foreign work was neither edited nor adopted.
