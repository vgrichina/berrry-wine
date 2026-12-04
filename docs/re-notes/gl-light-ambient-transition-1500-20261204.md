# Global light-model ambient transition, 2026-12-04

Windows 98 emulator OpenGL compatibility engineering. Production remained
read-only; no defect was demonstrated and no repair was attempted.

Inspection found ambient defaults/queries in `test-gl-matrix-stacks.js` and
`test-gl-matrix-observer.js`, DLT1 serialization in `test-gl-dlt1-lighting.js`,
attribute restore in `test-gl-attrib-stack.js`, diffuse lighting in
`test-gl-software-raster.js`, and material-driven ambient cases in
`test-gl-period-server-state.js`. None supplies a fixed-material global ambient
A/B/A transition with literal whole RGBA images. Adjacent public transition
tests were also inspected.

The adopted `test/test-gl-light-ambient-transition-1500.js` is now validated.
It resolves exports publicly and calls them through authored x86 stubs on one
4x2 WGL drawable. Three identical point draws change only global ambient
from (1,0,1,.25) to (0,1,0,.75) and back. Front material ambient is
(1,.5,.25,.5), back ambient is distinct, diffuse alpha is .5; light ambient,
diffuse and specular RGB and material emission RGB are zero. Intended point
RGBA is (255,0,64,128), (0,128,0,128), then the first value again. Seven
literal blue background pixels establish unchanged coverage. Material and
light queries, all input/output guards, full caller stack, callee-saved
registers, stdcall cleanup and public object retirement all passed execution.

Historical attempt (1500): syntax passed, but the one focused invocation was
immediately terminated by the native supervisor's disk
guard at 5,868,044,288 bytes free on /home, below the required 6,000,000,000.
No test output or runtime assertions were observed. Receipt reports SIGTERM
and no tracked leaked processes. No runtime retry, build, commit, pull or push
was attempted then. Both files were released uncommitted. No unrelated cleanup
was authorized.

Evidence: `scratch/runs/20261204-refill-1500-gl-light-ambient-transition/`.
The whole-task disk floor was not maintained. No Boat box was created:
ID/state/expiry/create/stop receipt are all null. No workers were spawned.

## Fresh completion (1722)

The released fixture and independent literal oracle were adopted byte for byte,
without another fixture or a larger matrix. Fixture SHA-256:
`a0bb80a2bae9861a587d80954e289adc588a25a26755f50894f06e2e2d378fb9`.
Production stayed read-only and foreign work was preserved.

Fresh `flock /tmp/wine-build.lock bash tools/build.sh` passed. Focused runs on
both `build/wine-assembly.wasm` and `build/wine-assembly.compat.wasm` passed:
139 public calls each, three literal whole 4x2 RGBA images, material/light
queries, guards, caller stack, callee-saved registers, stdcall cleanup and
context/DC/window/DLL/allocation retirement. Adjacent tests passed:
`test-gl-period-server-state.js`, `test-opengl-integer-light-material-fog.js`
(299 checks), and `test-opengl-light-material-query.js` (469 checks).

Tested canonical module SHA-256:
`29bb6f7440bebd14fe88c474bb9957f5e76d0f129da7a45b1b12cb751f93d5b8`;
compatibility module:
`1902f5ff3d98ae0c1c69050b9efd1b4660a2feb0c3151dba3b20a78680891dd8`.
All 152 compiler-input hashes matched at validation closure. Six supervised
scopes exited zero without tracked leaks. The board watcher closed; no
workers or Boat boxes were created (ID/state/expiry/stop receipt all null).
The sampled minimum free space was 6,443,106,304 bytes, above 6 GB; sampling
does not establish a continuous whole-task floor. This establishes emulator
regression coverage, with no performance or Windows-reference claim.

Fresh evidence: `scratch/runs/20261204-refill-next-gl-light-ambient-finish-1722/`;
`result.json` is written last after publication and resource closure. The
earlier disk-stopped run remains historical evidence, not a successful check.
