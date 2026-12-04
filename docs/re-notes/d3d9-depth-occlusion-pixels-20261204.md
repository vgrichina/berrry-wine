# D3D9 ordinary depth occlusion pixels — 2026-12-04

This is Windows game rendering compatibility in the emulator. The existing
`test/test-d3d9-viewport-triangle-pixels.js` now includes one public x86 COM
depth contract. No production defect was observed or production code changed.

## Existing coverage boundary

`test/test-d3d9-depth-release.js` tests real x86 Release/Reset, binding ownership
and shared depth identities, without triangle pixels; setup uses handler and
private depth wrappers. `test/test-d3d9-shared-positiont-ir.js` has near/far
pixel checks but calls the backend Device with explicit snapshot state and a
fragment allocator. `test/test-d3d9-software-backend.js` likewise supplies state
directly, including line-depth rejection and blending cases.

`test/test-d3d9-gps-rt.js` already allocates a public render target and depth
surface, draws near red then far blue, and reads LockRect. Its complete-pixel
expectation is a recorded old-software-renderer oracle (`rt.json`), rather than
independent literal geometry expectations; it also leaves ZFUNC implicit.
It therefore does not close this particular requested contract. The viewport
fixture already supplies the tiny bounded x86 vtable caller, allocated target
and literal whole-target oracle, so it was extended rather than duplicated.

## One independent depth oracle

The original viewport case remains intact. Its same public 7×6 A8R8G8B8 target
gets a public CreateDepthStencilSurface D16 (format 80), no multisampling,
and SetDepthStencilSurface. Public render states explicitly select ZENABLE=1,
ZWRITEENABLE=1 and ZFUNC=LESS (2). Clear flags TARGET|ZBUFFER establish
background `0xff25496d` and depth 1 in the active viewport. The earlier full
target clear established background outside that viewport. Blending, alpha
test, lighting and scissor remain disabled; SetTexture(0,NULL) plus stage-zero
SELECTARG1 DIFFUSE/stage-one disabled exclude texture sampling.

WORLD/VIEW/PROJECTION are identity, FVF is XYZ|DIFFUSE, culling is NONE,
color mask is all channels, viewport is (2,1,4,4), depth range [0,1].
BeginScene/DrawPrimitiveUP/EndScene run via actual public COM vtables with
bounded guest returns and stdcall stack checks. The near opaque triangle at
constant Z=0.25 has screen corners (2.5,1.5),(5.5,1.5),(2.5,4.25), and paints
exactly (3,2),(4,2),(3,3) with `0xffca3917`.

The second opaque triangle at constant Z=0.75 has screen corners
(2.5,2.25),(5.5,2.25),(2.5,4.75), derived from XYZ coordinates
(-0.75,0.375),(0.75,0.375),(-0.75,-0.875). Its strict integer-center interior
is (3,3),(4,3),(3,4). Its diagonal is `10*x+12*y=85`; the left side is always
even at integer centers, so no center ties that edge. Horizontal and vertical
edges also avoid integer centers. All vertices stay inside the clip volume.
The near diagonal is `11*x+12*y=78.5`, likewise without integer-center ties.

The literal LockRect oracle requires all 42 exact ARGB words: three near
pixels, two exposed far pixels `0xff176bce`, and 37 unchanged background
pixels. Painter ordering, disabled depth, disabled depth writes or an ALWAYS
comparison would replace (3,3) with far color and fail. Omitting/rejecting the
far draw would lose its two exposed pixels and fail. Thus no extra no-depth
control is needed. There is no render-derived expectation or private depth
state injection. This proves one ordinary LESS occlusion decision, not a
comparison/stencil/format matrix.

Source path: `src/09akg-d3d9-gps.wat` lowers public render states to GpsRaster;
`lib/gpu-stream-software.js` decodes depth attachment and raster state;
`lib/d3d9-software-backend.js` passes depth-enable/write bits, comparator and
attachment into the native software rasterizer in `src/09ah-d3d-software.wat`.

## Validation and recovery

Evidence is `scratch/runs/20261204-d3d9-depth-occlusion-pixels/`. Focused run
PASS: 56 public x86 calls including cleanup; three total ring draws (one old
viewport draw plus two depth draws), two clears, three readbacks, zero declines.
Locked full build PASS is retained in `build.log`; `pixels.json` records both
literal outputs and module identity. Run under one emulator slot:

```
node test/test-d3d9-viewport-triangle-pixels.js [module.wasm]
```

`D3D9_VIEWPORT_EVIDENCE` optionally writes pixels.json; the test does not read
retained evidence. Recovery uses the recorded Git commit, relevant binary
working diff, existing `test/binaries/calc.exe` (only PE initialization; SHA
recorded), and retained tested.wasm or the normal build recipe. Foreign
production and runner WIP was preserved and is not part of this commit.

No games, browser, downloads, performance runs, workers or Boat boxes were
used. Native display/WebGL, original-game behavior and stencil are untested.
Box ID, state, expiry and stop receipt are null. Owned execution scopes exit
and release their flock slots; ownership is released on the board.
