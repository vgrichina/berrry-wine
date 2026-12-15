# Deus Ex gameplay profile 6308 — 2026-12-15

Walking and turning in the Training level put the uop fast interpreter first, followed by threaded MMX and x87. Five concrete candidates are ranked below. These are bounded engineering estimates, **not measured optimization wins**. No optimization was implemented.

Owner M1 Chrome median 36.7 FPS / p10 approximately 31 is supplied motivation only. This task did not capture M1 Chrome, browser GPU work, Chrome traces, native ARM64 code, or a matching owner save. Quiet measurements below are Linux x64 Node replay; neither their shares nor their CPU times predict owner FPS.

All guest input, binary decoding and memory inspection here implement/profile a Windows 98 emulator so original games run correctly and quickly. They do not target real systems or capture real-user input.

## Source, build and runtime identity

Evidence root: `scratch/runs/deus-ex-profile-20261215T6308/` (called `D` below). Logs and binaries are ignored evidence, not Git content. The reproducible analysis is `analyze-evidence.cjs`, `analyze-profile.cjs`, `profile-components.cjs`, and `analysis.json` in D.

The ONE initial strict-SSH pull fetched origin/main and failed its shared-tree merge on foreign `lib/host-imports.js`. No foreign file was repaired or adopted. The fetched origin/main resolved to **9c0edee3e2f164280c2ee71d05bd5a90692e4512**, which was used to create the ONE owner-authorized detached worktree `D/worker-tree`. This pin was resolved at task start, not inferred from an older retained module. Subsequent upstream changes are not the profiled build. Publication can merge later upstream documentation without changing that fact.

Node **24.18.1**, SHA-256 `f3432a45b03b2da0d270095fdd8813dc34cbea73f5fc8b18c7a384b7cf9b333a`, ran the required `WINE_WAT_NAMES=1 flock /tmp/wine-build.lock bash tools/build.sh`: **PASS**, including build gates. Compiler SHA `eb548f38d58f0377c002d327c8a3a45bd980961a41a396d50432d6b25c64f7a5`; facts build-identity digest `780130196bddc52d54aa5a1eb8d1561a95a591eb4317bb307525ddf638e02677`; actual tools/build.sh SHA `40b14cce829f663f0bdb414bd974c8f944a406c9ddd96f4d7ffc308265ffb82d`. The cross-CPU build-budget warning was a warning, not a gate failure. Full log: `build.log`.

| retained artifact | bytes / identity |
|---|---|
| canonical `base.wasm` | 2,862,516; SHA `1a29a1697bbdc68322ef6f49f35f78aa0e85a58cedf2b77f18b4c05e3fc38d30` |
| `named.wasm` | 3,401,707; SHA `eaefa4c08a7d670dbb360de3ac082a996d2540ad3e1703f9088264474d119ff1` |
| `watx-facts.json` | 3,701,477; SHA `c1273690698ba3bd17fee6fbf52e4ab735697f434ee8cb50dfb55bcd97ec7366`; complete input hashes and names |
| `base.snapshot.wasm` | replay preparation appends snapshot globals/wrappers; SHA `c503ae6aa73ab1d359265c6d23415ad37ae5704e6987964a94fab0a8b180eb52` |
| `function-index.json` | exact retained facts imports/functions; existing indices preserved by replay preparation |

**Pure origin WAT and patched runtime JS are separate identities.** The owner-supplied ESHAREDHEAP_TARGET workaround was still needed. Only isolated `lib/named-event-authority.js` was patched; shared main was untouched. Supplied patch SHA `551a7f38168dcd23d32168a0d28bef79f640ede748e5f6fb0459d0b500f521c6`; actual applied diff `runtime-host.patch` SHA `15566c277bffbe910c89691f887799d19873ad94dd30613a063d9547ece23a4a`. It is not part of the report commit. No snapshot mask or state bypass was used.

