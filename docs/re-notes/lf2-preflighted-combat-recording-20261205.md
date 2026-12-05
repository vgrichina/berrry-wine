# LF2 preflighted combat recording, 2026-12-05

A complete representative combat WARP now passes strict FULL replay in V8 and
SpiderMonkey. The isolated maintained suite accepts its recipe and projection.
S1202–S1252 contains 50 batches at 200 ms: 10,000 guest milliseconds and 162
DirectX presentations. CPU remains null; no benchmark box was created.

Evidence: `scratch/runs/lf2-preflighted-combat-recording-20261205T211441/`.
Suite: `scratch/perf-suite/lf2-preflighted-combat-recording-20261205/little_fighter_2/`.
This continues [the current combat checkpoint](lf2-current-match-combat-gameplay-20261205.md)
and [the prior driver failures](lf2-restored-combat-complete-recording-20261205.md).
Guest input implements Windows 98 emulator compatibility, never real-user capture.

## Useful original combat

The registered original LF2 executable and retained media pins match. The
existing reduced three-fighter compatibility profile remains in use; the stock
roster capacity is unqualified. The retained normal module is
`15217e722d8331b58623307ce79915eaf2ea03c893d89eafdc4908bcda69db83`.
Original S2495, module/media/recipes, rejected actions and earlier incomplete
recordings remain unchanged. No identity gate or snapshot metadata was rewritten.

Personally viewed S1207 and S1210 show P3 beside P2, facing left, then attacking
through ordinary Enter. P2's pose changes and its second HUD red span at row64
falls from 51 to 46 pixels. The CPU is apart from those fighters. This proves
P3 damage to the human-controlled P2 slot, not CPU damage or defeat. Later
captures retain the live arena; CPU's first red span remains 124. No enemy
defeat or match completion is claimed. Both Enter presses and both releases
appear in actual host dequeue traces; each release has subsequent consumed steps.

## Driver preflight and complete capture

Node `/home/user/.nvm/versions/node/v24.18.1/bin/node` provides zstd. The driver
checks that capability and syntax before game admission. A tiny authored
PeekMessage/Sleep PE executes through the actual CLI, consuming balanced keys.
The exact driver exercises persistent nonce ACKs, PNG, eval diagnostics,
snapshot status/save, END inspection and ordinary quit, with at most five total
steps per request. Fixture writer FDs close before quit; native exit is 0 and
both streams reach EOF. Strict FULL V8/SM match all 512 MiB and all 4,411 mutable
globals in the sole instance at both fixture endpoints.

Intermediate preflight author errors are retained: one missing semicolon,
a Sleep-only fixture that never dequeued its release, and an initially incorrect
polling-fixture loop displacement. These were corrected before admitting any
original game. None is attributed to the guest or an unknown signal.

Exactly two original scopes run. The first normally restores S1202, performs
combat, finishes the finite WARP, confirms real END and two endpoint-global
records, and verifies all WARP writer FDs closed before ordinary quit. It exits
0 with both streams EOF and no native leaks. Strict FULL V8 and SpiderMonkey
independently match all 512 MiB and all 4,411 globals, all instances, at both
S1202 and S1252, without settings, loose matching, flushing or endpoint edits.
The final hash is `[3685742983,1566507020]`; the replay executes 50 run calls
and 51 consecutive marks.

The initial restore PNG and full memory match historical S1202 exactly. Its
saved-global comparison honestly reports one difference: `__wrg4891`, identified
by retained compiler facts as `$api_log_on`, changes 0→1 because the normal
`--trace-input-dispatch` host option enables logging after restore. The original
all-global equality assertion fails and is retained; `initial-restore-diagnostic.json`
describes the precise difference. Actual recorded start/end globals both pass
strict FULL unchanged. This diagnostic configuration is not hidden as an exact
all-global historical restore.

After END, an ordinary quiet save returns actual batch1254. `aligned.png` is
captured at that same boundary. The second and final scope normally restores
that new S1254 checkpoint through all19 host parts: PNG bytes, full512MiB memory,
all4410 saved globals plus synthetic depth0 match exactly. It advances a finite
two-batch proof WARP, closes its writers, then quits normally0/bothEOF/noLeaks.
Its strict FULL replay also passes in V8 and SpiderMonkey at both boundaries.

## Recovery and publication

`game-restore/command.json`, `checkpoint-restore/command.json`, retained module,
region map, facts, driver scripts, capture HEAD and binary working-tree diff
provide recovery inputs. The module is retained input, not a claim that today's
working tree produced it. The canonical recipe uses the capture's current host
HEAD plus its binary diff, with independent module/snapshot/media hashes.
No source-tree archive or media copy was made. Source/runtime inventory is not
claimed as an actual-read audit.

The maintained `loadRecipe`, `projectCapture` and `loadSuite` accept the isolated
canonical entry. Both engine CPU values are null: verification disables clocks
and no quiet measurement was attempted. Historical suite entries are untouched.

Original scopes have180-second admission,600-second runtime and780-second overall
bounds, a 1.5GB minimum free-space guard, and one weighted global flock slot for
the512MiB guest. No workers, remote boxes, Wine reference runs or deployments.
There is no maintained emulator/source fix or build claim: this publication is
documentation only. Owned processes/watchers close and slots release before
`result.json` is written last. Box ID/state/expiry/create/delete/stop receipt are null.
