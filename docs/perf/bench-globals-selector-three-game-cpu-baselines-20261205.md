# Pinned globals selection and three-game quiet CPU baselines (2026-12-05)

The maintained benchmark selector now recognizes original raw globals logs from
the hash-bound capture inventory independently of the producer directory layout.
This repairs admission of AoEII's original
`capture-20261204/record/window.warp.globals.jsonl`. The recipe pins capture.json;
that capture must agree with the recipe's recording and module hashes. Selection
still requires exactly one pinned log in a recognized raw producer format,
realpath containment and exact SHA-256. Both endpoints, every mutable global in
every instance, and FULL memory remain required. Partial legacy consumers retain
their directory/explicit-producer binding. No filename fallback, filesystem
search, first-match selection, rewritten metadata, fabricated globals or relaxed
replay verification was introduced. The same selector serves planning and final
receipt assembly.

The fix is published as `bb5116df6`. All 80 focused tests and the locked build
pass. The synthetic nested-layout regression fails against the old selector;
its refusal cases cover duplicate/ambiguous pins, unpinned and missing logs,
wrong capture/module/recording/log identity, foreign raw format, incomplete
endpoints and external symlinks. Tracked tests create temporary authored inputs
and do not read retained runs.

This task measures already qualified Windows 98 emulator gameplay recordings.
No game, worker, fresh capture or optimization was run. Evidence and recovery
commands are in
`scratch/runs/bench-globals-selector-three-game-cpu-baselines-20261205T204929/`.
The original Heroes3, AoEII and Claw recipes, modules, media and capture identities
are retained. Historical exclusions, UNKNOWNs and rejected scopes are unchanged.
Distinct modules and workloads are separate baselines; these measurements make
no optimization, historical regression or speedup claim.

All three original recipes pass the repaired planner and fresh strict FULL V8
and SpiderMonkey verification before allocation. Each verifies all 512 MiB of
memory and all 4,411 mutable globals at BOTH endpoints, across twelve Heroes3
instances, one AoEII instance and two Claw instances. Local preflight timing is
disabled and is not reported as CPU performance. An initial preflight's final
runner-file hash assertion detected a concurrent comment edit in our selector;
all six native processes had passed. A fresh complete preflight with the stable
published selector passes. An initial old-selector test launcher had an invalid
Node options argument; the corrected launcher demonstrates the intended one
regression failure with the other five globals tests passing.

The quiet batch uses five independent repetitions per game per engine
(30 total), with the maintained native ELF identity, wait4 USER+SYS CPU counter
and independent process custody checks. CPU includes process startup,
compilation, tier-up, restore and verification. Medians select the actual middle
combined-CPU receipt; normalization uses audited guest milliseconds and
presentation events. Replay `pureMs`, marks and run calls are not CPU or
presentation denominators. These figures do not establish achieved browser FPS.

The completed quiet batch passed all 30 repetitions. Each repetition verifies
FULL memory, all globals and all instances at BOTH endpoints, exact crossings,
marks and call counts, empty settings/mismatches and no flush. All engine
processes exit zero without signals, timeouts, overflow, descendants or leaks.

| Workload | Window | Guest ms | Presentations | Run calls | Module SHA-256 | Recipe SHA-256 |
| --- | --- | ---: | ---: | ---: | --- | --- |
| heroes3_demo | 5102–5202 | 10000 | 13 | 299 | `7bff63a45fc1833012c479d444368af5eb9ce29b74cde0aa0a37f7afb81bfe97` | `8d96a400ea1c075d889595312b65b0acfae4bf5056e0ca7aec2ac7361958120f` |
| aoe2 | 2001–2101 | 10000 | 45 | 100 | `bb1ea90e3bfe2327cb5b49668a1db13cd2abfd358b76db22498fab39f4c94fea` | `2564ecdf625c8ba668780addc4917b1166032295edbb4923b11e78b04c0cadb1` |
| captain_claw_demo | 1700–1800 | 10000 | 100 | 500 | `2fa03638a32a877666560cfa724ade244d9e9de4fffa9a438c3798d51036d277` | `7e8d102a6ba1162f36c98a03fcdbd02386ac5b06b9ef7266b77b31b03cb2cb75` |

