# Quake III active arena cost, 2026-12-09

Measured source is published main `010355ff723c5652009c70d2811e27daf9fdd3a2`, not an older seven-draw logo. Evidence: `scratch/runs/quake3-active-gameplay-cost-and-60fps-20261209T2420/`. Runnable direct CPU entry: `scratch/perf-suite/quake3_demo/active2420/run.cjs`; tracked recipe: `tools/perf-quake3-active.cjs`.

This is Windows 98 emulator compatibility/performance work. Ordinary input, profiling and shader inspection concern only the original guest game. No guest-memory edits, fake clocks, suppressed draws or Wine reference runs were used.

## Reproduction and metric boundaries

The original registered demo starts `+spmap q3dm1`. Native software GL, cooperative execution, 640×480 render target inside an 800×600 desktop; batch size 200000, entropy seed42, standard deterministic 20 ms guest batch clock. At batch4801, hold left mouse and execute W100 batches, right arrow50, S100 and A50, release all input and execute one batch. The live player moves, turns, fires and collects a shotgun. Selected start/end PNGs show 124→118 health and changed position/weapon. The 301-batch window completes194 fresh presentations, independently matched against `get_present_frame_ends` (62→256). Its 6020 ms virtual interval is not real-time FPS. No independent logical-frame counter exists here, so native guestFps is null.

`process.cpuUsage` measures process USER and SYS across all threads only during this active window; boot, restore, PNG capture, end-state hashing and compilation in the steady control are outside it. Wall time is retained separately. This is a direct process CPU recipe, not generic perf-suite WARP whole-capture/replay CPU. No reciprocal CPU/frame FPS is reported.

Baseline and candidate start snapshots are independently produced with their matching module and have equal full MEMM/GLOB state. Repeated trials compare full end MEMM/GLOB at batch5103 (one shared snapshot-save drain batch after the measured window), start/end PNG at4801/5102 and final render-target bytes after that drain; all frames and renderer correctness must remain intact. Each runtime is finitely supervised and closed before the next.

## Profile and scoped experiment

A separate active native inspector profile sampled 103345.5 ms: shader component22.7%, shader run19.9%, software step13.1%, sample4 5.0%. The profiled194-presentation window used109514.710 ms USER (564.5088 ms/presentation); profiling and compilation-tier effects make this diagnostic rather than the primary cost number.

The candidate reuses the already computed plain-ALU classification in shader run and calls its existing ALU helper directly for the main packet's x/y/z/w components. Coissue partners, operand snapshots, masks, flow/kill/sampler paths and budgets retain existing behavior. Only Wasm body9853 changes (+72 bytes); every other body/section/ABI is identical. Baseline module SHA256: `a470a094257f44055e3454f2760593d8c99291f2b802ebb1d323781b6d44f1b1`; candidate: `e34f14f23d8cef9d38e1c0bd73085769ff4e9fabe193d72d36d0016e5bb09200`.

Matching x64 optimizing V8 and SpiderMonkey native captures are retained for both source modules and the actual snapshot twins. Measured-engine Node/V8 captures are also taken; newer jsvu V8 code is not substituted for the measured engine. This shader experiment is scoped to the software executor; the browser selects WebGL with SwiftShader and needs a separate presented-FPS measurement.

## Results

The candidate is **discarded**. Five samples per variant with eager optimizing compilation outside the measured window give median USER **580.9156 → 650.5686 ms per completed presentation** (+11.99%). Each median is one actual selected trial, not independently combined counters. Ranges overlap widely: baseline 490.5698–702.1856, candidate 531.5293–696.6489 ms. This establishes no repeatable cost reduction; the apparent cold-tier gain is not a shipping result. The application shader source and rebuilt Wasm were restored byte-for-byte to the admission baseline.

Each trial executes the identical301-batch/194-presentation workload. All 16 A/B trials close normally with no leaked process and equal final MEMM/GLOB, PNG and render-target hashes. The separately booted candidate and original profile also close normally. The initial coarse driver was intentionally canceled and the first browser launcher reached an outer-command deadline; both were closed, with no stale endpoint reuse. They are separate incomplete diagnostics, not passing gameplay trials.

Validation:899 shader VM cases, focused address/call/loop/record-budget/temp-span checks, candidate locked full build and restored locked full build all pass. The fresh browser and final compiler evidence are recorded below and in result.json, written last.

## Browser provenance warning

