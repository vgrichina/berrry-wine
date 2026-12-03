# Heroes III movement capture: preflight stopped, 2026-12-03

No fresh original route, snapshot or WARP was recorded. No quiet benchmark
entry was admitted. The first authored preflight exited 1 with the exact error
`Error: invalid CPU microseconds`; this task stopped without retrying it.
Evidence: `scratch/runs/20261203-heroes3-adventure-movement-capture/`.
The new `scratch/perf-suite/heroes3_demo/movement-20261203/preparation.json`
is EXCLUDED and has no recipe.

This assignment concerned ordinary adventure hero movement inside the Windows
98 emulator, for compatibility and input engineering. The prior walking note
proves chest travel/gold and subsequent ground travel; the tower, fountain and
shipyard identified by the other note are not creature evidence. Historical
capsules remain immutable and were not executed. This task adds no personally
reviewed hero before/after images, movement, combat or performance claim.

## Maintained contract inspection

Read CLAUDE/AGENTS, Dashboard requests T-797f7d86/T-c2cdfca7, the game and prior
walking/object notes, and current CLI/snapshot/performance/build/workflow docs.
Current `test/run.js` calls `replayRecorder.mark(1, batch, callback)` with the
clock/presentation getters inside the callback. Current recorder snapshots
before the first MARK and invokes that callback before END. The loader still
requires actual `[start,end]` presentation-getter returns and supports an
explicit versioned rich all-memory/all-global producer receipt. Source
inspection suggests the earlier excluded capsule's contract gaps have been
addressed; it does not qualify a fresh recording.

The task derived `producer-controls.cjs` from the maintained authored
`test/test-perf-producer-schema.cjs`, with absolute repository requires and a
task-owned temporary directory. Its first execution reached the synthetic
`bench-box.progressRows` check at line 85 and failed: the fixture supplies
`cpuMilliseconds`/`legacyPureMilliseconds` without the raw `cpu` counters
required by current `cpuValues`. The compact typed-WARP and rich-boundary
assertions occur later and were never reached. This is an incompatibility in
my derived preflight, not a demonstrated original-game defect or a demonstrated
remaining start-getter/schema mismatch. I should have narrowed the preflight
to the capture contract before launching it. No fixture repair, normalization,
gate relaxation, source edit, repeat or alternative route followed the error.

## Provenance and closure limits

`first-refusal.log` preserves the verbatim returned error, identified explicitly
as copied tool output rather than a separately redirected process stderr.
`execution.json` preserves the exact command and exit 1. The preflight was
launched before read-journal instrumentation: its before hashes and actual
process-read pins are unavailable. Later static before/read/after hashes of
17 consulted files are retained and explicitly do not reconstruct those reads.
No compiler/module/host/media admission, original media reads, full build,
module execution, restore, replay or actual presentation receipts are claimed.
No CPU or wall FPS was measured; CPU values in the controls are synthetic.

UT source lease RELEASE at 00:30:40 was observed. The bench-stop repair owner
then acquired the source lease at 00:33:03; this task acquired neither build
lock nor emulator slots. The active foreign patch/status is retained without
editing or committing foreign WIP. Only this note is published. There are no
guest/native/controller scopes to close, and quit ACK/stdin END/CLI EOF/native
noLeaks are inapplicable, explicitly null rather than fabricated successes.
The authored control's finally removed its own temporary directory. The board
watcher is joined before final sealing; task evidence remains under 10 MB and
sampled free home space remains above 6 GB.

The smallest prerequisite is a current, focused authored producer/loader
preflight that reaches the rich all-memory/all-instance-global and actual
start/end-getter checks. This task did not establish its result. A later
separately authorized capture still needs the ordinary full locked build,
source lease through closure, exact compiler/module/host/media pins, personally
reviewed hero travel, compact snapshot, complete approximately ten-guest-second
WARP, strict FULL receipts and maintained loader admission. No local timing or
single-game benchmark box was created. Box ID/state/expiry/create/delete/stop
receipt are all null. Result metadata is sealed last; ownership is released
and this single task stops.