| Workload | Engine | Median USER+SYS ms | USER ms (same receipt) | SYS ms (same receipt) | CPU ms / guest second | CPU ms / presentation | Median repetition (0-based) |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: |
| heroes3_demo | v8 | 2583.959 | 2356.062 | 227.897 | 258.396 | 198.766 | 3 |
| heroes3_demo | sm | 2030.232 | 1812.919 | 217.313 | 203.023 | 156.172 | 4 |
| aoe2 | v8 | 2204.496 | 1977.912 | 226.584 | 220.450 | 48.989 | 0 |
| aoe2 | sm | 1522.984 | 1346.359 | 176.625 | 152.298 | 33.844 | 4 |
| captain_claw_demo | v8 | 1444.920 | 1316.414 | 128.506 | 144.492 | 14.449 | 2 |
| captain_claw_demo | sm | 1001.268 | 871.227 | 130.041 | 100.127 | 10.013 | 2 |

The quiet host reports **AMD EPYC**, **4 cores**,
`box-node-15a3d256fa296fa6 linux 6.8.0-117-generic`. Native engine identities are:

- v8: V8 version 16.1.72, ELF SHA-256 `c4fceeccad6762d4b405fbe68b3d81413cc7f6d41894d8ec79cd2b1b032df102`.
- sm: JavaScript-C162.0, ELF SHA-256 `336846f8870c7c7dba0cd2f2ec203f4b187f1f7b4b94a99efd074c37c2d7f4ba`.

The remote versions differ from local preflight (V8 15.7.57 / SpiderMonkey
C158); every timed repetition independently passes the same strict checks on
the recorded remote versions. Engine flags, paths, counter source/binary hashes,
module/input hashes, complete lscpu output, samples and median receipts are
retained in the plan, environment and five record sets. No engine equivalence
or comparison with historical timings is inferred.

Only the twelve pinned replay payload/module/tool files (315,157,318 bytes)
were uploaded; the CPU counter was compiled from its pinned source through the
orchestration command. No game binaries or repository copy were sent. The
maintained global capacity gate and recorded post-allocation inventory show one
active benchmark box. Runs were serial, with no overlapping timed engines.

Box `bx_ktg92nvj` (`wine-bench-globals-three-game-202612052053`) has allocation
response creation time 2026-12-05T20:53:56.933Z and lease expiry
2026-12-05T23:43:56.933Z (confirmed server TTL 10,200 seconds). The later GET
reports creation time 2026-12-05T20:53:56.659Z; both API observations are retained.
The independent finite watchdog was armed before allocation; its hard deadline
was 2026-12-05T23:53:51.949Z. All 121 required result files
(environment plus four receipts per repetition) were retrieved and compared by
size and SHA-256 with a fresh remote manifest **before stop**, verified at
2026-12-05T20:57:14.107Z. The box is verified **archived**,
stopped at 2026-12-05T20:57:16.470Z; stop operation
`stop_1b85bf3172936c4f`, independently verified at
2026-12-05T20:57:16.965Z. Archived is the approved final state.
No deletion was attempted. A separate GET at 2026-12-05T20:57:38.879Z also
confirms archived state and the same stop time. The owned watchdog exits after
verified stop; final local process cleanup is retained in the closure receipt.

New isolated baseline entries live in
`scratch/perf-suite/bench-globals-selector-three-game-cpu-baselines-20261205/`.
They reference the unchanged original recipes and all five validated record
sets. The predecessor's blocked status entries and old canonical recipes remain
unchanged. Recovery uses this note's Git commit plus `bb5116df6`, the retained
original recipe artifacts/source patches, `manifest.json`, and the run-local
preflight/run scripts; `final-plan.json` pins every replay input. Final closure,
publication receipts and artifact hashes are in the run's `result.json`, written
last after cleanup.
