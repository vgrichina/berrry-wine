# Front/back polygon boundary oracle, 5296

Authored public OpenGL emulator rendering compatibility only. No original
binaries, game/private data, Wine, Windows reference, security analysis,
browser, actual Worker, performance or deployment work. Production source is
unchanged, including all 5276 facing/material/invalid-setter repairs and 5288
compiled server attributes. The unrelated native Full-MAT2, glyph rotation and
SimGolf black-terrain questions remain unresolved. Frozen scopes and custody
parks are untouched.

## Reproduction and root cause

Evidence: `scratch/runs/gl-polygon-mode-literal-edge-contract-20261213T5296/`.
Before edits, the canonical 1500 fixture fails its first comparison with
exactly the retained 5276 result: 26 differing bytes, full guarded-buffer
SHA-256 `baefdc8600786d38707ee9d96e539e5ccd0622dc3d10e0752af4acaf15aafb13`.
The 512 pixel bytes alone hash to
`df034a29713cf166ab29fea32c2ac8a24c991ca1a8c3e824b5eb9bda57917e3f`.
The distinction matters: the historical hash includes the 32 guard bytes.

Every differing pixel has alpha 255 and red 0. Only its green/blue channels
exchange 0 and 255. Coordinates below are bottom-up glReadPixels indices:

| Coordinates | Old ideal expectation | Actual | Pixel role |
| --- | --- | --- | --- |
| (9,0) | blue | green | beginning of upward vertical edge |
| (10,0)..(14,0) | blue | green | right-to-left horizontal edge |
| (10,1)..(12,1) | green | blue | ideal horizontal edge, absent on this row |
| (11,2) | blue | green | shifted diagonal |
| (10,3) | blue | green | shifted diagonal |
| (11,3) | green | blue | ideal diagonal |
| (10,4) | green | blue | ideal diagonal near first endpoint |

All red filled pixels and every other channel/pixel agree. The baseline
cleanup passes. The old fixture stops before its swapped/restored phases;
the new fixture executes both.

The mistaken assumption was that avoiding ties made ideal diamond coverage
an exact required implementation image. Both primary specifications expressly
allow alternative aliased line algorithms even without ties. The old literal
rows correctly describe the ideal construction; they are retained as analytic
oracle controls, rather than replaced with observed rows.

The inspected software path in `src/09a8g-gl-raster.wat` is
`gl_sw_draw` -> `gl_edge_polygon` -> `gl_period_polygon`. The latter selects
the queried face mode and sends boundary edges to `gl_period_line_clipped`.
That function uses `gl_sw_emit_vertex`/`gl_sw_project`, overrides X with
floor(window X), and walks rounded integer minor coordinates, excluding the
last major step before `gl_sw_span`. In the top-down target, window Y=1.125
becomes row 8-round(1.125)=7, hence readback Y=0. The horizontal segment from
X=14.125 to 9.125 emits X=14..10; the upward vertical adds (9,0). This
explains the entire displaced bottom edge without a setter/facing defect.
The FILL branch instead fans through `gl_sw_emit` to
`gl_sw_center_setup` and `gl_sw_center_triangle`, using continuous window
coordinates and half-pixel sample centers. Its independent literal coverage
already agrees. No helper in either path supplies the test's analytic oracle.

## Primary rules and independent expectations

