# Cave Story: current CLI weapon/combat; earned-save attempt incomplete, 2027-01-01

Task evidence: `scratch/runs/P1-cave-current-earned-save-20270101T0045/`.

The requested route is ordinary Load of the legitimately earned 1540-byte
Start Point Profile, First Cave, Hermit Gunsmith, Polar Star, enemy combat,
return to a disk, ordinary Save, reset/Load of that disk save, and Quit.
Only original emulated Windows input is used; read-only observations serve
emulator compatibility engineering. No game state, Profile bytes, or snapshot
metadata is synthesized, and no older-module snapshot is imported.

Preparation authenticated current source `c7d51d7e4`, its normal locked FULL
build and six focused popup results, 168 compiler inputs, 196 canonical files,
and 439 asset/provenance pins. The shipped modules are tail
`da57c0bd2523ae18454f657d8da108b890125f584af06ffa81f10704301f7070`
and compat
`05e4f1fbb6be46190cb023c1e1b861ceb333fce28102819fa822c500b496d7b2`.
**New Delphi2009 qualification is SKIPPED: Verminest.exe is absent.**

The genuine Profile SHA-256 is
`9e1cfbb2cb24736fb00acd1e593b7ca93002dd03a13750aee4866ea05d0ec94c`.
Its existing ordinary-save receipt and provenance are authenticated without
changing the original file. The prior d4a4 CLI run proves weapon/combat/Quit
only on that older module; it did not reach a new save. Its actual recorded
inputs are retained by reference and selected for replay, with read-only
state comparisons that stop replay on divergence for live review.

The caller uses the registered `cave_story_en` CLI, frozen five-batch steps,
the maintained bounded control queue/driver, and `native-supervise.cjs` under
one nonblocking emulator slot. Down interacts, Z jumps/confirms, X fires,
Escape opens the Quit menu, and F2 resets through the ordinary menu before
Load. Six host-only checks cover the new replay helper and F2 edges; existing
unchanged controls are authenticated without repeating a qualification
campaign. ROOT granted one local original at 00:47:04Z, with runtime ending
01:47:04Z and the new 00:30 guard context. No API, browser, remote box, or
native/bootstrap qualification campaign was used. No snapshot was taken.

## Actual current gameplay

One CLI process, PID 1618730, loaded the genuine Profile. The first replay
consumed the prior recorded input through index 437; routine pictures were
omitted and observed state comparisons passed. Current selected pictures and
the exact ordinary inputs/replies are retained in the run, rather than a
sequence of frames. Read-only game observations corroborate the pictures:

| Batch | Actual observation |
| --- | --- |
| 1354 | Start Point, x243/y112, HP3, no weapon |
| 4148 | Hermit Gunsmith room reached through First Cave |
| 4348–4498 | Polar Star acquired, weapon2/level1 |
| 7249–7259 | Critter HP2→1→death/drop after ordinary X fire |
| 8884–8907 | Life Capsule dialogue, HP increased by3 to5 |
| 9350 | Return ascent hit the floor spike near x352/y304; HP5→0 |

The death is retained as `return-upper-ramp.png`. Ordinary Escape/F2 reset
and title Load restarted from the unchanged earned Profile in the **same
process**. Enemy contact differed on this second life: recorded input144
gave HP2 rather than3, and the water-crossing endpoint diverged. The earlier
partial `retry-route-audit.json` is not a full replay pass;
`retry-route-divergence.json` records that failure. Subsequent movement used
live observations and ordinary input.

The second life crossed the water, reached Gunsmith again, and acquired
Polar Star by batch14006. On the return, X fire defeated the bat at16766;
the critter subsequently changed HP2→1 at16863 and died/dropped at16873.
Selected `second-life-57-polar-star-award.png`,
`second-life-clearing-bat.png`, `second-life-critter-combat.png`, and
`second-life-critter-defeated.png` were personally viewed. The last successful
state was batch17218, First Cave x425.7734/y588.8867, HP1, weapon2, Z held.
The second life did not return to the capsule or Start Point disk.

## Caller and closure failure

At that last state, the operator was asked to `move` with X while Z remained
held. `move` requires all physical keys up, so its assertion correctly
rejected the command before issuing any new key edge. Its catch handler then
called nonexistent `client.cancel`, masking the assertion and exiting1.
The consumed caller remains unchanged. `caller-diagnosis.json` reproduces
this locally with the recorded state and confirms the queue exposes only
`send`/`finish`; it launches no guest and contacts no endpoint. A future
caller must use balanced `edge` calls for fire during held jumps, abort its
AbortController on failure, and preserve the original error.

The outer native tool session joined143; the operator joined1. The native
receipt, queue terminal report, and resource-final receipt are absent.
Both retained gzip streams lack trailers, so producer EOF, complete logs,
clean native supervision, and normal Quit are **UNKNOWN/unproven**. No
signal sender or causal link between the operator error and native exit is
attributed. `closed-scope.json` verifies the known wrapper/supervisor/owner/
CLI/operator processes absent, emulator slot2 available, owned watcher
stopped, and the task's disk-backed temporary directory removed. It does
not assert discovery of every unexposed helper PID. No stale endpoint was
contacted after failure.

The exact archive contains 5162 consecutive successful request/reply pairs;
it is partial gameplay evidence, not terminal completion evidence. There
was no `guestQuit` or `finish`, no new Save dialogue, no exported Profile,
and no reload of newly saved progress. The original earned Profile remains
unchanged. **Requested new disk Save/reload/Quit is not reached.** This is a
caller-limited partial result, not a proved emulator Save defect.

## Recovery

`planned-cli-args.json` holds the exact registered-app invocation: current
tail module, batch clock20ms, entropy42, 100000-instruction batches, frozen
input, and the genuine Profile mounted at `c:\\profile.dat`.
`recorded-route.json`, `route.jsonl`, and
`queue/completed-exchanges.jsonl` preserve the planned and actual inputs.
`current-source-binding.json` authenticates c7d51 source, both shipped
modules, and facts retained by the P2 run; `media-verified.json` authenticates
the 439 assets. `relevant-binary.diff` is empty. Source is recovered from
Git, not a source-tree copy. The task retains new caller patches and a
hashed artifact inventory beside `result.json`. A future runtime needs
fresh authority and a corrected caller; this consumed grant is closed.
