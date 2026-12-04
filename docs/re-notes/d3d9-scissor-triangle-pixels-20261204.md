# D3D9 ordinary triangle scissor pixels — 2026-12-04

Guest graphics compatibility for original games inside Wine Assembly. No game
code executes: calc.exe supplies PE loader context for the public COM fixture.

## Coverage gap and regression

The existing viewport triangle, clockwise cull and point-textured quad fixtures
exercise public compiled x86 COM drawing, but leave scissoring disabled.
`test-d3d9-scissor-clear-pixels.js` exercises public Clear, not drawing.
`test-d3d9-scissor.js` covers private Device triangle/line/point scissoring with
expected pixels derived from an unscissored backend render. None covers this
public whole-target literal triangle case; no duplicate test was added.

`test/test-d3d9-scissor-triangle-pixels.js` allocates a 7×6 A8R8G8B8 target,
installs identity transforms and a full-target viewport, then draws one XYZ +
DIFFUSE triangle using actual x86 calls through the published device vtable.
Every call checks bounded return and stdcall stack cleanup; HRESULT methods
must return D3D_OK. SetScissorRect, SetRenderState and DrawPrimitiveUP are
slots 75, 57 and 83; public getters also confirm the rectangle and enable state.

The independently selected screen corners are (0.5,0.5), (6.5,0.5),
(0.5,5.25). Integer pixel centers inside the triangle are x=1..5 at y=1,
x=1..4 at y=2, x=1..3 at y=3 and x=1..2 at y=4. Its diagonal is
19x+24y=135.5; no integer sample lies on any edge, and float32 input rounding
cannot change membership. Expected images are literal arrays, never renderer
output or a replacement rasterizer.

With scissor [2,1,4,4), six red samples survive: x=2,3 at y=1,2,3. All other
36 pixels retain the distinct baseline color. Disabling only SCISSORTESTENABLE
and drawing the same triangle green exposes all fourteen triangle pixels;
the other 28 remain baseline. There is no intervening Clear to hide damage.
Both complete images are compared through public surface LockRect/UnlockRect.

## Result and scope

PASS without a production change: 53 public x86 calls, two GPU-stream draws,
one baseline Clear, three readbacks, zero declines. This proves software
executor pixels through the real compiled producer and native WAT rasterizer.
It does not prove browser/WebGL, native Windows, display presentation or games.
Read-only inspection covered the GPU stream contract, software `_nativeState`,
WebGL draw scissor conversion, and public WAT scissor handlers.

Validation: new regression, scissor Clear, private software scissor, viewport
triangle, clockwise cull, point-textured quad, viewport stateblock and target
viewport reset; mandatory `flock /tmp/wine-build.lock bash tools/build.sh`.
Commands and outcomes are retained in
`scratch/runs/20261204-d3d9-scissor-triangle-pixels/`; `result.json` is written
last. The shared tree contains foreign changes, recorded as binary diffs with
build facts and module hashes. The scissor producer/software rasterizer files
were unchanged; unrelated foreign WIP was preserved and is excluded from the
owned-path commit. No Boat box was created (ID, state, expiry, stop receipt:
null). One weighted emulator slot at a time; finite process deadlines.
