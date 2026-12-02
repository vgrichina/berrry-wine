# Corpus hot paths

> **Provenance correction, 2026-12-02:** The four-game CPU census and all optimization rankings derived from it are withdrawn. Actual compiler-input evidence links those modules to the retired, rejected GetCaps source patch. The historical rankings below must not support release gates, current performance claims or optimization priorities. Fresh clean recordings require new CPU samples and a new census. See [the underlying census correction](multigame-cpu-census-20261202.md); proof is retained in `scratch/runs/20261202-published-perf-provenance-correction/` and `scratch/runs/20261202-historical-c343-provenance/`. Regenerating from the historical inputs below does not restore their validity; retain this notice until those inputs are replaced.

Generated retained-evidence view for T-cdda2617. Coverage is partial: 4 of 35 suite directories in the supplied metadata have native CPU samples. Count histograms cover 1 suite entries. This does not complete the all-suite Dashboard census.

Regenerate from the repository root (no collection or timing):

```sh
node tools/corpus-hotpaths.cjs --suite=scratch/runs/20261202-corpus-hotpaths-generator/suite-inventory.json --analysis=scratch/runs/20261202-perf-multigame-cpu-census/analysis.json --plan=scratch/runs/20261202-perf-multigame-cpu-census/plan.json --map=scratch/runs/20261202-perf-multigame-cpu-census/function-map.json --binding=scratch/runs/20261202-perf-multigame-cpu-census/function-map-binding.json --manifest=scratch/runs/20261202-perf-multigame-cpu-census/artifact-manifest.json --verification=scratch/runs/20261202-perf-multigame-cpu-census/verification.json --counts=scratch/runs/20261202-claw-census-uops/manifest.json --out=docs/perf/corpus-hotpaths.md
```

CPU shares use exclusive user-CPU leaf periods divided by ALL included engine periods, including UNKNOWN, native/JS residual, JIT, GC and replay-host work. The sample-period sum is a statistical weight, not an independently measured window CPU total. No inclusive-stack summing, count weighting or CPU-ms prediction is used. Mapping and category labels follow the retained profiler; heuristic named JIT/GC/host categories are lower bounds.

The generator verifies the supplied sealed analysis, exact mapping and compiler-facts bindings, each sampled receipt’s module/WARP/full replay hash/counts/window, and re-decodes every supplied raw sample file inside the acknowledged monotonic window. The supplied manifest establishes byte identity, not independent authenticity. Historical source reconstruction and all 120 strict trials remain predecessor evidence; this command does not rerun them.

## Suite coverage (supplied metadata)

Frozen metadata captured 2026-12-02T11:29:23.659Z from `scratch/perf-suite`. Original recipe hashes below are inventory assertions; recipes are not re-read during frozen-inventory regeneration. Refresh the inventory to include later suite changes with `node tools/corpus-hotpaths.cjs inventory --suite=SOURCE_DIRECTORY --out=NEW_INVENTORY.json`, then supply that file through `--suite`. This captures selected recipe metadata only, without copying runtime artifacts.

Every immediate suite directory is listed, including missing recipes. Metadata kinds describe retained declarations, not fresh qualification. App IDs remain exact: similar names are not silently merged. Recipe SHA-256 values are retained below. Missing profiles are not assigned zero weight.

