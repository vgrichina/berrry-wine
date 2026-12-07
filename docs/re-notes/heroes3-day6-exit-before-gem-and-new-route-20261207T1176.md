# Heroes III: Day 6 southwest exit, alive outside the Ore Pit bottleneck

**Orrin leaves the Ore Pit bottleneck on Day 6 and reaches (20,18) alive.**
The route goes through (25,16), (24,16), (23,16), (22,17) and (21,18).
Movement is exhausted at the destination. Current consumed hover identifies
**Gem the Druid at (18,18)** and **Highcastle, Castle** nearby. No attack or
End Turn is sent. No new town, ship, resource, object reward or victory is
earned, and safe continuation through the next enemy turn is unproved.

Evidence: `scratch/runs/heroes3-day6-exit-before-gem-and-new-route-20261207T1176/`.
Read `recovery-instructions.txt`, `immutablepins.json`, `postflight.json`,
`gameplay-milestones.json` and `result.json`. Per-game entry:
`scratch/perf-suite/heroes3_demo/day6-exit-before-gem-and-new-route-20261207T1176.json`.
Original-game inspection and ordinary guest input are Windows 98 emulator
compatibility/performance engineering. One worker, no spawning.

## Earlier recovery and native qualification

The sole original intentionally loads the preserved 1152
`native-v4/original/best-owned-mine-and-loose-ore.wasnap`, **S17888**,
28,094,156 bytes, SHA256
`f202fb1413cc774a3e87ce9872448426c50fee215dc3a4e7f2661234796026a6`.
Neither the Day 7 S19095 save nor the S20117 defeat is loaded.
Before STEP, actual native proof checks **every byte of 512 MiB including
zero pages, all 58 instances × 4,322 mutable globals and all 19 canonical
host parts**. The first actual PNG is personally reviewed before advancing:
Orrin (26,15), movement 796, ore 25, gold 26,500, Day 6, camera (17,7).

Runtime reconstruction authenticates 179 inputs from Git
`cc97c8c007fd084bf04f82b7924aa08f9f35c229` plus the retained Dec 2 patch
SHA256 `0d86c9f32d6557552c6ee793b6f8f521278535f1a054c5ede88022d49c5608f6`.
Absolute Node 24.18.1, retained execution arguments and 24 media pins are
preserved. Base module SHA256:
`cc0f27bdfabb54c4ef6a5f0a7612720045ca74d75e4e73436e5c306eb90fde04`;
snapshot twin:
`3ff7836cf01143549aa6620d36899355de7ead20a030101a5326eebd5864b36e`.
Current shared runtime WIP is not substituted.

Before original, the authored native fixture tests all five exact serialized
queries, independent field oracles, atomic query reading, all **14 exact
permitted original PNG destination strings**, 800×600 decoding, quiet
save/continue and independent saved-MEMM MSG reading. A separate restored
fixture proves strict full-state restoration and **108 full Dequeue/Dispatch
tuples** for 18 additional southwest points: x=184/216/248,
y=248/280/312/344/376/408, each with move/down/up. The unchanged ordered
138-point/12-key families and five query strings match 1152 exactly; broad
stress is not repeated and the 1,000-trace cap is unchanged. Three fixture
PNGs are personally reviewed; all fourteen destination writes have the same
authenticated fixture PNG bytes. No native scope fails in this task.

After all runtime scopes close, the first offline metadata validator mistakes
a state query's array-valued `path` for a save receipt's string path and throws.
Its source and failure record remain unchanged. A new `metadata-v2.cjs` adds
the string type guard and passes; no runtime endpoint is contacted.

## Actual route and visible limit

Fresh consumed hover and current-root grid establish (25,16), cost 141;
the plotted one-node path is checked before balanced M. Orrin reaches
(25,16), movement 655. A fresh hover recalculates the grid with (25,16)
at cost zero; (24,16) is ordinary accessible land, flags 1/cost 100.
The checked one-node route reaches (24,16), movement 555, on Day 6.
This is the passage occupied by Gem in the previous Day 7 attempt; that
historical enemy position is not assumed to describe Day 6.

