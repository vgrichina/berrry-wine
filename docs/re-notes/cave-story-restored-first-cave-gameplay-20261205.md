# Cave Story restore-input launch error, 2026-12-05

Tasks T-c2cdfca7 / T-797f7d86. Evidence:
`scratch/runs/cavestory-restored-first-cave-gameplay-20261205T193536/`.
**The sole game run failed before restoring S2700 because this worker's
argument preparation renamed the existing snapshot input accidentally.
No observed progress, new checkpoint or canonical capture. CPU_NULL.**

This is Windows 98 WebAssembly emulator compatibility engineering. Planned
ordinary Left/Right, Z jump and Up door input affects only the guest game.
No arbitrary guest patches, Wine reference runs, workers, benchmark boxes
or deployments were used. No maintained emulator code changed.

Read the current instructions, CLI/snapshot/performance/workflow documents,
current board and three preceding Cave Story handoffs. Preserved the original
module `15217e722d8331b58623307ce79915eaf2ea03c893d89eafdc4908bcda69db83`
and S2700 `2c80be7f3cfd810817c3c92b4a693db7d63e640daf2afa3d70ea665cbb7c08ba`.
All 98 historical files, 436 media pins and the original canonical recipe
remain byte-exact. No historical UNKNOWN or rejected scope was revisited.
The historical Start Point water/health3 observation is not new evidence.

## Dependency and harmless preflight

The fresh 9,166-file source/dependency superset includes all four previous
omissions individually: module, region mirror, compiler facts and Sleep PE.
The AST audit records 10,200 resolved literal require edges. Both
`worker_threads` and `node:worker_threads` started and closed the real pinned
scanner successfully. The run-local gate checks synchronous/asynchronous
readFile, promises.readFile and CommonJS JavaScript compilation. It rejects
unlisted content reads and mismatches, and records each scanner thread
separately. Process-identity metadata reads are explicitly dynamic. Direct
file-descriptor reads, streams and generated task outputs are outside that
content audit; this is not a general filesystem sandbox or complete proof
of every computed import. Git identity, relevant binary diff, untracked
runtime patches and source/media pins retain source recovery.

Preparation had an early CLI launch invocation before argument files existed;
no child started. The first harmless CLI child then failed before guest
execution because the new gate rejected `/proc/<pid>/stat`, used by maintained
process observation. Both failures are retained. The corrected gate classifies
that observation separately. These are harness failures, not game failures.

A separate fresh harmless CLI fixture completed nonce/ping, balanced
Left/Right/Z/Up edges, small steps, snapshot status, a scheduled save at10,
and recorder boundaries10/12. The actual primary-surface probe returned no
surface for Sleep; game-presentation decoding remains unqualified. Durable
END and closure of every WARP writer descriptor were checked before quit.
The fixture exited0 without tracked leaks. Production input source checks
and all215recorder terminal-boundary checks passed. No maintained code changed,
so a new full code build was not required.

## Sole game and exact blocker

One global slot (3) admitted the 512MiB Cave Story child at19:39:41UTC,
with180-second admission and600-second native runtime limits. The finite
780-second overall watcher closed normally after the child exited. Disk
stayed above4.1GB during the game. The original executable and its435assets
mounted, but snapshot loading raised ENOENT for
`scratch/runs/cavestory-current-gameplay-perf-20261205T182441/gameplay.wasnap`.
The valid original input is **S.wasnap** in that same historical run.

The cause is this worker's broad string replacement of `/S.wasnap` when
renaming the new output to `gameplay.wasnap`. It also changed
`--snapshot-load`, which the harmless fixture does not exercise. The selected
game vector therefore did not receive an adequate input-path preflight.
`record-command.json` and `record-args.json` preserve the failed vector.
The child exited1 before a control listener, normal restore or game command.
No stale endpoint was contacted, and no second game admission was attempted.

Recovery preparation now restricts that rename to `--snapshot-save`.
`next-fresh-command-preparation-only.json` and `next-command-check.json`
retain a statically checked corrected vector and exact input hashes. It was
not launched. Any future game needs fresh authorization and fresh endpoints;
this task's closed paths are evidence only.

The game WARP is a32-byte header with zero calls and no END; its boundary
sidecar is empty. No checkpoint or new scene observation exists. Duration,
presentations, strict FULL memory/all mutable globals/all instances/both
endpoints V8+SpiderMonkey checks remain unavailable. Incomplete work is
excluded from measurement. The supplemental preparation at
`scratch/perf-suite/cave_story/restored-first-cave-gameplay-20261205/cave_story/`
is accepted only with allowPreparations and refused as a measurement.

Native receipts report no tracked leaks. All owned native/launcher/scanner
and deadline-watch processes are absent; owned listeners and output handles
are gone and inherited slot descriptors closed. Guest stdout/stderr were
direct log descriptors, so independent guest pipe EOF was not measured;
completed tool launchers and absent writers establish output closure.
Board watcher closure and final cleanup are recorded before result.json.
No quiet box was created: box ID/state/expiry/create/delete/stop receipt are
all null. Historical signal senders remain unknown. This worker stops with
the gameplay goal incomplete.
