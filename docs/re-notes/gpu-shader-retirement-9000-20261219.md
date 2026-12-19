# GPU shader retirement, bounded9000 — 2026-12-19

Evidence: `scratch/runs/gpu-shader-retirement-9000-20261219/`.

The named baseline is **local** Git
`267cc9c1a7e43d769d6896a8a761597056d099b6 + OWNED`, including the tested,
unpublished `6c71c60c6` terminal-context-loss correction. Origin was separately
`39c90eb257055a6e48569868c179b0a865473099`. Pull was attempted first and
refused because upstream overlaps foreign WIP in `src/07d-uop-engine.wat`
and `src/07e-uop-compiler.wat`. No synchronization or publication is claimed.

## Two different contract findings

The inherited, untracked shader-retirement fixture fails unchanged at its
line 103 / count assertion line 91: two logical variants retain **one** GL
program. Its exact bytes are retained as `inherited-fixture.patch`, with their
hash in `baseline.json`. The fixture had no active owner when claimed.

Sharing is intentional: `_linkProgram` keys final vertex/fragment GLSL and
attributes, counts logical references, and keeps up to 256 unused programs by
default. Existing `test-gpu-stream-webgl-program-share.js` already exercises
that behavior and passes on the baseline. RELEASE removes a wire resource;
it need not immediately delete its shared physical program. The old fixture
also assumed zero retained-program capacity and different source for
identical IR. Those assumptions are stale.

Correcting only those assumptions independently exposes a runtime defect:
with different authored PS/VS source and `retiredPrograms: 0`, releasing VS 6
leaves **six** logical variants instead of the two belonging to live VS 5.
Pixel-shader records own the linked variants, but VS RELEASE never removed
their dependencies. Repeated VS generations accumulated variants, references
and memo-held VS objects despite the bounded unused-program cache. The
repaired fixture fails this way against unchanged local Git; both that log
and the earlier distinct-source probe are retained.

Each linked variant now records its VS object. VS RELEASE removes precisely
the matching variants from the pixel shaders, unreferences their linked
programs, and clears both ordinary and occlusion-count memos for that VS.
The existing source sharing, reference counting, retirement FIFO and context
loss behavior remain in charge of physical objects. `lib/gpu-backend.js`
needs no change. The production diff touches only VS dependency retirement
and variant metadata; `6c71c60c6` is preserved.

## Maintained release and draw oracles

`test/test-gpu-stream-shader-retirement.js` retains the 64-cycle, PS-first,
cross-context, and borrowed/owned-backend lifecycle checks. Its immediate
deletion cases explicitly select zero retention and use independently
distinct authored GLSL. Additional public-record cases independently prove:

- Three logical pairs sharing one physical program, with the remaining
  owner drawable after another VS retires; distinct GLSL retaining distinct
  programs; current and unbound release.
- Default cache retention and reuse, bounded FIFO eviction, reactivation and
  exclusion of live owners from eviction.
- Ordinary and occlusion-count dependency/memo removal, legal wire-ID reuse,
  and deliberate reuse of numeric GL names with fresh object generations.
- No double deletion or use after retirement; close/destroy idempotence;
  submitted draws keeping delete-flagged program and attached shader objects
  until completion, followed by final physical object reclamation.

The test runs production decoder, executor, shader compiler and backend on
both the main thread and an actual Node Worker. GL is an authored interface
model, including deferred deletion and shader attachment ownership; it does
not execute GLSL or prove GPU pixels. The unchanged context-retirement
neighbor additionally verifies terminal loss/restoration, queued work,
reused names, and independent owners, on the main thread and through the
Glide lifetime test's actual Worker route.

## Validation and publication limit

Twelve focused tests pass: shader retirement, source sharing, context
retirement, backend, close retirement, getError, doorbell retirement, Glide
presentation lifetime, Glide render worker, Glide host, present reuse and
present transport. The shader fixture is discovered in the normal unit tier
as `test/test-gpu-stream-shader-retirement.js`; it reads no run artifacts.
The first run-local discovery check compared against a basename instead of
the collector's `test/` path and falsely reported failure; that receipt is
retained and the corrected discovery succeeds.

The final Node 24.18.1 full build uses current local Git plus only owned
changes through the run-local Git source selector, under `/tmp/wine-build.lock`.
It excludes foreign WIP without editing it. Compiler facts, all 163 input
hashes, the module and map are captured and verified inside the lock. See
`build-coherence.json`, `checks.json`, the owned patch and final `result.json`
for exact tested source and publication receipts. The expected module SHA is
`531f5e997748738d8a097f5b1e9f845096a1d5fba9fe98f74a91263c81ef90a3`.

This is emulator rendering compatibility/lifetime work. No guest RE,
original game, browser, physical GPU, performance measurement, CPU change,
deployment or native fixture was used. Resource guards, DOS8992's source,
Jardinains work, frozen actions, recovery maps/patches and RAW donors are
preserved. No box was created: box ID, state, expiry and stop receipt are null.
