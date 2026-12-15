# Diablo II fresh snapshot attempt 6316 — resource guard closed loading

2026-12-15, `Diablo2PerfSnapshot6316`, app `diablo2_demo`.
Run: `scratch/runs/diablo2-perf-snapshot-20261215T6316/`.

**Incomplete capture; original scope parked.** A new ordinary boot reached the
Single Player menu, Barbarian selection, accepted the visible name `TEST`, and
entered the Act I loading portal. The task's RAM guard cancelled that original
at batch 2958 before Rogue Encampment was observed. No gameplay snapshot, walking
window, FULL WARP, performance-suite entry, or successful tiny recipe was created.
This establishes an environment resource-floor failure, not an emulator regression
or a game-loading hang. The scope was not retried and its closed endpoint was not
reused. Existing sealed entries and the unrelated parked Diablo I route were untouched.

All guest input and inspection here serve Windows 98 emulator compatibility and
performance engineering. No real-user input capture or security research occurred.

## Source and compiler identity

The initial, single strict `git pull --no-rebase --no-edit origin main` fetched
`6f13283c54e84128410524d3d6f745894e29ebb3` and then failed with exit 2 because
foreign `lib/host-imports.js` modifications would be overwritten. Local HEAD remained
`a8624746751939962320e17bac8545589d7860aa`. Neither foreign modifications nor the
Deus Ex worktree were repaired or adopted.

The fetched origin commit is the source pin for this attempt; it is not a claim
about a later moving origin. A task-owned configuration and preload used the
maintained Git-blob resolver in this checkout, with source bytes read in memory.
`source.json` retains Git object IDs, lengths, and SHA-256 metadata, not a source-tree
copy. The resolver SHA-256 is
`8452643919bd79dbb0c326af847655764e2f58d02f8a3a063208078f9ac40716`.
The final audit checked 772 reads against the pinned metadata, including real
Worker reads. No peer preload or WIP module was used.

The matching older module could not be reused: the source closure differed in
`src/09a8gt-gl-gps.wat`. The maintained WATX compiler compiled the fetched source
under `/tmp/wine-build.lock`, using Node v24.18.1 at
`/home/user/.nvm/versions/node/v24.18.1/bin/node`. `compile-facts.json` pins all
162 closure inputs and compiler sources. The resulting `current-origin.wasm` is
2,862,516 bytes, SHA-256
`1a29a1697bbdc68322ef6f49f35f78aa0e85a58cedf2b77f18b4c05e3fc38d30`,
layout `9f6659ddd0bb76fe`. Compiler scope exit 0, both EOF, synced logs, no leak.
This was a canonical compiler invocation, **not** a production `tools/build.sh`
validation. No production code was changed.

## Ordinary boot and clock

`boot-command.json` retains exact arguments. Important settings were fresh local
VFS, 512 MiB, 640×480, 50,000 instructions per batch, entropy seed 42,
`--branch-clock --clock=batch --tick-ms-per-batch=16` from boot, cooperative
guest threads (`--no-threads`), and `--control=18316 --control-stdin --frozen`.
The fixed guest/controller/outer bounds were 1100/1120/1150 seconds, with finite
outer cleanup. The pair of emulator slots was acquired atomically. No installed
save files were written back.

Ordinary `tools/ctl.js` requests selected Single Player at batch 1400, selected
the Barbarian at 1448, entered `TEST` through the ordinary name field, and clicked
OK at 1556 with mouse-up at 1558. The log retains the balanced mouse edges and
normal character messages. No guest memory writes, forced API/paint calls, or
old snapshot loads were used. The runtime bound `d2direct3d.dll`.

Selected retained images are `01-menu.png`, `02-class.png`, `03-name-empty.png`,
`04-named.png`, `05-loading.png`, and `06-town.png`. The last filename describes
the controller's intended predicate: its actual pixels are the **loading portal**,
not town. Its JSON belongs to batch 2918; a later PNG request completed before
the paired read-only state request at 2958 lost the closing control server.
Do not treat that PNG/JSON pair as one atomic endpoint. The last complete state
reports lastTick 47621, 523 presentation frame ends, mouse buttons 0, and input
queue length 0. No gameplay interval was earned, so there is no 8–10 second
walking-duration claim and no conversion of historical service-clock time.

## Proven closure and limits

Boot admission at 00:38:43 UTC observed 5,340,160,000 available RAM bytes, above
the 3500 MiB admission requirement. The compile had already closed. The priority
Deus Ex boot's recorded closure preceded this boot; its later FULL recording
overlapped the still-active Diablo loading scope, as recorded on the board.
No additional heavy Diablo scope was admitted.

The own 500 ms resource sampler recorded 437 samples and a minimum available RAM
of **2,619,232,256 bytes**, below the required **2,621,440,000 bytes** (2500 MiB).
Its AbortController cancelled the native scope at 00:42:21 UTC. This was not an
unknown external signal or an OOM diagnosis. Minimum disk availability was
3,614,253,056 bytes; the separate native disk guard did not trigger.

`boot-native/terminal.json` records native exit 143, caller cancellation, closed
join, both EOF, synced logs, and no leaked scope. Guest PID 3660916 exited 0 with
no terminating signal after orderly SIGTERM shutdown. All four actual Workers
have individual exit and terminate-promise join records, then guest liveWorkers 0.
The PID/start identity audit found all 392 recorded original process identities
absent. The native receipt also retains its target PID/start token and cleanup.

One read-only state request raced the shutdown and returned ECONNREFUSED; it
was not retried. Controller failure cleanup and the incoming SIGTERM are recorded
in order in `boot-close.json`. Guest stdout/stderr both reached EOF and completed
gzip finish and fsync. The resource abort closed this process scope permanently.

The 25 installed media hashes match both the fixture manifest and the post-run
inventory, including `diablo ii.exe` SHA-256
`d0aa0d30b55f8313e04026cca560ef0d178ee76b2ece6c3ccdc1fca4af46b3f1`.
No binaries were fetched. Resolver controls, the 14-case controller lifecycle
controls, name-readiness controls, and synthetic restore-observer controls passed.
The observer was preparation only; it never checked an actual restored snapshot.
`snapshot-verify.js`, FULL-WARP validation, and age/arena functional equality
were not run because no snapshot was earned. No 6276 or 6308 override was applied.
CPU time, FPS, instruction measurement, and optimization conclusions are null.
No benchmark box was created: box ID/state/expiry/stop receipt are all null.

## Evidence and recovery

`close-audit.json` contains the checked closure/source/media facts.
`manifest.json` lists contained evidence lengths and SHA-256 values;
`result.json`, written last, records final publication status and the manifest
identity. Native receipts, bounded lossless gzip logs, queue requests, command
log, selected screenshots, and the unique compiled module remain in this run.
The tracked change is this note only; publication receipts live in the run.

Recovery inputs are Git commit `6f13283c54e84128410524d3d6f745894e29ebb3`,
the 25 fixture-matching files at
`test/binaries/candidates/diablo-2-demo-installer/installed-extracted/`, Node
v24.18.1, and this run's `source.json`, `preload.cjs`, `compile.cjs`,
`controller.cjs`, `scope.cjs`, `boot-command.json`, and queue/command records.
The retained module can be checked directly against the SHA above; canonical
recompilation uses `node compile.cjs` with the pinned resolver, under the compile
lock, after restoring its fresh output destinations. This is a recovery description
of a failed attempt, not a certified runnable gameplay recipe. Any future boot
requires a new authorized scope with sequential resource headroom; do not contact
port 18316 or replay this closed controller queue.