| App | Recipe kind | Recipe SHA-256 | Native CPU coverage | Frequency coverage |
|---|---|---|---|---|
| `aoe2` | game-preparation | `043afca490db0b01679ac61307195debb3243db7bc960e9179f70554fcafd5cc` | missing | handler/block/API missing in supplied inputs |
| `arcanum_demo` | game-preparation | `a9f3cd1d276a8986f389551a71fab8e4d7c81ccf08a48bdc781e1abe3ba6382e` | missing | handler/block/API missing in supplied inputs |
| `baldurs_gate2_demo` | game-measurement | `46d8dc1e2449352c622c2e208ee83260112d0b1edb10e00b30903f6c145f8d84` | sm: 9649 samples, function mapping UNSUPPORTED; v8: 7238 samples | handler/block/API missing in supplied inputs |
| `baldurs_gate_chapters_1_2_demo` | game-preparation | `83c47359b56975d89d41b8afc9d3b4b8c0fb37ffa82d5fc7b788d629855497dd` | missing | handler/block/API missing in supplied inputs |
| `caesar3_demo` | game-measurement | `0908c18b955383b3b43ad26a5162170982511fd0c43cf36db3d7663bbd4bca19` | missing | handler/block/API missing in supplied inputs |
| `captain_claw_demo` | game-measurement | `caccd81bf25ed82ee7ab7c0c797696c0dc33bdad7f712588cf323bcf40ed4cb9` | missing in supplied CPU census; historical Claw profile excluded | api, block, handler, loop, loopClass, uop (separate instrumented collection) |
| `cave_story` | game-measurement | `e7b20708d696fb02597cf56cd8a030c844168f4919cfd1c432ea877ce5fbc61e` | missing | handler/block/API missing in supplied inputs |
| `civ2_mge` | game-measurement | `560dc4e5584a17e76b5ed3860eed0ccd93f07e98017be20bd742d0cb28ab47ad` | missing | handler/block/API missing in supplied inputs |
| `civ2_win16` | game-preparation | `1300a712e122a95c8c444612feb6afedaf6aa3b729cfc1b7269b98bcb075d5c6` | missing | handler/block/API missing in supplied inputs |
| `commandos_demo` | game-measurement | `b9cd67d538f1bc7373ee4eb3645b4b2cfee2baaea5c19aee6f9e736808cc3770` | missing | handler/block/API missing in supplied inputs |
| `deus_ex_demo` | game-preparation | `2dd9eb9b1513ffab727cb967671dee70fbf8ec8cfc482da7f10678707b481d3f` | missing | handler/block/API missing in supplied inputs |
| `deusex_demo` | game-measurement | `ba189474fd653057066c1ab1e94a89a5e1a620ca8727c8ee642708e23fadf69b` | missing | handler/block/API missing in supplied inputs |
| `diablo2_demo` | game-preparation | `dba5ca45751519fd8ca8853f74f17b591b920fa3e0247f8d8f811a593a82a0ca` | missing | handler/block/API missing in supplied inputs |
| `diablo_demo` | game-preparation | `cce3509f2ccf1571cdb9297c760327c56cff3685729a28f5db3c7bd1f31b50c2` | missing | handler/block/API missing in supplied inputs |
| `disciples2_demo` | game-measurement | `928a1602d4085f40a14a352f363780fe94eece4fdf68029a458695053e10dfcd` | missing | handler/block/API missing in supplied inputs |
| `elasto_mania` | game-measurement | `f804e277d24b6ca28d9417ffa08dd3aee317e5df36943720bde6884980c63c34` | sm: 4304 samples, function mapping UNSUPPORTED; v8: 3596 samples | handler/block/API missing in supplied inputs |
| `fallout_demo` | game-preparation | `c64ea03e08070f8e4fbf68e2252f5670c0824d246117ed2101f74816c5f32317` | missing | handler/block/API missing in supplied inputs |
| `halflife_uplink` | game-preparation | `7f5e4ecfabf0cc7e07802ffd35c39ed0767d30ed0c2fabd805349d71c655f279` | missing | handler/block/API missing in supplied inputs |
| `heroes2_demo` | game-preparation | `2f3db962cf60f943ad9ced37581f4f32429a346d803832d0c91170a08499a8b1` | missing | handler/block/API missing in supplied inputs |
| `heroes3_demo` | game-measurement | `aefc58c3b028a965d37cf6e53f6346b362ff699c06152f990bffce4256951ba2` | sm: 4695 samples, function mapping UNSUPPORTED; v8: 3996 samples | handler/block/API missing in supplied inputs |
| `homeworld_demo` | missing recipe | missing | missing | handler/block/API missing in supplied inputs |
| `little_fighter_2` | game-measurement | `60679b0b18ff2d4e22198e2ed6ca90c5ac0db36c79206411114bb7b4e2262584` | sm: 4345 samples, function mapping UNSUPPORTED; v8: 5411 samples | handler/block/API missing in supplied inputs |
| `mdk2_demo` | game-preparation | `563741aa45c4f7f3838a8f89a6cff3593baa667aff198218e68e6efde02f3b59` | missing | handler/block/API missing in supplied inputs |
| `moorhuhn` | game-preparation | `5c1eaa64e7b91f62fbb37369fb6bcce62933ab1b25b1744ff5b9e3d56afca5d5` | missing | handler/block/API missing in supplied inputs |
| `nfs3_demo` | game-preparation | `ff4939d7329d0246b04966dfe061955f669a36147e647ffc054a14fb8900302d` | missing | handler/block/API missing in supplied inputs |
| `pharaoh_demo` | game-measurement | `e38e2e5691538b951bf1847fd0e1b8208116077ec8999c3b9ad5340e8d8fab21` | missing | handler/block/API missing in supplied inputs |
| `quake2_demo` | game-preparation | `02ad6c502f7f72365898277db07405d89e1c39d3d7b07e103faa4ebff68466ac` | missing | handler/block/API missing in supplied inputs |
| `rct` | game-preparation | `40ba473fe0542a1b631e0f4f781664e221cc6a4b2af0e5ac33ecb95ca3b8e1a9` | missing | handler/block/API missing in supplied inputs |
| `simcity2000_demo` | game-preparation | `127b7174c29a0f4c340c86fff982bf54a6017020f506d05a212d0eac83abde4b` | missing | handler/block/API missing in supplied inputs |
| `starcraft_shareware` | game-preparation | `b6e7b3e26e206c6ddb25de25ae271148eacfb9ececb234e5096e1cb74cfea89a` | missing | handler/block/API missing in supplied inputs |
| `system_shock2_demo` | missing recipe | missing | missing | handler/block/API missing in supplied inputs |
| `thief2_demo` | game-preparation | `d40407b3ec892b40ff4c623ac42b63f5736769d1c3e1663909cc4932879b7cb0` | missing | handler/block/API missing in supplied inputs |
| `total_annihilation_demo` | game-measurement | `5777a10ff6aad5d25193b1c968c1926c615a2a9e3db48ff3c361aca6aeb76723` | missing | handler/block/API missing in supplied inputs |
| `ut348_demo` | missing recipe | missing | missing | handler/block/API missing in supplied inputs |
| `warcraft3_demo` | game-preparation | `31283fe65d410caf72eda2a4ca0b27bb932a85464248c79c75b84216c137019f` | missing | handler/block/API missing in supplied inputs |

Historical [Claw CPU samples](claw-cpu-profile-20261202.md) (V8 948; SM 1,044) are excluded from this supplied CPU denominator and ranking. Its newer count module differs from the canonical CPU module. [Four-game collection](multigame-cpu-census-20261202.md) records capsule limitations: LF2 reduced three-fighter index; Heroes III edge panning, not combat; Elasto cliff movement; BG2 dungeon/Imoen route. These windows do not represent every scene.

## Per-game CPU denominators

| App | Engine | Samples | Period ns | Wasm | Named JIT | Replay-host | Named GC | Native/JS residual | UNKNOWN |
|---|---|---|---|---|---|---|---|---|---|
| `baldurs_gate2_demo` | sm | 9649 | 9678033841 | 0.00% | 0.00% | 0.00% | 0.00% | 0.01% | 99.99% |
| `baldurs_gate2_demo` | v8 | 7238 | 7259779142 | 96.68% | 0.95% | 0.21% | 0.06% | 0.82% | 1.28% |
| `elasto_mania` | sm | 4304 | 4316950736 | 0.00% | 0.00% | 0.00% | 0.00% | 0.09% | 99.91% |
| `elasto_mania` | v8 | 3596 | 3606820364 | 79.31% | 1.56% | 5.48% | 0.08% | 12.79% | 0.78% |
| `heroes3_demo` | sm | 4695 | 4709127255 | 0.00% | 0.00% | 0.00% | 0.00% | 0.09% | 99.91% |
| `heroes3_demo` | v8 | 3996 | 4008023964 | 77.43% | 2.48% | 6.53% | 0.20% | 12.64% | 0.73% |
| `little_fighter_2` | sm | 4345 | 4358074105 | 0.00% | 0.00% | 0.00% | 0.00% | 0.02% | 99.98% |
| `little_fighter_2` | v8 | 5411 | 5427281699 | 85.42% | 1.68% | 1.44% | 0.11% | 7.23% | 4.12% |

SpiderMonkey function attribution is UNSUPPORTED in captures without usable Wasm mappings; its UNKNOWN samples remain in the denominator. Zero named samples, rounded 0.00%, or no observed leaf do not prove zero work. V8 names and frequencies never substitute for SpiderMonkey CPU shares.

## Top shared V8 candidates

Score = arithmetic mean of per-game shares over ALL supplied, function-mapped V8 games with equal game weight, including unobserved leaves as sample-zero. This is not pooled-sample weighting, whole-suite averaging or absolute CPU saved. Eligibility requires observations in at least 80% of repetitions in at least two games (4/5 here). “Games affected” means that sampling criterion, not a proven benefit. Ranking uses unrounded values, ties by exact name.

