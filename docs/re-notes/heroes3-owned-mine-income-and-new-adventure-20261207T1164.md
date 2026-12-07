# Heroes III: first Ore Pit income, then defeat against Gem

**Actual daily Ore Pit income is proved: ore 25 → 27 on Day 6 → Day 7.**
Gold remains 26,500; the expected separate 500 gold does not arrive. The
game warns that red has seven days to capture a town. A subsequent new
encounter with **Gem the Druid at (24,16)** resolves in defeat: Orrin loses
all 11 Pikemen and 3 Archers and abandons red; Gem loses one Centaur.
No favorable new pickup, adventure reward, mine capture or victory is earned.

Evidence: `scratch/runs/heroes3-owned-mine-income-and-new-adventure-20261207T1164/`.
Read `recovery-instructions.txt`, `immutablepins.json`, `postflight.json`,
`gameplay-milestones.json` and `result.json`. The unique per-game entry is
`scratch/perf-suite/heroes3_demo/owned-mine-income-and-new-adventure-20261207T1164.json`.
Original-game inspection and ordinary guest input are solely Windows 98
emulator compatibility/performance engineering. One worker, no spawning.

## Direct recovery and qualification

The sole original directly loads the specified 1152 final BEST S17888,
28,094,156 bytes, SHA256
`f202fb1413cc774a3e87ce9872448426c50fee215dc3a4e7f2661234796026a6`.
Actual pre-STEP native checks prove every byte of **512 MiB including zero
pages, all 58 instances × 4,322 mutable globals, and all 19 canonical host
parts**. Orrin starts at (26,15), movement 796, ore 25, gold 26,500, Day 6,
camera (17,7), no path or destination.

The exact 179-input runtime remains Git
`cc97c8c007fd084bf04f82b7924aa08f9f35c229` plus the retained Dec 2 patch
SHA256 `0d86c9f32d6557552c6ee793b6f8f521278535f1a054c5ede88022d49c5608f6`.
Absolute Node 24.18.1, retained execution arguments and all 24 media pins are
authenticated. Base module SHA256 is
`cc0f27bdfabb54c4ef6a5f0a7612720045ca74d75e4e73436e5c306eb90fde04`;
snapshot twin is
`3ff7836cf01143549aa6620d36899355de7ead20a030101a5326eebd5864b36e`.
Current shared runtime WIP is not substituted.

Before original, a native authored fixture independently validates all five
exact serialized queries, atomic query reading, PNG serialization/800×600
decoding, save/continue, independent saved-MEMM MSG reading and strict fixture
restore. All **14 exact permitted original PNG destination strings** are
exercised and decoded in that fixture before original launch; only ten are
needed by the original. The unchanged 138-point/12-key families are reused
with the established full MSG Dequeue/Dispatch evidence; queries are byte
identical to 1152. No redundant broad input stress or raised 1,000-trace cap.
No new coordinate or query family is sent to the original.

An offline preparation failure, a remaining `native-v2/fixture.exe` stat path,
occurs before native launch. Its source and partial metadata remain in
`offline-failed-v1/`; separate corrected preparation succeeds. No native scope
fails and no endpoint is retried. The inherited dormant unsupported right-action
branch has an empty coordinate list: no right-action is sent. The prior 1152
failure history and individual-PNG qualification gap remain historical.

## Actual income and new encounter

Balanced E opens the visible movement-left confirmation. Balanced Enter starts
the turn transition. Queries during blue/green turns belong to those active
players and are not red income evidence. The later human side 0/Orrin query
has ore 27 and gold 26,500; PNG04 independently shows **Day 7**, the same
resources and the townless warning. Enter dismisses it; PNG05 shows the Day 7
map. The raw query's `day:0` field is not a valid calendar decoder and receives
no calendar credit. No 500-gold income is inferred from earlier days.

The first income checkpoint is saved immediately after this settled map and
continued 40 batches. A mountain hover earns no progress. The land exit is
blocked by a newly arrived green hero. A validated one-node route (25,16)
costs 141 from the mine, leaving 1,419 movement. At the new camera (16,8),
consumed hover (280,280) identifies **Gem the Druid** in PNG07. The fresh grid
root (25,16) has cost zero; Gem's tile (24,16) has flags 3/cost 100. Balanced
click plots exactly (24,16), checked before ordinary M enters combat.

Native combat data and PNG08 show Gem's much larger army. On the actual player
turn, the previously qualified auto-combat button (178,580) enables ordinary
auto-combat. PNG09 is only a darkened battlefield; it is not a result.
**PNG10 is the actual result: Orrin Defeated / Gem Victorious**, casualties
11 Pikemen and 3 Archers against one Centaur, with Orrin abandoning red.
The outcome checkpoint retains that dialog and continues 40 batches. It is
useful for reproducing the resolved encounter, not recommended game recovery.
Inherited chests, Fountain, Witch Hut, Magi, obelisk, mine capture, guard battle
and loose ore receive zero new credit.

## Checkpoints and closure

Paths below are under `native-v1/original/` in this run:

| Checkpoint | Batch | Bytes | SHA256 |
| --- | ---: | ---: | --- |
| `first-actual-ore-pit-daily-income.wasnap` | 19095 | 28020522 | `95a427987d2af9f04850ed02e9c44b35eede7c132a5a1d6cdb39f0fad8652bc7` |
| `new-gem-encounter-actual-defeat.wasnap` | 20117 | 31089701 | `b9f1ddb6c2956c5d39a96483ce1878054ab1e08ae8b959a0407ccbd051cd5fe1` |

**Prefer FIRST S19095**: Orrin (26,15), movement 1,560, ore 27, gold 26,500,
Day 7, camera (17,7), no destination/path. Its action field is 1 after closing
the warning; no stronger animation-stability claim is made. It has 62 saved
instances. The later defeat save has 71. Both authenticate all snapshot chunks,
every instance's 4,322 globals and 19 host parts offline, with independent saved
hero/movement/gold reads. Both continue 40 batches; neither is native-restored
in a second original. A later authorized restore must prove all 62 instances
for FIRST. Gem still blocks the land exit; do not repeat the attack expecting
a favorable result.

The detached controller survives foreground return. One finite 900-second
queue takes weighted slots 1/2 without preemption. The sole original uses
**2,269/2,600 advances, 13/24 choices and 10/14 personally reviewed PNGs**,
about three and a half minutes, below 50 minutes. All 72 operator requests and
541 original control requests complete. All three native scopes normally QUIT,
inputs up/queue zero, both EOFs and six finished/fsynced valid gzip logs.
All 91 recorded runtime PIDs are absent; controllers and supervisors join and
both slots release. Minimum runtime free /home is 6,646,501,376 bytes.

Exact Git plus supporting/owned-input patches and a byte-exact authored fixture
rebuild support recovery. CPU/FPS are null; no WARP, profile, heavy capture,
timed benchmark or Boat box is created. Box ID/state/expiry/create/delete/stop
receipt are all null. No maintained emulator defect/source fix is established;
only this note is committed. Frozen LF20320 producers, rejected actions AND
parts, foreign WIP, S8055 GM1/facts and historical failures remain unchanged.
No Wine, Python, worker, worktree, guest writes, forced calls, timing clamp,
closed-endpoint retry or public deployment. Publication uses strict SSH;
publication children and board watcher join before `result.json` is written last.
