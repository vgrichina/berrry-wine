# Four-game native CPU census — 2026-12-02

> **Provenance correction, 2026-12-02:** All four games' CPU census results and derived optimization rankings are withdrawn. Actual compiler-input evidence links the withdrawn modules to the retired, rejected GetCaps source patch. These historical results must not support release gates, current performance claims or optimization priorities. Original tables and run artifacts remain preserved below. Proof: `scratch/runs/20261202-published-perf-provenance-correction/` and `scratch/runs/20261202-historical-c343-provenance/`. Fresh clean recordings require new measurements.


T-cdda2617 measures actual Linux CPU samples over four already qualified,
immutable nonpublic gameplay capsules: Elasto Mania, Little Fighter 2,
Baldur's Gate II demo and Heroes III demo. This is a fixed-window replay
census, with fresh plain strict controls and separately reported collection
overhead. No optimization was implemented.

All **120 strict trials passed**, including **40 actual CPU profiles**. The
new V8 denominator is 20,241 samples: LF2's range-copy blitter leads at 44.54%
of its sampled CPU, BG2's decoder at 10.69%, and `$uop_fast` accounts for
22.66% in Elasto and 35.21% in Heroes III. SpiderMonkey contributes 22,993
actual samples but remains 99.91–99.99% UNKNOWN per game; its Wasm function
attribution is unsupported. Cleanup is independently verified archived; the
early watchdog failure and delayed archive confirmation are disclosed below.

Evidence: `scratch/runs/20261202-perf-multigame-cpu-census/` (ignored).
`plan.json` pins every payload byte, recipe, complete expected replay hash,
crossing count, window and source mapping **before allocation**. `profiles/`
retains actual native perf data, injected data, live maps, raw sample stacks,
strict receipts and process observations. `remote/` retains verified archive
parts and their manifests. `analysis.json` retains every leaf and every
repetition, including UNKNOWN samples. `result.json` is sealed last.

## Work and attribution

All four capsules execute module SHA-256
`08c54b7678067b060f07db85992516226b0d1a16b17dc7d049a6267de1210cb8`.
The original base is
`c343bec435d201d9c9864b593bfa3aba1a316bf5ccddc3b8080f96efdae68644`.
`prepareModuleBytes(base)` reproduces each selected module byte for byte.
The shared module avoids a source-build mismatch between games; the scenes
still differ and are not a representative corpus of all supported games.

`bind-map.cjs` was rerun for this census. Its binding verifies all 152 compiler
source inputs against Git `daeb4075c1656aa829fb972a69acf112743ada1a` plus the
canonical historical source patch SHA
`60d98d8a473c5f764c442ddceae7032c8821e41570d4f90e375e88bed4521afc`.
Compiler fingerprint:
`1222cc916258b28ab9c352dd27e6f0e98ffb788d5de299a30ec2d03d8a27bf56`;
actual archived compiler-facts SHA:
`e6122ad22f3dfb4795e647a96f70bcf2cc4698a00b981eb4c623692503a63ce2`.
The original archive manifest binds those facts to the base module; an
independent retained facts copy is identical. All 17,701 original function
bodies preserve their exact bytes and indices in the replay twin.
The appended depth wrapper keeps its binary identity. Bound map SHA:
`8cdedd559dd46c0a7ca242bde81373d19d6c8bfcc0383048feda6204e0b9008e`.
Current compiler facts and current source names are not substituted.

The released `tools/wasm-replay-profile.cjs` is used unchanged. The allocation,
transfer, strict-verdict validation and stop helpers are loaded from published
`038174fcd` in memory, excluding the concurrent adapter owner's working files.
`helper-pin.json` binds those executed bytes. The planner's informational
`runnerSha256` reads its current filename; `helper-provenance-note.json`
records that distinction, and that field is not used as execution provenance.
Only supported replay payloads were transferred: the exact Wasm, WASNAP,
WARP and all segments, profiler and its three replay dependencies. Names are
bound locally after retrieval; no source tree, game binaries or compiler
source were copied to the benchmark box. The counter is compiled from the
existing `tools/wat-microbench/cpurun.c` through command stdin before trials.