| Function [index] | Equal-game mean | baldurs_gate2_demo | elasto_mania | heroes3_demo | little_fighter_2 | Games affected (robustly observed) | Concrete candidate |
|---|---|---|---|---|---|---|---|
| `$uop_fast` [1601] | 17.57% | 8.81% | 22.66% | 35.21% | 3.60% | baldurs_gate2_demo (5/5), elasto_mania (5/5), heroes3_demo (5/5), little_fighter_2 (5/5) | Inspect dispatch/entry state traffic; collect internal operation CPU attribution before selecting an operation-specific change. |
| `$decode_block` [1351] | 2.79% | 10.69% | 0.03% | 0.45% | 0.00% | baldurs_gate2_demo (5/5), heroes3_demo (5/5) | Cache reusable decoder metadata; separate fresh-block decoding from invalidation/publication before an A/B. |
| `$th_load32_rop` [599] | 2.48% | 3.83% | 5.03% | 0.73% | 0.35% | baldurs_gate2_demo (5/5), elasto_mania (5/5), heroes3_demo (5/5), little_fighter_2 (5/5) | Specialize contiguous mapped loads while preserving cross-page faults and watched-page behavior. |
| `$branch_end_at` [494] | 2.48% | 2.16% | 6.40% | 0.98% | 0.41% | baldurs_gate2_demo (5/5), elasto_mania (5/5), heroes3_demo (5/5), little_fighter_2 (5/5) | Cache branch-end metadata and reduce repeated patch bookkeeping with invalidation preserved. |
| `$phys80_materialize` [1047] | 1.57% | 0.00% | 0.75% | 5.46% | 0.06% | elasto_mania (5/5), heroes3_demo (5/5) | Reduce repeated x87 physical-register materialization, preserving extended precision and exceptions. |
| `$d_first` [13896] | 1.17% | 4.38% | 0.11% | 0.20% | 0.00% | baldurs_gate2_demo (5/5), heroes3_demo (4/5) | Replace repeated ID-test chains with an exact lookup table; preserve every default and constant. |
| `$th_fpu_mem_ro` [1039] | 1.12% | 0.00% | 0.83% | 3.63% | 0.02% | elasto_mania (5/5), heroes3_demo (5/5) | Reduce repeated x87 memory operand/state loads while preserving fault order and precision. |
| `$th_store32_rop` [600] | 1.07% | 1.56% | 2.31% | 0.23% | 0.17% | baldurs_gate2_demo (5/5), elasto_mania (5/5), little_fighter_2 (5/5) | Specialize contiguous mapped stores with watched writes and invalidation preserved. |
| `$page_resolve` [485] | 1.03% | 1.58% | 1.67% | 0.48% | 0.39% | baldurs_gate2_demo (5/5), elasto_mania (5/5), heroes3_demo (5/5), little_fighter_2 (5/5) | Reuse mapping-stable page resolution within validated spans; invalidate cached mappings on retirement. |
| `$th_uop_enter` [1633] | 1.02% | 0.99% | 2.36% | 0.45% | 0.28% | baldurs_gate2_demo (5/5), elasto_mania (5/5), heroes3_demo (5/5), little_fighter_2 (5/5) | Reduce interpreter-to-uop entry state traffic; preserve service handoffs and resumable state. |
| `$uop_x87` [1595] | 0.95% | 0.00% | 0.58% | 3.23% | 0.00% | elasto_mania (5/5), heroes3_demo (5/5) | Reduce repeated x87 dispatch and state materialization; preserve stack tags, precision and exception behavior. |
| `$page_retire_at` [457] | 0.81% | 3.09% | 0.00% | 0.15% | 0.00% | baldurs_gate2_demo (5/5), heroes3_demo (4/5) | Reduce repeated retirement metadata scans while preserving every watched-page invalidation. |
| `$fpu_exec_mem_direct` [1032] | 0.73% | 0.00% | 0.25% | 2.65% | 0.00% | elasto_mania (4/5), heroes3_demo (5/5) | Reuse decoded x87 memory operand metadata across valid spans; preserve memory faults and extended precision. |
| `$th_inc_r` [711] | 0.71% | 0.01% | 2.61% | 0.20% | 0.02% | elasto_mania (5/5), heroes3_demo (4/5) | Reduce register increment state traffic while preserving carry and width-specific flags. |
| `$bx_hot_bump` [1488] | 0.60% | 0.99% | 0.89% | 0.38% | 0.13% | baldurs_gate2_demo (5/5), elasto_mania (5/5), heroes3_demo (5/5), little_fighter_2 (4/5) | Reduce repeated hot-slot loads/stores while preserving sticky collisions, aging and compilation thresholds. |

Only 15 eligible candidates are shown (maximum 15). These are investigation hypotheses, not validated speedups. `$uop_fast` is an enclosing function; its CPU cannot be divided among internal operation IDs using visit counts. Every future optimization requires isolated fixed-work A/B measurements and native disassembly on both engines under [the perf method](../perf-method.md).

## Per-game leading V8 leaves

### `baldurs_gate2_demo`

| Leaf [index] | Samples / all samples | CPU share | Observed repetitions |
|---|---|---|---|
| `$decode_block` [1351] | 774 / 7238 | 10.69% | 5/5 |
| `$uop_fast` [1601] | 638 / 7238 | 8.81% | 5/5 |
| `$d_first` [13896] | 317 / 7238 | 4.38% | 5/5 |
| `$th_load32_rop` [599] | 277 / 7238 | 3.83% | 5/5 |
| `$page_opbits_publish` [469] | 229 / 7238 | 3.16% | 5/5 |
| `$page_publish` [483] | 227 / 7238 | 3.14% | 5/5 |
| `$page_retire_at` [457] | 224 / 7238 | 3.09% | 5/5 |
| `$dfold_emit` [13918] | 207 / 7238 | 2.86% | 5/5 |
| `$decode_modrm` [1277] | 182 / 7238 | 2.51% | 5/5 |
| `$fuse_stop` [1286] | 173 / 7238 | 2.39% | 5/5 |

### `elasto_mania`

| Leaf [index] | Samples / all samples | CPU share | Observed repetitions |
|---|---|---|---|
| `$uop_fast` [1601] | 815 / 3596 | 22.66% | 5/5 |
| `$branch_end_at` [494] | 230 / 3596 | 6.40% | 5/5 |
| `$th_load32_rop` [599] | 181 / 3596 | 5.03% | 5/5 |
| `$th_alu_r_m8_ro` [1137] | 114 / 3596 | 3.17% | 5/5 |
| `$th_alu_r16_m16_ro` [1084] | 112 / 3596 | 3.11% | 5/5 |
| `$th_inc_r` [711] | 94 / 3596 | 2.61% | 5/5 |
| `$th_uop_enter` [1633] | 85 / 3596 | 2.36% | 5/5 |
| `$th_store32_rop` [600] | 83 / 3596 | 2.31% | 5/5 |
| `$do_alu_sized` [538] | 78 / 3596 | 2.17% | 5/5 |
| `$page_resolve` [485] | 60 / 3596 | 1.67% | 5/5 |

