# Cave Story preflighted First Cave route, 2026-12-05

Tasks T-c2cdfca7 / T-797f7d86. Evidence:
`scratch/runs/cavestory-preflighted-first-cave-route-20261205T190104/`.
**The sole game admission expired after180seconds without a slot (exit75).
No Cave Story process started. First Cave, a new checkpoint and a canonical
replay remain incomplete. CPU_NULL.** No guest failure was established.

This is emulator compatibility engineering on emulated guest keyboard input
and original game state. Normal Left/Right, Z jump and Up door input were
planned; no arbitrary guest patch, Wine reference run or host-input capture
was used. Read CLAUDE, CLI/input, snapshot, perf, workflow and relevant Cave
Story recovery/route notes. Personally inspected the predecessor's actual
DirectDraw presentation: lower-left water in Start Point, health3. That
historical view is not a new game observation.

## Preflight

Recovered the prior result, recovery plan, arguments and maintained controller.
The original S2700 snapshot remains SHA-256
`2c80be7f3cfd810817c3c92b4a693db7d63e640daf2afa3d70ea665cbb7c08ba`;
retained module remains
`15217e722d8331b58623307ce79915eaf2ea03c893d89eafdc4908bcda69db83`.
Preparation verified98historical files and436media pins, saved Git identity,
relevant binary diff, owned/untracked runtime patches and6,876source pins.
Unique module, snapshot, region mirror and compiler facts are referenced at
existing paths; no source tree or media copy was made. These inventories do
not establish complete actual-read dependency qualification.

A harmless authored Sleep PE ran through the maintained CLI, controller,
control server, snapshot integration and recorder with the intended trace,
frozen, clock, seed and recorder flags together. Commands waited for its
actual listener announcement. Balanced Left/Z/Up edges, step, PNG, snapshot
status, scheduled checkpoint save at10, WARP boundaries10/12 and quit passed.
The read-only primary-surface probe executed; Sleep has no DirectDraw primary,
so actual game surface decoding is unqualified. The fixture exited0, without
signals or leaked tracked processes. Its sampled free-disk minimum was
4,689,920,000bytes and its single global slot was released.

Preflight exposed two controller mistakes before any game launch. A local
readiness check attempted to read a nonexistent log while the fixture was
still queued; no network command was sent. The controller now returns
NOT_READY before that read. An optional input-state request omitted its
required printable ID and was rejected despite --trace-input-dispatch.
The fixture stayed healthy and completed normally. The selected gameplay
command set omits that optional diagnostic and uses screenshots/ACKs. Neither
mistake is evidence of guest failure. Original controller behavior otherwise
remains maintained; reversible harness changes are confined to this run.

Source-only production input checks passed. All215maintained recorder
terminal-boundary checks passed. One test invocation used a nonexistent
filename; the corrected existing test passed. No maintained code changed,
so no code build/commit was required.

## Admission and closure

The sole Cave Story request used maintained emu-slot-runner and native
supervision, weight1,180second admission,600second runtime cap, sampled
1.5GBdisk floor and an overall19:14:04UTC deadline. It failed to acquire any
of the three weighted global slots. The receipt is queue-timeout/75/slots[].
There was no native game child, restore, listener, game command, door
transition, checkpoint, game WARP or END observation. No second admission or
fresh game session was attempted. Planned3200..3700batches do not establish
10,000guest milliseconds; actual duration and presentation counts remain null.
Strict FULL memory/all mutable globals/both instances/both endpoints V8+SM
checks were not run. Incomplete work is excluded from canonical measurement.

Postflight again verified all98historical files and436media pins. The original
canonical recipe is unchanged; the supplemental preparation entry is
`scratch/perf-suite/cave_story/preflighted-first-cave-route-20261205.json`.
Maintained loadRecipe accepts it only as a preparation and refuses measurement.
Earlier unknown SIGTERM senders remain unknown. This run's overall watcher
also returned143 without a sender receipt; no attribution is inferred, and
no game was running. Fixture/game-admission launchers, recorded fixture child,
overall watcher and board watcher are absent. Streams and fixture scanner
Workers ended with their scope; no owned listener or weighted slot remains.
No workers, quiet boxes or deployment were created. Box ID/state/expiry/
create/delete/stop receipt are all null. Recovery plan, commands, fixture logs,
source patches, preservation and cleanup checks remain in the run; result.json
is written last. This bounded worker stops with the game goal unmet.