Every game has five independent trials per engine in each of three modes:
plain, symbol-enabled without sampling (`maps`), and sampled. Mode order is
reversed on alternate repetitions. All modes force the same native tier:
V8 TurboFan (`--no-liftoff --no-wasm-lazy-compilation`) and SpiderMonkey Ion
(`--wasm-compiler=ion`). V8 symbol-enabled modes add `--perf-prof` and sampled
data is processed with `perf inject --jit`. SpiderMonkey symbol-enabled modes
set `IONPERF=func` and `PERF_SPEW_DIR`. ELF identities and exact flags are in
each receipt. These are native shell tiers, not default browser tiers.

The first/last recorded marks pause the engine through a synchronous callback.
The collector enables/disables `cpu-clock:u` sampling at 997 Hz using perf's
acknowledged control FIFO. Analysis includes only timestamps after the enable
acknowledgement and before the disable request. Both clocks are monotonic;
sample text resolves timestamps to 1 microsecond. Small callback tails and
background compilation during the interval remain possible. Restore,
pre-window compilation and final memory verification are outside this sample
interval. Frame-pointer callchains can be incomplete: shares use exclusive
leaf periods, never summed inclusive frames. All included engine samples,
including native, replay-host, JIT, GC and UNKNOWN, remain in the denominator.
No kernel CPU or hardware-cycle coverage is claimed.
An index identifies the compiled function containing the sampled IP; inlined
helper work can remain inside that function's native code. It does not expose
individual internal operation shares.

The engine PID, process start token, ELF hash, threads and descendant list are
checked at both boundaries. Each successful collector verifies the engine is
absent after close. These observations are not a continuous kernel custody
journal. Every trial independently matches the original full hash, all
crossing counts, first/last marks, run calls, and settings with no flush or
loose mismatch. No ops CPU timing, gameplay run or worker was used.

The initial detached watchdog exited on a partial lease JSON read during
uploads (error-log timestamp 10:45:56.447Z). The task orchestration wrote that
file without atomic rename while the helper polled it. Continuous watchdog
coverage after that failure is **UNKNOWN**; the finite server TTL remained
armed throughout. After collection, the original STOP transitioned the box to
`archiving`, but the helper's 60-second verification deadline expired before
archive completion. A replacement independent, finite 20-minute GET-only
observer verified the final state; no STOP retry or DELETE was issued.
`watchdog-limitation.json` retains the failure and its scope. The original
STOP response's operation ID was held only in helper memory and was not
persisted before the timeout; the final stop receipt records that ID as null.
This cleanup limitation does not change the retained CPU samples or strict
replay verdicts. The historical collection orchestration needs an atomic
lease writer and a tested fail-closed watchdog before any future reuse.

The original host import bodies are replaced by strict replay callbacks;
this census cannot price original rendering, audio or filesystem bodies.
Imports are **crossing counts**, handler histograms are **visit counts**, and
block histograms are **execution counts**. None supplies sampled CPU shares.
This task does not collect a new handler/block histogram or assign individual
operations inside `$uop_fast` to its enclosing samples. Guest-PC and per-guest
instance CPU shares remain unavailable.

Elasto's window is ordinary Up movement off a cliff with scrolling terrain.
LF2 uses the reduced three-fighter compatibility index, with movement and an
attack pose in HK_Coliseum; the full stock roster remains unproved. BG2 uses
the reviewed dungeon/Imoen route and explicit saved tick-ms:200 clock. Heroes
III is adventure-map edge panning with nine dirty-screen presentations, not
combat or hero movement. These capsule limitations remain in force.

The previous Claw V8 result (948 samples, 206 in `$uop_fast`, 21.73%) is
historical only and is not included in any new denominator or game result.

<!-- MEASURED_RESULTS -->

## Exact windows and new sample denominators

