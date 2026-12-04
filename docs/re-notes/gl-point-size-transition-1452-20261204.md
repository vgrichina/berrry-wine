# Public OpenGL point-size transition (2026-12-04)

Windows 98 emulator compatibility coverage for guest games. Production stayed
read-only; no defect reproduced. Prior1445 stopped before edits/tests.

Contract: [Microsoft glPointSize](https://learn.microsoft.com/en-us/windows/win32/opengl/glpointsize)
and OpenGL 2.1 §3.3.1: aliased odd integer sizes rasterize squares centered at
floor(window position)+0.5; GL_POINT_SIZE returns the specified float. This
bounded case exercises supported emulator sizes 1 and 3, not all implementations'
size ranges, smoothing, fractional sizes, clipping, or invalid arguments.

Existing test-gl-software-point-raster-contract.js has independent spatial,
size and invalid-size cases through encoder/private packed submission;
test-gl-software-lines.js checks size 4 and invalid-size retention with private
helpers; test-gl-period-server-state.js checks attribute isolation and points.
None supplies this public x86 temporal 1→3→1 whole-RGBA sequence. No duplicate
matrix or boundary oracle was added.

`node test/test-gl-point-size-transition-1452.js` loads the existing synthetic PE,
resolves real DLL exports, and executes stdcall guest calls on one WGL drawable.
Two unchanged finite identity-projected points map exactly to window centers
(1.5,1.5) and (5.5,1.5) in an 8×4 image. Red and green opaque points grow from
one pixel each to disjoint 3×3 squares and shrink again over opaque blue. The
three expected full RGBA images are literal arrays, bottom row first; neither
production raster code nor runtime pixels generate the expectations. Centers
are interior, with no clipping, overlap, smoothing or fractional-size ambiguity.

Every call checks the complete caller stack and guards, return ESP, EBX/ESI/EDI/
EBP, retained code/input buffers and span-cursor retirement. Float state queries
check all output bytes plus guards. Readbacks check all 128 RGBA bytes plus both
16-byte guards and retain earlier outputs through subsequent draws and cleanup.
Finally the test unbinds/deletes the context, releases the DC, destroys the
window, unloads DLLs and frees guest allocations, including failure paths.
The host seam answers only WAT ownership negotiation; it supplies no pixels.

Evidence: `scratch/runs/20261204-refill-1452-gl-point-size-transition/`.
The focused run passed 99 public calls and all three literal images, guards,
ABI and cleanup assertions. It recorded module SHA-256
`23edcc998d0288eace07b2fecd913dd5bca3e1d0f73b3dd83389546615570b9d`.
Build and publication outcomes are recorded in the run's final result.json.
No game, browser, GPU transport, real Windows reference or performance claim.
No Boat box was created (ID/state/expiry/create/stop receipt all null).

Required locked build was interrupted by the disk guard at 5,999,333,376 bytes
(SIGTERM, no leaked tracked processes). No build PASS, postbuild test, commit,
pull or push is claimed. Both task files remain uncommitted WIP. The whole-task
6,000,000,000-byte floor was not maintained despite sampled supervision.
No runtime or build retry was made after that prerequisite failure.

Completion attempt 1708: adopted the existing fixture and literal whole-image
oracle byte-for-byte, with production read-only. Evidence is in
`scratch/runs/20261204-refill-1708-gl-point-size-transition/`. The fresh mandatory
`flock /tmp/wine-build.lock bash tools/build.sh` was stopped by its disk guard
at 5,992,452,096 sampled free bytes (SIGTERM; no tracked process leaks).
The 6,000,000,000-byte floor was breached; no build pass, fresh focused or
adjacent test pass, commit, pull or push is claimed for this attempt. No retry
was made. Both files remain uncommitted work awaiting completion. No Boat box
was created; ID/state/expiry/stop receipt are null.

Completion 1720 supersedes the earlier unfinished publication status. Adopted
the released 1452 fixture byte-for-byte, including its independent literal
oracle; no matrix expansion or production edits. Fresh evidence is in
`scratch/runs/20261204-refill-1720-gl-point-size-transition/`.

The mandatory `flock /tmp/wine-build.lock bash tools/build.sh` passed. Fresh
focused runs passed on both canonical and compatibility modules: 99 public
calls and all three whole 8×4 literal RGBA images each, with guards, ABI,
retained outputs and resource cleanup. Relevant existing adjacent tests passed:
`test-gl-software-point-raster-contract.js` (41 oracle cases, two negative
controls), `test-gl-software-lines.js`, and `test-gl-period-server-state.js`.
All 152 compiler-input hashes still matched after validation. Canonical module
SHA-256 was `29bb6f7440bebd14fe88c474bb9957f5e76d0f129da7a45b1b12cb751f93d5b8`;
compatibility module SHA-256 was
`1902f5ff3d98ae0c1c69050b9efd1b4660a2feb0c3151dba3b20a78680891dd8`.

All six supervised scopes exited zero without tracked leaks. Their sampled
minimum free space was 6,491,209,728 bytes, above the 6,000,000,000-byte floor;
this is sampled evidence, not a continuous measurement. The evidence checker
reported 176 errors in foreign runs and none for this task; no global pass is
claimed. Earlier disk-stopped attempts remain historical failures. Publication
and final resource closure are recorded in the new run's final `result.json`.
No Boat box was created; ID/state/expiry/stop receipt are null. No game,
browser, GPU transport, Windows-reference or performance claim is added.
