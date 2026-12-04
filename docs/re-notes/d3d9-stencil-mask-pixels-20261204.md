# Public D3D9 stencil mask pixels — 2026-12-04

Run: `scratch/runs/20261204-d3d9-stencil-mask-pixels/`.
Test: `node test/test-d3d9-stencil-mask-pixels.js [module.wasm]`.

Rendering compatibility for original guest games. No game disassembly,
input tracing, guest patching, Windows/Wine reference execution, browser,
download, Boat box, or performance run was needed. Production was read-only;
the test passes without a stencil implementation change.

## Existing coverage and primary contract

Reviewed `test-d3d9-viewport-triangle-pixels.js`, `test-d3d9-gps-rt.js`,
`test-d3d9-scissor.js`, `test-d3d9-software-backend.js`,
`test-d3d-software-pipeline.js`, and `test-gpu-stream-software.js`.
The viewport fixture exercises public compiled-x86 XYZ/depth drawing; GPS RT
uses the control-session helper. Existing stencil tests set backend draw state
directly, bind native stencil descriptors, or submit ring clear/readback packets.
The test-tree stencil search found no equivalent compiled-public-COM two-pass
whole-target literal mask case before this addition.

Microsoft's [render-state definitions](https://learn.microsoft.com/en-us/windows/win32/direct3d9/d3drenderstatetype)
specify the masked reference comparison and stencil pass operation.
[Stencil operations](https://learn.microsoft.com/en-us/windows/win32/direct3d9/d3dstencilop)
define REPLACE as storing the reference and KEEP as preserving the entry.
[Stencil techniques](https://learn.microsoft.com/en-us/windows/win32/direct3d9/stencil-buffer-techniques)
describe rejecting target writes when the comparison fails.
These contracts and the supplied geometry determine the oracle; no renderer
output or historical emulator frame is used to calculate expected pixels.

## One fixture

The existing local `calc.exe` supplies PE loader context only; none of its
application code runs. Authored x86 calls each published COM vtable thunk via
the normal interpreter. Every call checks bounded return, exact stdcall/outer
stack positions, and sentinel EBX/ESI/EDI/EBP values. All HRESULT methods must
return exactly D3D_OK. Final public Release counts and DestroyWindow are checked.
There are 63 checked calls including window setup and cleanup.

Public CreateRenderTarget creates a lockable 7×6 A8R8G8B8 target;
CreateDepthStencilSurface creates matching D24S8. SetRenderTarget,
SetDepthStencilSurface, SetViewport, SetTransform, SetFVF, SetRenderState,
SetTextureStageState, SetTexture and DrawPrimitiveUP perform the setup/draws.
No private state helper or backend draw packet is used. Readback uses public
LockRect/UnlockRect and the returned pitch, checking every target pixel.

Clear initializes color `B=0xff25496d`, stencil zero, and depth zero.
ZENABLE and ZWRITEENABLE are explicitly zero; LESS is explicitly selected,
so accidentally enabled depth testing would reject the z=.5 draws.
Alpha test, blending, fog, lighting, scissor and two-sided stencil are disabled.
XYZ+DIFFUSE vertices use identity world/view/projection and a full viewport.

Pass one sets ALWAYS, REPLACE, reference 1, read/write masks 255,
FAIL/ZFAIL KEEP, and COLORWRITEENABLE zero. Its red triangle maps to
(1.5,1.5), (5.5,1.5), (1.5,4.25). Its strict integer samples are
(2,2), (3,2), (4,2), (2,3), (3,3): an asymmetric 3+2 footprint.
The diagonal is `11*x+16*y=84.5`; no integer sample is on an edge.
All 42 readback colors must still equal B after this pass.

Pass two restores all color channels, changes FUNC to EQUAL and PASS to KEEP,
and draws green `C=0xff38b759` with the same reference 1. The larger triangle
maps to (.5,.5), (6.5,.5), (.5,5.25). Its diagonal is
`19*x+24*y=135.5`, also free of integer edge ties. Its 14 covered samples
contain the five mask pixels plus nine that must be rejected. The remaining
28 samples lie outside the larger triangle. Float32 rounding is far below the
nearest sample-edge distance. The literal final rows are:

```text
B B B B B B B
B B B B B B B
B B C C C B B
B B C C B B B
B B B B B B B
B B B B B B B
```

## Validation and limits

Mandatory `flock /tmp/wine-build.lock bash tools/build.sh` passed.
The pinned module SHA-256 is
`e75599743be98f2c16d2b48c24f4e74ce54c7e9e5e027614ae45531c739022a6`.
Compiler facts match all 152 recorded inputs. The tested tree revision is
`f722320506de4a5251e104eac7d1b8254ce65912` plus the retained relevant foreign
binary Git diff. Source/host hashes did not change during the validation suite.
The D3D9 software/ring/stencil implementation files have no working-tree diff;
foreign general host, audio, DirectDraw and WebGL WIP was preserved and excluded
from this commit. No foreign stencil or alpha repair is required by this test.

Passing focused tests: viewport-triangle-pixels (including depth occlusion and
depth-write toggle), scissor-triangle-pixels, d3d9-scissor,
d3d9-software-backend, d3d-software-pipeline (375 cases), and
gpu-stream-software. The final five-pixel fixture passed with two draws, one
clear, three readbacks, and zero declines. An initial three-pixel mask also
passed; it was widened before final validation to give an asymmetric pixel
footprint. Both reports/logs are retained, and only the five-pixel test is saved.

Each emulator process had one free global slot lock, finite native supervision
and a 6 GB disk guard. All scopes exited successfully without tracked leaks.
Evidence includes exact revisions, relevant foreign diffs, compiler input facts,
the tested module, owned new-file patches, logs, receipts and final pixels;
`result.json` is written last. No box was created: box ID/state/expiry/stop
receipt are all null.

This proves only this software public-COM D24S8 masking case. Native Windows,
WebGL, browser display and guest games remain untested. KEEP is requested on
the final draw; stencil persistence after that draw is not separately read.
This is not a stencil-operation or format matrix.