| Game | Recipe SHA-256 | WARP SHA-256 | Snapshot SHA-256 | Marks | Run calls | Guest ms | Presentations |
|---|---|---|---|---:|---:|---:|---:|
| Elasto Mania | `f804e277d24b6ca28d9417ffa08dd3aee317e5df36943720bde6884980c63c34` | `f26b9752af126ff8569db0c26ad47e9472ee60435ba69cf8fcecb232592cd191` | `dc74ce61e0dd97360d1918074b2fa58a9d770f3b9825a245cf9d7288592892c6` | 1040–1294 | 254 | 8189 | 239 |
| LF2 | `60679b0b18ff2d4e22198e2ed6ca90c5ac0db36c79206411114bb7b4e2262584` | `32f966d75e195b1b4b687979465a0360626d57f6c92d34cd7b807ae93386b8e1` | `0765fddbe694b58167f3116a933e4019302ead97e46d8b755eb4b29c3497d42b` | 1131–1181 | 50 | 10000 | 164 |
| BG2 | `46d8dc1e2449352c622c2e208ee83260112d0b1edb10e00b30903f6c145f8d84` | `051d40b952f5285f88868e1c89f159b178b6ffc97490a44925517478577d80ef` | `ec3ac396789e250d25ec4ce324dbe7921e59db9bf07b9db31d39dc12907c2f9d` | 16993–17043 | 659 | 10013 | 30 |
| Heroes III | `aefc58c3b028a965d37cf6e53f6346b362ff699c06152f990bffce4256951ba2` | `ad34533da42a8791b4955fe288941654b40c52abc0adb3388354a44868959bba` | `6db905b29082d93f022eff3db8eb55daa29a9e08bffd7128c414e208c27e5929` | 4700–4800 | 299 | 10000 | 9 |

All 120/120 trials passed exact strict validation. Full crossing counts and two-word hashes are retained in `plan.json`, all raw receipts and `verification.json`. Marks are not frames. The native sample denominators below cover five new recordings per game and engine; none includes historical Claw data.

| Game | Engine | Included samples | Sum of leaf periods (ns) | Excluded edge samples | Wasm | Named JIT | Replay-host | Named GC | Native/JS residual | UNKNOWN |
|---|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| Elasto Mania | V8 | 3596 | 3606820364 | 0 | 79.31% | 1.56% | 5.48% | 0.08% | 12.79% | 0.78% |
| Elasto Mania | SpiderMonkey | 4304 | 4316950736 | 0 | 0.00% | 0.00% | 0.00% | 0.00% | 0.09% | 99.91% |
| LF2 | V8 | 5411 | 5427281699 | 0 | 85.42% | 1.68% | 1.44% | 0.11% | 7.23% | 4.12% |
| LF2 | SpiderMonkey | 4345 | 4358074105 | 0 | 0.00% | 0.00% | 0.00% | 0.00% | 0.02% | 99.98% |
| BG2 | V8 | 7238 | 7259779142 | 0 | 96.68% | 0.95% | 0.21% | 0.06% | 0.82% | 1.28% |
| BG2 | SpiderMonkey | 9649 | 9678033841 | 0 | 0.00% | 0.00% | 0.00% | 0.00% | 0.01% | 99.99% |
| Heroes III | V8 | 3996 | 4008023964 | 0 | 77.43% | 2.48% | 6.53% | 0.20% | 12.64% | 0.73% |
| Heroes III | SpiderMonkey | 4695 | 4709127255 | 0 | 0.00% | 0.00% | 0.00% | 0.00% | 0.09% | 99.91% |

Period sums are statistical sample weights, not independently measured window CPU totals. All denominators include native/JS/UNKNOWN work. Named JIT/GC/replay-host categories use symbol heuristics and are lower bounds; missing symbols remain residual or UNKNOWN. Zero named samples do not establish zero cost. No foreign-process samples were included. The raw perf record audit matched all raw/injected/decoded sample counts for 40 captures and found no recorded LOST or LOST_SAMPLES events; absence of recorded loss does not prove absence of sampling bias.

## Game-by-game V8 leaves

