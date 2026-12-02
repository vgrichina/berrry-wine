# Elasto Mania: current gameplay and capture blocker

Task `T-c2cdfca7`; registered app `elasto_mania`, candidate `elasto-mania`.
This work executes the authentic original game to verify Windows 98 emulator
compatibility and input delivered to its emulated window. No guest binary was
changed, no Wine reference was used, and nothing was publicly deployed.

Evidence: `scratch/runs/20261202-elasto-current-execution/`. The prior static
preparation and `scratch/perf-suite/elasto_mania/recipe.json` are preserved.
The requested `elasto-mania-demo.md` does not exist in this checkout; prior
maintained notes are in `elasto-mania.md`.

All 512 registered paths are present locally. `closure.json` records every
path, size and observed SHA-256; EXE and resource match the maintained test's
expected pins. No download or media copy was needed. Original `state.dat` and
the browser manifest are included in this identity inventory.

Both fresh original executions used the retained canonical module SHA-256
`c343bec435d201d9c9864b593bfa3aba1a316bf5ccddc3b8080f96efdae68644`,
explicitly pinned through `WINE_ASSEMBLY_WASM`. Per-run HEAD and binary diffs,
untracked-source patches, exact command vectors, module bytes and supervisor
receipts are retained. The module recovery recipe is the recorded Git commit
plus tracked and untracked patches, followed by the canonical build; retained
module bytes are authoritative for these executions.
Both per-run source HEADs are `6ab6a34d6fe976697bcbed7a186631421c1d7ec8`.
The worker's own `flock /tmp/wine-build.lock bash tools/build.sh` passes;
`full-build.log` records its actual exit and the rebuilt module matches the
retained tested bytes. This checks the shared tree without adopting or
committing other workers' changes.

The maintained `test/test-elasto-mania-candidate.js` passes: 640×480 level,
162 colors, 253845 sky pixels and 9494 foliage pixels. A second fresh original
uses the same Enter route at batches 120/260/400/540/700, releases one batch
later, then captures `before-up.png` at 1050. That frame is pixel-identical to
the maintained test's frame. It shows a stationary bike facing left on the
clifftop. Up is held from 1060 to 1160; `after-up.png` at 1250 shows the bike
off the cliff, airborne and inverted, with the terrain and minimap scrolled.
The log confirms both key transitions reached the guest's focused window.
291989 pixels change, including 201835 in the scene between rows 81–399,
away from the timer and minimap. These counts establish visible scene change,
not performance. No level-completion, audio or browser claim is made.

The movement original finishes all 1300 batches without failure markers.
Both supervisors exit 0 with no leaks and all tracked PIDs absent. CLI limits
are 150 seconds; each runtime has an independent 180-second supervisor bound
and a further finite lock/wrapper timeout. `execute.cjs` and the run-local
`check-gameplay.cjs` reproduce the exact commands and focused evidence checks.
The first wrapper failed before emulator launch because its supervisor require
path was wrong; `prelaunch-failure.log` preserves that error. Correcting that
run-local wrapper produced the two actual executions above. No emulator or
maintained route defect was evidenced, so no such fix was made.

## Filed task ELASTO-CAPTURE-20261202

Goal: complete a representative gameplay snapshot, about ten guest seconds of
WARP fixed work, and real V8/SpiderMonkey CPU receipts for `elasto_mania`.

Reproducer: inspect `test/run.js` for `snapshot-save`, `snapshot-load`,
`replay-record` and `replay-window`: all four are absent. The exact source
checks are in `capture-prerequisites.json`. Recovered snapshot/WARP helpers
alone do not wire current host/storage/thread/clock state through the runner;
perf-live independently confirms that missing integration on the board.
No unsupported flags were passed. `loadRecipe` with `allowPreparations:false`
rejects the preserved suite recipe with “preparation only; authentic
snapshot/replay/CPU evidence unavailable”; the retained validation records it.
An initial CLI check passed an app directory where the tool requires a suite
root, producing `unexpected suite entry: recipe.json`; the corrected direct
loader check is the actual preparation refusal evidence.

Both real engine binaries are present under `~/.jsvu/engines/v8/v8` and
`~/.jsvu/engines/spidermonkey/spidermonkey`, with wrappers `~/.jsvu/bin/v8`
and `~/.jsvu/bin/sm`. Their hashes are retained. This task did not execute
either engine shell and did not measure CPU. Missing capture integration,
not an absent engine or game failure, blocks measurement. The screenshot
guest times 17017 and 23684 ms are observations, not a ten-second replay
window or a performance denominator.

Relevant files: `test/run.js`, current snapshot integration across host,
storage, threads and clock modules, `lib/snapshot/wasm-state.js`,
`tools/wasm-replay.js`, `tools/perf-live.cjs`, `tools/perf-suite.js`, and
`docs/snapshot.md`. Coordinate ownership with perf-live before editing these.

Done: save a bounded quiet-batch gameplay snapshot around the reviewed
clifftop checkpoint, verify restore, record about ten guest seconds of real
work with authentic presentation events, then replay the identical module and
WARP under both engines. Retain engine-process user+system CPU including the
declared compile/restore/tier-up scope, real guest-time/frame denominators,
artifact identities and child-exit receipts. Do not infer guest time from
batches: vblank waits charge additional time. Do not reuse the historical raw
frame-stats count, which double-counted Flips, as a current frame denominator.

`scratch/perf-suite/elasto_mania/current-execution-20261202.json` links the
fresh execution and open capture task without changing the prior preparation
recipe into a measurement. Performance remains not measured and no promotion
is made. Missing historical evidence is LOST, not a regression. No remote box
was created: box ID, state, expiry and stop receipt are all null.