Media stayed in the existing ignored main media tree through narrow symlinks. `media-pins.json` hashes 112 named EXE/DLL/data inputs; `identity.json` pins the generated browser INI (D3DDrv, fullscreen 32-bit). Missing on-disk shell32/ole32 initializers used existing WAT stubs, as logged; this is not a claim of a native DLL closure. Main lifecycle wrappers were used only for subprocess custody and separately hashed in each native scope's `pins.json`; they were not substituted into the emulated runtime.

## Route, snapshots and fixed work

Ordinary `tools/ctl.js --control --frozen` selected Training: menu at 1000, Down at 1000/1010/1020, Enter at 1030. All runs used branch clock **from boot**, seed 42, 200,000 batch budget, 25 ms/batch, cooperative guest threads (`--no-threads`), 640×480. `common.json`, `common-null.json`, `control.ndjson` and `control-null.ndjson` retain exact arguments and commands.

The first route genuinely rendered through CLI D3DIM software. `--d3d9-gps=null` does not select the D3DIM executor; that initial configuration mistake is retained, not relabeled. Healthy `S.wasnap` saved at 1451. W held 1451–1531 walked toward the door; C held 1531–1611 turned the view (the default C binding turns; arrow-right strafes). Selected reviewed images: `training1450.png`, `walked1531.png`, `turned1611.png`. Their changed position/heading establish walking **and** turning, not a menu-only route.

A fresh ordinary boot with supported `--d3dim-renderer=null` earned `SN.wasnap` at 1452. No software snapshot was coerced across renderer fingerprints. The diagnostic null route starts at guest 44,985 ms / frameEnds 1,909; W is held **1452–1532**, C **1532–1612**. End is guest **50,318 ms**, frameEnds **2,167**: **160 batches, 5,333 guest ms, 258 frame ends**, 258 pump frames, 258 GPU kicks, 88,811,546 retired blocks on the primary instance (90,838,966 summed across all four instances). Every later policy/census arm uses this same SN and `--snapshot-retranslate`. Software and null route clocks/work are different; no equal-work A/B between them is claimed. Null frames do not establish rendered-image correctness.

The two `tools/snapshot-verify.js` runs each checked full 512 MiB memory, all four instances' globals, all host parts, crossing digest and end frame over 30 batches. A/C end memory hashes were identical (software `13f7b904:11388a37`; null `3e667bdc:556f8f5d`), PNGs identical, and all 21 host parts/crossing digests matched. **The origin verifier's overall status is FAIL**, solely because the saved/roundtrip `HOST/shared-heap` chunk contains new process/session UUID identities. This status is preserved in both verdicts. A supplemental read-only check uses the maintained logicalSnapshotState helper, validates the complete bijection of process/thread/holder identities, and compares all remaining allocator fields and all backing bytes. It passes all 24 non-META chunks. It does not turn the origin byte-roundtrip result into PASS. See `roundtrip-check.json`, `null-roundtrip-check.json` and their helper hash pins.

## Quiet replay, CPU and instructions

One box: **bx_yp8cc47r**, `wine-bench-deus-ex-6308-202612150049`. AMD EPYC 4465P, four exposed cores, Linux 6.8.0-117, Node **24.22.1**, V8 **13.6.233.17-node.58**. Only the exact prepared Wasm, WARP segments/transport and wasm-replay-prefixed dependencies were uploaded; no games, repository or media. No optimization variant was created, so no variant V8/SM native-code comparison is claimed.

Five fresh sequential `node --predictable` processes measured process CPU at exact MARK boundaries; a sixth identical replay sampled its main thread at 1 ms. Each completed WARP **END / FULL**, four instances, 25,908 exports, 1,129,908 imports, 774 injected memory runs / 13,149 bytes. FULL memory end hash **d8e60c94:227d4b43** matched. All **4 × 5,127 mutable globals**, at both 1452 and 1612, matched the recorder word-for-word in **every one of six replays**. No loose mismatch, crossbuild hash, export skip, policy override or hash mask. Evidence: `quiet-evidence.json`, per-repetition arms and `quiet-globals-qualification.json`.

