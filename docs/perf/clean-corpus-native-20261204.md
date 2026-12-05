# Seven-capsule native CPU collection — 2026-12-04

**Incomplete: 33/210 matched trials and 11/70 native profiles retrieved and verified.** No game has all five repetitions. No medians, shared candidate ranking, speedup or completed census is claimed. Evidence: `scratch/runs/20261204-corpus-native-2312/`. The accepted prefix is `endphase/groups/`; `analysis.json` rechecks its 33 strict replay/endpoint/identity receipts and 11 complete inject/script pairs without error.

The local supervisor terminated orchestration on the explicit 6 GB disk floor: sampled free bytes **5,997,547,520**, trigger 2026-12-04T23:53:06.835Z, SIGTERM, no tracked leak. Shared writers continued after this scope closed. The guard was not lowered or bypassed. All boxes are now verified archived after retrieval of all unique evidence, including the failed group's complete files. Storage must be repaired before a fresh allocation. `remaining-queue.json` preserves the full frozen 210-trial plan plus the exact **59 remaining groups / 177 trials / 59 profiles**; only the 11 complete verified groups may be reused. About 1.5 GB further headroom plus concurrent writer budget is needed while retaining the user's 6 GB floor.

## Immutable work and correctness

The frozen queue, exact selector patch and provenance come from `scratch/runs/20261204-next-corpus-cpu-census-2304/`. No current emulator rebuild was needed for native collection. The seven retained original modules/replays, recipe identities and expected full-memory hashes remain unchanged. Every typed raw word of all 4,323 mutable globals in every actual instance is checked at both endpoints, alongside strict full replay END hash, exact counts, MARKs, no settings/loose mismatches, native ELF, module and replay identities.

| Capsule | Marks | Guest ms | Presentation events | Instances | Accepted profiles V8 / SM |
| --- | --- | ---: | ---: | ---: | ---: |
| captain_claw_demo | 1700–1800 | 10000 | 100 | 2 | 1 / 1 |
| tomb_raider_2_demo | 5600–5650 | 10000 | 1 | 1 | 1 / 1 |
| cave_story | 2700–3200 | 10000 | 500 | 2 | 1 / 1 |
| elasto_mania | 1040–1350 | 9085 | 336 | 1 | 1 / 1 |
| caesar3_demo | 7400–7450 | 10000 | 41 | 2 | 1 / 1 |
| deusex_demo | 2340–2390 | 9825 | 21 | 4 | 1 / 0 |
| disciples2_demo | 2829–3429 | 10000 | 300 | 5 | 0 / 0 |

Claw/TR2 module: `3ff7836cf01143549aa6620d36899355de7ead20a030101a5326eebd5864b36e`. Other five: `390fa221b88ef47d25adeded291eff01ab3758ddf1f28270f45db5187e157625`. Original-body/index binding to the preserved historical named base and sealed compiler facts was independently rechecked offline for 17,782 functions in each module; appended wrapper source remains unknown. Original Claw/TR2 prepin omissions and unavailable local historical run receipts remain disclosed by the producer provenance; fresh strict native checks do not reconstruct those source audits. TR2 is a one-presentation scene diagnostic and cannot enter shared priorities. Elasto's mixed acceleration/fall/failure-menu window remains mixed. Presentation events are not logical game frames or physical FPS. No current-main gameplay claim, game patch, Wine reference run or regeneration was used.

## Actual native observations

The accepted prefix contains one repetition only. Separate whole-engine wait4 USER/SYS counters for each of the 33 modes are in `analysis.json`; they include compilation, restore and verification and are not fixed-window CPU. There is no five-repetition median. Profiles below are measured acknowledged-interior user-CPU leaf periods, never inferred from replay calls, batches or presentation counts. Unknown/residual periods remain in the denominator. This table describes coverage, not ranked priorities.

| Capsule | Engine | Interior samples | Exact bound Wasm period | Unresolved period |
| --- | --- | ---: | ---: | ---: |
| caesar3_demo | sm | 618 | 96.28% | 0.00% |
| caesar3_demo | v8 | 666 | 97.45% | 0.90% |
| captain_claw_demo | sm | 281 | 76.51% | 1.07% |
| captain_claw_demo | v8 | 380 | 71.58% | 1.84% |
| cave_story | sm | 2373 | 90.18% | 0.21% |
| cave_story | v8 | 3330 | 89.43% | 1.56% |
| deusex_demo | v8 | 10834 | 93.32% | 1.34% |
| elasto_mania | sm | 2713 | 61.78% | 0.11% |
| elasto_mania | v8 | 2521 | 65.21% | 1.55% |
| tomb_raider_2_demo | sm | 375 | 77.87% | 1.07% |
| tomb_raider_2_demo | v8 | 320 | 58.75% | 2.19% |

Other periods remain explicit native/JS/replay/GC/JIT residuals; name-based residual categories are heuristic. Native Wasm binding requires exact engine/module/PID, optimized code range and code hash stable at both endpoints, not labels alone. V8 attribution is never transferred to SM. CPU sampling uses `cpu-clock:u`, 997 Hz and recorded frame-pointer callchains; no kernel CPU, guest-PC or internal-uop shares are established. Fixed-window observer cost is not established. All withdrawn rankings stay withdrawn.

Quiet collection host: AMD EPYC x86-64, 4 cores. Exact `lscpu -J`, engine flags and identities are in `endphase/remote/environment.json`. Engine processes, postprocessing, compression, transfer and cleanup were serialized.

| Engine | Version | ELF SHA-256 |
| --- | --- | --- |
| v8 | V8 version 16.1.67 | `72154d71a72133bfa6e67d99f74d6310429adada18ff9e4f644d85757169dd67` |
| sm | JavaScript-C163.0a1 | `d76a528c95e06578317209efd0eb41d4ff692d8beb5988c0c2dabb17e0b3c448` |

