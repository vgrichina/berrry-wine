# Heroes III demo: fresh gameplay, capture dependency open

Task `T-c2cdfca7`, actual app ID `heroes3_demo`, candidate
`heroes-3-demo-installer`. This investigation executes the authentic demo to
test Windows-emulator compatibility, including input delivered to its guest
window. No guest binary was modified and no Windows-reference run was used.

## Fresh execution

Evidence: `scratch/runs/20261202T0712Z-heroes3-exec/`. The retained
`command.json` and `input.json` reproduce the maintained
`test/test-heroes3-demo-gameplay.js` route. `investigate.cjs` runs it through
`flock /tmp/wine-goal12-emulator.lock`, with a 240-second CLI limit and an
independent 300-second timeout. The source commit is
`8892cad3f78b73603a77f291c5d8e48fe40369f9` plus the retained working-tree and
untracked-runtime patches. All 24 registered media files matched their prior
SHA-256 observations; no fetch or media copy was needed.

The canonical compiler produced a task-local module with SHA-256
`c343bec435d201d9c9864b593bfa3aba1a316bf5ccddc3b8080f96efdae68644`.
The full build failed earlier at callback-census, before compilation, on
shared producer changes. The compiler-only diagnostic run does not qualify
that full build or the shared changes. Its log is `compile.log`; the full
failure is `full-build-failure.log`.

The original completed all 5,166 batches, exit 0, without a crash. Reviewed
captures show the menu at 3050, the adventure-map objective at 4600, its
dismissal after held input at 4650/4652, and the unobstructed map at 4700.
Moving the pointer to `(5,300)` at 4760 pans the map by 4900. The changed
pixel shares are 79.664% in the 600×560 map and 0.299% in the fixed right UI.
Moving the pointer back at 4910 leaves a stable panned view at 5165.
`gameplay-checks.json` passes ten checks, including active fast page chains
and survival past the historical batch-5161 failure. No new emulator defect
was demonstrated, so no emulator fix was made. Hero movement, combat, audio,
and browser play were not evaluated in this run.

An initial evidence-check script incorrectly required over 350,000 lit pixels
in the panned shroud view. The maintained test requires that threshold only
for objective and playable-map captures. The overstrict report is preserved
as `gameplay-checks-overstrict.json`; the corrected check uses the maintained
predicates and the same original captures. No game rerun was used to change
that outcome. An earlier wrapper invocation also refused the still-missing
module before compilation finished; `prelaunch-failure.json` records that
pre-runtime failure.

The present audit observes 75 primary slot-1 updates after batch 4700, 35
changed pictures and 34 unique frames. These are dirty screen updates over
the remaining route, not FPS or a ten-second performance window. CPU per
guest second and CPU per presented frame remain **not measured** for both
d8 and SpiderMonkey.

## Filed task H3-CAPTURE-20261202

**Goal:** restore authentic gameplay snapshot capture and WARP recording on
the current host, then complete `scratch/perf-suite/heroes3_demo/` from this
verified route. This is a shared capture-tool dependency, not an H3 gameplay
regression.

**Reproducer/cause:** `test/run.js` contains no `snapshot-save`,
`snapshot-load`, or `replay-record` support. `capture-prerequisites.json`
records those source checks. `tools/perf-suite.js` explicitly declares no
capture implementation, and refuses a `game-preparation` as measurement.
Perf-live independently confirmed on the board that adding recovered WARP
helpers alone does not wire snapshot state through the current runner and
host modules. Unknown CLI flags would be ignored, so no unsupported capture
invocation was represented as success. Local PATH and filesystem searches
initially missed the installed engine names. Board coordination identified
both `~/.jsvu/engines/v8/v8` and
`~/.jsvu/engines/spidermonkey/spidermonkey`, with wrappers at
`~/.jsvu/bin/v8` and `~/.jsvu/bin/sm`. Their bytes are present; neither shell
was executed by this task, so versions and runtime availability remain
unverified. `engine-discovery.json` records the corrected observation.

**Relevant files:** `test/run.js`, the snapshot integration across current
host/storage/thread/clock modules, `tools/wasm-replay.js`,
`tools/perf-live.cjs`, `tools/perf-suite.js`, and `docs/snapshot.md`.
Coordinate with perf-live and owners of those shared files; this task did not
rewrite them. The full callback-census build prerequisite remains separate
and is being handled by the coordinator.

**Done:** with the full build passing, save a bounded `B+N` snapshot at the
reviewed gameplay checkpoint, restore and verify it, record approximately ten
guest seconds of actual fixed work and primary presentation events, then
retain verified replay and engine-process user+system CPU receipts under d8
and SpiderMonkey when available. Record exact modules, inputs, engines,
hashes, and termination receipts. Only then change the preparation into a
measured recipe or use it for release performance gates.

The suite entry remains preparation-only. No release gate or promotion was
changed, and nothing was publicly deployed. Historical missing evidence is
LOST rather than a regression. No remote box was created: box ID, state,
expiry, and stop receipt are all null.
