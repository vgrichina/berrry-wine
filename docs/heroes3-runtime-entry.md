# Heroes III runtime bridge

`tools/heroes3-runtime-entry.cjs` exports `create(options).run(runtime)`.
This is Windows 98 emulator rendering/input compatibility preparation. The
finite fixture tests establish process lifecycle behavior, not gameplay.

The caller supplies a new owned `root`, the current task's storage `guard(n,
closure)`, and `host: {manifest, patches}`. Each recovery input is a
`{path, sha256}` pin selected by the caller. The manifest contains the original
`head` and every `{path, tracked, bytes, sha256}` host row; patches are ordered
Git diffs. `recoverHost` reconstructs and authenticates every row in memory.
It never executes recovery scripts or substitutes current working-tree hosts.
An already authenticated `sources` Map is also accepted; every Buffer is copied
and checked. Supply extra retained pins through `inputs`, and explicitly pinned
native `.node` addons through `externals` (direct dlopen, no require cache).
That optional native route is not qualified by the selected cooperative recipe.
Relative JS and JSON imports have no
live filesystem fallback; missing dependencies fail closed.

The original1554 startup-writes/finish-preflight integration is now concrete:
the production launcher imports the repaired writer, passes the explicit guard,
and awaits `writer.done`. `finishPreflight` records all host identities and fresh
production helper hashes plus their reconstructible new-file patch before any
child starts. The original Node v20.20.2 executable, module0408, and save044349
hashes are fixed in the entry. Every additional host pin remains mandatory.

Call `run({entry, args, signal, timeoutMs, graceMs, closeMs, setup, onChild})`
once. `entry` names a recovered host in the Map, never a closed run script.
`setup(child, logs)` may attach an ordinary controller to this fresh child's
piped stdin; return synchronous cleanup. A thrown setup error, deadline,
AbortSignal, SIGINT, SIGTERM, or SIGHUP enters the same bounded cleanup path.
TERM escalates to KILL; real close, independent stdout/stderr EOF and process
identity absence are required. The entry becomes permanently closed afterward.
Callers must treat `status: failed` or a thrown preparation error as terminal.
The first actual storage refusal latches; no later allocation is retried.

Sources cross an extra pipe in memory. No source tree or transfer files are
written. Nested processes and Workers fail closed because they would otherwise
lose authenticated sources and the single-child cancellation boundary. A
separately authorized future game invocation must reserve its normal weighted
emulator admission outside this entry and retain the original host closure,
including native packages/data. A successful fixture does not qualify missing
dependencies, the game route, current host equivalence, or thread support.

The task's retained recovery and final real-child observations are in
`scratch/runs/heroes3-adventure-fresh-20261205T1538/`. Perf-suite
`T-797f7d86-2926-4c12-9343-2d1e89762b43` remains preparation-only here:
no new gameplay entry or CPU result. Historical UNKNOWN and refused scopes are
unchanged. No game, media copy, emulator slot, or box is needed for these tests.

The original cooperative game entry is `test/run.js`. Its next required
dependency is PNGJS 7.0.0, loaded directly and through original
`canvas-compat -> raster-canvas`. Supply
`pngjs: {lock: {source: ORIGINAL_LOCK_BUFFER, sha256: EXPECTED_LOCK_SHA256}, archive: ORIGINAL_TGZ_BUFFER}`
to `create`. The shared maintained package authenticator verifies the exact
original lock version/URL/SHA512 integrity before decompressing. Package bytes
join the private memory transfer; bare `pngjs` resolution uses its authenticated
package main. The bridge performs no node_modules lookup, registry request or
cache fallback. Recovering those exact inputs is caller preparation.
Missing imports/host-data reads remain fatal even if original optional-import
code catches the exception. Dynamic imports and nested hosts remain refused.
Pinned file reads recheck their bytes when consumed.

`run({dependencyProbe: true, reportImports: true, ...})` executes unchanged
original CLI bytes with a no-game fence: guest WebAssembly creation and unpinned
synchronous file reads are refused. The finite original-entry fixture selects
`--app=heroes3_demo`, module0408 and the cooperative clock arguments, and
overrides the EXE with an absent no-game fixture. It resolves 87 modules
(22 PNGJS modules), including the original renderer, then consumes authenticated
module0408 and stops at the fenced fixture EXE read before compilation, guest
memory or PE initialization. Its terminal status is **failed by design**;
this proves dependency resolution. The selected route has no `--headless-gl`,
decodeImage assets, `--threads`, `--spawn-processes` or video recorder.
Native GL/Skia/ffmpeg and nested-host paths are conditional. Data and conditional
imports beyond that pre-PE boundary remain unqualified.

Fresh dependency evidence and exact recovery recipe:
`scratch/runs/heroes3-game-entry-dependencies-20261205T1552/`. It retains
missing-package/host, corrupt archive, lock/host drift, cancellation, pre-abort,
and setup-failure negatives with actual child close, both EOFs and independent
PID absence. All 266 original host pins and Node20/module0408/save044349
identities are preserved. T-797f7d86-2926-4c12-9343-2d1e89762b43 links to the
original recipe as preparation only: no gameplay or CPU claim.