Shares divide exclusive leaf periods by **all** included samples for that game. The range is the minimum–maximum share across five independent recordings; it describes observed variation, not a confidence interval. `seen` counts repetitions with at least one sample. The complete leaf list, per-thread counts and raw callchains remain in `analysis.json` and `profiles/`.

### Elasto Mania

Samples per repetition: 761, 727, 714, 694, 700.

| Function (exact Wasm index) | Samples / total | Aggregate share | Repetition range | Seen |
|---|---:|---:|---:|---:|
| `$uop_fast` [1601] | 815 / 3596 | 22.66% | 21.57%–24.14% | 5/5 |
| `$branch_end_at` [494] | 230 / 3596 | 6.40% | 5.33%–9.00% | 5/5 |
| `$th_load32_rop` [599] | 181 / 3596 | 5.03% | 4.61%–5.78% | 5/5 |
| `$th_alu_r_m8_ro` [1137] | 114 / 3596 | 3.17% | 2.71%–3.85% | 5/5 |
| `$th_alu_r16_m16_ro` [1084] | 112 / 3596 | 3.11% | 1.79%–3.89% | 5/5 |
| `$th_inc_r` [711] | 94 / 3596 | 2.61% | 1.84%–3.14% | 5/5 |
| `$th_uop_enter` [1633] | 85 / 3596 | 2.36% | 1.82%–3.68% | 5/5 |
| `$th_store32_rop` [600] | 83 / 3596 | 2.31% | 1.65%–3.22% | 5/5 |
| `$do_alu_sized` [538] | 78 / 3596 | 2.17% | 1.38%–2.74% | 5/5 |
| `$page_resolve` [485] | 60 / 3596 | 1.67% | 1.51%–1.73% | 5/5 |

### LF2

Samples per repetition: 1074, 1122, 1149, 1030, 1036.

| Function (exact Wasm index) | Samples / total | Aggregate share | Repetition range | Seen |
|---|---:|---:|---:|---:|
| `$dx_blt_range_copy` [6513] | 2410 / 5411 | 44.54% | 42.73%–46.41% | 5/5 |
| `$gdi_raster_bitblt_fast32` [15540] | 760 / 5411 | 14.05% | 13.64%–14.66% | 5/5 |
| `$dx_clipper_contains` [6324] | 361 / 5411 | 6.67% | 6.12%–7.34% | 5/5 |
| `$dx_blt_wide_load` [6510] | 256 / 5411 | 4.73% | 4.10%–5.48% | 5/5 |
| `$uop_fast` [1601] | 195 / 5411 | 3.60% | 3.21%–4.00% | 5/5 |
| `$dx_blt_wide_store` [6511] | 178 / 5411 | 3.29% | 2.76%–3.91% | 5/5 |
| `$dx_ckey_copy_rect` [6516] | 74 / 5411 | 1.37% | 0.97%–2.09% | 5/5 |
| `$page_watch_cell` [412] | 40 / 5411 | 0.74% | 0.61%–0.97% | 5/5 |
| `$branch_end_at` [494] | 22 / 5411 | 0.41% | 0.29%–0.47% | 5/5 |
| `$page_resolve` [485] | 21 / 5411 | 0.39% | 0.18%–1.04% | 5/5 |

### BG2

Samples per repetition: 1449, 1451, 1433, 1458, 1447.

| Function (exact Wasm index) | Samples / total | Aggregate share | Repetition range | Seen |
|---|---:|---:|---:|---:|
| `$decode_block` [1351] | 774 / 7238 | 10.69% | 10.12%–11.26% | 5/5 |
| `$uop_fast` [1601] | 638 / 7238 | 8.81% | 8.29%–9.33% | 5/5 |
| `$d_first` [13896] | 317 / 7238 | 4.38% | 3.38%–4.94% | 5/5 |
| `$th_load32_rop` [599] | 277 / 7238 | 3.83% | 3.02%–4.22% | 5/5 |
| `$page_opbits_publish` [469] | 229 / 7238 | 3.16% | 2.30%–3.79% | 5/5 |
| `$page_publish` [483] | 227 / 7238 | 3.14% | 2.83%–3.66% | 5/5 |
| `$page_retire_at` [457] | 224 / 7238 | 3.09% | 2.34%–4.54% | 5/5 |
| `$dfold_emit` [13918] | 207 / 7238 | 2.86% | 2.67%–3.00% | 5/5 |
| `$decode_modrm` [1277] | 182 / 7238 | 2.51% | 2.07%–2.86% | 5/5 |
| `$fuse_stop` [1286] | 173 / 7238 | 2.39% | 2.16%–2.56% | 5/5 |

