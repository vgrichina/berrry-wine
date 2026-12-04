# AoE II original trial: completed villager training, 2026-12-04

The registered `aoe2` original Trial Coastal Map now has a completed ordinary
economy checkpoint: H selects the Town Center, C spends 50 food, training
finishes, and population increases **4/5 → 5/5**. No emulator or controller
change was needed for this objective. This is Windows 98 emulator compatibility
work; ordinary guest keyboard input runs the unmodified demo.

Evidence: `scratch/runs/20261204-aoe2-villager-completion/`. All named frames
below were personally viewed. This result advances beyond the previous
food-spend/training-start checkpoint; mouse selection and ground movement
remain unqualified. The previously documented hover-pump blocker is not fixed
or retested by this keyboard-only route.

## Original gameplay observations

| Batch | Ordinary input / guest-rendered state | Named frame |
|---|---|---|
| 1780 | Coastal terrain, initial units, food 200, population 4/5 | `coastal-before.png` |
| 1801 / 1803 | H down / up selects the Town Center | `town-center.png` at 1820 |
| 1822 / 1824 | C down / up queues one villager | `training.png` at 1860: food 150, training 14%, population 4/5 |
| 2200 | Queue cleared, food 150, population 5/5, additional villager beside the Town Center | `completed.png` |
| 2220 / 2222 | Period down / up selects an idle villager and recentres | `idle-villager.png` at 2250 |

The population, food, training percentage and unit selection are observations
of the original guest's UI, not direct decoded player-structure fields. The
retained full-state snapshot and exact restore comparison below additionally
cover guest memory and globals. This task does not claim harvesting, building,
combat, mouse movement, or broad gameplay qualification.

## Retained snapshot recipe

All 96 manifest paths (EXE plus 95 required files) exist; `media.json` retains
their sizes and SHA-256 values. No media download or installation was needed.
The three prior AoE II run directories no longer contain their documented
`.wasnap` inputs, so one bounded ordinary first-run route regenerated the
checkpoint. `route-command.json` retains that exact vector and its supervisor.

`coastal.wasnap` saved at batch **1800**; the gameplay run restored it with
normal module/configuration checks and saved `completed.wasnap` at **2201**.
Use the maintained runner and the following identical execution settings:

```text
--app=aoe2 --no-build
--wasm=scratch/runs/20261204-aoe2-villager-completion/current.wasm
--no-close --quiet-api --quiet-blocks
--batch-size=50000 --tick-ms-per-batch=100 --repaint-every=10
--entropy-seed=42 --wall-clock-ms=946684800000
--snapshot-load=scratch/runs/20261204-aoe2-villager-completion/coastal.wasnap
```

`training-command.json` includes the finite limits, precise input schedule,
one weighted global emulator slot, and native supervisor with a 6 GB free-disk
guard. `run.cjs training` reproduces it from the repository root. To continue
after completed production, substitute `completed.wasnap` and schedule input
after batch 2201. The module must match; a future rebuilt module is not a
drop-in replacement for these snapshots. Regenerate with `run.cjs route` if
the retained module or snapshots are unavailable.

A separate finite `roundtrip` scope restored the completed snapshot and saved
again at **2201 without guest execution**. All **22 non-META chunks** matched
exactly: memory, globals, 19 host parts and DIGS. META differs in save metadata.
`roundtrip-comparison.json` retains every chunk result/hash.
`restored-completed.png`, viewed at native 1024×768, still shows food 150,
population 5/5, an empty training queue and the new villager. Scheduled
captures use the runner's 640×480 presentation, so no cross-size PNG equality
is claimed. This is a save/load roundtrip, not an A/C continuation comparison.

## Build, publication and limits

The task freshly compiled `current.wasm` and its compatibility sibling from
shared current sources under `/tmp/wine-build.lock`, using
`tools/build-compile-wat.js --out=…/current.wasm --no-facts`.
`base-commit.txt`, `relevant.patch`, `relevant-after.patch`, `compile.log` and
the retained modules identify that shared dirty checkout. It includes peer
work and is not an exact committed-HEAD runtime or full-build claim. No source,
controller or existing test assertion was edited. This publication changes
only game notes; no code/build-gate repair is claimed.

All three native scopes exited zero with `leaked:false`; slot locks and disk
monitors closed. No process endpoint was exposed or reused. No workers,
benchmark, performance measurement, Boat box or public deployment were used.
Box ID/state/expiry/stop receipt are all null. `result.json` is written last.