This box has no /dev/dri. Its /usr/bin/google-chrome launcher is a BetterChromium wrapper which forces --use-gl=angle --use-angle=swiftshader and adds a canvas/audio fingerprint seed. The first diagnostic page reported Intel UHD620; that string is not evidence of hardware execution. The fresh live measurement uses /opt/google/chrome/chrome directly, explicit SwiftShader, and captures CDP SystemInfo plus process arguments. No hardware-GPU FPS conclusion is supported on this box.

## Active browser publication measurement

The fresh direct-binary run completes **110 browser compositor publications in 10.9759s =10.02196 presented FPS**. All 110 are independently observed on the next rAF; this does not prove physical scanout. Start/end images show live ordinary movement/turning/fire: health 26→17 and ammo 96→6. The passive counter accepts only fresh nonstale canonical visible GL layers after normal compositor publication, rather than raw GL swaps or repeated page rAF callbacks.

WinePerf's end-of-run rolling guestFps is 11.5540 and page rAF is 55.7724 Hz; those are different counters/windows. They are not substituted for the measured110/window browser rate. Logical guest FPS is unavailable. No browser process USER CPU delta was captured; the page profile is sampled elapsed attribution, not RUSAGE_USER, and includes a small arm/stop margin. Whole-capture and replay CPU are not claimed.

Actual backend: cooperative GL-GPS WebGL Executor, ring error 0, **SwiftShader/SwANGLE 5.0.0**, CDP displayType ANGLE_SWIFTSHADER, WebGL enabled_readback and GPU compositing disabled_software. Even the direct BetterChromium binary's page WebGL string still says Intel UHD620; that contradictory fingerprinted string is not trusted. CDP SystemInfo reports Google SwiftShader Device (Subzero), consistent with the explicit --use-angle=swiftshader flags and absent /dev/dri. Browser: Chrome 151.0.7922.108 fork, V8 15.1.206.16. Render/canvas 640×480, CSS 940×700, viewport 1280×900, DPR 1. No GPU hardware performance conclusion is supported.

The active browser page profile samples 11176.7 ms: drawImage 4065.3 ms (36.4%), almost all 4050.1 ms in gpu-backend present's copy; uop_fast 1026.0 ms (9.2%). This confirms the presentation copy is a distinct hotspot on the actual SwiftShader workload. It was not changed by the software shader experiment. The earlier 25 s sample ended on a death screen and remains diagnostic, excluded from this active FPS result.

## Host, compiler evidence and reproduction

Owned quiet box bx_bbm6drks: AMD EPYC family 26 model 2, four logical cores, x64, about 8 GB RAM; lscpu, engine versions, module hashes and quiet load/memory observations are retained. The selected median baseline window uses 112697.631 ms USER +187.715 ms SYS with 106426.179038 ms wall; candidate 126210.312 ms USER +139.376 ms SYS with 125307.637161 ms wall. USER can exceed wall because it covers all process threads. These counters belong to the same actual median sample on each side.

Measured native engine: Node 24.22.1 / V8 13.6.233.17-node.58, --no-liftoff --no-wasm-lazy-compilation --no-wasm-async-compilation for the steady comparison. Snapshot transformation is the unchanged prepareModuleBytes(source): executing baseline twin SHA256 1695eb3e8f9d7ba9c3112b656d1c320da9d69faeb22f2a3e9e66888fc6586a12; candidate 974ba0cbb36a304dcc635cbd4eab4b3a16fcd0d6c6e52eeffcb22c802f6bddf4. The source module hash in META is not the twin hash.

Measured-engine x64 native shader-run code is 24320→17600 bytes, identical sizes between source and snapshot versions. Newer jsvu V8 16.1.113 emits 25344→18816 bytes; SpiderMonkey 163 Ion 5324→5577 bytes. V8's smaller code does not establish a cost win. The source and twin captures cover both variants on both engines; only Node/V8 received full-game CPU measurement, so no SpiderMonkey CPU or other-architecture performance claim is made.

Run under a finite native supervisor on an owned quiet bench box:

```sh
node tools/native-supervise.cjs ABS_NATIVE_DIR DEADLINE CLEANUP_DEADLINE -- node scratch/perf-suite/quake3_demo/active2420/run.cjs --out=ABS_FRESH_OUTPUT --wasm=ABS_MODULE
```