At (24,16), fresh hovers produce a current-root route to (20,18), displayed
grid cost 482. The destination-first plotted path is exactly
`(20,18); (21,18); (22,17); (23,16)`. Balanced M reaches (20,18),
camera (11,10), empty path/destination, movement **0**. The grid estimate
does not establish the final movement debit: 555 → 0 is the actual query
result. No emulator defect is inferred from this difference.

PNG08 shows the new Day 6 position outside the bottleneck, with 11 Pikemen
and 3 Archers alive. FIRST is saved immediately and continued 40 batches.
At this new camera, consumed hover (248,280) identifies **Gem the Druid**
at (18,18) in PNG09. Hover (280,248) identifies **Highcastle, Castle** in
PNG10. The fresh grid has root (20,18) cost zero, free (19,18) cost 100,
Gem (18,18) flags 3/cost 200 and town entrance (18,17) flags 3/cost 241.
These are reachable-path estimates, not remaining movement or permission to
win combat. All available movement has been used. No all-terrain-exits-blocked
claim is made: the observed limit is zero movement with the known stronger
enemy nearby. A safe next turn is unproved, so this run preserves Orrin
without E or another Gem encounter. The later BEST is also continued 40.

Resources remain ore 25/gold 26,500 and the actual PNG calendar remains
Day 6. The legacy query's raw `day:0` is not a calendar decoder. Inherited
mine capture, loose ore, income, guard victory and all repeated visits receive
zero new credit; this is a new timed route from the preserved Day 6 state,
not a claim that every traversed tile was previously unvisited.

## Recovery and closure

Both quiet saves are under `native-v1/original/`:

| Checkpoint | Batch | SHA256 |
| --- | ---: | --- |
| `first-day6-southwest-exit-alive.wasnap` | 18566 | `c61cf559714b8976ee1eeb2185791f9be780af0c2a42f7793fdc8f26080a7b3a` |
| `best-day6-escaped-toward-highcastle-alive.wasnap` | 18730 | `2b3d096fd7d02737666997cd93343c36802db13ba57da186306b687be73b163d` |

Both retain (20,18), zero movement, ore 25/gold 26,500, Day 6, the surviving
army and no path/destination. FIRST has action -1 and invalidated hover;
BEST retains cached town-hover action 5 after moving the pointer onto UI.
That cache is disclosed rather than called a fully cleared hover state.
Offline container/chunk/global/host authentication and independent raw saved
hero/movement/gold reads pass. Neither save is restored in a second original.
Prefer FIRST for its clean hover state; BEST preserves the same alive route
after the visible enemy/town investigation. A future authorized continuation
must freshly prove all saved instances before STEP and inspect the scene.

The detached controller survives foreground return. One finite 900-second
queue takes weighted slots 1/2 without preemption. The sole original uses
**882/2,600 advances, 14/24 choices and 11/14 reviewed PNGs**, below 50 minutes.
All 68 operator requests and 262 original control requests complete.
All three native scopes normally QUIT, inputs up/queue zero, both EOFs and
six valid finished/fsynced gzip logs. All **81 recorded runtime PIDs** are
absent. Supervisors/controllers join and both slots release at 12:15:50 UTC.
Minimum driver free /home is 6,502,305,792 bytes.

Exact Git plus supporting/owned-input patches and a byte-exact authored fixture
rebuild support recovery. CPU/FPS are null; no WARP, profile, heavy capture,
timed benchmark or Boat box is created. Box ID/state/expiry/create/delete/stop
receipt are all null. No maintained emulator defect/source fix is established;
only this note is committed. Frozen LF20320 producers, rejected actions AND
parts, foreign WIP, S8055 GM1/facts and historical failures remain unchanged,
including the 1152 individual-PNG qualification gap. No Wine, Python, worker,
worktree, guest writes, forced calls, timing clamp, closed-endpoint retry or
public deployment. Publication uses strict SSH; publication children and board
watcher join before `result.json` is written last.