V8 uses eager TurboFan with Liftoff disabled, plus `--perf-prof` only for maps/sampled modes. Its obsolete return-call flag prints a retained warning; no causal failure is attributed to it. SpiderMonkey uses pinned official nightly archive `https://archive.mozilla.org/pub/firefox/nightly/2026/12/2026-12-02-09-56-09-mozilla-central/jsshell-linux-x86_64.zip`, SHA-256 `ce48af3b12cb24f8a7ef1567f2e2b0ee14f5f78c533cd0a7e18af06be2ad1909`, Ion and `IONPERF=func` in maps/sampled modes. The release-shell symbol absence from earlier work was not relabeled successful.

## Reproduced defects, fixes and closed scopes

1. The released 39-line raw-global selector repair selects only the actual recording's relocated or numbered logs and retains original ambiguity/full-global checks. Commit **334e231e6**, 12 focused controls. The unrelated shared audio gate was coordinated with its authors; publication followed a fresh passing locked build, with no gate/hash bypass. Native collection used immutable historical modules independently of that build.
2. A real fresh Claw maps run exposed the stripped V8-label binding defect: the old exported-name matcher bound zero of 17,783 ranges. **a8f493c4a** admits equal-index generic TurboFan labels only under pinned singleton-module/script/ELF identity, still requiring stable both-endpoint code hashes. Six focused tests and a fresh locked build passed; the exact retained old map helper fails and the repair binds the actual ranges.
3. A separate fresh TR2 run exposed the final observer phase defect. The recorder writes its last host-memory scan after MARK, whereas the frozen expectation is END memory. **563ad3d8d** disables sampling at final MARK, then observes the unchanged END expectation after the trailing scan and strict replay END checks. A host-write regression fails the old collector and passes the repair, retaining both-endpoint negative controls; seven tests and locked build passed. Fresh TR2 then passed all three modes on both engines. No expected hash was refreshed.
4. The first allocation failed an upload pin before any original engine trial because preparation and sealing raced. Awaited preparation, sealed ready hashes and full preallocation pin checks fixed that wrapper defect. No unchanged failed upload scope was retried.
5. The in-flight Deus Ex SM sampled engine replay completed strictly, but `perf script` subsequently exceeded its 32 MiB output bound: observed **33,611,776 bytes**, SIGKILL, outputLimit=true, timedOut=false, error=null. Its sampled profile is **not accepted**. The failed group stays diagnostic. **343cea6c2** exports only the sampled leaf fields consumed by attribution using `--hide-call-graph`; complete frame-pointer callchains remain in raw perf.data. The maintained 32 MiB bound, deadline, complete status/signal/error/timeout/output receipts and all replay/identity checks remain unchanged. Eight focused tests and locked build pass; a corrected old-source negative control fails. The first negative harness had a wrong cwd (MODULE_NOT_FOUND) and is retained without claiming a regression result. **Fresh native validation of this latest exporter fix remains outstanding.**

Every code commit used explicit owned paths and immediate strict pinned-SSH pull/push. No old Disciples failure was retried, and its cause remains UNKNOWN. No old box or old command endpoint was contacted. New reproduced failures were diagnosed in fresh scopes, not looped unchanged.

## Retention and lifecycle

Only exact historical modules, WARP segments, endpoint expectations and standalone replay dependencies went to the boxes; no repository, game binaries or snapshots were uploaded. Accepted groups retain verified complete WARPCE01 deduplicated archives. Recoverable injected ELF/perf derivatives for successful groups have exact hashes and recovery recipes; unique native dumps, raw perf.data, samples, boundary/termination receipts and maps remain retained. Redundant remote raw directories were removed only after both-host archive hashes matched, between timed groups.

The failed Deus SM postprocessor left 24,724 derived ELF/perf files, making 24,787 total files and exceeding the 10,000-file single-archive bound. A fresh read-only diagnostic proved the count; no old packaging command endpoint was revisited. A materially corrected retention scope kept **all 24,787 original and derived files** in four separately bounded, independently verified archives (8,000 files per shard maximum), without raising any gate. `endphase/failed-group-recovery/verified.json` proves complete retrieval before STOP. No original engine or failed postprocessor was rerun for recovery.

| Box | Created UTC | Expiry UTC | Stopped UTC | Verified state |
| --- | --- | --- | --- | --- |
| `bx_jkxtsjza` | 2026-12-04T23:16:09.214Z | 2026-12-05T02:06:09.214Z | 2026-12-04T23:17:35.052Z | archived |
| `bx_4phjeyr7` | 2026-12-04T23:20:46.776Z | 2026-12-05T02:10:46.776Z | 2026-12-04T23:25:01.125Z | archived |
| `bx_jx4rmvht` | 2026-12-04T23:29:52.470Z | 2026-12-05T02:19:52.470Z | 2026-12-04T23:32:40.606Z | archived |
| `bx_ce2s3d8j` | 2026-12-04T23:38:44.568Z | 2026-12-05T02:28:44.568Z | 2026-12-04T23:59:15.690Z | archived |

Each scope retains create/expiry/stop operation metadata. Delete time is null; no DELETE was attempted. Global two-box capacity, prefix ownership, finite watchdogs and server TTL remained enforced. A replacement watchdog outside the local supervisor tree retrieved the interrupted group's evidence; archival was independently verified. No foreign/current box was touched, no local emulator run, worker spawn or public deployment occurred. All resources are released. Collection remains incomplete pending storage resolution and a fresh native run of the repaired exporter.
