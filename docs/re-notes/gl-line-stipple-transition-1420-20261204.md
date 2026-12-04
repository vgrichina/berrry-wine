# GL line stipple transition, 2026-12-04

Windows 98 emulator rendering compatibility investigation. Production remained
read-only; no defect reproduced. Added only
`test/test-gl-line-stipple-transition-1420.js`.

Existing `test-gl-stipple.js` already checks independent segment restart,
factor/reversal/wrap/strip behavior and attribute queries through public thunk
dispatch. It reads sampled RGB from the surface, uses internal matrix setup,
and does not render the enabled/disabled/restored sequence. The software-lines
suite exercises packed lines, endpoint coverage, width and depth. The period
server-state suite compares stippled polygon boundaries to a line loop; GPS
frames checks polygon-stipple fallback. None supplies this missing public x86
whole-RGBA transition case; those matrices were not duplicated or rerun.

Oracle: [OpenGL 1.1 specification](https://registry.khronos.org/OpenGL/specs/gl/glspec11.pdf),
sections 3.4.1–3.4.2 (printed pages 60–63). The documented diamond-exit rule
perturbs integer endpoints toward negative x/y, selects the lower row for
these horizontal lines, and omits the final endpoint. The specification allows
other bounded rasterization algorithms; this test pins the emulator's existing
integer-line convention, rather than proving universal driver conformance.
Factor 1 consumes bits least-significant first; `0xA6D3` gives
`1100101101100101`, followed by `11` after wrapping. Independent `GL_LINES`
segments reset the counter. Disabled stippling acts like an all-ones pattern.

The new case uses a 32×8 viewport, identity matrices, two unclipped width-one
horizontal integer segments `(1,2)→(19,2)` and `(3,5)→(21,5)` in one Begin/End,
with line smoothing disabled. Fixed literal full-frame rows describe red RGBA
on opaque blue, including all untouched pixels. Clear/readback is performed
for enabled, disabled, then restored enable without changing pattern/factor.
Different start columns and 18-fragment lengths expose unwanted phase carry.

All API calls run real x86 push/call/ret code through loaded DLL exports;
public identities and argument counts, complete caller stack, nonvolatile
registers, immutable inputs/code with both guards, complete query/readback
buffers with both guards and zero span leaks are checked. Finally detaches and
deletes the context, releases DC, destroys window, unloads DLLs and frees guest
allocations. No Wine or Windows reference run was used.

Evidence: `scratch/runs/20261204-refill-1420-gl-line-stipple-transition/`.
Initial focused run: 105 calls, three complete RGBA frames, ABI/guards and
cleanup passed on module SHA-256
`f09e084381fabd13fc7f8c6a3357821ec3fe23f5842888306991317331b4c88c`.
The focused case passed again after the required
`flock /tmp/wine-build.lock bash tools/build.sh` passed (same module hash).
The final result records publication outcomes and source identity.
Disk briefly fell to 5,740,331,008 bytes during read-only inspection; work
paused and resumed after recovery above 6,000,000,000. Runtime/build use a
sampled disk guard; this cannot establish the floor between samples.
No browser/GPU/gameplay, non-unit line widths, clipped phase, or independent
native Windows behavior is claimed. No Boat box was created (ID, state,
expiry and stop receipt all null).
