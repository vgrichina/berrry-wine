# Corpus hot paths

**Clean census blocked; no current shared-candidate ranking.** T-cdda2617 attempted only the seven newly released Claw/TR2/Cave/Elasto/Caesar/Deus/Disciples capsules. The collection stopped at Disciples II’s first V8 sampled trial: strict replay passed, but `perf inject --jit` returned no normal exit status. Only 38 of 210 planned complete trials and 12 of 70 planned accepted CPU profiles were collected. No game has its required five repetitions. [Exact blocker, provenance and cleanup](clean-corpus-cpu-census-20261202.md).

The prior four-game census and **all rankings derived from it remain WITHDRAWN**. Its modules are linked to the retired rejected GetCaps patch. Historical [census text](multigame-cpu-census-20261202.md), samples and count histograms contribute nothing to this replacement. The partial observations below do not establish persistent hot paths or optimization priorities.

## Coverage and actual partial CPU observations

The frozen inventory has 39 exact suite entries. Six have one accepted capture per engine; Disciples II has two successful V8 controls but no accepted CPU report; all others are unprofiled. Missing coverage is not zero CPU. TR2’s one-present mostly presentation-silent window is **diagnostic only**. Elasto’s mixed acceleration/fall/failure-menu window is not continuous successful riding. Original release scene limits remain in force.

| App | Engine | Accepted captures / planned | Samples | Leaf period ns | Wasm | Named JIT | Replay-host | Named GC | Native/JS residual | UNKNOWN |
|---|---|---|---|---|---|---|---|---|---|---|
| `caesar3_demo` | sm | 1 / 5 | 518 | 519558662 | 0.00% | 0.00% | 0.00% | 0.00% | 0.19% | 99.81% |
| `caesar3_demo` | v8 | 1 / 5 | 397 | 398194573 | 92.70% | 0.50% | 0.50% | 0.00% | 4.03% | 2.27% |
| `captain_claw_demo` | sm | 1 / 5 | 286 | 286860574 | 0.00% | 0.00% | 0.00% | 0.00% | 0.35% | 99.65% |
| `captain_claw_demo` | v8 | 1 / 5 | 290 | 290872610 | 72.07% | 8.28% | 2.76% | 1.03% | 13.45% | 2.41% |
| `cave_story` | sm | 1 / 5 | 2109 | 2115345981 | 0.00% | 0.00% | 0.00% | 0.00% | 0.09% | 99.91% |
| `cave_story` | v8 | 1 / 5 | 2343 | 2350050087 | 87.20% | 1.84% | 2.22% | 0.13% | 8.24% | 0.38% |
| `deusex_demo` | sm | 1 / 5 | 11150 | 11183550350 | 0.00% | 0.00% | 0.00% | 0.00% | 0.04% | 99.96% |
| `deusex_demo` | v8 | 1 / 5 | 8128 | 8152457152 | 90.77% | 0.36% | 2.52% | 0.06% | 4.69% | 1.60% |
| `elasto_mania` | sm | 1 / 5 | 2144 | 2150451296 | 0.00% | 0.00% | 0.00% | 0.00% | 0.05% | 99.95% |
| `elasto_mania` | v8 | 1 / 5 | 1937 | 1942828433 | 57.56% | 1.03% | 10.12% | 0.72% | 27.31% | 3.25% |
| `tomb_raider_2_demo` (diagnostic) | sm | 1 / 5 | 338 | 339017042 | 0.00% | 0.00% | 0.00% | 0.00% | 0.00% | 100.00% |
| `tomb_raider_2_demo` (diagnostic) | v8 | 1 / 5 | 269 | 269809421 | 61.71% | 15.61% | 3.72% | 0.74% | 17.47% | 0.74% |

Shares use exclusive user-CPU leaf periods divided by **all included engine periods**, retaining UNKNOWN, native/JS residual, JIT, GC and replay-host work. The period sum is a statistical sampling weight, not measured window CPU duration. Restore and final verification are outside the acknowledged sampling window. Named JIT/GC/replay-host categories are heuristic lower bounds; kernel CPU and original host import bodies are unknown. All SpiderMonkey Wasm function attribution is unsupported in these captures, with its UNKNOWN denominator retained. V8 attribution is never substituted for SpiderMonkey.

## Shared candidates and missing dimensions

**Shared candidates: unavailable.** No CPU-weighted cross-game priorities are published from one repetition or from incomplete seven-game coverage. A completed replacement needs matched plain/symbol/sample controls and the planned five captures on both engines, source-bound native leaves and whole denominators. A future shared score should sum leaf periods over the six non-TR2 whole denominators, require observation in at least 4/5 captures in at least two games, and keep UNKNOWN/residual periods. Frequency counts, guest milliseconds and presentation counts must not replace CPU weights.

Handler/block/API/internal-uop/loop frequencies, guest-PC and per-instance CPU shares are missing. Historical Claw counters are excluded. `$uop_fast` is an enclosing function; visit counts cannot divide its CPU among operations. Default browser tiers, actual browser FPS, kernel CPU, original rendering/audio/filesystem import bodies and fixed-window sampling overhead remain unknown. No optimization was implemented.

## Reproduce the partial evidence view

```sh
node scratch/runs/20261202-clean-corpus-cpu-census/regenerate.cjs
```

The retained wrapper (SHA-256 `4176f585986bd255d4b4ad9433bb81bb2f9287c250270104e187556cdb5235f4`) invokes the actual maintained generator, `tools/corpus-hotpaths.cjs.load`, for six explicitly partial one-repetition collections bound to their two exact module maps. The loader rechecks sealed compiler facts/bindings, strict sampled receipts and raw samples inside acknowledged monotonic windows. The wrapper deliberately discards its candidate ranking. Raw text is materialized one game at a time from verified compressed archive members, then removed; raw archives, every member hash and virtual sample entries are retained. The ignored run is required. This performs no engine execution or new timing.

All seven original capsules retain their all-instance global/clock/presentation proof. The first six accepted captures, failed Disciples raw evidence, two exact source-bound function maps and UNKNOWNs remain in `scratch/runs/20261202-clean-corpus-cpu-census/`. [Collection report](clean-corpus-cpu-census-20261202.md). No historical regeneration command can restore the withdrawn rankings.

The [2026-12-04 native collection](clean-corpus-native-20261204.md) retrieved and verified 33 of the frozen 210 matched trials and 11 of 70 profiles before the explicit 6 GB disk guard stopped orchestration. It publishes reproduced selector, V8 binding, final-flush observer and leaf-export repairs; the latest exporter still needs fresh native validation. No game has five repetitions and no ranking is restored. All four fresh boxes are archived after complete unique-evidence retrieval; 59 remaining groups are frozen for resumption after storage repair.