| window | batches | median user CPU ms | median user+system ms | range total CPU ms | median wall ms |
|---|---:|---:|---:|---:|---:|
| walking 1452–1532 | 80 | 4,493.921 | 4,520.561 | 4,339.975–4,965.196 | 4,127.142 |
| turning 1532–1612 | 80 | 3,807.680 | 3,808.151 | 3,735.073–3,984.430 | 3,784.862 |

This is fixed-work replay cost including replay JS and V8 compilation; startup/restore, endpoint global serialization and final FULL hashing are outside these MARK windows. Walking includes cold retranslation/JIT effects; turning follows walking in the same process. Process CPU can exceed wall time because V8 uses background threads. These CPU totals are not the denominator of the single-main-thread sampling shares below. They are not frame times or an optimization A/B.

**instructions:u = NULL.** Peer 6304 resolved the correct kernel perf ELF first (6.8.12, SHA `d00b2474d3ccbf15b06128e56251c97c66f615b8a7b0f89795f64ab77ad2eecc`), then actual perf_event_open returned **−13 EACCES**, exit 255. The earlier wrapper exit 2 happened before any PMU open; paranoid=4 is context, not the permission verdict. This task pinned/reused that packaged-tool evidence and did not repeat an unchanged-environment probe or alter access controls. Instruction counts, PMU cycle shares, and instruction-gain estimates remain unavailable. Primary source: `scratch/runs/uopgate-perf-tool-20261215T6304/primary-evidence.json`; external pins are retained locally.

## Named Wasm profile: walking and turning

Shares below are time-delta weighted inspector samples of the **quiet replay main thread**, including replay JS. They are sampled time attribution, not PMU instruction shares, exact cycles or all-thread process CPU. Wasm exclusive total: **92.38% walking / 93.46% turning**; remainder includes replay imports, parser, V8 and GC. Sampling has only 3642 / 3279 samples; small rows have substantial uncertainty.

Each cell is **self / inclusive %** of the whole respective window. Inclusive ancestry counts each named ancestor once per sample; nested inclusive rows overlap and must not be added. Table is the union of each window's top 20 Wasm self functions, resolved through the exact retained module facts, not a stale function-index generator. Full rows and raw profiles are retained.

| function index | function | walking self / incl | turning self / incl |
|---:|---|---:|---:|
| 1653 | `$uop_fast` | 38.71 / 38.71 | 43.27 / 43.27 |
| 1093 | `$th_fpu_mem_ro` | 2.77 / 2.96 | 3.08 / 3.28 |
| 1873 | `$uc_form_loop` | 2.52 / 4.11 | 0.06 / 0.08 |
| 1709 | `$th_uop_enter` | 2.28 / 13.71 | 2.39 / 13.85 |
| 1640 | `$uop_run` | 2.25 / 43.60 | 2.39 / 49.15 |
| 1718 | `$th_uop_enter_opt` | 2.02 / 36.36 | 2.40 / 40.49 |
| 1298 | `$th_mmx_rr` | 1.96 / 2.24 | 2.89 / 3.21 |
| 1161 | `$th_compute_ea_sib` | 1.88 / 1.88 | 2.13 / 2.13 |
| 645 | `$th_load32_rop` | 1.65 / 1.65 | 1.60 / 1.60 |
| 1299 | `$th_mmx_rm` | 1.34 / 1.65 | 1.45 / 1.78 |
| 702 | `$th_jmp` | 1.28 / 3.73 | 0.98 / 2.71 |
| 646 | `$th_store32_rop` | 1.23 / 1.30 | 1.59 / 1.75 |
| 524 | `$page_resolve` | 1.01 / 1.01 | 1.30 / 1.30 |
| 1510 | `$bx_hot_bump` | 0.99 / 6.79 | 1.16 / 1.27 |
| 681 | `$th_call_ind` | 0.98 / 2.16 | 0.89 / 1.81 |
| 647 | `$th_load8_ro` | 0.88 / 0.91 | 0.94 / 0.94 |
| 9533 | `$d3g_texture` | 0.85 / 0.95 | 0.53 / 0.79 |
| 1291 | `$mmx_binop` | 0.85 / 0.85 | 0.79 / 0.79 |
| 16581 | `$run` | 0.76 / 92.79 | 0.83 / 93.61 |
| 536 | `$branch_end_at` | 0.70 / 2.62 | 0.40 / 0.49 |
| 1599 | `$uop_reguard_wide` | 0.48 / 1.54 | 0.82 / 2.27 |
| 698 | `$th_push_run` | 0.45 / 0.45 | 0.76 / 0.78 |
| 9543 | `$d3g_draw` | 0.51 / 2.59 | 0.74 / 2.50 |

