# Disciples II corrected gameplay 9144 — 2026-12-19

The fresh original reached The Search for Timmoria, its day-one map and
ordinary Huun’reh movement **20/20 → 18/20**. The assignment remains
**UNREADY**: the subsequent northeast encounter stayed plotted without movement,
and neither a combat action nor normal game Quit was proved within the finite
scope. No causal emulator defect was established and no production code changed.
Guest input and binary inspection served Windows 98 emulator compatibility.

Evidence: `scratch/runs/disciples2-corrected-gameplay-9144-20261219/`.
The [perf preparation](../perf/recipes/disciples2_demo/corrected-gameplay-9144/README.md)
is excluded from measurement. [9128’s Loading-only launch error](disciples2-map-encounter-9128-20261219.md),
all historical acceptance and frozen actions remain unchanged.

## Source, media and corrected launch

The initial strict pull selected canonical main
`4b8336735af88e406495da24589ffa76f36d5129`. The in-memory Git source resolver
excluded foreign WIP; there was no owned production overlay. All 163 WAT input
hashes matched the proved 9128 build. Git comparisons showed no changes to
`src/`, `tools/` or the generated region map since that full Node 24 locked
build, so the existing module was reused as authorized. Runtime Git reads and
the actual compiled snapshot-enabled twin were checked after closure.

| Artifact | SHA-256 |
| --- | --- |
| Production module, 2,916,888 bytes | `90891bc0609bac33acb4b7fe6189310f0e302a06f5470d47ea456a6d46919cf0` |
| Actual snapshot-enabled twin, 3,006,859 bytes | `d8bcf0086801fbefe67d762308428ea60c017101110b8f5526d9d3879b342d27` |
| Compiler facts | `b3cada0453ce651bc4d7f625424db4f74ff45110e8f3d952935c1f6fc947f337` |
| Canonical generated region map | `2542d634fe4214d76ef28ec2658d18a0cc6fd38d3bce051bf253a8de40d69179` |

All 128 original installed files matched their sizes and SHA-256 both before
and after execution: EXE plus 127 companions, 174,933,888 bytes total. The
authenticated inventory digest remains
`4228e96ba28c9b563f2943fe7828e4da5176f26594943130158a59b2856e85d8`.
There was no download, extraction, media/configuration edit, imported save,
registry seed or guest patch.

`resolved-arguments.json` was written before launch. The actual command and
native receipt contain **`--batch-size=20000 --max-batches=1000000
--max-seconds=580`**, under a new independent **600-second** native scope and
1,510,000,000-byte disk guard. The registered service clock at 5,000 blocks per
second, audio, calendar, configuration, quality and default cooperative threads
were preserved. No CPU-rate, queue-clock or uop lever was applied. Node was
24.22.1; rendering was the ordinary 800×600 CLI path. The endpoint and nonce
were new. No old worker or endpoint was used.

## Reviewed route and finite blocker

The bound route plan required live UI review and balanced ordinary controls,
with at most five total guest steps per acknowledged request. It did not
replay historical batch clicks. Single Player took additional guest work to
open; an early repeated press is retained, not described as an emulator repair.
New Quest selected The Search for Timmoria, Undead Hordes and unchanged
Warrior Lord/Average defaults. The original story advanced into the map.

The day-one income seal press was delivered but did not dismiss that panel.
Ordinary Enter dismissed income, accepted the default Huun’reh name and
advanced each individually reviewed story dialogue. Tab selected the leader.

| Capture | Batch | Personally reviewed consequence |
| --- | ---: | --- |
| `leader-before.png` | 8625 | Huun’reh selected at capital, Move 20/20 |
| `move-plotted.png` | 8825 | Blue flags to the ordinary east destination |
| `movement-settled.png` | 9345 | Displacement east of capital, camera follow, Move 18/20 |
| `encounter-plotted.png` | 9545 | Blue route ending at the visible northeast hostile group |
| `encounter.png` | 10065 | Same plotted route, leader unmoved, Move 18/20 |
| `final-map.png` | 11915 | Adventure map and plotted route remain; no combat |

The northeast confirmation used the same canvas destination (478,169), after
reviewing its flags. Down was scheduled at 9565 and dispatched at 9574, before
the release at 9665; up was dispatched at 9665. The subsequent 400 passive
batches did not start movement. Thus omission of these mouse edges is excluded;
their delivery does not prove the game accepted the intended route command.
Enter then opened the game's chat window; Escape closed it. An attempted
bottom move-control press (680,540), later Escape presses and a top quill
button press (693,32) did not produce the intended movement/Options response.
These are retained attempted UI interpretations, not confirmed button semantics.

The precise first unfinished step is **confirming this plotted northeast route**.
Its source cause is UNKNOWN. There was no demonstrated crash, instruction/API
failure, or causal compatibility repair. No speculative clock patch or second
scope was justified. At final inspection the public state had physical input
up, zero credits, no modal/capture, a live game window and EIP `0x4fd25c`.
This is finite evidence of an unresolved route/input response, not a diagnosis
of a permanent hang. The completed eastward movement remains valid.

## Qualification and closure

No exact future-input schedule was bound for a snapshot, and **no seed was
created**. The conditional gameplay route is not represented as a complete
snapshot continuation. Available disk above the required floor was smaller
than even one 512-MiB full-memory image. The admission record preserves the
arithmetic. Maintained exact same-full-plan verification and a complete WARP
therefore remain UNREADY; no prefix, CRC, replay, CPU or FPS claim is made.

The sole native scope ran from `06:40:46.931Z` to `06:50:09.845Z`, 562.914
seconds. Explicit **harness Quit** at batch 11915 closed with native exit 0,
no signal, no termination trigger and `leaked:false`. It was before both fixed
deadlines and is **not normal game Quit**. Minimum sampled disk was
1,774,977,024 bytes. All tracked runtime PIDs were absent, slot 1 was released
and port 19344 had no listener. No closed endpoint was contacted.

The maintained bounded-controller test passed on Node 24. An earlier local
test invocation used a nonexistent `.js` filename; the existing `.cjs` test
was then run successfully. No new tracked test was added. Postflight checks
cover all media, compiler inputs, canonical runtime reads, actual twin and
balanced controls: 2,490 acknowledged requests, 52 balanced key/button edges,
66 scheduled controls and dispatches, and 80 input dequeues. Direct recipe
validation initially refused foreign `src/06-fpu.wat` WIP; canonical pinned
validation passed with zero runnable recipes and one excluded preparation.
Publication records distinguish the tested base from later
documentation-only main commits. No new full build was required for this
documentation-only result; the proved unchanged compiler closure was reused.

Foreign WIP, recovery maps, RAW donors, frozen actions and 9112's reader-gated
files were preserved. No subworker, deployment or benchmark box was created.
Box ID/state/expiry/create/delete/stop receipt are all null. The same worker
tests, publishes, reports on Telegram, releases ownership and writes
`result.json` last.
