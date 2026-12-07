# Heroes III: Whistledale Town Hall and nearby chest, 2026-12-07

Whistledale now has a **Town Hall earning 1,000 gold/day**, purchased for
2,500 gold. Valeska then collected **1,500 gold** from the nearby Treasure
Chest at (20,18), leaving **18,960 gold**, **14 Pikemen + 6 Archers**, and
**1,389 movement** at (19,18,0). Whistledale and Valeska remain owner 0.
Actual calendar remains Month 1, Week 1, Day 1. No End Turn or combat occurred.

Run: `scratch/runs/heroes3-prepared-valeska-town-defense-and-adventure-20261207T1216/`.
This was a single worker, one original restore, and ordinary Windows 98
emulator compatibility engineering through guest inspection and input.
No maintained emulator defect was proved or source changed.

## Preparation and new consequence

The sole original restored the exact prior prepared town S21459, 37,947,593
bytes, SHA256 `8deedc9fe4dcf8f43be7945698f9f84cbcfcd78d017251ea5ebd2e38179fcd36`.
Fresh native boundary proof covers **all 512 MiB including zeroes, all 79
instances × 4,322 globals, and all 19 host parts before STEP**. Personally
reviewed PNG01 confirms both stacks and 19,960 gold. `safeState` correctly
returns null hero/movement for town selection sentinel 255; `owners` reads
Valeska independently. The scroll 10 is spell points, never extra troops.

The small bottom Village Hall indicator and an unbuilt scenery point did
not open construction. A longer balanced hold on the indicator also had no
construction consequence. These are retained ordinary inputs, not evidence
of a defect. Clicking the actual hall at (120,280) opens the Hall screen.
PNG06 shows available Town Hall, Citadel, Brotherhood of the Sword,
Blacksmith, Marketplace, Mage Guild Level 1, upgraded Guardhouse and
Archers' Tower; other cards carry unavailable markers. PNG07 explicitly
states Town Hall prerequisites are met, cost 2,500, income 1,000/day.
Balanced Enter builds it. PNG08 shows the larger building and income 1,000;
canonical resources independently fall 19,960 → 17,460. This raises recurring
income by 500/day while retaining the prepared army. FIRST is saved at the
next requested quiet batch S22018 and continued 40 before further choices.

Recruitment is inspected normally at the Guardhouse (360,120). PNG09 shows
Pikemen cost 60, **available 0**, recruit 0 and total cost 0. No second
recruitment, new Archer dwelling, garrison transfer or army increase is claimed.
The owned town's garrison remains empty, as inherited.

Escape returns to adventure. Clicking the already selected hero portrait
opens her information panel, subsequently closed with Escape. Initial
clicks without a consumed hover do not establish a path. Explicit qualified
`mousemove:376:312` refreshes world hover to **(20,18)** under camera (9,9).
PNG13 personally identifies **Treasure Chest**. The fresh grid now gives
flags 3/cost 241, via (19,18), instead of the earlier uncomputed zero costs.
An ordinary click plots destination-first `(20,18); (19,18)`, confirmed by
live path reads; a second balanced click executes it. No blind guard approach
or inherited eliminated-campaign interaction is used.

PNG14 shows the real Chest choice: 1,500 gold or 1,000 experience. Valeska
stands on the approach square (19,18), with movement 1,630 → 1,389. PNG15
shows gold selected; balanced Enter confirms. PNG16 shows the chest gone,
new coastal reveal, intact 14/6 stacks, Day 1 and gold 18,960. Canonical
resources independently increase exactly 1,500. Final state is manager 1,
action -1, empty destination/path, inputs up and queue 0. Independent saved
memory confirms the chest tile type word changes **101 → 0**. No XP,
level-up, mine ownership or combat victory is claimed.

## Checkpoints and recovery

| Checkpoint | Batch | Bytes | Instances | SHA256 |
| --- | ---: | ---: | ---: | --- |
| `first-whistledale-town-hall-income.wasnap` | 22018 | 38581077 | 79 | `b98247520632c8bc867d62e159447b32800a310422b55ae512bf81a1ab5b09b6` |
| `best-town-hall-and-nearby-chest-gold.wasnap` | 22812 | 38879488 | 83 | `01c9c6c34a10b5cf4f06c2fdac80be16437544e0e7153e233e7f56036d245339` |