## Fixed-window execution census and its controls

Maintained `tools/fixed-window-counters.cjs` / `uop-window-attribution.cjs` collected all four cooperative instances, shared histogram reset once, private counters per instance, 64-bit dispatch visits, API name/count crosscheck. Count-only run: `null-counts-native`, `null-counts.json`. Complete, invalid visits 0, blockDrops 0, API names total exactly equals API counter **1,222,854**.

**OFF/ON control matters:** ordinary baseline/record have production flags. Count-only turns on hist/API wrappers without uop-census/win-census and retains production translation flags. Its 21 host-part hashes, API total (1,222,854, independently differenced from all four baseline globals) and null frame agree with the record, but full memory/guest hashes differ and translator totals differ: count-only 67,702,305 uop blocks / 7,978,219 enters versus baseline replay 69,643,403 / 8,118,497. No equality mask was applied, and no exact full-state equivalence or zero-overhead claim is made for census ON. Counts below describe the **counting arm**; they must not be substituted into baseline CPU arithmetic. Loaded-box run durations are not final performance numbers; census overhead was not calibrated on the quiet box.

Count-only: **825,268,658 uop dispatch visits**, **103.44 visits/enter**, 243,325,787 threaded handler dispatches, 34,476,028 threaded block entries. These are different units; neither is retired x86 instructions. Internal WORK/branch accounting is not one-to-one with guest instructions.

| hottest uop | dispatch visits | share of uop visits |
|---|---:|---:|
| 33 LDX32 | 134,638,288 | 16.31% |
| 2 MOV | 67,607,520 | 8.19% |
| 38 STX32 | 63,081,915 | 7.64% |
| 98 XARM32 | 48,804,884 | 5.91% |
| 9 ANDI | 38,337,568 | 4.65% |
| 117 PUSH32 | 37,982,518 | 4.60% |
| 91 XFLD32 | 34,623,215 | 4.20% |
| 8 ADDI | 33,306,266 | 4.04% |
| 94 XFST32 | 27,802,986 | 3.37% |
| 32 LEA | 20,488,534 | 2.48% |
| 105 XARR | 19,351,017 | 2.34% |
| 20 MERGE8L | 15,964,157 | 1.93% |
| 103 XFXCH | 14,047,830 | 1.70% |
| 36 LDX8U | 13,909,136 | 1.69% |
| 11 SHRI | 13,237,614 | 1.60% |
| 84 WORK | 12,737,209 | 1.54% |
| 152 CJMP | 12,631,610 | 1.53% |
| 7 XOR | 11,889,795 | 1.44% |
| 102 XFLDR | 11,818,660 | 1.43% |
| 118 POP32 | 11,551,863 | 1.40% |

All memory-tagged ops: **392,390,796 (47.55%)**; this overlaps x87 and includes its memory forms. x87-tagged ops: **178,381,206 (21.61%)**. SSE-tagged visits **0**, MMX-tagged uop visits **0**. MMX is nevertheless active in the threaded interpreter; absence from the uop tier is not absence from the game.

| hottest threaded handler | visits | share of threaded visits |
|---|---:|---:|
| 422 $th_mmx_rr | 24,557,378 | 10.09% |
| 190 $th_fpu_mem_ro | 24,151,854 | 9.93% |
| 149 $th_compute_ea_sib | 19,359,264 | 7.96% |
| 467 $th_load32_rop | 17,000,642 | 6.99% |
| 470 $th_uop_enter | 14,113,123 | 5.80% |
| 423 $th_mmx_rm | 12,495,414 | 5.14% |
| 468 $th_store32_rop | 10,571,775 | 4.34% |
| 28 $th_load8_ro | 10,447,901 | 4.29% |
| 12 $th_add_r_r | 8,084,669 | 3.32% |
| 11 $th_mov_r_r | 7,956,685 | 3.27% |

