# Red Alert refinery delivery and income

Run `scratch/runs/ra95-refinery-income-20261205T003731/` resumed the retained
ordinary powered-base **S5247** save, built and placed an Ore Refinery, and
observed its harvester collect ore, return loaded, unload and depart empty.
Credits increased **3700 → 4400 (+700)**. No purchases, sales or new orders
occurred during collection, return or unloading. This is new ordinary gameplay
evidence; the preceding exclusive-budget timeout launched no guest.

| Batch | Personally inspected visible state |
|---|---|
| 5248 | Normal restore: powered base, 5700 credits, refinery available |
| 7296 | Refinery production underway, 4773 credits |
| 9796 | Refinery READY, 3700 credits |
| 9844 | White placement footprint at displayed `(375,305)` |
| 10100 | Completed refinery and harvester |
| 10132 | Selected departing harvester, empty cargo pips |
| 11332 | Harvester at ore field, 3700 credits |
| 12332 | Green cargo pips during collection, 3700 credits |
| 13332 | Loaded truck approaching refinery, five green pips, 3700 credits |
| 13844 | Truck unloading at refinery, credits already 4123 |
| 14356 | Truck departed empty, credits 4400 |
| 14420 | Further no-input continuation, credits remain 4400 |

Only original Windows 98 game controls were used, solely for emulator
compatibility testing. Inputs were refinery production, placement and truck
selection. No cheats, private guest patches, guest-state writes, Wine reference
runs, disassembly, workers or WARP were used. One unsupported HTTP command
shape was rejected before game input; the correct `cmd` shape was then accepted.
The runtime remained healthy; no failed runtime was restarted or contacted.
The complete command/reply journals retain this preparation error.

## Save and normal restore

The new ordinary save is `income.wasnap`, **S14357**, 11395705 bytes,
SHA-256 `bce8d86d96ffd0acb8382ba01b691e8c27270f34223da372c8d13b7f6cec4d5e`.
A separate small normal restore loaded all **19 parts and two cooperative
instances**, then advanced 63 batches to S14420. The complete 640×480 PNG is
byte-identical to the original at S14420, SHA-256
`63516fa1138be300826869a3c156e8f2648d8f379e65698d55027b3326d3ab15`.
Both images were personally inspected. This checks restored visible progress;
no full-memory, globals, crossing or performance equivalence is claimed.

Both runs used absolute Node 24.18.1, the retained `base.wasm` SHA-256
`1ed327e82428fed8930e503f2ad810db5740185089739ea0c3392cdcfe0ab3e9`
and its retained `base.snapshot.wasm` twin SHA-256
`bb1ea90e3bfe2327cb5b49668a1db13cd2abfd358b76db22498fab39f4c94fea`
in `scratch/runs/20261204-ra95-mission-progress/`. Normal admission accepted
the snapshot without fingerprint overrides. Execution stayed `--clock=batch
--tick-ms-per-batch=33 --batch-size=100000`, fixed registered 512 MiB,
software canvas, displayed pointer coordinates. The module retains its older
source provenance; this is not qualification of the current build artifact.

The run's `recovery-recipe.json`, exact arguments, input/media pins, source
patches and observed host-source hashes retain recovery information. Host
hashes observed during gameplay did not change before the restore check, but
this was not an actual require census. All prior snapshot/module/media inputs
were checked unchanged. Parent capsules and open-comparison inputs remain
pinned, with no replaced task-owned closed input to archive.

## Closure and limits

The batch reservation replaced the obsolete ordinary-budget lock. Each guest
acquired one global emulator slot, with finite admission waits, under
`tools/native-supervise.cjs` and finite process-group deadlines. Original
and restore runtimes exited 0; both supervisors report `leaked:false`, and
all tracked PIDs plus supervisors were absent at closure. Original closure
was harness Quit, not the native game menu. No stale endpoint was contacted.

The 6 GB free-space guard never triggered: sampled minimum **8971628544
bytes**. This is sampled evidence, not an all-times guarantee. New local
artifacts stayed below 20 MB, within the hard 100 MB cap. No code change,
full build or perf CPU measurement was needed. No temporary box was created;
box ID, state, expiry and stop receipt are all null. Evidence checks and
publication precede `result.json`, written last.
