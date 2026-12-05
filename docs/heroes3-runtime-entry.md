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
native dependencies through `externals`. Relative JS and JSON imports have no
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