### Heroes III

Samples per repetition: 806, 843, 779, 785, 783.

| Function (exact Wasm index) | Samples / total | Aggregate share | Repetition range | Seen |
|---|---:|---:|---:|---:|
| `$uop_fast` [1601] | 1407 / 3996 | 35.21% | 33.33%–36.84% | 5/5 |
| `$phys80_materialize` [1047] | 218 / 3996 | 5.46% | 4.74%–6.37% | 5/5 |
| `$th_fpu_mem_ro` [1039] | 145 / 3996 | 3.63% | 2.80%–4.75% | 5/5 |
| `$uop_x87` [1595] | 129 / 3996 | 3.23% | 2.36%–4.51% | 5/5 |
| `$fpu_exec_mem_direct` [1032] | 106 / 3996 | 2.65% | 2.05%–3.31% | 5/5 |
| `$fpu_set` [997] | 45 / 3996 | 1.13% | 0.24%–1.53% | 5/5 |
| `$fpu_exec_reg` [1035] | 45 / 3996 | 1.13% | 0.62%–1.67% | 5/5 |
| `$phys80_invalidate` [1044] | 42 / 3996 | 1.05% | 0.62%–1.40% | 5/5 |
| `$fpu_pop` [999] | 41 / 3996 | 1.03% | 0.51%–1.74% | 5/5 |
| `$branch_end_at` [494] | 39 / 3996 | 0.98% | 0.64%–1.49% | 5/5 |

## SpiderMonkey attribution limitation

Actual Ion CPU profiles were collected for every game, with the same exact strict windows and five repetitions. This release shell provides no usable Wasm JIT mapping in these captures; direct symbol-enabled controls likewise emitted no live perf map. `sm-mapping-evidence.json` records all observations and the requested-versus-actual environment limitation. Its Wasm hot-function census is **unsupported**, not a zero share. Named native residual samples remain named; every unresolved sample remains UNKNOWN. `start/end.proc-maps`, any emitted live perf maps, `inject.json`, raw perf data and `samples.txt` are retained per recording. V8 function identities or visit histograms are never substituted. Consequently no cross-engine optimization ranking or SpiderMonkey internal hot-path claim is supported.

## Shared candidates supported by new V8 samples

The following table ranks **functions to investigate**, not proven speedups. The score is the arithmetic mean of four per-game sampled shares (equal game weight, including any zero), not pooled samples or absolute CPU saved. Functions must be observed in at least four of five recordings in at least two games. Exact per-game evidence, including sub-percent observations and zeros, is retained in `analysis.json`. Nearby functions are not counted as time inside a caller.

