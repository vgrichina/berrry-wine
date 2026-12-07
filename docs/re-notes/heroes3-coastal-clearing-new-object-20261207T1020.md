# Heroes III: new Hut of the Magi visit and completed reveal

Reached and completed a new adventure-object interaction from the earned
coastal clearing: Orrin visited the **Hut of the Magi at (21,24)**, accepted
the magician's dialog, watched the distant-map reveal, and returned to the
adventure map. Best earned checkpoint is **S7488**, with 196 movement,
22,000 gold, no destination and an empty path. The inherited 1,000 chest gold
and four coastal walk steps receive no new credit. The additional 500 gold
is passive turn income, not a hut reward.

Evidence: `scratch/runs/heroes3-coastal-clearing-new-object-20261207T1020/`.
Per-game entry:
`scratch/perf-suite/heroes3_demo/coastal-clearing-new-object-20261207T1020.json`.
Concrete recovery: `recovery-instructions.txt`, `immutablepins.json`,
`gameplay-milestones.json` and `postflight.json` in that run.

Original-game read-only inspection and ordinary guest input serve Windows 98
emulator compatibility/performance engineering. One worker, no spawning.
No maintained source changed, and no emulator defect, source fix or build is
claimed. Shared runner WIP, frozen LF20320 producers, protected UT input,
RF0948 rejected finalizer AND parts, other rejected actions and historical
failures remain untouched. No Wine, Python, worktrees, guest-memory writes,
forced guest calls, closed-endpoint retries or heavy capture were used.

## Fresh restore and native qualification

The sole original directly restored DIRECT1000
`native-v1/original/new-coastal-clearing.wasnap`, S6474, 19,670,745 bytes,
SHA256 `1fc353c76d38f63d095e05321a6e92b94212000e717ccfdb22ddb35faed4371f`.
This task newly proves its actual native restore: **all 512 MiB including
zero pages, all ten instances × 4,322 mutable globals, and all 19 canonical
host parts equal the save before STEP**. No previous restore claim is reused
as this proof.

Runtime sources are reconstructed in memory from Git
`cc97c8c007fd084bf04f82b7924aa08f9f35c229` plus the retained clean-20261202
`host-source.patch`, SHA256
`0d86c9f32d6557552c6ee793b6f8f521278535f1a054c5ede88022d49c5608f6`.
The exact base module is SHA256
`cc0f27bdfabb54c4ef6a5f0a7612720045ca74d75e4e73436e5c306eb90fde04`;
its snapshot twin is SHA256
`3ff7836cf01143549aa6620d36899355de7ead20a030101a5326eebd5864b36e`.
All 179 runtime inputs, 137 historical loaded-source pins and 24 media pins
authenticate; actual native loads match. Absolute Node 24.18.1 and the exact
1000 execution argv are retained, replacing only the snapshot load path.
The immutable loader precedes both fixtures and original. Current shared
`test/run.js` WIP is neither executed nor edited.

Before original admission, an authored actual native fixture qualified all
three serialized queries, every admitted mouse coordinate/key, PNG decoding,
save/continue/later-save and a fresh strict restore. The widened 11×11 grid
matches an independent seeded 7×7 reachable square and zero outer cells;
seven resources, the raw legacy day word and chest word match authored stores.
Actual guest MSG records prove left/key delivery, with dequeue and dispatch
coverage. An independent sparse saved-memory MSG oracle and an in-memory
fixture byte rebuild pass. Every original input is checked against that native
parameter oracle. All ten PNGs were decoded and personally reviewed.
The inherited summary label `actualQueries:2` is stale; separate native
resource-query receipts establish the third query.

## Grounded route, renewed turn and actual visit

Fresh restored PNG/state/resources retain Orrin (22,19), movement 919 and
21,500 gold. Ordinary hover at (280,440), under current camera origin (13,11),
consumes world (21,24), identifies **Hut of the Magi** in the status bar and
refreshes the grid: type37, flags3, cost1,364. The ordinary click plots this
exact twelve-node route, listed destination first:

`21,24 ← 20,24 ← 19,23 ← 18,22 ← 17,22 ← 16,21 ← 16,20 ← 17,19 ← 18,19 ← 19,19 ← 20,19 ← 21,19`.

The western detour goes around blocked southern trees. No direct southern
entrance or enemy-safe route was assumed. No further map orders were issued
until a renewed human turn was confirmed.

Ordinary hourglass (710,373) opens the explicit “heroes may still move”
confirmation. Supported Enter accepts it. By S6781 the actual state reports
human side0, selected Orrin0, movement1,560, empty input queue, released
buttons and gold22,000. Reviewed PNG04 explicitly shows Month1/Week1/**Day2**
before the new M order. A fresh hover refreshes the same target/grid first.
The legacy query field named `reward.day` stays zero despite the actual Day2
UI: its raw offset plumbing is qualified, but its calendar meaning is not.
No day claim relies on that field, and historical evidence was not rewritten.

Balanced ordinary M traverses the plotted route. At S7254 Orrin is (21,24),
movement196, destination−1/−1. Reviewed PNG05 shows the actual interaction:
the hero enters a rickety hut and the magician tells him of places near and
far. Supported Enter accepts. The game then pans to distant terrain; PNG06
shows an Eye of the Magi, blue castles/heroes and expanded minimap regions.
No combat occurred.

The first useful quiet save was taken immediately after acceptance, during
the natural reveal sequence. It retains the old twelve-node path and a distant
camera without any normalization. After continued batches the reveal completes
naturally: origin returns to (12,16), action becomes−1, path clears, destination
stays absent, and the final minimap retains the revealed regions. Later BEST
captures this completed state. Forty continued batches and fresh state/resource
queries after each save retain the interaction and gold; final PNG07 confirms
the completed adventure state and Day2.

| Earned save | Batch | Bytes | SHA256 |
| --- | ---: | ---: | --- |
| `native-v1/original/earned-magi-hut-visit.wasnap` | 7297 | 20,192,004 | `dbb2878c02223354abb3385ed447ec03be76956130ce6f61818d5de2cf2409fc` |
| `native-v1/original/best-completed-magi-reveal.wasnap` | 7488 | 20,337,886 | `854f7da1e872f2c872be60811211b1a8aa883a34cf78a9bf7e49b55042a184f0` |

Both saves authenticate their chunks and all 19 host parts; independent raw
saved-memory reads prove gold22,000 and the inherited chest absent. Each has
sixteen instances ×4,322 globals. They were **not restored in a second
original**. The fresh actual original-restore proof here is S6474. Prefer
S7488 over the first mid-reveal checkpoint for continuation. Any next object
requires a fresh camera/hover/grid and ordinary turn checks if movement runs out.

## Closure and performance

One finite 900-second queue admitted weighted slots2/3 without preemption.
The detached owned controller survived foreground returns. The sole original
used 1,054/2,400 advances, seven/twenty gesture choices, seven original PNGs
and ten PNGs including fixtures. All 50 operator requests and 275 original
control requests completed. All three native/game scopes quit normally with
released input and empty queues; both EOF, six valid finished/fsynced gzip
logs, 94 tracked PIDs absent and both slots released. Minimum runtime free
space on /home was 8,191,643,648 bytes.

The S8055/DIRECT0312 exact GM1 plus 0408-facts recovery blocker remains
unchanged. No broad search, substitute or missing-route replay occurred.

CPU and FPS are null. The maintained producer was not ready, so no performance
window, WARP, profile, benchmark or heavy capture was prepared. No Boat box
was created: box ID/state/expiry/create/delete/stop receipt are all null.
The new per-game entry retains earned progress and its recovery recipe.
