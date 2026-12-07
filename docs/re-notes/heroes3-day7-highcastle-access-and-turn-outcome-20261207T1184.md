# Heroes III: actual Highcastle-outskirts turn ends in elimination

**Gem attacks during the AI turn and defeats Orrin.** Normal auto-combat on
Orrin's defending turn resolves the actual result: **Gem Victorious / Orrin
Defeated**, with all 11 Pikemen and 3 Archers lost against one Centaur.
Acknowledge the result and the game displays **“You have been eliminated from
the game!”** Acknowledge elimination and it returns to the main menu. There
is no remaining human turn, human Day 7, town capture or recruitment.

Evidence: `scratch/runs/heroes3-day7-highcastle-access-and-turn-outcome-20261207T1184/`.
Read `recovery-instructions.txt`, `immutablepins.json`, `postflight.json`,
`gameplay-milestones.json` and `result.json`. Unique per-game entry:
`scratch/perf-suite/heroes3_demo/day7-highcastle-access-and-turn-outcome-20261207T1184.json`.
Original-game inspection and ordinary guest input are solely Windows 98
emulator compatibility/performance engineering. One worker, no spawning.

## Restore and native qualification

The sole original loads the preferred 1176
`native-v1/original/first-day6-southwest-exit-alive.wasnap`, **S18566**,
27,815,559 bytes, SHA256
`c61cf559714b8976ee1eeb2185791f9be780af0c2a42f7793fdc8f26080a7b3a`.
Before STEP, fresh native proof checks **every byte of 512 MiB including
zero pages, all 58 instances × 4,322 mutable globals and all 19 canonical
host parts**. Personally reviewed PNG01 shows Orrin (20,18), movement zero,
11 Pikemen/3 Archers, ore 25, gold 26,500, Day 6, camera (11,10), no path.

Runtime reconstruction authenticates the unchanged 179 inputs from Git
`cc97c8c007fd084bf04f82b7924aa08f9f35c229` plus the retained Dec 2 patch
SHA256 `0d86c9f32d6557552c6ee793b6f8f521278535f1a054c5ede88022d49c5608f6`.
Absolute Node 24.18.1, retained execution arguments and 24 media pins are
preserved. Base module SHA256:
`cc0f27bdfabb54c4ef6a5f0a7612720045ca74d75e4e73436e5c306eb90fde04`;
snapshot twin:
`3ff7836cf01143549aa6620d36899355de7ead20a030101a5326eebd5864b36e`.
Current shared runtime WIP is not substituted.

Before original, the authored native fixture independently validates all five
byte-identical serialized queries, atomic query reading, all **14 exact
permitted original PNG destinations**, 800×600 decoding, quiet save/continue
and independent saved-MEMM MSG reading. A separately restored native fixture
proves full-state restoration and **184 full Dequeue/Dispatch tuples**:
28 bounded points with move/down/up and eight E/Enter/D/Escape edges. The
points include auto-combat, acknowledgment and bounded town/recruit controls.
The unchanged historical 138-point/12-key family is reused without redundant
broad stress. Epochs stay separate; the 1,000-trace cap is unchanged. Three
fixture PNGs are personally reviewed. These are native transport/input tests,
not a simulation of the original game's outcome. No scope fails here.

## Actual AI turn, battle and remaining state

Balanced E starts autosave; with zero movement no End Turn confirmation
appears. PNG02 shows autosaving, then PNG03 shows the blue AI turn. The green
AI turn selects Gem (19,18); manager state becomes combat. PNG04 at S19068
shows the actual battlefield, Gem attacking and Orrin defending on the right.
No manual movement or attack against Gem is sent.

At S19248 the current stack is Orrin's defender-side Pikemen. One ordinary
auto-combat click at (178,580) enables auto-combat; the S19430 query confirms
it. Neutral advances reach finished=1 at S19830. **PNG05 at S19930 is the
explicit result**, not a partial or darkened battle. FIRST preserves that
dialog immediately and continues 40 batches.

Enter acknowledges the defeat. PNG06 at S20153 is the actual elimination
dialog. It is saved and continued 40. Another Enter acknowledges elimination;
PNG07 at S20356 shows the main menu. A later chronological BEST saves the menu
and continues 40. No New Game, replay, second restore or further turn is sent.

During AI turns the unchanged state/reward queries read the active AI player;
their resources and hero coordinates are not red progress or red income.
The old Familiar combat structure visible in a blue-turn query is inherited
stale data, not another battle. The raw reward `day:0` is not a calendar
decoder. No human Day 7, ore income, seven-day warning, town access or favorable
new interaction is claimed. All old rewards and visits receive zero new credit.

## Recovery and closure

**Prefer the preserved alive pre-turn S18566 over every new defeated/menu
save.** It remains unchanged, although its ordinary E continuation is now
proved unsafe. No safe alternative route is established by this task.

New checkpoints under `native-v1/original/` reproduce the resolved outcome:

| Checkpoint | Batch | Instances | SHA256 |
| --- | ---: | ---: | --- |
| `first-ai-initiated-gem-defeat-resolved.wasnap` | 19931 | 68 | `0c3d8e39d8b0abbd51d7876a0d8c94d985f94269bb17b91161ddb7ee76524219` |
| `later-normal-human-elimination-dialog.wasnap` | 20154 | 70 | `f98533d0036203a897af312507d4c4b10a708aeb88347488e931b6d2ef88d36f` |
| `best-later-elimination-acknowledged-main-menu.wasnap` | 20357 | 72 | `409c39b2be91169a4ea2f48df6d1b9adbe4808b83b28348512dc96fcdf3734cb` |

All authenticate container/chunks, every instance's 4,322 globals and all
19 host parts offline, with independent raw selected-hero/movement/gold reads.
Each continues 40 batches. None is restored in a second original; the query's
selected AI hero after elimination does not establish a remaining human hero.

The detached controller survives foreground return. One finite 900-second
queue takes weighted slots 2/3 without preemption. The sole original uses
**1,831/3,000 advances, 4/26 choices and 7/14 reviewed PNGs**, below 50 minutes.
All 43 operator requests and 420 original control requests complete. All three
native scopes normally QUIT, inputs up/queue zero, both EOFs and six finished,
fsynced, CRC-valid gzip logs. All **105 recorded runtime PIDs** are absent;
controllers/supervisors join and both slots release at 12:24:47 UTC. Minimum
sampled free /home is 6,353,350,656 bytes. The admission board line inherited
an S17888 description; this task actually restores S18566 as independently
proved by pins, command, boundary and fresh PNG, and the board is corrected.

Exact Git plus supporting/owned-input patches and a byte-exact authored fixture
rebuild support recovery. CPU/FPS are null; no WARP, profile, heavy capture,
timed benchmark or Boat box is created. Box ID/state/expiry/create/delete/stop
receipt are all null. No maintained emulator defect/source fix is established;
only this note is committed. Frozen LF20320 producers, rejected actions AND
parts, foreign WIP, S8055 GM1/facts and historical failures remain unchanged,
including the 1152 individual-PNG gap and 1164 manual Gem defeat. No Wine,
Python, worker, worktree, guest writes, forced calls, timing clamp,
closed-endpoint retry or public deployment. Publication uses strict SSH;
publication children and board watcher join before `result.json` is written last.
