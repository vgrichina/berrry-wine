# Presentation shader failure cleanup — 2026-12-04

This is JS compatibility work on the final presentation filter for original
guest games. No emulator/WASM execution, browser, GPU device, game, download,
benchmark, box, or worker was used. Inert Node fixtures establish ownership
and fallback control flow only; original rendering remains unverified.

## Concrete defect and ownership

Baseline: `c23d4a8d6b73f4201d707b6dd86b6500a899b15f`, initially clean
`lib/presentation-filter.js`. `compileShader` returned a successful vertex;
fragment compilation then failed and deleted only the fragment. `createProgram`
never reached its vertex deletion. `_program` caught the error and cached
`programs[name] = null`, leaving the vertex allocated across later fallback
frames. A null fragment allocation likewise stranded the vertex, and a null
program allocation stranded both compiled shaders. Link-status failure already
deleted both shaders and the failed program.

`_ensureGpu` creates the per-filter buffer/texture and retains its context in
`_gpu` before `_program` runs. The fix leaves these persistent resources alone.
It changes temporary ownership: `compileShader` deletes its shader on setup
failure; `createProgram` always releases returned shaders and deletes a failed
program; `_program` owns the linked program until the cached entry is installed
and deletes it if entry setup throws. Successful entries retain their program.
Allocation failures now have explicit errors; compiler/link logs and their
existing empty-log defaults remain intact. Failure entries remain negatively
cached: no retry or context replacement was added.

The actual callers are `_presentAutoPixelScaler`, `_presentFsr1`, `_presentCrt`,
and `_prepareGammaSource`. The first three return to selected Canvas fallback
on a missing program (CRT reports unavailable). Gamma returns unavailable/false
instead of displaying an uncorrected image. The renderer's
`_presentDisplayCanvas` calls public `present` and treats false as an error.
Renderer/input and GPU stream/backend sources were read only.

## Finite validation

`test/test-presentation-shader-failure-cleanup.cjs` requires the production
module and calls public `present`. Its explicit inert context models successful
or failed compile/link status and nullable shader/program allocations. On the
baseline, null allocations encounter the modeled non-null WebGL argument
TypeError during setup. It injects no reentrant callbacks or arbitrary throws
into valid WebGL methods. The general catch cleanup for an otherwise valid
shader or linked-entry setup throw is defensive: no device-specific reachable
throw is claimed. Deleted-shader counts track deletion requests/ownership;
they do not measure driver reclamation of attached shaders.

The final 12 groups cover vertex/fragment failures, null vertex/fragment/program
allocation, empty logs, link failure, scaler/FSR/CRT/gamma fallback, negative
cache/error preservation, successful reuse after a sibling failure, and a
separate filter/context retaining its valid program. Baseline: **4 pass, 8 fail**;
candidate: **12 pass, 0 fail**. The baseline runner loads the exact Git production
source in memory against the same final test; it creates no checkout copy.
All fixture assertions finish before teardown; teardown releases retained valid
program ownership, clears filter references, and stops decay. No decay timers
or listeners are installed by these failure routes.

Related checks: `node test/test-presentation-filter.js` and
`node test/test-presentation-crt.js`. Full required build:
`flock /tmp/wine-build.lock bash tools/build.sh`. The build compiles WASM;
it does not execute the emulator. Logs and final build status are retained in
`scratch/runs/20261204-presentation-shader-failure-cleanup/`, with `result.json`
published last. Source/test recovery uses Git plus the owned patches in that
run. No foreign hunks were present in the owned source.

Resources: disk sampled above 10 GB free (required minimum 6 GB), no emulator
slots, boxes, guest processes, browser endpoints, or temporary source trees.
Box ID, state, expiry, and stop receipt are all null.
