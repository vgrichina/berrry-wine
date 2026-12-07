# Heroes III: ordinary guard victory, captured Ore Pit and five loose ore

Orrin defeated **27 Familiars**, received **113 experience** in the visible
victory dialog, and lost **1 Pikeman and 3 Archers**. He then captured the
**Ore Pit at (26,15)**: the game explicitly announced control and two ore per
day, and the settled map showed its red flag and “Owned by red player”. The
nearby loose ore at **(27,16)** added **five ore, 20 → 25**. Gold stayed
26,500 on Day 6; no future daily mine income was measured.

Evidence: `scratch/runs/heroes3-ore-pit-guard-and-ordinary-combat-20261207T1152/`.
Read `recovery-instructions.txt`, `immutablepins.json`, `postflight.json`,
`gameplay-milestones.json` and `result.json`. The unique per-game entry is
`scratch/perf-suite/heroes3_demo/ore-pit-guard-and-ordinary-combat-20261207T1152.json`.
Original-game inspection and ordinary guest input here are solely Windows 98
emulator compatibility/performance engineering. One worker, no spawning.

## Restore and ordinary route

The single original directly restored the specified S15832 BEST, SHA256
`efb89da6d3dba011fcf0a39dce1041227c847d34fcc1b33d7a2c45ac0012b49a`.
Before STEP, fresh native proof checks all **512 MiB including zero pages**,
all **46 instances × 4,322 mutable globals**, and all **19 canonical host
parts**. Orrin starts at (24,13), movement 1,560, gold 26,500, no path or
destination, camera (15,5).

The exact 179-input runtime remains Git
`cc97c8c007fd084bf04f82b7924aa08f9f35c229` plus the retained Dec 2 patch
SHA256 `0d86c9f32d6557552c6ee793b6f8f521278535f1a054c5ede88022d49c5608f6`.
Absolute Node 24.18.1, the retained arguments and all 24 media pins are recorded.
Base module SHA256 is
`cc0f27bdfabb54c4ef6a5f0a7612720045ca74d75e4e73436e5c306eb90fde04`;
snapshot twin is
`3ff7836cf01143549aa6620d36899355de7ead20a030101a5326eebd5864b36e`.
Shared current runtime WIP was not substituted.

Consumed hover at (376,376) names **Lots of Familiars**. Balanced click plots
`(26,16); (25,16); (24,16); (23,15); (23,14)` from the current root (24,13),
cost 582 against 1,560 movement. Ordinary M starts the approach and combat.
No hidden enemy-strength assumption is used. The visible auto-combat button
at (178,580) ignores a click during the enemy turn; the next balanced click
on Orrin's turn enables normal auto-combat. PNG08 shows actual victory and
the casualty/experience result. The surviving army has 11 Pikemen/3 Archers.

After acknowledging the result, Orrin returns to (25,16), movement 1,078.
Fresh Ore Pit hover and click at (344,248) now produce an accessible entrance
at **(26,15), cost 141**. The old blocked footprint is not reused as a route
claim: the new grid root is (25,16), cost zero. Ordinary M reaches the mine,
and PNG11 announces capture. Enter settles the map; PNG12 independently shows
ownership. Ore production is prospective, not credited as collected income.

Fresh hover at (344,312) identifies loose ore, and a current-root route from
(26,15) to (27,16) costs 141. Ordinary M collects five ore; the resource query
changes only ore 20 → 25, and tile type changes 79 → 3. PNG14 shows the gone
pile and ore 25. Final state is **(26,15), movement 796, gold 26,500, Day 6**,
camera (17,7), no path/destination. All inherited chests, Fountain, Witch Hut,
Magi and obelisk receive zero new credit.

## Qualification and retained limitations

The successful native-v4 fixture independently seeds and validates five exact
serialized state/grid/reward/combat/object queries. The combat query retains
byte identity with the established Dec 6 family. Eighteen bounded left-click
and hover points and twelve keys match full MSG tuples in both Dequeue and
Dispatch. The unchanged historical 120-point family is reused by reference.
Atomic query reading, native PNG serialization/800×600 decoding, save/continue,
independent saved-MEMM MSG reading and strict restored-fixture checks pass.
Fixture epochs are separate and the 1,000 trace cap is unchanged.

The first native-v2 main fixture passed, but its restored fixture rejected
unsupported `rmousedown` in this retained runtime. That process scope closed
and its endpoints were never contacted again. An offline v3 label replacement
also changed the Node path; this failed before native launch. The corrected
v3 fixture then stopped on a missing renamed config. Both runtime failures,
the offline setup error and all closures remain recorded. A new v4 directory,
config and endpoints omit unsupported right-click and pass before the sole
original. No automatic-review rejection occurred in this task.

The native PNG serializer/decoder was exercised on fixture paths; the fourteen
original PNG destination strings were **not each individually exercised before
the original**. This falls short of that requested qualification detail. No
later test or replay is presented as satisfying a pre-original requirement.
The inherited qualification summary labels `actualQueries:3` and
`exactKeyTuples:36` remain historical metadata; actual commands show five
queries and 48 key Dequeue/Dispatch tuples. `qualification-counters.json`
records that distinction. PNG02 precedes hover consumption; PNG03 supplies
the guard identification. PNG07's provisional resolution filename actually
shows ongoing combat; actual victory is PNG08. Visible 113 XP is not a
separately decoded hero-XP field measurement.

## Checkpoints and closure

Paths below are under `native-v4/original/` in this run:

| Checkpoint | Batch | SHA256 |
| --- | --- | --- |
| `first-ordinary-guard-victory.wasnap` | 17333 | `7f157b249ecf8dca02aef3c1d39fcbada98e4aff9d8f575aa7bcba819ee58c55` |
| `best-owned-ore-pit.wasnap` | 17653 | `dc784193a87926c7f376c389aba4fd739dd07bacf541f279e4a94787429a4e48` |
| `best-owned-mine-and-loose-ore.wasnap` | 17888 | `f202fb1413cc774a3e87ce9872448426c50fee215dc3a4e7f2661234796026a6` |

Prefer final BEST, 28,094,156 bytes. Every quiet save continues 40 batches.
FIRST retains the victory dialog; later BESTs are settled adventure state.
Offline chunk/global/host authentication and independent saved hero/movement/
gold reads pass. A second original restore of these new saves is not claimed.

The detached controller survived foreground return. Finite queues were at most
900 seconds, two weighted slots, no preemption. The sole original used
**2,096/2,600 advances, 13/28 choices and 14/14 reviewed original PNGs**, and
closed after roughly four minutes, below 55 minutes. Its 99 operator requests
and 548 control requests complete. Successful v4 fixture/restored/original
all normally QUIT, inputs up/queue zero; both EOFs and finished/fsynced gzip
logs are verified. Earlier failed fixtures are not relabeled normal quits.
All 121 recorded runtime PIDs are absent and slots 1/2 released. Minimum
successful-controller free /home is 6,760,660,992 bytes.

Exact Git plus supporting/owned-input patches and a byte-exact authored fixture
rebuild support recovery. CPU/FPS are null; no heavy capture, WARP, profile,
benchmark or Boat box was created. Box ID/state/expiry/create/delete/stop
receipt are all null. No maintained emulator defect/source fix was established;
only this note is committed. Frozen LF20320 producers, rejected actions AND
parts, foreign WIP, S8055 GM1/facts blocker and historical failures were not
modified by this worker. No Wine, Python, workers, worktrees, guest writes,
forced calls, timing clamp, closed-endpoint retries or public deployment.
Publication uses strict SSH; publication children and board watcher join before
`result.json` is written last.
