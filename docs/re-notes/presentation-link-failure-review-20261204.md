# Presentation link failure and subsequent setup — 2026-12-04

Bounded static review of `2b07c62d151c5a0f4aca0b355af3ac6572fea342`:
both shaders compile, program link fails, then the same presentation filter is
used again. No defect found. Maintained assertions sufficiently cover disposal
and the next same-key attempt; zero production controls or tests were executed.
Production and test files were read only, including foreign renderer WIP.

## Exact maintained coverage

`test/test-presentation-shader-failure-cleanup.cjs:89-105` runs both
`badProgram: 1` link-failure variants (normal and empty log) through public
`present(source, 'scale-auto')`. Shader status at line 24 succeeds for both
shaders in these plans; only the first program's link status fails (line 40).
Assertions require Canvas HQ fallback, the expected error, a null `scale2x`
cache entry, and zero remaining live shaders/programs. Fixture deletion methods
at lines 26-28 and 42-44 reject double deletion and deletion of unowned objects.
The second public call uses the same filter: counts must stay identical except
one additional Canvas blit, including unchanged context creation, shader/program
allocation and GPU draw counts. The same error object must survive. This is a
negative cache assertion, not a successful recompilation assertion.

The separate valid-reuse/sibling-failure test at lines 134-162 checks preserved
valid program identity and another filter's ownership. Its failure is fragment
compilation (`badShader: 4`), so it does not dynamically demonstrate a new
program key succeeding after link failure. That distinction does not expose a
concrete gap in the requested same-key failure/reuse boundary.

## Production ownership and persistent state

In `lib/presentation-filter.js:552-574`, both successful compile returns become
local `vertex`/`fragment` ownership. A failed link throws its log/default error;
the catch deletes the allocated program and the finally deletes both shader
objects. `createProgram` never returns in this case, so `_program`'s outer
`program` stays null: its catch cannot double-delete that failed program.

`_program` (lines 1085-1102) retains the original error in `lastError`, caches
only this name as null, and returns null. `_presentAutoPixelScaler` (lines
1217-1222) then returns false to public `present`'s Canvas fallback. Another
attempt for this name hits the own-property cache and does no setup work.

`_ensureGpu` (lines 1051-1076) has already retained the GPU object with its
canvas, context, vertex buffer and source texture. Link cleanup neither deletes
these persistent resources nor sets `_gpuFailed`; later calls retain that GPU
object. An uncached different program name can still enter setup on the same
context by source inspection. Existing valid entries are untouched. A later
successful setup does not itself clear the diagnostic `lastError`.

## Evidence and limits

Run: `scratch/runs/20261204-presentation-link-failure-review/`. Source hashes,
exact reviewed HEAD, relevant binary diff (empty at review), static findings and
publication receipts are retained there. The source/test match the reviewed
commit; no source or test change was needed. This documentation-only review
does not rerun the original note's reported tests or full build.

These are JavaScript ownership and control-flow conclusions. Stub GL assertions
do not establish pixels, actual shader compilation/linking, native-driver
behavior or when attached shaders' storage is reclaimed. No game, WASM,
browser, benchmark, disassembly, download, media, worker or Boat was used.
Box ID, state, expiry and stop receipt are null. No owned runtime processes
were created; the board watcher is retired before final evidence publication.
