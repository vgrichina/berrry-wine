# Authored OpenGL face and polygon contract, 5276

This is public API compatibility work for the emulator's period OpenGL path.
All PE code and scenes are authored. No original game vertices, textures,
indices, binaries, or runs were used. The SimGolf 5200 aggregate early-cull
count is a coverage limitation, not evidence of incorrect culling. SimGolf,
DR2, and Requiem custody parks and frozen scopes remain unchanged.

## Primary rules and independent oracle

The reference is the [Khronos OpenGL 2.1 specification](https://registry.khronos.org/OpenGL/specs/gl/glspec21.pdf),
sections 2.12 (clipping), 2.14.1 (two-sided lighting), 3.3.1 (points),
3.4.1 (lines), 3.5.1 (polygon orientation/culling), and 3.5.4 (polygon mode).
The convention adjusts the sign of area; front-facing requires strictly
positive adjusted area. Zero area is therefore back-facing with both CW and
CCW. The same classification selects front/back polygon mode and two-sided
material. Invalid facing enums generate INVALID_ENUM without changing state;
these setters inside Begin/End generate INVALID_OPERATION.

`test/test-gl-face-cull-clipping-polygon-contract.js` loads an authored PE
through checked `load_pe`, resolves DLL exports, and executes public x86
stdcall calls. It checks stack, preserved registers, input/code guards, output
guards, and object/allocation cleanup. One independent 512 MiB instance is
used; this is not browser/Worker or TIDs 1..16 qualification.

The pixel oracle contains literal interior/exterior rectangles in a 32x32
viewport. It never imports or evaluates the renderer's area/clip helpers.
For example, the collinear vertices project to (8.25,8.25), (16.25,8.25),
(24.25,8.25). Both conventions must select the back face. The near/far-clipped
collinear scene leaves point positions (12.25,8.25), (16.25,8.25),
(20.25,8.25). Size-one point pixels follow the specified floor rule. Line
assertions allow a three-pixel band away from endpoints; ambiguous exact edge
coverage is excluded. No native edge coverage is guessed.

The family includes both windings, CW/CCW, FRONT/BACK/FRONT_AND_BACK and
enable/disable; identity and mirrored modelview; varying positive homogeneous
W, a perspective matrix, and an eye-plane crossing; triangles and convex
polygons; partial near/far and all side planes, combined near/far clipping,
and fully clipped primitives. Front/back fill/line/point selection checks the
entire clipped rectangle boundary and excludes triangulation diagonals.
State queries, polygon/enable attrib restoration, context isolation, immediate
drawing, COMPILE/COMPILE_AND_EXECUTE setters, geometry-only list playback under
changed state, clipped list geometry, invalid setters, and two-sided material
selection have ordinary pixel controls. All 42 default-off diagnostic fields
stay zero; restored ordinary pixels are asserted again.

## Demonstrated defects and repair

Source stayed read-only until literal baseline failures were retained. Exact
function ownership preceded each repair. Only three functions changed in
`src/09a8g-gl-raster.wat`:

* `gl_period_polygon`: comparing `(area > 0)` with the CCW flag incorrectly
  classified zero area as front-facing for CW. Use strict positive/negative
  comparisons selected by the convention. The baseline lost FRONT-culled
  degenerate point/line pixels and leaked BACK-culled ones.
* `gl_edge_polygon`: the same boolean inversion incorrectly selected the
  front material for zero-area CW point polygons. Select the non-positive or
  non-negative back-face condition as appropriate. The baseline emitted red
  front emission where literal point pixels require green back emission.
* `gl_period_validate`: reject invalid glFrontFace/glCullFace enums and calls
  within Begin/End before list capture and state observers. The baseline
  silently changed valid state: an invalid front setter erased the red
  triangle, and an invalid cull setter exposed the reversed triangle.

No nondegenerate transform/clipping defect was demonstrated. Clipping,
triangulation, `gl_edge_face_area`, and `gl_sw_triangle` remain unchanged.
An initial lighting experiment in `gl_sw_triangle` failed the point witness;
it was restored exactly before the demonstrated boundary-path correction.
There are no speculative depth/alpha/viewport/cull switches or game fixes.

## Validation and retained limits

Evidence: `scratch/runs/gl-face-cull-clipping-polygon-contract-20261213T5276/`.
The final fixture has 556 pixel observations and 10,195 guarded API calls.
The canonical tested module SHA-256 is
`f1fc623e32e62001b4e5636b41fa35f08e7c8042020a764e695903ac3fd5b741`.
Its code is byte-identical to the control after removing only the canonical
`wine-region-layout` custom section. Facts preserve raw source/compiler pins;
Git plus the retained binary diffs recovers the shared tested source view,
including foreign frozen WIP. This does not claim a clean published tree.

Baseline logs retain zero-area cull/mode/material and invalid-setter pixel RED.
Each of the three exact changed-function reversions fails independent pixels.
Four in-memory mutants (front sign, disabled culling, exchanged front/back
modes, and truncated polygon boundary) are also rejected. No mutation is
written into the shared source tree. The first validator-reversion run stopped
on a state query; the later run retains both invalid-setter pixel failures.

Node 24.18.1 locked full builds passed before commit. A later attempted shared
build encountered other workers' changing callback-census producers; six
source-compiling GL suites also initially encountered their transient
process-spawn arity mismatch. These failures are retained and are not GL
semantic results. The tested source view and modules stay explicitly pinned.
After the owning workers refreshed their checks, `stable-window-build` passed
the complete locked build. The full authored fixture also passed on its module
`cc484b30b1fce3247751d0c82834f2e65668ea3ff5de2bac643b934c876191a9`.
All 160 raw WAT input pins matched the retained shared diff at capture time;
foreign work is included in that module and excluded from this commit.

Seventeen of eighteen existing suites pass: front-face restoration, both-face
culling, polygon mode 1417, polygon offset, list matrix isolation, period
server state, display lists, user clip planes, immediate and queued fragment
composition, context copy, software raster/lines/multitexture/ortho-fog,
texture copy/readback, and fragment provenance. The six source-compiling
suites were rerun against the exact candidate view recovered in memory from
Git plus `variant-relevant.diff`, with all 160 raw input hashes verified and
the uninstrumented compile byte-matching the control. Their original test
assertions and extra exports are preserved. An initial run-owned adapter
incorrectly replaced context-copy's custom module, causing a missing-export
failure; that scope closed, and a fresh corrected adapter run passed. This
adapter failure is retained, not counted as a renderer regression.

The existing front/back polygon-mode transition 1500 suite fails its first
exact-edge assertion on both baseline and candidate: the same actual buffer
hash `baefdc8600786d38707ee9d96e539e5ccd0622dc3d10e0752af4acaf15aafb13`,
the same expected hash, and 26 differing bytes. The assertion and renderer
edge behavior were left intact. No all-suites-green claim is made.

Early authored fixture versions attempted PushAttrib/PopAttrib inside a
compiled display list and hit the existing unsupported-command trap. Final
coverage exercises attribute save/restore outside lists around list playback;
compiling attribute-stack operations remains unqualified. An early invalid
inside-Begin baseline also trapped during cleanup; it is retained as a failed
scope, not used as the independent pixel proof. Later clean baseline runs
demonstrate the repaired enum/pixel defects, and the repaired inside-Begin
controls pass. All finite native scopes and resource closure are recorded in
the run receipts/result; no box was created (box identity/state/expiry/stop
receipt are null). No native Windows parity, game/art parity, black-terrain
cause, performance, or original-run claim is made.