Named x87 exclusive samples total **3.75% / 4.19%**; $th_fpu_mem_ro alone **2.77% / 3.08%**. The x87 uops inside $uop_fast cannot be separated from integer fast-dispatch time by these function samples. Threaded MMX/helper exclusive total **4.92% / 5.94%**. Named SSE samples 0 and baseline SSE/mixed service deltas 0. x87 execution share is consequently much larger than its separately named CPU share; equating them would be wrong.

A separate **altered diagnostic arm** `null-census2-native` enabled uop-census, win-census and x87-census. Source inspection proves uop-census disables RET/indirect chaining to count program exits; win-census performs one-page shadow proofs instead of the production wide/TLB route. It has 853,324,290 visits / 12,349,332 enters, **69.10 ops/entry**, not the baseline or count-only ratio. Never use its 15.79 M window proofs as production re-guard frequency. Its own internal census is complete but it changes interpreter execution.

Maintained `tools/uop-census.js` decoded its verdict stream and same-arm hist: 729 compiles / 726 heads, 566 installs / 564 heads, 159 poor retirements (median 1 block/entry), three repeat compiles, all following code writes (0.4% repeats), no busy/eviction events. Whole-run/restored counters in its exit summary are cumulative; compile-event counts begin after resume and include the final extra batch. Retry ladder exit report: mask 15, retried 414, successes halved 180 / icut 0 / nocall-head 0 / nocall 219. Single icall retry site, retried 20 / success 1. These ladder figures are cumulative diagnostics, not fixed-window CPU fractions.

Of non-tier threaded entries, diagnostic verdict mix is 32.1% no-verdict, 30.2% no-backedge, 28.2% poor, 7.6% head-unsupported, 1.2% call-indirect, 0.8% live. Of decoded threaded x86 instructions the corresponding mix is 31.6/18.0/41.9/6.6/0.4/1.4%. Different denominator from uop visits and profile samples. Unsupported forms include byte moves, RDTSC, jump/call and IDIV. In that arm Fire.dll's three heads at preferred VA 0x10516040/6e/8a contribute 11.30% / 6.99% / 3.89% of decoded threaded instructions, respectively (no-backedge / poor / head-unsupported). They are a concrete coverage investigation, not a measured CPU fraction or promised gain. The tool's `module+0x...` strings are **preferred VAs**, not RVAs; those Fire RVAs are 0x16040/6e/8a. Top live program Render.dll preferred VA 0x10b21ad1 has 3,359,329 blocks / 1,035 enters in that diagnostic lifetime. Full reason/hot-head tables: `uop-verdict.txt/json`.

Diagnostic exits, main-instance cumulative classification: side 882,538 (559,937 target has program), EXITC 302,074, EXITI 3,416,722 (278,989 target has program), EXITR 4,916,354, unsupported 711,446, deopt 1,327,786, budget 230. These categories are not disjoint costs. x87-service classification counts 194,794 of 810,442 reported service ops: reg D9/4 ST0 139,733, mem DA/6 54,181, other forms 880. It is an incomplete service-form census, not all x87 execution or CPU. Raw summaries are retained.

## Production re-guards and TLB

The reliable baseline counters below are **end minus start across all four replay instances**; boot/restored totals were not mistaken for window totals. TLB mask remains 0xff0/0xff0. Guard-failure delta is zero; SSE and MMX service deltas are zero. Zero guard failures does not mean zero fast-path window/TLB checks.

| window | uop blocks | uop enters | re-guards | TLB hits / fills | page-index hits / misses |
|---|---:|---:|---:|---:|---:|
| 1452–1532 | 34,343,212 | 4,073,677 | 471,020 | 4,968,747 / 188,935 | 16,497,901 / 15,188 |
| 1532–1612 | 35,300,191 | 4,044,820 | 504,313 | 5,117,697 / 208,732 | 16,344,031 / 1,546 |

