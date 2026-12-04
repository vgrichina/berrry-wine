# Public polygon offset restoration, 2026-12-04

No defect reproduced. Production remained read-only; foreign WIP was preserved.

Inspected the depth section of `test-gl-software-raster.js`, depth-mask
restoration, `test-gl-attrib-stack.js`, `test-gl-period-server-state.js`,
`test-opengl-raster-pixels.js`, fragment composition and GL GPS caps/frames.
`test-opengl-command-stream.js` checks offset transport; `test-wgl-copy-context.js`
checks copied factor/units/enables and an enabled sloped depth threshold.
None proves this same-context enable/change/disable sequence.

Public prerequisite exists: `glPolygonOffset` is stdcall API 3056, two float
words, command opcode 57. `gl_period_observe` stores factor/units and maintains
polygon offset capability bits. `gl_period_polygon` resets per-primitive offset
activation, selects the fill bit, computes the plane bias, and clears activation
after emission. Native units use 1/65535. State queries and attrib/copy storage
also retain these values. GPS raster construction and WebGL offset state/cache
were inspected; this test deliberately selects native software (`gps:0`).

The new test invokes resolved DLL exports through actual guest x86 calls,
creates a public window/DC/WGL context, and draws one 4×4 triangle footprint.
Identity transforms put every coplanar vertex at depth .5. LEQUAL and an initial
blue depth-writing triangle establish the plane; later depth writes are disabled.
Negative units pass red, changed positive units reject blue, then disabling fill
offset accepts green. There is no intervening clear or depth/matrix repair.
The complete 16-pixel literal images include ten untouched black pixels; no
pixel center lies on the triangle edge. Units ±4096 give ample D16 separation.
This verifies changing effective offset and that disabling stops positive bias.
It does not independently distinguish negative offset from zero under LEQUAL.

All 108 public calls passed bounded return, stdcall ESP, nonvolatile registers,
the complete 4096-byte caller stack and input/code guards. Readback allocations
and depth-mask query outputs have complete guards. Public context unbind/delete,
DC release, window destroy, DLL unload and guest allocation cleanup passed;
guest span cursor/overflow remained zero.

Focused initial and post-build tests passed, adjacent depth-mask restoration
passed, and mandatory `flock /tmp/wine-build.lock bash tools/build.sh` passed.
Tested module SHA-256:
`23af183798377320dd476597d208cf6ff9da134929b54df8ec4ad20b757b97de`.
Evidence: `scratch/runs/20261204-refill-1346-gl-polygonoffset-restoration/`.
No module/media/source copies, game route, Windows reference, browser/WebGL/GPS
runtime, slope-term coverage, performance measurement or snapshot claim.
No Boat box was created (ID/state/expiry/stop receipt all null).