| Function [index] | Equal-game mean | Per-game share (Elasto / LF2 / BG2 / Heroes III) | Candidate investigation |
|---|---:|---|---|
| `$uop_fast` [1601] | 17.57% | 22.66% / 3.60% / 8.81% / 35.21% | Investigate dispatch/entry overhead; obtain internal operation attribution before choosing any operation-specific change. |
| `$decode_block` [1351] | 2.79% | 0.03% / 0.00% / 10.69% / 0.45% | Evaluate decoder/cache metadata reuse and publication work; check invalidation and fresh-block costs separately. |
| `$th_load32_rop` [599] | 2.48% | 5.03% / 0.35% / 3.83% / 0.73% | Evaluate mapping-stable contiguous access paths with watched-page, cross-page and invalidation semantics preserved. |
| `$branch_end_at` [494] | 2.48% | 6.40% / 0.41% / 2.16% / 0.98% | Evaluate cached branch-end metadata and less repeated patch bookkeeping, preserving invalidation semantics. |
| `$phys80_materialize` [1047] | 1.57% | 0.75% / 0.06% / 0.00% / 5.46% | Evaluate x87 physical-register materialization and state traffic, preserving extended precision, stack and exception semantics. |
| `$d_first` [13896] | 1.17% | 0.11% / 0.00% / 4.38% / 0.20% | Evaluate replacing the repeated ID-test chain with an exact lookup table, preserving every constant and default. |
| `$th_fpu_mem_ro` [1039] | 1.12% | 0.83% / 0.02% / 0.00% / 3.63% | Evaluate x87 physical-register materialization and state traffic, preserving extended precision, stack and exception semantics. |
| `$th_store32_rop` [600] | 1.07% | 2.31% / 0.17% / 1.56% / 0.23% | Evaluate mapping-stable contiguous access paths with watched-page, cross-page and invalidation semantics preserved. |
| `$page_resolve` [485] | 1.03% | 1.67% / 0.39% / 1.58% / 0.48% | Evaluate mapping-stable contiguous access paths with watched-page, cross-page and invalidation semantics preserved. |
| `$th_uop_enter` [1633] | 1.02% | 2.36% / 0.28% / 0.99% / 0.45% | Evaluate interpreter entry/exit transitions and state traffic; inspect both engines before proposing a variant. |
| `$uop_x87` [1595] | 0.95% | 0.58% / 0.00% / 0.00% / 3.23% | Evaluate x87 physical-register materialization and state traffic, preserving extended precision, stack and exception semantics. |
| `$page_retire_at` [457] | 0.81% | 0.00% / 0.00% / 3.09% / 0.15% | Reduce retirement bookkeeping or repeated metadata scans while preserving all invalidation and watched-page semantics. |
| `$fpu_exec_mem_direct` [1032] | 0.73% | 0.25% / 0.00% / 0.00% / 2.65% | Evaluate x87 physical-register materialization and state traffic, preserving extended precision, stack and exception semantics. |
| `$th_inc_r` [711] | 0.71% | 2.61% / 0.02% / 0.01% / 0.20% | Evaluate width-specialized register/memory ALU paths while preserving flags and fault ordering. |
| `$bx_hot_bump` [1488] | 0.60% | 0.89% / 0.13% / 0.99% / 0.38% | Reduce repeated hot-slot state loads/stores while preserving sticky collisions, aging and compilation thresholds. |

`$uop_fast` is an enclosing function. Its samples do not rank load/store, FP, branch or other internal operations. The known index 1601 is not an operation ID. Candidates above are hypotheses for future isolated A/B tests, with actual V8 and SpiderMonkey native disassembly and full-suite regression checks; this census establishes no gain.

LF2 also deserves a separate blitter investigation: specialize equal-size range-key copying to avoid per-pixel general scaling where exact semantics permit, hoist reusable clipping work, and evaluate packed pixel load/store specialization. These directions follow samples in `$dx_blt_range_copy`, `$dx_clipper_contains`, `$dx_blt_wide_load/store` and `$gdi_raster_bitblt_fast32`, whose exact historical source preserves scalar range/destination-key handling, overlap ordering and format checks. They must retain destination-key pre-write values, clipping holes, aliasing order and reserved-byte behavior. Their prominence in LF2 does not make them shared hot paths in every game.

This bounded census does not complete the Dashboard request for every suite game, a fully attributed two-engine corpus, or fifteen validated optimization wins. No unsupported category is filled using count weighting.

## Collection overhead

Fresh `wait4` receipts measure **whole native engine process** user+system CPU, including compilation, restore and final verification. The table gives medians of five trials; all five values and ranges are in `analysis.json`. These totals are deliberately not normalized as window CPU or multiplied by sampled shares. Maps/plain separates symbol production from sampling/maps; sampled/plain is their total observed difference. Negative differences reflect trial variation, not a speedup. These engine receipts exclude the perf controller, symbol injection and archive processing CPU. The mode ranges overlap, so a small causal collection overhead is not resolved by these trials. Fixed-window collection overhead is unavailable from this collector and remains null.