Named $uop_reguard inclusive sample share is **1.59% / 2.27%**, including $uop_reguard_wide and callees. Adding those inclusive rows would double-count. Exclusive re-guard/window-set functions total **0.63% / 0.99%**. A broader exclusive pool of re-guards, page translation/watch, g2w, code-page test/write scan totals **2.42% / 3.15%**, but those helpers also serve other paths. Fast inlined TLB/window checks remain in $uop_fast and have **no separately measured share** here. Thus this does not establish a total re-guard-path percentage by adding count rates.

For context, [UT2003 where time goes](ut2003-where-time-goes-20261211.md), 2026-12-14 uop-audit, measured **main 9d8fe856b**, branch-clock botmatch 1500–1800 / retranslated snapshot, perf instructions sampling (584,609 samples), reports $uop_fast **51.05%** and a broad approximately **11%** translation/re-guard pool; 34.6 M re-guards / 141.4 M TLB hits, 115 ops/enter. That is a different game/window/version and denominator from this inspector profile. Deus Ex does not inherit UT2003's 11% saving opportunity.

## Host, frontend, rendering and overlap

Local profiles establish which paths execute; their loaded-box elapsed/CPU times are not final performance measurements. Null baseline inspector boundaries are precisely 1452–1612; endpoint hash at 1613 is outside its sampling window. Software baseline is 1451–1612 and contains endpoint hashing (~1.55% self), so it is only a qualitative rendering attribution.

| exclusive sample bucket | null D3DIM app | software D3DIM app |
|---|---:|---:|
| guest/interpreter and other Wasm | 84.59% | 25.69% |
| named D3D frontend Wasm | 2.42% | 0.50% |
| software raster/shader Wasm | 0% | 52.52% |
| graphics/journal/backend JS | 7.48% | 12.03% |
| observer/replay/inspector JS | 0.81% | 1.66% |
| remaining host JS/V8/GC | 4.70% | 7.61% |

These exclusive source/name buckets partition each profile, with rounding; no GDI-named Wasm sample was observed. They are not a complete semantic attribution of every GDI helper. Bucket definitions and source URLs are in `profile-components.cjs/json`. Null `lib/gpu-stream.js:643 execute` is **2.38% inclusive**, snapshot `gps-journal.js:436 execute` **3.30% inclusive**; journal bookkeeping is an observer cost and not assumed to be ordinary M1 browser work. Software `gpu-stream-software.js:128 execute` is **68.14% inclusive**, including the software raster and JS buckets. $d3d_software_step is 50.85% inclusive, $d3d_shader_vm_run_batch 28.80%; these are nested, not additive. No browser GPU driver/WebGL time was measured.

Count-only crossing wrappers report 4,108,160 imports / 26,337 exports, 2,589 exports nested inside imports. Hist API logging contributes over 2.44 M log/log_api_exit crossings absent from production; WARP primary records 1,129,908 imports. Baseline get_ticks imports are 1,083,854, math_atan2 12,448, math_tan 4,728. The counting arm names **165,534 DrawPrimitiveVB calls**, equal VB Lock and Unlock counts; 18,359 SetTexture, 7,345 SetRenderState, 4,829 SetTextureStageState, 517 Clears, 259 EndScenes, 258 BeginScenes, 357 Flips, and 291 each surface Lock/Unlock/Blt. Present frame-end delta is **258**; Flip calls and scene ends are not synonymous with presents. The crossing helper's presents=0 means its callback was not fed on this null executor, **not zero game frames**.

Crossing timing in the counting arm is inclusive top-level **wall** time: GPU kick 545.1 ms, log 118.0, log_api_exit 51.9, get_ticks 52.4; nested exports overlap that import time. These loaded-box diagnostic times are not quiet CPU, not browser GPU time, and not additive to sampled graphics percentages. No independent browser frontend/GPU CPU split is available.

## Ranked optimization candidates