### `heroes3_demo`

| Leaf [index] | Samples / all samples | CPU share | Observed repetitions |
|---|---|---|---|
| `$uop_fast` [1601] | 1407 / 3996 | 35.21% | 5/5 |
| `$phys80_materialize` [1047] | 218 / 3996 | 5.46% | 5/5 |
| `$th_fpu_mem_ro` [1039] | 145 / 3996 | 3.63% | 5/5 |
| `$uop_x87` [1595] | 129 / 3996 | 3.23% | 5/5 |
| `$fpu_exec_mem_direct` [1032] | 106 / 3996 | 2.65% | 5/5 |
| `$fpu_exec_reg` [1035] | 45 / 3996 | 1.13% | 5/5 |
| `$fpu_set` [997] | 45 / 3996 | 1.13% | 5/5 |
| `$phys80_invalidate` [1044] | 42 / 3996 | 1.05% | 5/5 |
| `$fpu_pop` [999] | 41 / 3996 | 1.03% | 5/5 |
| `$branch_end_at` [494] | 39 / 3996 | 0.98% | 5/5 |

### `little_fighter_2`

| Leaf [index] | Samples / all samples | CPU share | Observed repetitions |
|---|---|---|---|
| `$dx_blt_range_copy` [6513] | 2410 / 5411 | 44.54% | 5/5 |
| `$gdi_raster_bitblt_fast32` [15540] | 760 / 5411 | 14.05% | 5/5 |
| `$dx_clipper_contains` [6324] | 361 / 5411 | 6.67% | 5/5 |
| `$dx_blt_wide_load` [6510] | 256 / 5411 | 4.73% | 5/5 |
| `$uop_fast` [1601] | 195 / 5411 | 3.60% | 5/5 |
| `$dx_blt_wide_store` [6511] | 178 / 5411 | 3.29% | 5/5 |
| `$dx_ckey_copy_rect` [6516] | 74 / 5411 | 1.37% | 5/5 |
| `$page_watch_cell` [412] | 40 / 5411 | 0.74% | 5/5 |
| `$branch_end_at` [494] | 22 / 5411 | 0.41% | 5/5 |
| `$page_resolve` [485] | 21 / 5411 | 0.39% | 5/5 |

## Frequency dimensions (counts, not CPU attribution)

Only explicitly supplied count manifests are consumed; unrelated files are not guessed to be matching profiles. Views overlap and have separate denominators. Blocks remain app-qualified; identical guest addresses do not identify shared code. No CPU weight or CPU ranking is inferred from handler/block/API/uop/loop frequency.

### `captain_claw_demo`

Separate instrumented module `24a9ca86c4c0d50c70768663bfda5cb640320436978788c73e26879102b8970b`, batch [1700, 1800), all cooperative instances. Manifest: `scratch/runs/20261202-claw-census-uops/manifest.json`. These counts are not joined to the historical CPU profile.

| Dimension | Unit | Denominator | Retained rows | UNKNOWN count | Known non-loop count |
|---|---|---|---|---|---|
| api | api-calls | 29785 | 32 | 0 | 0 |
| block | block-entries | 594834 | 3258 | 0 | 0 |
| handler | handler-dispatches | 2093906 | 127 | 0 | 0 |
| loop | block-entries | 594834 | 62 | 0 | 527722 |
| loopClass | block-entries | 594834 | 11 | 0 | 0 |
| uop | uop-dispatch-visits | 22568291 | 57 | 0 | 0 |

Leading handler frequencies (top 10; omitted rows remain in the denominator):

| Key | Count | Share of handler-dispatches |
|---|---|---|
| `$th_load32_rop` | 341409 | 16.30% |
| `$th_mov_r_r` | 139873 | 6.68% |
| `$th_store32_rop` | 129303 | 6.18% |
| `$th_uop_enter` | 124434 | 5.94% |
| `$th_fpu_mem_ro` | 92243 | 4.41% |
| `$th_test_jcc` | 77529 | 3.70% |
| `$th_cmp_r_i32` | 56418 | 2.69% |
| `$th_jcc_z` | 55887 | 2.67% |
| `$th_push_r` | 55311 | 2.64% |
| `$th_pop_run_ret` | 51916 | 2.48% |

Leading block frequencies (top 10; omitted rows remain in the denominator):

| Key | Count | Share of block-entries |
|---|---|---|
| `captain_claw_demo:0x4ad8f8` | 19285 | 3.24% |
| `captain_claw_demo:0x4ad8fb` | 19285 | 3.24% |
| `captain_claw_demo:0x4ad92f` | 19285 | 3.24% |
| `captain_claw_demo:0x4ad946` | 19285 | 3.24% |
| `captain_claw_demo:0x498360` | 14427 | 2.43% |
| `captain_claw_demo:0x4c1d46` | 11319 | 1.90% |
| `captain_claw_demo:0x4c51ff` | 9207 | 1.55% |
| `captain_claw_demo:0x4c1d40` | 8203 | 1.38% |
| `captain_claw_demo:0x4204b0` | 7668 | 1.29% |
| `captain_claw_demo:0x43cf0e` | 7350 | 1.24% |

Leading api frequencies (top 10; omitted rows remain in the denominator):

| Key | Count | Share of api-calls |
|---|---|---|
| `IDirectDrawSurface_BltFast` | 19358 | 64.99% |
| `CopyRect` | 2492 | 8.37% |
| `SetRect` | 1676 | 5.63% |
| `PtInRect` | 1329 | 4.46% |
| `GetAsyncKeyState` | 1300 | 4.36% |
| `GetLastError` | 457 | 1.53% |
| `SetLastError` | 457 | 1.53% |
| `TlsGetValue` | 457 | 1.53% |
| `IDirectDrawSurface_Lock` | 285 | 0.96% |
| `IDirectDrawSurface_Unlock` | 285 | 0.96% |

Leading uop frequencies (top 10; omitted rows remain in the denominator):

| Key | Count | Share of uop-dispatch-visits |
|---|---|---|
| `uop:8` | 3897388 | 17.27% |
| `uop:33` | 3094920 | 13.71% |
| `uop:58` | 2511096 | 11.13% |
| `uop:2` | 1253009 | 5.55% |
| `uop:36` | 1070506 | 4.74% |
| `uop:20` | 1029123 | 4.56% |
| `uop:9` | 974021 | 4.32% |
| `uop:38` | 945540 | 4.19% |
| `uop:21` | 878170 | 3.89% |
| `uop:56` | 823329 | 3.65% |