Use --snapshot=ABS_MATCHING_START.wasnap to resume, and --optimized-wasm for the steady control. Media recovery is lib/apps.js's registered quake3_demo recipe, pinned in identity.json; source recovery is Git, with the candidate patch retained only in ignored evidence. The two matching start snapshots and selected PNGs are kept; identical output guest-state chunks were hashed before end-snapshot compaction. Test logs, exact command scripts, native closures and per-file retrieval verification are retained. result.json is written last after publication and box archival. No 60FPS, hardware GPU or virtual-clock FPS claim is made.

## Closure and publication

Unique retained evidence was retrieved, checked against 216 per-file hashes and synced before remote task files were removed. The owned box is archived: stop_056131e3ec256d5d completed 2026-12-09T12:14:16.153Z, forced=false; original expiry 2026-12-09T14:18:32.954Z. The independent watchdog was disarmed only after verified archival. No other box or foreign/frozen evidence was changed.

Automatic approval review subsequently rejected the final local cleanup/patch batch because an rm -f style command was prohibited. The entire batch was not retried, split or reached by another route. Verified local transfer/PNG duplicates and the temporary board-read file remain. Existing candidate source patch, binary differences and exact Git source are retained; the new recipe/report are archived by their explicit-path Git commit. This rejection did not affect completed measurements, remote cleanup or archival.

## Concurrent publication changes

The recipe/report commit is 5cc363cd8. Strict pull/push published merge 2c013058efec12b904ca85da4c7fdd7642ab8177, which also brought concurrent changes to host.js, host-imports, guest-rpc and the host audio/worklet files. Those runtime changes were not part of this benchmark. All numbers remain pinned to admission runtime 010355ff723c5652009c70d2811e27daf9fdd3a2, even though its Wasm still matches. Published-main build validation is separate from performance measurement.

Retained snapshots require the matching admission host parts and source module. Recover selective runtime files from that Git revision using source-inventory.json's paths and hashes; add the recipe from 5cc363cd8. Do not recover host files from the latest checkout and call it the measured runtime. The perf-suite entry records the exact unmeasured runtime paths.

The locked full build also passes on publication merge 2c013058e. This is build validation only; the later runtime has no new gameplay CPU/FPS measurement in this task.

## Rasterizer quad loop: coverage first, early depth reject, SIMD setup (2026-12-10)

**Scope:** this changes the native software executor only. The browser draws Quake III through WebGL unless no WebGL is available. The change and its Quake II breakdown are written up in `quake2-active-gameplay-cost-and-60fps-20261209T2416.md` (same date's section). Briefly, `$d3d_software_step` now:

- tests coverage for a whole 2x2 quad with SIMD before any per-lane setup;
- does barycentrics, Z, 1/W and fog as f32x4 with the scalar operation order;
- skips the pixel program for a covered quad whose every covered lane already fails depth, when depth is on, stencil is off, the program has no flow control, and an earlier run in the same step call wrote no shader depth.

Evidence: `scratch/runs/20261210T0540Z-quake3-raster/`. Box `bx_7bnrnv2c`: x86-64, Node 24 / V8 13.6. Window: `perf-quake3-active.cjs` (194 presentations), main `1980763f2`, each module resuming from its own batch-4800 snapshot.

USER ms per presentation, 5 alternating reps; A2 is A's module run again as a noise arm:

| Tiering | A | A2 (noise) | landed build |
|---|---|---|---|
| default | 421.6 | 424.1 (+0.6%; paired −2.5..+7.5%) | **347.5 (−17.6%; paired −12.7..−19.8%)** |
| eager TurboFan | 452.7 | 461.4 (+1.9%; paired −4.8..+8.3%) | **391.0 (−13.6%; paired −6.2..−23.0%)** |

This window is noisier than Quake II's: A alone spans 386–433. Even so, every default-tier rep beats every A2 rep, and the eager median sits well outside the A2 band.

Every rep has A's `end.png` and final render-target hash.

End-of-window full memory (`tools/snapshot-mem-diff.js`, default rep 1):

- A against A2: identical.
- A against the landed build: 44 bytes in 7 guest-heap pages, all 4-byte words. Mutable globals are identical.

These words are consistent with the shader VM's scratch state, which a skipped quad leaves unwritten (its temps and its cumulative step counter `vm+20`), but the individual words were not traced. Pixels and the render target match.

Quake III gains less than Quake II. The occlusion and coverage counters were taken only for Quake II, so the reason is not measured here.
