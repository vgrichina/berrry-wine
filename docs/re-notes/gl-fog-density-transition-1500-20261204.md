# Public EXP fog density transition (2026-12-04)

Windows 98 emulator guest OpenGL API compatibility only. Production remained
read-only; no emulator defect was demonstrated.

Coverage inspected: `test-gl-matrix-stacks.js` checks density state/defaults;
`test-gl-attrib-stack.js` checks selective attribute restoration;
`test-gl-software-ortho-fog.js` draws linear fog while changing geometry and
samples the center with tolerance. `test-gl-gps-frames.js` checks stream frames
and fallback/depth/stencil/texture behavior, without a fog-density transition.
No equivalent public EXP density A/B/A whole-image case was found.

`test/test-gl-fog-density-transition-1500.js` adds public DLL exports reached
through authored x86 calls, with the WAT software observer (`gps:0`). Geometry
is two fixed quads at eye depths 0 and -0.5 under identity matrices. Only fog
density changes: 0, 32, 0. Mode remains EXP, fog remains enabled, source remains
red with alpha 128/255, and fog color remains blue with alpha zero. The test
contains literal complete 4x2 RGBA images, bottom row first.

For EXP, the factor is exp(-density*abs(eyeZ)). At zero depth it is 1.
At depth -0.5, density zero gives 1 and density 32 gives exp(-16), below
0.000000113. Nearest-byte results are unambiguously red or blue; alpha stays
128. No expected image is generated from the emulator or observer result.

Assertions cover public density/mode/color/enabled queries, exact guarded
output spans, retained earlier images, input/code guards, full caller stack,
stdcall ESP and preserved registers. Cleanup attempts context unbinding and
deletion, DC/window release, DLL unloading and guest allocation release.
Those assertions were authored but **not runtime verified** in the original
1500 task; fresh successor results follow below.

Validation: `node --check test/test-gl-fog-density-transition-1500.js` passed.
The first native supervised focused scope was terminated by its disk guard
at 5,881,044,992 available bytes, below the required 6,000,000,000 bytes.
It produced no test output. Receipt: exit null, SIGTERM, `leaked:false`.
No pixel/ABI/guard/cleanup PASS, focused-test PASS, adjacent-test PASS, build
PASS or defect conclusion is claimed. No runtime retry or build was started.
The new test and this note remain uncommitted WIP; foreign changes are intact.

Evidence: `scratch/runs/20261204-refill-1500-gl-fog-density-transition/`.
Recovery uses the recorded Git HEAD plus relevant binary diff and owned new
file patches. No modules, game media or source trees were copied. No Boat box
was created (ID/state/expiry/create/stop receipt all null).

## Fresh bounded successor (1720)

Adopted the released fixture byte for byte, including its independent literal
oracle; no matrix expansion or production edits. SHA-256:
`fe7f125c295958c9e99546548c9de3478b4e776c72baa97ff783015fc2b72df8`.
The earlier disk-stopped run remains historical, not a current pass.

Fresh `flock /tmp/wine-build.lock bash tools/build.sh` passed. Its 152 compiler
input hashes matched the working tree. Canonical module SHA-256:
`29bb6f7440bebd14fe88c474bb9957f5e76d0f129da7a45b1b12cb751f93d5b8`.

The fresh focused run **failed** (exit 1, no signal, `leaked:false`). The
reported `AggregateError: public object/guest allocation cleanup` contains an
`outputs survive resource retirement` assertion: four dense-fog blue bytes
were 254 instead of the literal 255; their alpha remained 128. The `finally`
cleanup assertion can mask the initial assertion, so this log does not prove
a separate resource-retirement defect. No complete transition, focused ABI,
guard or cleanup PASS is claimed. The failed process scope closed; there was
no focused retry or compatibility-module run.

Fresh adjacent `test-gl-software-ortho-fog.js`, `test-gl-matrix-stacks.js` and
`test-gl-attrib-stack.js` all passed (exit 0, `leaked:false`). The observed
1,889 source/helper hashes and all 152 compiler inputs remained unchanged
through these runs. This failing WIP remains uncommitted:
no staging, commit, pull or push. Production remains read-only and foreign
hunks are preserved. No Windows-reference or performance claim is made.

Evidence: `scratch/runs/20261204-refill-1720-gl-fog-density-transition/`;
logs, native supervisor receipts, Git HEAD/diff, owned new-file patches and
compiler/module hashes support recovery without source/module/media copies.
No Boat box was created (ID/state/expiry/stop receipt all null).

## Bounded rounding correction (1730)

No published successor was found in the board or path history. The 1720
failure above is retained, and the identical density-32 case was not rerun.
Read-only inspection found `$gl_sw_fog_factor` computes a binary32 EXP
factor; `$rast_apply_fog` uses `$d3dim_color_lerp`, whose packed-channel
interpolation truncates after binary32 arithmetic. For density 32 and depth
-0.5, the blue calculation is 254.99996948242188 before truncation, hence
254. The independent analytic nearest-byte contract yields 255. This
explains the mismatch without establishing a Windows/OpenGL conformance
defect or a separate retirement defect.

The bounded correction changes only the dense input from 32 to 64 (and its
comments/label). Both literal whole-image arrays, geometry, queries, guards,
ABI checks and cleanup remain unchanged; the matrix still has three draws.
At depth -0.5, exp(-32) is below 1.27e-14, so the analytic nearest-byte result
remains red 0, blue 255. The blue decrement 255*exp(-32) is below 3.24e-12,
far below half the binary32 spacing below 255 (2^-17); the intermediate
therefore rounds to exactly 255 before byte conversion. At depth zero the
factor remains 1. No observed pixels were used to generate expected data.
Production remains read-only. This transition test does not qualify the
density-32 rounding behavior; its earlier failure remains an open limitation.

Fresh mandatory `flock /tmp/wine-build.lock bash tools/build.sh` passed.
Canonical and compatibility focused runs both passed: 127 public calls each,
three complete literal 4x2 RGBA images, retained outputs, state queries,
input/output/code/stack guards, preserved registers, stdcall ESP and cleanup.
Fresh `test-gl-software-ortho-fog.js`, `test-gl-matrix-stacks.js` and
`test-gl-attrib-stack.js` also passed. All six supervised scopes exited zero
with `leaked:false`. All 152 compiler inputs matched the working tree and the
canonical module remained the same as 1720; compatibility SHA-256:
`1902f5ff3d98ae0c1c69050b9efd1b4660a2feb0c3151dba3b20a78680891dd8`.
These are shared-tree checks, not isolated committed-tree qualification.
A concurrent owner's `lib/audio-worklet-host.js` change is recorded in the
provenance and left untouched.
No Windows-reference, browser GPU, gameplay or performance claim is made.

Evidence: `scratch/runs/20261204-refill-1730-gl-fog-density/`, including
analytic calculations, literal-array/bounded-change review, logs, receipts,
compiler input hashes, exact Git HEAD/diffs and owned new-file patches.
No source/module/media copies or Boat boxes were made
(box ID/state/expiry/stop receipt all null). Only this test and note are
published; foreign WIP is preserved. The 1500 disk stop and 1720 focused
failure remain historical evidence, without being relabeled as passes.