Leading loopClass frequencies (top 10; omitted rows remain in the denominator):

| Key | Count | Share of block-entries |
|---|---|---|
| `none` | 527722 | 88.72% |
| `declined:call` | 54753 | 9.20% |
| `SELFEXIT~` | 3798 | 0.64% |
| `DIAMOND2~` | 3307 | 0.56% |
| `SELF` | 2380 | 0.40% |
| `DIAMOND3~` | 1396 | 0.23% |
| `COMPLEX` | 947 | 0.16% |
| `SELFEXIT` | 270 | 0.05% |
| `SELF~` | 146 | 0.02% |
| `COMPLEX~` | 105 | 0.02% |

## Missing evidence and supported collection recipe

No count manifest was supplied for 34 of 35 suite entries; their handler/block/API dimensions remain missing. Original browser rendering/audio/filesystem import bodies are replaced by strict replay callbacks, so their CPU is unknown. Guest-PC, per-instance and internal-uop CPU shares, default browser tiers, kernel CPU and fixed-window sampling overhead are unavailable. Sample correlation and profiler perturbation limit precision; the predecessor’s whole-process overhead receipts are not window CPU denominators.

For future authorized frequency collection, recover the exact recipe input/settings and matching counter-capable module/snapshot; run the original emulator route with a bounded supervisor and all-instance cooperative flags below. These are native emulator counter flags, not options for `wasm-replay.js`: strict replay does not regenerate runner histograms. If counter instrumentation changes the module, retain a separately verified capsule and keep its frequencies separate. Do not mix an old snapshot with a new module or disable uop execution to expose counts.

```sh
node test/run.js --app=APP --snapshot-load=MATCHING.wasnap [EXACT_RECIPE_ARGUMENTS] \
  --handler-hist-thread=all --handler-hist-start=A --handler-hist-stop=B \
  --hist-json=NEW_RUN/histogram.json --hist-json-blocks=0 --trace-api-counts \
  --max-batches=AFTER_B --max-seconds=FINITE
```

Use the embedded API window deltas, not the invocation-wide top-N console section. Require complete=true, all instances, no block drops/errors, and complete internal-uop attribution; preserve handler-table and source/module identities. If internal-uop attribution is unknown, retain UNKNOWN and report the incomplete dimension instead of estimating CPU. Optional loop classification uses `node tools/loop-class-share.js NEW_RUN/histogram.json --exe=PINNED_EXE --pe=NAME=PINNED_DLL --max-span=160 --json` with matching load bases and media hashes (emulator compatibility analysis only). Bind outputs, snapshot, replay and module identity in the count-only manifest contract used by `tools/perf-census.cjs.loadProfiles/decodeSources`, then add `--counts=NEW_RUN/manifest.json` to this command. See [counter contracts](../re-notes/census-counters-20261202.md) and [the retained Claw recipe](../re-notes/claw-census-uops-20261202.md). No collection was performed by this generator.

## Input references and reproducibility

The manifest, plan, mapping binding and compiler facts are retained inputs. Raw profiles are verified in place; none is committed. Missing files, invalid schemas, ambiguous names, broken hashes, duplicate games or incomplete planned engine/profile coverage fail closed. Unprofiled suite entries remain visible. Exact hashes below pin the inputs read by this generation. Live-directory mode can change coverage or refuse a measured recipe mismatch. Frozen-inventory mode verifies the explicitly supplied inventory instead; raw recipe hashes are captured identities, not fresh file checks.

Suite metadata inventory SHA-256: `c72133090a94139ca939856eb987922fa484b500598c54d8e62f8eafb6959fd9`.

Mapping source Git `daeb4075c1656aa829fb972a69acf112743ada1a`; source patch `60d98d8a473c5f764c442ddceae7032c8821e41570d4f90e375e88bed4521afc`; verified original function bodies 17701; compiler inputs 152. This is the predecessor’s historical binding, not a mapping inferred from the current source tree.