For an assumed reduction r of a measured sampled pool f, saved main-thread fraction is f×r; Amdahl speedup is 1/(1−f×r). Ranges below use measured walking/turning pools and explicit unmeasured engineering reductions. **Zero gain remains possible for every candidate**, and each full-pool elimination bound is only a mathematical ceiling. The ranges are conditional planning estimates, not measured CPU/instruction wins, and must not be added because paths/compilation/fast checks overlap. Main-thread sampling is not an all-thread CPU denominator.

| rank | concrete path and proposed next change | measured pool; assumption | conditional saved main-thread time / Amdahl speedup | confidence and next validation |
|---:|---|---|---|---|
| 1 | src/07d-uop-engine.wat $uop_fast: reduce dispatch/vreg traffic for LDX32/STX32/MOV and common charged branches; inspect fused adjacent load/address/consumer shapes before selecting a narrow fusion | 38.71–43.27% self; assume 10–20% reduction of that pool. Count-only LDX32 16.31%, STX32 7.64%, MOV 8.19% of visits identify shapes, not costs | 3.87–8.65%; 1.040–1.095×. Full-pool ceiling 38.71–43.27% | Medium on target, low on reduction. Gather same-policy adjacent-op/site census; native V8/SM disassembly for proposed variant, exact-WARP/global/present/API control, quiet instruction A/B when PMU works |
| 2 | src/06c-mmx.wat $th_mmx_rr/rm/mr and $mmx_binop: specialize frequent suboperations or admit their hot forms into uop native handling instead of threaded decode | 4.92–5.94% named exclusive MMX/helper pool; 25–50% reduction. Count-only 24.56 M rr / 12.50 M rm / 6.36 M mr handler visits; zero MMX uop visits | 1.23–2.97%; 1.012–1.031×. Full-pool ceiling 4.92–5.94% | Medium on opportunity; suboperation mix still missing. Count opcode/subform by actual hot heads, preserve MMX/x87 alias/EMMS semantics, then exact replay + native captures + quiet A/B |
| 3 | src/06-fpu.wat $th_fpu_mem_ro and $th_fpu_reg: specialize common still-threaded x87 forms and memory translation; inspect _ftol path separately | 3.75–4.19% named x87 exclusive pool; 25–50% reduction. 24.15 M mem_ro / 4.16 M reg handler visits, _ftol 364,128 calls; does not include fast x87 ops | 0.94–2.10%; 1.009–1.021×. Full-pool ceiling 3.75–4.19% | Medium-low. Service D9/4 and DA/6 diagnostics are clues, not sufficient form distribution for threaded handlers. Census actual handler form/rounding/precision, exact FP state+frames, native V8/SM and quiet A/B |
| 4 | $uop_reguard / $uop_reguard_wide / $uop_window_set_raw: keep proved windows across harmless invalidations and investigate TLB conflict/fill sites | $uop_reguard inclusive 1.59–2.27%; assume 25–50% reduction. Baseline 975,333 re-guards / 10,086,444 TLB hits / 397,667 fills; broad exclusive translation pool 2.42–3.15% | 0.40–1.14%; 1.004–1.011× for named guard subtree. Broad pool is an upper envelope, not extra gain | Medium-low, lower priority than UT2003 suggests. Preserve code/write-watch barriers; production-policy address/reason census, then exact replay and quiet A/B. Do not extrapolate altered win-census's 15.79 M proofs |
| 5 | src/07e-uop-compiler.wat $uop_compile / $uc_form_loop: reduce redundant scan work or retain safe preparation across cold retranslation | $uop_compile inclusive 5.66% walking, 0.084% turning; assume 20–40% reduction | Walking 1.13–2.26% / 1.011–1.023×; turning 0.017–0.034% / ~1.0002–1.0003×. Full-pool ceiling 5.66% / 0.084% | Low for sustained gameplay, medium for cold start. Warm long route first; exact compile subpass/retry counters. The diagnostic repeat-compile rate is only 0.4%, so indiscriminate compile caching is not justified |

