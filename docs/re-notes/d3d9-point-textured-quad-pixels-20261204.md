# Public D3D9 point-textured quad pixels — 2026-12-04

One emulator compatibility regression: `test/test-d3d9-point-textured-quad-pixels.js`.
Run `node test/test-d3d9-point-textured-quad-pixels.js` after the normal build.
An optional first argument selects a retained shipped module. No test reads a
run directory unless its caller explicitly supplies that module path.

## Existing coverage inspected

- `test-d3d9-clockwise-cull-pixels.js` has literal whole-target coverage of
  untextured triangles. `test-d3d9-valid-alpha-blend.js` checks whole-target
  blend equations, also using diffuse color without a texture.
- `test-d3d9-textures.js` tests storage, formats and locks using extra WAT
  exports. `test-d3d9-texture-generation.js` checks an internal generation
  counter. Neither checks public COM texture creation through literal draw pixels.
- `test-d3d9-software-mips.js` checks constant-color mip levels through the
  software Device adapter directly, without public COM creation or locks.
- `test-d3d9-gps-cpu.js` case D uses a public 2x2 texture and a quad, but tests
  missing-coordinate equivalence against another draw. Its final assertions
  compare rendered frames, including a historical renderer fixture.
  `test-d3d9-gps-projected.js` likewise compares projected and equivalent draws.
  `test/helpers/d3d9-gps-session.js` supplies a public-call harness, not an oracle.

No equivalent public COM, four-texel, literal whole-target case was found.

## Fixed inputs and independent literal oracle

The shipped compiled module executes generated x86 `CALL [vtable+slot*4]`
instructions. Every call checks return completion and stdcall stack cleanup.
The existing calc PE supplies loader context only; its application code is
never run. Normal public APIs create the window, device, managed one-level
2x2 A8R8G8B8 texture and lockable 8x8 A8R8G8B8 target. Texture LockRect's
returned pitch and pointer govern four writes, followed by UnlockRect and
SetTexture. GetTexture/GetLevelDesc and stage/sampler readbacks are checked.

Texture row zero is `ffe13219 ff27bd51`; row one is `ff315fd9 ffe6c823`.
All colors are distinct and opaque. Stage zero selects TEXTURE for RGB and
alpha; stage one is disabled. Min/mag are POINT, mip filtering NONE, U/V
CLAMP. Depth, alpha test, blending, culling, lighting, fog and sRGB are disabled.
There are no application shaders. Identity world/view/projection and XYZ|TEX1
vertices produce two triangles spanning target corners (.5,.5), (6.5,.5),
(6.5,4.5), (.5,4.5). All coordinates are exact binary fractions.

At integer D3D9 pixel centers, coverage is x=1..6 and y=1..4. UV endpoints
are -.25 and 1.25. Therefore u=(x-.5)/4-.25 gives
{-1/8,1/8,3/8,5/8,7/8,9/8}; v=3*(y-.5)/8-.25 gives
{-1/16,5/16,11/16,17/16}. POINT+CLAMP selects columns 000111 and rows 0011.
This also exercises out-of-range clamping. No sample has coordinate .5.
Outer edges are half-integers and the shared diagonal is 2x-3y+.5=0,
which contains no integer sample. No edge or rounding tolerance is needed.

The expected image is written literally in the test: background in row 0;
background, three red, three green, background in rows 1 and 2;
background, three blue, three yellow, background in rows 3 and 4;
all background in rows 5..7. It checks every ARGB word, including 40 preserved
background pixels, against this independent geometry/UV derivation. It never
generates the expected image from renderer output or a second draw.

## Validation and limits

Evidence: `scratch/runs/20261204-d3d9-point-textured-quad-pixels/`.
Focused execution passed: 70 public calls, one draw containing two triangles,
one texture upload, one clear, two target readbacks, zero declines. All 64
literal pixels match exactly. Texture and target releases return zero after
unbinding/restoring the backbuffer; device, parent and window are released.
The process exits normally under an independent 45-second timeout with one
weighted emulator slot, and its closure is awaited. The required full build
uses `flock /tmp/wine-build.lock bash tools/build.sh`.

Production files and existing tests are read-only; no defect or production
repair was needed. Shared foreign WIP is preserved and recorded in the run's
binary diff. This proves software rendering pixels through the public x86 COM
route only. Native Windows, WebGL, browsers, display presentation, games and
performance are untested. No Boat box was created (ID, state, expiry and stop
receipt are all null).