| Input path | SHA-256 |
|---|---|
| `scratch/runs/20261202-claw-census-uops/handler-table.wat` | `6a8c66d00a15778b2014e3cbca93b1ff6fab18c7a84d1e84ec89efc8cd16422f` |
| `scratch/runs/20261202-claw-census-uops/histogram.json` | `a9a46efb95e3defe925bd241afb3d790f7eac298f2d7df88c354db466855af96` |
| `scratch/runs/20261202-claw-census-uops/loop-classes.json` | `ea7ca755ee89294c76013f892ec9c8bc725a4ed8103d1b0c41506e85f9d99eaa` |
| `scratch/runs/20261202-claw-census-uops/manifest.json` | `536f7707b2784e703775fa6e0046f4073c2d1f4a70cecc1289f93ace7897a9dc` |
| `scratch/runs/20261202-claw-census-uops/verify/S.wasnap` | `cdbfd9596f62ab73fec209dbb0e724de03766391ed127e6743e5e044e08928e9` |
| `scratch/runs/20261202-claw-census-uops/window.warp` | `cad7bfffeff2369da888a3b032eddec67e558539621d9920724b527a12cae62b` |
| `scratch/runs/20261202-corpus-hotpaths-generator/suite-inventory.json` | `4c45998e9410fa6592e651d53ef813a0c6bd26ce412dc84d8b93e22627ea72b5` |
| `scratch/runs/20261202-perf-multigame-cpu-census/analysis.json` | `b10c3c8c166024ca21968d60eaaf42e533d8ed9c6523a51741ced4524a385264` |
| `scratch/runs/20261202-perf-multigame-cpu-census/artifact-manifest.json` | `b67409ba032ea122bf4bb87ca1cfa2d96446eca059aba40f37cc8e56081fda01` |
| `scratch/runs/20261202-perf-multigame-cpu-census/compiler-facts.json` | `e6122ad22f3dfb4795e647a96f70bcf2cc4698a00b981eb4c623692503a63ce2` |
| `scratch/runs/20261202-perf-multigame-cpu-census/function-map-binding.json` | `fdf069044dd13cd666a04c25973f55b3a482e9e235e5de5016cedc4ee48ec926` |
| `scratch/runs/20261202-perf-multigame-cpu-census/function-map.json` | `8cdedd559dd46c0a7ca242bde81373d19d6c8bfcc0383048feda6204e0b9008e` |
| `scratch/runs/20261202-perf-multigame-cpu-census/plan.json` | `b8019dc7d7f5fe732159db325b8060aa52747c51fb9ba7fad2710c583722a354` |
| `scratch/runs/20261202-perf-multigame-cpu-census/profiles/baldurs_gate2_demo-sm-sampled-0/receipt.json` | `f61f88d3930f5462f6da76f585bb4c02428c6b7356e3f542309605e730df8c26` |
| `scratch/runs/20261202-perf-multigame-cpu-census/profiles/baldurs_gate2_demo-sm-sampled-0/samples.txt` | `1581c168cdd3587fd75ed12b877245dbba523f343fe1ab867f70a548de76e8b5` |
| `scratch/runs/20261202-perf-multigame-cpu-census/profiles/baldurs_gate2_demo-sm-sampled-1/receipt.json` | `ac84074d08c20a0640f2c41f069c73717a9e9805a023d8049822edfe006bc67b` |
| `scratch/runs/20261202-perf-multigame-cpu-census/profiles/baldurs_gate2_demo-sm-sampled-1/samples.txt` | `da58433b23a9eb9449b3a8e0fae3b580bcc405bb9aaed165eed3cfa24394d717` |
| `scratch/runs/20261202-perf-multigame-cpu-census/profiles/baldurs_gate2_demo-sm-sampled-2/receipt.json` | `4fd9ba2077a24bdd0d70e060039dfc53729f7fab78ebfcde6d30bdef118324f6` |
| `scratch/runs/20261202-perf-multigame-cpu-census/profiles/baldurs_gate2_demo-sm-sampled-2/samples.txt` | `18e20f0948d271af33ccc7736504d3d702830d0f374b7728b149474c82b608f4` |
| `scratch/runs/20261202-perf-multigame-cpu-census/profiles/baldurs_gate2_demo-sm-sampled-3/receipt.json` | `7584df5f1748aa33e909b6d7db667dcf04b911780a3bda2eb4d13a5f7a9ef298` |
| `scratch/runs/20261202-perf-multigame-cpu-census/profiles/baldurs_gate2_demo-sm-sampled-3/samples.txt` | `d1d457e85227cb564fc4528ea928d3ddd3d8b33b22fc8eca48cd2f27ae09101f` |
| `scratch/runs/20261202-perf-multigame-cpu-census/profiles/baldurs_gate2_demo-sm-sampled-4/receipt.json` | `4ef687dc9af5abbcbb31d60e44557ad535d4f78aa0e53c1f0baf8330eda02ba0` |
| `scratch/runs/20261202-perf-multigame-cpu-census/profiles/baldurs_gate2_demo-sm-sampled-4/samples.txt` | `c7b714474d3653ce1236c510b362e1e8b1a3ca11b29348638bcc5782ce457b2b` |
| `scratch/runs/20261202-perf-multigame-cpu-census/profiles/baldurs_gate2_demo-v8-sampled-0/receipt.json` | `b461bdd2183ecfb333716b181726b9335808f21e993f577e653b5285e892bb5c` |
| `scratch/runs/20261202-perf-multigame-cpu-census/profiles/baldurs_gate2_demo-v8-sampled-0/samples.txt` | `1cd818bf498a7bb4a1409885b079e479aa3bca96c2d278cfbd02a410c3e2d10f` |
| `scratch/runs/20261202-perf-multigame-cpu-census/profiles/baldurs_gate2_demo-v8-sampled-1/receipt.json` | `883f5f19bc9e280d8fd7698571cf75a58ab89ed020f2f79e8730d23c6a690bcf` |
| `scratch/runs/20261202-perf-multigame-cpu-census/profiles/baldurs_gate2_demo-v8-sampled-1/samples.txt` | `63f72bd1146ae30d407fe2059a728a3002e75356d8552650c8349e845b9de6c6` |
| `scratch/runs/20261202-perf-multigame-cpu-census/profiles/baldurs_gate2_demo-v8-sampled-2/receipt.json` | `28c015dcec7d4f0f7ff381fd26e12b0897430838dc344b303596feda38a0d0f1` |
| `scratch/runs/20261202-perf-multigame-cpu-census/profiles/baldurs_gate2_demo-v8-sampled-2/samples.txt` | `2342ebf25f7d9c87494dad63b537c75986d906b3e7b6eda597979a8929c5a875` |
| `scratch/runs/20261202-perf-multigame-cpu-census/profiles/baldurs_gate2_demo-v8-sampled-3/receipt.json` | `ef27b5ba2e10c83e255aeeed1e84c4c14dc4b161346502f3b59334cc5ec382fe` |
| `scratch/runs/20261202-perf-multigame-cpu-census/profiles/baldurs_gate2_demo-v8-sampled-3/samples.txt` | `34aac21172ebe3899471a7e1455113446ec081e198477aab2c20dc8a618ece15` |
| `scratch/runs/20261202-perf-multigame-cpu-census/profiles/baldurs_gate2_demo-v8-sampled-4/receipt.json` | `923f34ba4d93e17b9ba00b175ae9c1572c50f24a14536f8388f9bdb4ae3a4ba3` |
| `scratch/runs/20261202-perf-multigame-cpu-census/profiles/baldurs_gate2_demo-v8-sampled-4/samples.txt` | `7beb19ae5478c73e336e7bfa53f685c9fc037515b59f03d2f4a33b42c63e3e5b` |
| `scratch/runs/20261202-perf-multigame-cpu-census/profiles/elasto_mania-sm-sampled-0/receipt.json` | `9b9eea6799752bcfefb93dc7d129de50e2db3d5d1d88b5a5ce5e0845c0e28221` |
| `scratch/runs/20261202-perf-multigame-cpu-census/profiles/elasto_mania-sm-sampled-0/samples.txt` | `e22e782b8fbd641e1f3ff650603c4849b4a1356313ef0f40d51b481db4ba0b61` |
| `scratch/runs/20261202-perf-multigame-cpu-census/profiles/elasto_mania-sm-sampled-1/receipt.json` | `92ed8c591b2a543c3e2f37c13f7372ad9b7d19db548933b049dad85b0b730a47` |
| `scratch/runs/20261202-perf-multigame-cpu-census/profiles/elasto_mania-sm-sampled-1/samples.txt` | `396db3fb58832683405600e1b72f6867912d2c977c0d0a83ccae7a9ccdfdc781` |
| `scratch/runs/20261202-perf-multigame-cpu-census/profiles/elasto_mania-sm-sampled-2/receipt.json` | `fdf4038274f4d39b727f81c17f2025e7e197fe0f9a974831f78edc4f9ec8189a` |
| `scratch/runs/20261202-perf-multigame-cpu-census/profiles/elasto_mania-sm-sampled-2/samples.txt` | `5a5d4c95c0cc9ae092397e2f7883f2433d4aa8ed3eb2770de92b176c8d7a17d4` |
| `scratch/runs/20261202-perf-multigame-cpu-census/profiles/elasto_mania-sm-sampled-3/receipt.json` | `d055a63f6fc9da335213e55461545b9bb344e76172cdc5c5efa719eeb16af268` |
| `scratch/runs/20261202-perf-multigame-cpu-census/profiles/elasto_mania-sm-sampled-3/samples.txt` | `cdaa1203bb623b3199e3d7caec552a3ca339a7ef7c43e902bacb3a54bb6c9dc4` |
| `scratch/runs/20261202-perf-multigame-cpu-census/profiles/elasto_mania-sm-sampled-4/receipt.json` | `69e747c84c054d2ab6c620dfc229ad22797af54a47103fa94e0185e36e8cb4cf` |
| `scratch/runs/20261202-perf-multigame-cpu-census/profiles/elasto_mania-sm-sampled-4/samples.txt` | `b9a538863027b3dac3ed5e0e3085f316e95619881fbecdc66801d646657ab95c` |
| `scratch/runs/20261202-perf-multigame-cpu-census/profiles/elasto_mania-v8-sampled-0/receipt.json` | `fd8b2243ada5062d3896964f60483b78cc7983e5e7f966e630487aae7b6d5c7f` |
| `scratch/runs/20261202-perf-multigame-cpu-census/profiles/elasto_mania-v8-sampled-0/samples.txt` | `b75202ee65a4c9c87fa0be443533e0cb64e9a64edeecd90c2d840b10f6ccc7dd` |
| `scratch/runs/20261202-perf-multigame-cpu-census/profiles/elasto_mania-v8-sampled-1/receipt.json` | `2c980a8f26a989cd26cb2b528ee253e0860379291daa1836c2b28f298de97d1e` |
| `scratch/runs/20261202-perf-multigame-cpu-census/profiles/elasto_mania-v8-sampled-1/samples.txt` | `cbb05fc7c1af49c465118d796eed85506c33b5a2eb66aabbf573a3e9ddf2bd3d` |
| `scratch/runs/20261202-perf-multigame-cpu-census/profiles/elasto_mania-v8-sampled-2/receipt.json` | `08a7c32ad2a93bcea92dbc4925043c84a40435dc6da4215910ba73aaa7a1e4e7` |
| `scratch/runs/20261202-perf-multigame-cpu-census/profiles/elasto_mania-v8-sampled-2/samples.txt` | `0265bf4983960f2a73cb83153794e18e0088598758b203b803b324eab247c456` |
| `scratch/runs/20261202-perf-multigame-cpu-census/profiles/elasto_mania-v8-sampled-3/receipt.json` | `eacef747cdd678ff58d5979486425a3bb0c7dfb227a93f66b064547c1c1a92a1` |
| `scratch/runs/20261202-perf-multigame-cpu-census/profiles/elasto_mania-v8-sampled-3/samples.txt` | `3063024d05abd03fe9aaebf86da68c7222fe05e82799f52add7ac6b47e23ba76` |
| `scratch/runs/20261202-perf-multigame-cpu-census/profiles/elasto_mania-v8-sampled-4/receipt.json` | `a9bff1d8c47ae87967d7177a7e4d55ed4b46cef776997d92d4434d5336fb7bcb` |
| `scratch/runs/20261202-perf-multigame-cpu-census/profiles/elasto_mania-v8-sampled-4/samples.txt` | `df440265e4f829b8fa36f7e2e210fb5d6febe50afec74dfd49003381f320ec51` |
| `scratch/runs/20261202-perf-multigame-cpu-census/profiles/heroes3_demo-sm-sampled-0/receipt.json` | `4e32bd89e9d9ab4296432a81239c499103a0ddf906b19883c33a9756e016acd9` |
| `scratch/runs/20261202-perf-multigame-cpu-census/profiles/heroes3_demo-sm-sampled-0/samples.txt` | `df44e3cbc54dcf54f6f781f8c375fb722435d040f7ee3c2b674ddfad860c8674` |
| `scratch/runs/20261202-perf-multigame-cpu-census/profiles/heroes3_demo-sm-sampled-1/receipt.json` | `07082a7e1ddc11cec84ae04765ca3678cedf71226f734e6df834bbe22497b265` |
| `scratch/runs/20261202-perf-multigame-cpu-census/profiles/heroes3_demo-sm-sampled-1/samples.txt` | `d6c3fd9dd7f981894bd9f0e4f8cec6278630e1a18664d7a233e38f1602126a7c` |
| `scratch/runs/20261202-perf-multigame-cpu-census/profiles/heroes3_demo-sm-sampled-2/receipt.json` | `29e0a6a1f349f8e42a361ab16aa379130bfdc1177c7a8a8a64496ceea6e48e43` |
| `scratch/runs/20261202-perf-multigame-cpu-census/profiles/heroes3_demo-sm-sampled-2/samples.txt` | `f59751d40848dc0de25f333ded520335b24df0f6550d2027f8c837d098d686b0` |
| `scratch/runs/20261202-perf-multigame-cpu-census/profiles/heroes3_demo-sm-sampled-3/receipt.json` | `e1b1dbb1bcde436ae671d29039c32ee09546f1615396e254d0ab8168560418b7` |
| `scratch/runs/20261202-perf-multigame-cpu-census/profiles/heroes3_demo-sm-sampled-3/samples.txt` | `0235f2fa2d8ff12d769b2bb151575bf9f672a1ffc30a0b4de3c646097f89d85f` |
| `scratch/runs/20261202-perf-multigame-cpu-census/profiles/heroes3_demo-sm-sampled-4/receipt.json` | `65e44f074510a6c56c55004250b6bcb6fc5eca982835e84537ad47b1ca051e6d` |
| `scratch/runs/20261202-perf-multigame-cpu-census/profiles/heroes3_demo-sm-sampled-4/samples.txt` | `6325b1db96ed3f9bf06869facf5120fcd284b950ee905e1ddf4aa71238e4db92` |
| `scratch/runs/20261202-perf-multigame-cpu-census/profiles/heroes3_demo-v8-sampled-0/receipt.json` | `1ce94afa68eb73d639ccf997d2212c489a82bc5adc34144ef77d1be772cc8f07` |
| `scratch/runs/20261202-perf-multigame-cpu-census/profiles/heroes3_demo-v8-sampled-0/samples.txt` | `2b44ae0134f222ab07d9261b7d9a373e0d24b4c4fac198695e33c15a211c0b7c` |
| `scratch/runs/20261202-perf-multigame-cpu-census/profiles/heroes3_demo-v8-sampled-1/receipt.json` | `a68c2b21fb55b946d8468479e066baa404430605686922207d6e2dcd4ebd63d4` |
| `scratch/runs/20261202-perf-multigame-cpu-census/profiles/heroes3_demo-v8-sampled-1/samples.txt` | `915662bcd1d2981ddecd0cffdf73efb669207bf1c836ffa37c10e125d7fc269e` |
| `scratch/runs/20261202-perf-multigame-cpu-census/profiles/heroes3_demo-v8-sampled-2/receipt.json` | `7df7f852df2ca83195ed3d6b21a963601bcdefc271bf1c5021150041e0f1142f` |
| `scratch/runs/20261202-perf-multigame-cpu-census/profiles/heroes3_demo-v8-sampled-2/samples.txt` | `964990a965d70c71695a12b02cd81d267c6ba99d216b5677cdb3ed82155b3b41` |
| `scratch/runs/20261202-perf-multigame-cpu-census/profiles/heroes3_demo-v8-sampled-3/receipt.json` | `b7841b65bbbcdc411cbc0d9da9bb80cb456da9da09daa1812ba64aa01de58784` |
| `scratch/runs/20261202-perf-multigame-cpu-census/profiles/heroes3_demo-v8-sampled-3/samples.txt` | `02957b3fade5297bc64eaf20d875913ea0420556a4e9a2234296d69eb3a3644c` |
| `scratch/runs/20261202-perf-multigame-cpu-census/profiles/heroes3_demo-v8-sampled-4/receipt.json` | `bf30ae510f96c28a9d0c1bf1fa0a94028d8d8a331cda02b099c67576de20b819` |
| `scratch/runs/20261202-perf-multigame-cpu-census/profiles/heroes3_demo-v8-sampled-4/samples.txt` | `8e7533e2cfa296637ac9c852218d858645ffe6222a4432b0c31dff30729ecda5` |
| `scratch/runs/20261202-perf-multigame-cpu-census/profiles/little_fighter_2-sm-sampled-0/receipt.json` | `71832797c9ee94f3950bfdb7072248f65a529a629457598890f9a4b122c6b0eb` |
| `scratch/runs/20261202-perf-multigame-cpu-census/profiles/little_fighter_2-sm-sampled-0/samples.txt` | `c791784215247ed33184cfda45bc8618140f04733ca758032dbcdbea51cc5bb1` |
| `scratch/runs/20261202-perf-multigame-cpu-census/profiles/little_fighter_2-sm-sampled-1/receipt.json` | `4d2fb2564ac7a3bdfe72926a68728340420996c33e1d238531c52f295539dbe6` |
| `scratch/runs/20261202-perf-multigame-cpu-census/profiles/little_fighter_2-sm-sampled-1/samples.txt` | `4de3f535a99f353e2b0cb63e64248ff81213d21d17b05e133a38793e20b90d42` |
| `scratch/runs/20261202-perf-multigame-cpu-census/profiles/little_fighter_2-sm-sampled-2/receipt.json` | `0d9ed379e7f1564d492d6c5df8135e2744ad441c469b4b16045390de9feb17e9` |
| `scratch/runs/20261202-perf-multigame-cpu-census/profiles/little_fighter_2-sm-sampled-2/samples.txt` | `953a9be7ab439e2899cfdae849e729306ad4d74c779c73353058dfc4f7f3fca5` |
| `scratch/runs/20261202-perf-multigame-cpu-census/profiles/little_fighter_2-sm-sampled-3/receipt.json` | `59cde006900bfcde03b389a883f46dbf9d898c2d410c73ec4b3818f793a4e1ed` |
| `scratch/runs/20261202-perf-multigame-cpu-census/profiles/little_fighter_2-sm-sampled-3/samples.txt` | `186bc4bf992a9f21bd6fa719e5ca7af23c4a9166997d036cade621799a8dfb7e` |
| `scratch/runs/20261202-perf-multigame-cpu-census/profiles/little_fighter_2-sm-sampled-4/receipt.json` | `6b6e6f56b481a0f79c2616b12ae22cb9a4d9118c98097c8056c58111d2f00640` |
| `scratch/runs/20261202-perf-multigame-cpu-census/profiles/little_fighter_2-sm-sampled-4/samples.txt` | `c4e98d4052b027bf5e8be71a088a6bbb51cc9cc3eaa98d09deb8ad4dd2d52836` |
| `scratch/runs/20261202-perf-multigame-cpu-census/profiles/little_fighter_2-v8-sampled-0/receipt.json` | `9e3feee6791e4f5831c5b82a2f363af3227919f4bcb3c76f9a5b34409f2cb18a` |
| `scratch/runs/20261202-perf-multigame-cpu-census/profiles/little_fighter_2-v8-sampled-0/samples.txt` | `ecde70cf27fe50bf28e1277205d92a79cad324b75592b247b9bcf0f37758bafe` |
| `scratch/runs/20261202-perf-multigame-cpu-census/profiles/little_fighter_2-v8-sampled-1/receipt.json` | `e78e1ac6199a13f39879d2a5b14b7005737aa2874a1d43665e584a469b5d0e93` |
| `scratch/runs/20261202-perf-multigame-cpu-census/profiles/little_fighter_2-v8-sampled-1/samples.txt` | `b97d2dfd6dca66401ce5bd2785eb5336b4f218a4fc3779a5bfa2770fd3d0c243` |
| `scratch/runs/20261202-perf-multigame-cpu-census/profiles/little_fighter_2-v8-sampled-2/receipt.json` | `bf57036169026edded21d9962e6e8d292ef286c935e75e25238662f0da2d6c3e` |
| `scratch/runs/20261202-perf-multigame-cpu-census/profiles/little_fighter_2-v8-sampled-2/samples.txt` | `e0704fc2bb8795d4ade182575e4d08985740e9ae2006d50c9296bb7c36a8bfc8` |
| `scratch/runs/20261202-perf-multigame-cpu-census/profiles/little_fighter_2-v8-sampled-3/receipt.json` | `280ca51a782d4fbdb94f78ca5d6bf437cd8c3fc11db8827d69293339a38b1332` |
| `scratch/runs/20261202-perf-multigame-cpu-census/profiles/little_fighter_2-v8-sampled-3/samples.txt` | `5356e3e666a4d003362ec6a690ac9f37bbeff4994ae5532bc19f69edd522550c` |
| `scratch/runs/20261202-perf-multigame-cpu-census/profiles/little_fighter_2-v8-sampled-4/receipt.json` | `dce6247427a74568b1837f062032268ce246bef2f69f9e4a10c22e768f8a7bf5` |
| `scratch/runs/20261202-perf-multigame-cpu-census/profiles/little_fighter_2-v8-sampled-4/samples.txt` | `f970d9c91d896b78e22a64d4f2922a4c2faf3a6bbee27ed77c0fa0b078f1e99b` |
| `scratch/runs/20261202-perf-multigame-cpu-census/verification.json` | `551f209e65ea51b35d085fa38c45ff4dacabafc774c1f330f4ec4309bf352ca4` |