| Game | Engine | Plain CPU ms | Maps CPU ms | Sampled CPU ms | Maps/plain | Sampled/maps | Sampled/plain |
|---|---|---:|---:|---:|---:|---:|---:|
| Elasto Mania | V8 | 7927.82 | 8224.03 | 8115.36 | 3.74% | -1.32% | 2.37% |
| Elasto Mania | SpiderMonkey | 2127.91 | 2037.37 | 2049.90 | -4.25% | 0.62% | -3.67% |
| LF2 | V8 | 8710.74 | 8855.51 | 8613.10 | 1.66% | -2.74% | -1.12% |
| LF2 | SpiderMonkey | 2150.01 | 2067.82 | 2044.07 | -3.82% | -1.15% | -4.93% |
| BG2 | V8 | 8795.61 | 8854.77 | 8966.99 | 0.67% | 1.27% | 1.95% |
| BG2 | SpiderMonkey | 3276.88 | 3147.21 | 3260.25 | -3.96% | 3.59% | -0.51% |
| Heroes III | V8 | 8287.92 | 8447.52 | 8123.55 | 1.93% | -3.84% | -1.98% |
| Heroes III | SpiderMonkey | 2205.06 | 2116.93 | 2091.57 | -4.00% | -1.20% | -5.15% |

## Box, tools and cleanup

One quiet box: `wine-bench-multigame-census-202612021044` (`bx_j9crfxug`), AMD EPYC, 4 logical cores, x64. Created 2026-12-02T10:45:07.091Z; expiry 2026-12-02T12:41:47.091Z; independent watchdog deadline 2026-12-02T12:44:53.245Z. Global paginated capacity/reservations were checked under the common lock before allocation. No other box was operated on.

- V8: V8 version 16.1.11; native ELF `/home/user/.jsvu/engines/v8/v8`, SHA-256 `ef8e15985dd4c03c85ad752191e19a37b67ef68fabe2a108b20642435e127ece`. Actual capture flags are in each trial receipt; the environment version probe has separate default flags.
- SpiderMonkey: JavaScript-C162.0; native ELF `/home/user/.jsvu/engines/spidermonkey/spidermonkey`, SHA-256 `c0da70d59f492cf481f44d423a7a13217375b91ade7901744f208903b3ea9198`. Actual capture flags are in each trial receipt; the environment version probe has separate default flags.
- Counter source SHA-256 `6cbbcbc2b271d346ad0529694424aa6707e28d2c86199c96bc2135296959e3c5`; native counter SHA-256 `7961fd6cfae16a6d43dfb54f9ea4da9b82b28ae87f3942ee7ad312fceb648c17`.

Every trial archive was fetched and SHA-verified before the next trial; all unique evidence was retained before STOP. The original stop operation ID was not persisted before the helper timeout; verified stoppedAt is 2026-12-02T11:09:57.252Z. A separate GET verified **archived** at 2026-12-02T11:09:57.582Z. Receipts: `fetch-before-stop.json`, `stop-receipt.json`, `independent-stop.json`. The initial watchdog failure and replacement finite observer are disclosed above. This is complete cleanup; no DELETE was attempted or requested.

Reproduce analysis without a game or new timing run: `node scratch/runs/20261202-perf-multigame-cpu-census/analyze.cjs`, then run the `render.cjs` and `verify.cjs` files at that same path from the repository root. Before repeating collection, repair and test the historical orchestration’s atomic lease writes and watchdog failure handling; then use a new owned evidence directory, rerun source binding, pin all bytes, and allocate a fresh quiet box. Git is the source archive; the exact published documentation patch, source identities, manifests and recovery paths are retained with the evidence. Documentation-only publication requires no emulator rebuild; full raw, correctness, source-binding and preservation checks are recorded in `verification.json`.