Primary references: Khronos [OpenGL 1.1, 4 March 1997](https://registry.khronos.org/OpenGL/specs/gl/glspec11.pdf)
sections 2.6.2, 2.10.1, 3.4.1, 3.5.1 and 3.5.4;
[OpenGL 2.1, 1 December 2006](https://registry.khronos.org/OpenGL/specs/gl/glspec21.pdf)
sections 2.6.2, 2.11.1, 3.4.1 and 3.5.1/3.5.4.

Identity projection maps NDC `(x/8-1,y/4-1)` to window `(x,y)` in the 16x8
viewport. Fill samples are at `(i+0.5,j+0.5)`. Strict interior samples fill;
common-edge ties require single ownership. No fill sample here lies on an
edge. The left diagonal is `4x+5y=30.125`. Literal filled columns by bottom-up
row are empty, 1..5, 1..3, 1..2, {1}, then empty; right fill translates by 8.
Reversing winding changes the selected face, not the fill region.

The ideal line construction intersects open diamonds centered on samples,
excluding the diamond containing the terminal endpoint. Boundary ties use
an infinitesimal negative `(epsilon,epsilon²)` perturbation. These witnesses
need no perturbation. Alternative algorithms permit coordinate deviations of
at most one per axis and fragment counts differing by at most one. A major
column/row cannot repeat. Same-direction connected segments cannot overlap
or break continuity. Polygon LINE rasterizes boundary edges; fill fan
triangulation does not authorize interior line diagonals.

`diamond()` intersects the segment's two linear coordinates `x+y` and `x-y`
with each diamond's open intervals. `fill()` independently evaluates signed
half-planes at sample centers. Neither imports renderer functions, clips,
area helpers or integer snapping. The original two literal ideal images
cross-check these calculations before public controls run. Center-to-center
literal controls check terminal exclusion in both directions. Negative oracle
controls reject missing, displaced and thick lines; both ideal coverage and a
permitted alternate coverage are accepted.

## Repair and additional public controls

Only the retained test and this new note are published. The fixed CCW/CW
triangles, colors, viewport, disabled culling, separate setters, mode/facing/
viewport queries, full FRONT-fill/BACK-line -> FRONT-line/BACK-fill -> restore
sequence, whole caller stack, callee-preserved registers, immutable inputs/
code guards, readback/query guards and cleanup checks remain. Checked load_pe
is preserved. A public GetCurrentThreadId query establishes guest TID 1.

Each original triangle edge is also drawn in isolation through public
GL_LINES. Its complete RGBA readback must contain only opaque red and the
unchanged opaque blue clear. Its coverage is independently constrained by
the diamond allowance, count, major-coordinate uniqueness and connectedness.
Those constrained boundary sets supply a relational whole-image expectation
for polygon LINE; exact analytic fill supplies polygon FILL. All 128 RGBA
pixels and both guards are compared on every transition. This is not a
literal exact-native line-position claim or a mask accepting arbitrary edge
pixels. A missing edge, excessive displacement, excessive count, wrong color,
fill instead of line, wrong face selection or stray clear-pixel write fails.

A second authored public scene uses a convex GL_POLYGON quad from
(1.125,1.125) to (14.125,6.125), with fixed CCW and reversed CW versions.
Eight isolated edge controls constrain their whole boundaries. The same
separate front/back swap and restoration compares six complete images.
Sample (7,3) is a required red/green fill interior and required blue line interior: it is far
from every allowed boundary fragment. This rejects a filled wireframe and a
fan diagonal without asserting a forbidden exact-native boundary position.
Two separately rendered, same-direction joined segments in each direction
check endpoint overlap and continuity explicitly. No original geometry or
transition was discarded to avoid the retained failure.

## Validation and limits

The final fixture passes 366 guarded public calls and 27 pixel observations
on the unchanged canonical full-build module
`2289d8e307af25a846698b5e141ef76d92c5cff4812783e52af95a0b69a91395`.
The original ideal rows and current alternate rows are different accepted
realizations. This resolves the fixture's overstrict oracle; it does not
establish general rasterizer conformance outside these authored scenes.

All 31 requested/adjacent GL suites pass, covering frontface/bothface,
polygon mode/stipple/offset, clipping, lines/width/stipple, server/client
attributes, display lists, software raster/lines/mipmap/texgen/multitexture/
ortho-fog/points, fragment composition, context copying and the complete 5276
and 5288 fixtures. The per-suite logs list what actually executed. These are
local Node paths, including locally queued composition, not browser or actual
Worker qualification; TIDs 2..16 were not tested by this task.

Four production-function semantic mutants are compiled only in memory:
force FILL, exchange front/back mode offsets, skip the first boundary edge,
and draw a fan diagonal. Each fails the repaired fixture's ordinary pixel
checks. The unmodified compiler control passes. No production function
changed, so a changed-production-function reversion is inapplicable.

Node 24.18.1 locked full build and check-load-pe-callers pass. The compiler
control equals the full module after removing only its wine-region-layout
custom section. All 160 raw WAT inputs reconstruct from recorded Git plus
variant-shared.diff with zero mismatches. Shared foreign/frozen WIP is in
the tested source/module and excluded from this commit; there is no clean
published-tree or native Windows CI parity claim. Retained actual modules
and sealed compiler identities document supporting source-compiling suites.

An intermediate extension of the quad control had an extra bracket and
failed parsing before emulator admission. Those six scopes are retained as
syntax failures, not semantic mutant results. The corrected final fixture
and all four semantic mutants were rerun in fresh scopes. An initial support
audit expected a sealed-harness identity for context-copy, which compiles
directly instead; its retained direct raw reads verify all 160 source hashes.
The other ten supporting compiles retain the sealed returned identities.

Finite native supervision, nonblocking single emulator slot, sampled disk/
RAM, process receipts, artifact hashes and closure are recorded in the run.
No Boat box was created: box ID/state/expiry/create/delete/stop receipt are
all null. result.json is written last.
