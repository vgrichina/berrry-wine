# D3D9 ordinary scissored color Clear pixels, 2026-12-04

Windows game rendering compatibility engineering. Run evidence:
`scratch/runs/20261204-d3d9-scissor-clear-pixels/`.

Maintained coverage inspected before editing: `test/test-d3d9-viewport-stateblock.js:59`
through its final assertions tests scissor getters, validation and state-block
Capture/Apply, without rendering. `test/test-d3d9-scissor.js:10` onward tests
software Device draw coverage with a draw snapshot scissor, not public COM
Clear. `test/test-d3d9-gps-rt.js` and `test/test-d3d9-gps-lockrect.js` have public
Clear/readback coverage but no SetScissorRect/SCISSORTESTENABLE case. The WebGL
stream scenario has lower-level clipped clears, not public D3D9 handler calls.
No equivalent maintained public-handler Clear pixel assertion was found.

Added only `test/test-d3d9-scissor-clear-pixels.js`. It loads the shipped module
and uses real x86 calls through published COM vtables to create a device and a
lockable 5x4 A8R8G8B8 render target. Existing local `calc.exe` initializes the
PE loader; its entrypoint is never run. No game, download or reference Wine.
The caller also checks bounded return and stdcall stack cleanup.

One fixture, no matrix: Clear the target to `0xff25496d`, verify all 20 pixels,
set scissor `[1,1,4,3]`, enable render state 174, then Clear to `0xffca3917`.
Public LockRect readback compares all 20 ARGB words against a literal row
layout: six inside pixels change and fourteen outside pixels remain unchanged.
Disable state 174 while retaining the rectangle, Clear to `0xff315f97`, and
check all 20 pixels again. All checks passed in one bounded execution (25 public
calls, three production ring Clears, three readbacks, zero declines).

Production path: `src/09ad-handlers-d3d9.wat` public
`handle_IDirect3DDevice9_Clear` calls `d9g_clear_call`; in
`src/09akg-d3d9-gps.wat`, `d9g_clear_lower` intersects viewport/scissor and emits
GpsClear to the real software executor. No replacement renderer or helper-only
rendering assertion. No production defect was demonstrated; no production
source was changed or adopted from foreign WIP.

Proof boundary: ordinary color-only Clear, full default viewport, Count=0,
non-multisampled 32-bit software target and guest-visible LockRect pixels.
No claim about WebGL, screen presentation, games, depth/stencil, explicit Clear
rectangles, state-block rendering or other formats.

Validation: `timeout 90s flock /tmp/wine-emu-slot-1.lock ... node
test/test-d3d9-scissor-clear-pixels.js <retained-module>` passed. The retained
module SHA-256 is
`356b5c1cee17c3ad04a77a12168729462209d26d760bb208dea67abf04dd1287`.
The required `flock /tmp/wine-build.lock bash tools/build.sh` gate is recorded in
`build.log`. Source recovery uses the recorded base commit plus relevant binary
diff, with the owned new-file patch retained; the exact tested module is retained
because the shared checkout includes foreign uncommitted source. Runtime logs
and `pixels.json` are in the run folder. No Boat box: ID, state, expiry and stop
receipt are all null. All execution is finite; locks release on process exit.