Fire.dll byte-move/poor-head coverage is a further concrete investigation (three hot heads above), but no module-resolved CPU pool was measured, so it is **not assigned an invented time gain**. CLI software raster dominates its own rendering profile; optimizing it would not explain the owner's browser GPU-backed FPS and is not ranked as an M1 fix.

## Failures, custody, recovery and publication

Authorized daily prune ran first, before build/game, with the exact owner RUN_PRUNE_ARGS, dry-run then --apply. A run-local unlink guard excluded coordinator-policy frozen/rejected prefixes, active ownership and required Deus Ex/UT inputs; no tracked pruner edit. Dry proposal 45,454 files / 2,476 MiB; actual 45,474 / 2,478 MiB (20 age-boundary crossings). Before/after df, exact proposal versus actual guarded deletes, and exclusions are retained. Free disk rose from approximately 1.75 GB to 4.44 GB; later peer cleanup is not credited to this prune.

Failures remain visible: initial shared pull blocked on foreign WIP; first lifecycle wrapper path was unavailable in origin; initial slot wait was intentionally canceled before guest launch; software fullscan WARP record was intentionally canceled with pinned target identity after its software renderer made recording expensive (no END claim for `gameplay.warp`); crossing-window CLI option was rejected by the snapshot fingerprint. The corrected census used a run-local preload to set only the maintained crossing collector's bounds, without changing fingerprint validation or guest state. The first Boat command timeoutSeconds=8000 returned HTTP 400 before any profile process started; the raw response body is unavailable, oversized timeout is an inference. A fresh corrected 600-second command ran on the same assigned box. No unknown primary-signal retry or security-filter bypass occurred.

Successful game scopes have native exit 0, both stdout/stderr EOF, synchronized logs, process-group closure/PID-start absence, and individual cooperative Worker terminate/exit joins (termination code 1 is recorded, not misreported as a natural exit). Canceled software-record scope has both EOF and process absence but no individual Worker joins because forced closure; outer boot3 tool session reported 143 although its primary native receipt is exit 0/no signal, retained as an outer-layer discrepancy. No stale endpoint was contacted after a failed/canceled scope. RAM admission/floor, disk floor and weighted emulator slots bounded local runs; heavy scopes were sequential, final heavy release was posted.

Quiet evidence was downloaded and SHA/length verified **before** stopping. Box creation 2026-12-15T00:49:12.025Z, TTL 10,200 seconds, scheduled expiry approximately 03:39:12Z. Final GET verified **archived at 00:51:20.546Z**; completed stop **stop_76c58e8062f76645**, ended 00:51:19.665Z. All six engine processes have both EOF and pinned-PID absence. An independent finite watchdog existed; after the initial driver preparation exception its EOF/join receipt was not persisted. Watchdog and original driver absence were subsequently verified; this limitation is explicit in `recovery-closure.json`. Archived is cleaned under owner policy; box was not deleted or left running.

Recovery: restore source with Git at the profiled SHA in the authorized worktree, apply only the retained runtime patch there if still needed, make the narrow media symlinks, and run Node 24 with `common-null.json` plus `--snapshot-load=D/SN.wasnap --snapshot-retranslate --input=1452:keydown:87,1532:keyup:87,1532:keydown:67,1612:keyup:67`. For replay use `base.snapshot.wasm`, `null-gameplay.warp` plus s1 and transport, and the retained wasm-replay arm/dependencies. `boat-plan.json` is the exact upload dependency/hash recipe; no media is needed to replay. All module/map/compiler/input pins are retained before any worktree cleanup. Do not reuse the canceled software WARP.

Only this report is intended for Git. No workaround, binaries, evidence or foreign changes are committed. Documentation-only change needs no new tests; the recorded build and runtime/replay checks validate this investigation, not future upstream code or CI. Publication outcome and actual SHA are recorded in D/`publication.json` and final `result.json`; the contained SHA/length manifest seals the evidence. Remaining limitations are missing M1 captures, inaccessible PMU instructions, non-byte shared-heap roundtrip identity, census perturbation, and no measured optimization variant.