Both live in this run's `native-v3/original/`. Both were quiet saves,
continued 40, and authenticated offline through complete container/chunk
checks, all saved globals/19 host parts and independent literal army,
ownership, movement, resource and tile reads. Neither was restored again.
Prefer BEST. A separately authorized continuation must restore **all 83**
BEST instances × 4,322 globals, full 512 MiB and all 19 host parts before
STEP, then inspect current pixels and consume a fresh hover/grid before moving.

Use this run's `recovery-instructions.txt`, `immutablepins.json`,
`orchestration-recovery.json`, `owned-inputs.patch` and exact
`native-v3/original/command.json`, together with prior 1204 recovery. Runtime
is the same **179 immutable sources** reconstructed from Git
`cc97c8c007fd084bf04f82b7924aa08f9f35c229` plus retained clean-20261202
`host-source.patch`, SHA256
`0d86c9f32d6557552c6ee793b6f8f521278535f1a054c5ede88022d49c5608f6`.
All 24 media pins are unchanged. Base module SHA256 is
`cc0f27bdfabb54c4ef6a5f0a7612720045ca74d75e4e73436e5c306eb90fde04`;
snapshot twin is `3ff7836cf01143549aa6620d36899355de7ead20a030101a5326eebd5864b36e`.
Absolute Node is `/home/user/.nvm/versions/node/v24.18.1/bin/node`.
No mutable foreign runtime or source-tree snapshot was substituted.

## Qualification, limitations and closure

Queries are byte-identical to prior qualified queries. Native PE seeds
rerun the guarded sentinel/owner/army/resource oracles. The fresh native-v3
fixture qualifies 256 exact left move/down/up points and Enter/Escape,
including **1,584 full dequeue/dispatch tuple checks**, complete key MSG
fields, 16 exact PNG destinations, PNG decoding and quiet save/continue/
restore. Seven native scopes quit normally before the original. Fixture
pixels were inspected; the six restored fixture images are byte-identical.
Right-mouse controls are prohibited and were never attempted here.

Earlier native-v1 and native-v2 close normally but **fail qualification**
because the unchanged 1,000-observation trace cap suppresses later checks.
Their actual MSG-memory oracles do not substitute for missing logs. Fresh
native-v3 partitions the finite set into at most 48 points per process;
all required tuples then pass without changing the trace cap. No original
had opened during either failure, and no failed endpoint was contacted again.
The initial launcher's legacy `v3-*` receipt labels were corrected to `v1-*`
by byte-preserving renames, recorded in `legacy-label-correction.json`.

One post-close offline audit wrongly required DispatchMessage for every
original input. Its failure is retained. The corrected offline audit verifies
all original full dequeue tuples against qualified native tuples and records
incomplete DispatchMessage coverage explicitly; the original game's polling
path need not call DispatchMessage. Native fixture full dispatch qualification
is separate. No runtime was reopened or source defect inferred. Inherited
`actualQueries=5` metadata is corrected in `qualification-final-v2.json`:
there are zero new query families; the serialized queries were reused intact.

The original normally QUITs exit 0 at S22852: **1,393 advances, 21 choices,
16 personally inspected PNGs, 395 ACKs**, all input edges released and final
queue/buttons zero. All 12 VM scopes quit normally, both output streams reach
EOF, 24 gzip logs pass CRC/finish/fsync, 268 recorded runtime/controller PIDs
are nonrunning, and all weighted slots are released. Admission uses TWO
weighted slots, finite 900-second queueing, Heroes priority and no preemption.
Minimum free disk stays above the owner's 1.5 GB floor.

Historical closed endpoints, eliminated campaign, automatic-review rejected
actions **and parts**, frozen producers and foreign WIP remain unchanged.
No guest memory writes, forced calls, speculative source fixes, Wine, Python,
spawning, worktree, heavy captures or timed benchmarks were used. CPU/FPS are
null. No temporary box was created: box ID/state/expiry/create/delete/stop
receipt are all null. Per-app entry is
`scratch/perf-suite/heroes3_demo/prepared-valeska-town-defense-and-adventure-20261207T1216.json`.
`result.json` is written last after publication, child closure and release.
