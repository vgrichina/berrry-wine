# D3D9 public depth write toggle pixels — 2026-12-04

This is Windows game rendering compatibility in the emulator. One sequence
extends `test/test-d3d9-viewport-triangle-pixels.js`; production WAT and software
GPU files were read only. No production defect was observed.

## Maintained coverage inspected first

The fixture's existing public D16 LESS contract keeps writes enabled for both
draws. `test/test-d3d-software-pipeline.js` checks disabled depth writes through
the private rasterizer API and one color/depth sample. The D3D9 shared POSITIONT
IR and software backend tests inject backend state; `test-d3d9-gps-rt.js` keeps
writes enabled in its public near/far case and uses a recorded renderer oracle.
None supplies an equivalent public x86 write-off/write-on literal whole-target
contract, so the existing tiny fixture was extended.

## Independent oracle

The same 7×6 A8R8G8B8 target, D16 attachment, identity XYZ|DIFFUSE vertices,
viewport (2,1,4,4), opaque DIFFUSE colors and no multisampling are reused.
ZENABLE=1 and ZFUNC=LESS remain unchanged throughout the added sequence:

1. Clear color to `0xff25496d` and depth to 1 in the viewport. The earlier full
   target clear establishes the same background outside it.
2. Set ZWRITEENABLE=0; draw the near triangle at Z=.25, color `0xffca3917`.
3. Set ZWRITEENABLE=1; draw the far triangle at Z=.75, color `0xff176bce`.
4. Draw that same far footprint at Z=.875, distinct green `0xff38b759`.

Every call goes through actual public x86 COM vtables with bounded execution,
HRESULT and stdcall stack checks. LockRect reads all 42 exact ARGB words.
Near screen corners are (2.5,1.5),(5.5,1.5),(2.5,4.25); strict interior is
(3,2),(4,2),(3,3). Far screen corners are (2.5,2.25),(5.5,2.25),(2.5,4.75);
strict interior is (3,3),(4,3),(3,4). The diagonals are respectively
`11*x+12*y=78.5` and `10*x+12*y=85`. Neither contains any integer sample
center; horizontal/vertical edges also avoid centers. Constant depths are
distinct and safely separated after D16 quantization.

The independent literal grid is below: B=background, N=near, F=far.

```
B B B B B B B
B B B B B B B
B B B N N B B
B B B F F B B
B B B F B B B
B B B B B B B
```

Far must overwrite near at (3,3), proving the near depth was not written.
All three far pixels must survive green, proving restored depth writes and
enabled LESS testing affect subsequent occlusion. Always-on writes leave
(3,3) near; permanently disabled writes or testing leave green. Missing near
or far draws also fail the literal grid. The expected array is not computed
from renderer output or a retained capture. This adds one sequence, no matrix.

## Validation and recovery

Run `node test/test-d3d9-viewport-triangle-pixels.js [module.wasm]` under one
normal emulator slot. Focused PASS: 66 public calls including cleanup, six
total ring draws, three clears, four readbacks, zero declines. The added
sequence accounts for three draws and one clear. Locked full build PASS:
`flock /tmp/wine-build.lock bash tools/build.sh`.

Evidence: `scratch/runs/20261204-d3d9-depth-write-toggle-pixels/`. It retains
the exact tested module, input hashes, pixel report, focused/build logs, Git
identity, relevant binary working diffs and owned test/note patches. Recovery
uses Git plus those patches and existing `test/binaries/calc.exe` (PE setup
only; hash recorded). The test never reads scratch evidence. Foreign WIP was
preserved and is not adopted by this change.

Software pixels only: no native display, WebGL, game, browser, download,
performance, worker or Boat claim. Box ID/state/expiry/stop receipt are null.
Owned processes and flock scopes exit and ownership is released on the board.
