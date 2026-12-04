# GL_NORMALIZE with nonuniform MODELVIEW — 2026-12-04

## Finished in the authorized 17:30 refill

Adopted the released fixture byte-for-byte, including its independent literal
whole-frame oracle and existing three-draw matrix. No equivalent published
successor was found in the board or path history. Production stayed read-only;
no implementation defect was reproduced.

Fresh `flock /tmp/wine-build.lock bash tools/build.sh` passed, followed by
`node test/test-gl-normalize-scale-transition-1431.js` on both canonical and
compatibility modules (the latter supplied as `build/wine-assembly.compat.wasm`).
Each completed 98 public calls and all three literal 4x2 RGBA comparisons:
(204,102,51,255), (128,64,32,255), then (204,102,51,255). Complete output,
current-normal, input/code and caller-stack guards, resolved export identities,
stdcall cleanup, preserved registers and public object/guest allocation teardown
all passed. Fresh adjacent light-position/modelview-capture (84 calls), typed
normal family (147 checks) and integer-light/material/fog (299 checks) passed.

Evidence: `scratch/runs/20261204-refill-1730-gl-normalize-scale/`. The build's
152 compiler input hashes matched the working source; observed source hashes
remained unchanged across testing. All six supervised scopes exited zero with
`leaked:false`. Disk samples stayed above 6,000,000,000 bytes; sampling does not
prove free space between samples. No emulator lock was held during the build.
No workers, source/module/media copies, browser, original-game route or Boat box
were created. Box ID/state/expiry/stop receipt are null. These are emulator
software-path regression results, with no performance or Windows-reference claim.

## Historical 14:31 attempt (not a success)

Stopped on the disk prerequisite. Production remained read-only; no defect was
reproduced. The proposed test remained **uncommitted, unverified WIP** at
`test/test-gl-normalize-scale-transition-1431.js`. Syntax checking passed, but
there is no runtime, pixel, ABI, cleanup, or build PASS.

Public-suite inspection found related coverage, rather than the combined case:
`test-opengl-typed-normal-family.js` tests enabled/disabled/TRANSFORM_BIT-restored
lighting at identity, then separately tests disabled normalization under scale
(1,1,2), reading one pixel. `test-opengl-raster-position-family.js` checks scaled
raster-position lighting and normalization, rather than an ordinary draw.
`test-opengl-integer-light-material-fog.js` enables normalization for independent
lighting cases. The recent light-position/modelview-capture test supplies the
public x86 fixture/ABI pattern, but tests captured light direction.

The [glNormal3f contract](https://learn.microsoft.com/en-us/windows/win32/opengl/glnormal3f)
defines normalization after transformation, initially disabled.
[glPushAttrib](https://learn.microsoft.com/en-us/windows/win32/opengl/glpushattrib)
includes GL_NORMALIZE in GL_TRANSFORM_BIT. The proposed test keeps MODELVIEW
diag(2,1,4,1), normal (.75,0,2), and a white +Z directional light fixed across
three 4x2 draws: enabled, disabled within GL_TRANSFORM_BIT, and restored by pop.
Its independent inverse-transpose calculation gives (3/8,0,1/2), length 5/8,
and diffuse dot 4/5 enabled or 1/2 disabled. With material (1,1/2,1/4,1) and
zero ambient/specular/emission, expected RGBA8 is (204,102,51,255), then
(128,64,32,255), then (204,102,51,255). These are literal whole-frame oracles.
The WIP also checks complete readback/current-normal buffers and guards,
resolved public export identity, x86 stdcall stack cleanup, preserved registers,
immutable inputs/code, and public context/DC/window/DLL teardown. These are
intended assertions, not observed passes.

Evidence: `scratch/runs/20261204-refill-1431-gl-normalize-scale-transition/`.
The native supervisor terminated the first test scope with SIGTERM on its first
disk sample: **5,992,869,888 bytes**, below the owner's **6,000,000,000-byte**
floor. Its test output was empty; receipt reports `leaked:false` for tracked
process identities. The scope was closed, with no retry, adjacent runtime, or
build. Subsequent free space recovered; that does not establish that the floor
was maintained throughout this task. No production changes, module/media/source
copies, workers, browser, or Boat box were created. Box ID/state/expiry/create/
stop receipt are all null. At that time only this note was published; the test needed a future
explicitly authorized task before execution or code publication.
