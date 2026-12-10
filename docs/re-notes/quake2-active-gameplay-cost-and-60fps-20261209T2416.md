# Quake II active gameplay cost, 2026-12-09

Published main at task admission, `d3a2c1bbcd3acdbd903fcc9455d8bda318f6fe2d`, runs the original Quake II 3.14 demo in ordinary `+set vid_ref gl +map demo1` gameplay. This task measures movement, camera turns and firing inside the emulated Win98 guest. It does not patch guest memory, change clock implementation or weaken rendering correctness. Evidence is in `scratch/runs/quake2-active-gameplay-cost-and-60fps-20261209T2416/`; its `result.json` is written last.

The tested shader texture-dispatch reorder was **not retained**. A favorable default-tier median did not survive the steady-tier control strongly enough to justify changing the renderer. The production WAT was restored byte for byte. The deliverable is an active baseline, actual profiles, a runnable direct perf entry and a measured negative optimization result; there is no 60-FPS or browser speedup claim.

The separate active native profile covers batches 1001–1505; the process CPU window covers 1006–1507. The profile includes preparation and its starting screenshot, and omits the final two measured batches; it identifies the same ordinary gameplay episode, rather than exactly the CPU window. The active native profile attributed 24.2% of samples to `$d3d_shader_vm_component`, 22.2% to `$d3d_software_step` and 18.7% to `$d3d_shader_vm_run`. The candidate moved texture dispatch before uncommon operations while preserving ALU priority, projection checks, cache invalidation, texture sampling and every draw. TEXKILL (18) and matrix dot operations (36/38) kept their separate paths. An initial reorder omitted those exclusions and failed cube/depth tests; that version was discarded before a game comparison.

Three repetitions per build, in A/B/B/A/A/B order, gave these USER CPU costs. Each numerator belongs to its own 225-presentation window; compilation/restore is outside the window.

| Engine policy | Baseline median ms/presentation | Candidate median ms/presentation | Candidate change |
|---|---:|---:|---:|
| Normal V8 tiering | 399.88014 | 351.99528 | -11.975% |
| Eager TurboFan control | 375.80587 | 375.88653 | +0.021% |

The eager medians are USER **84,556.321 ms / 225** and **84,574.470 ms / 225**. Baseline repetitions ranged 373.98337–379.29561 ms/presentation; candidate ranged 371.25704–379.84026. The 0.021% median regression is within that spread. The apparent default-tier 11.975% benefit is therefore insufficient evidence of a reliable runtime reduction. All twelve windows completed normally and match all 225 publications and endpoint pixels. Raw USER/SYSTEM/wall values for every repetition are retained in `measurement-summary.json` and the individual ledgers. Whole-capture and replay CPU are unmeasured.

The qualifying **browser** window completed **261** fresh GL canvas publications in **8,014.9 wall ms**, all 261 also observed as distinct frames on animation callbacks: **32.56435 completed-canvas frames/s**. The player finishes alive at **26 health**, personally inspected. This is normal movement, camera turning and firing, not a menu or readiness screen. The GPU guest-present hook also counted 261 during this particular window. The separate HUD `guestFps` field reported **36.51856/s** from its rolling window; its `logicalFps` is null. The page callback loop counted **482** callbacks (**60.13799 Hz**), which is not 60 game FPS. No physical monitor scanout/GPU-fence rate is asserted. Browser USER CPU was not collected; CDP sampled busy time is not substituted for it.

This browser sample used headful Chrome 151, cooperative execution, `?debug&perf&perf-stream`, profiling, `--disable-gpu` and `--enable-unsafe-swiftshader`. The actual GL-GPS executor reports backend `webgl`, zero ring errors, and renderer string `ANGLE (Intel, Mesa Intel(R) UHD Graphics 620 (KBL GT2), OpenGL 4.6 (Core Profile) Mesa 23.2.1)`; the flags do not establish SwiftShader use. Guest canvas resolution is 640×480 in a 1280×900 browser viewport. The browser profile attributed 35.8% of sampled page busy time to `drawImage` (1,058 calls, 2,945 ms wall duration). The native software and browser WebGL routes/windows differ, so their FPS and CPU numerators are not interchangeable. This is a bounded diagnostic baseline, not a sustained 60-FPS claim.

For the changed shader function (#9848), actual Node/V8 TurboFan native code shrank from 21,184 to 20,736 bytes; SpiderMonkey Ion code grew from 5,448 to 5,481 bytes. Both native bodies were inspected. Code size alone did not establish a CPU benefit. The module binary diff verifies only function #9848 changed, +18 bytes of Wasm, with all other sections, imports, exports and globals unchanged.

Each fixed-work repetition covers batch 1006 through 1507, 501 ordinary batches, 10,020 deterministic guest milliseconds and **225 completed native display publications** at 640×480 (800×600 host output). The ordinary key sequence is W100, right-arrow50, Enter100, S100, left-arrow50, A100, followed by one batch to consume the final key release. The player starts and finishes at 100 health. Presentations are counted only after the normal compositor publication, with a new visible GL layer write sequence, matching instance/memory, completed software ring and no external renderer endpoint. The count equals the actual guest swap-counter delta, 189→414. The ledger contains each publication's sequence, layer sequence and ring completion sequence.

USER CPU comes from `process.cpuUsage()` inside the actual guest-host process, across the measured window, all process threads. It includes ordinary interpretation, rendering, JIT/GC and measurement/command overhead. Boot, restore, endpoint screenshots and final readback are outside the numerator. SYSTEM CPU and wall duration remain separate fields. These are direct active-window measurements, not whole-capture or replay CPU. No reciprocal CPU/frame value is called FPS. The diagnostic profiled baseline separately used USER 86,417.291 ms / 225 = 384.07685 ms/presentation, SYSTEM 4,290.985 ms and wall 79,906.572107 ms; its profiling overhead makes it unsuitable as the unprofiled A/B baseline.

Both builds boot normally to batch 1001 and save their own snapshots. Snapshot hashes verify identical complete guest memory, mutable globals, clock and almost all host parts before the window. META/module identity and crossing digests necessarily differ. Renderer/desktop diagnostic state differs because the initial baseline took extra screenshots; guest state does not. Neither snapshot's module hash is rewritten or bypassed. All repetitions match the start/end PNG hashes and final BGRA render-target hash. The baseline module is `8e51b5df3ea23733f74de6982aa52f0e965e7fe8f5eeae841503409b1ad2ad5f` (2,733,007 bytes); candidate is `1ba4278da0bc825423ac56c05a1ab360bdeb5be1e398e1974232bc732df9f6d1` (2,733,025 bytes).

The owned quiet box has four x86-64 AMD EPYC vCPUs (family 26, model 2), Node 24.22.1 / V8 13.6.233.17-node.58. Native code was inspected for both modules using matching before/after V8 and SpiderMonkey engines, including the actual measured Node/V8 compiler. These inspections are generated host machine code for the emulator shader function, not disassembly of another system. SpiderMonkey timing is unmeasured; its native inspection is not a throughput claim. The browser uses its GL-GPS WebGL path; the CLI measurement uses the native software GPU-stream executor. A software-renderer gain is not a measured browser WebGL gain.

The new direct perf entry is `tools/perf-quake2-active.cjs`. Its retained entry and numbers are under `scratch/perf-suite/quake2_demo/active2416/`, separate from the existing frozen historical recipe. On an owned benchmark box with the registered media and runtime dependencies installed, invoke it through the normal finite native supervisor:

```sh
node tools/native-supervise.cjs ABS_NATIVE_DIR DEADLINE CLEANUP_DEADLINE -- \
  node tools/perf-quake2-active.cjs --out=ABS_FRESH_OUTPUT --wasm=ABS_MODULE
```

The first run uses ordinary startup and retains `start.wasnap`. For repetitions with that exact module, append `--snapshot=ABS_FRESH_OUTPUT/start.wasnap`; add `--profile` only for a separate diagnostic run. `--optimized-wasm` selects V8 TurboFan with eager, synchronous compilation before the timed window (`--no-liftoff --no-wasm-lazy-compilation --no-wasm-async-compilation`), keeping compilation policy identical across builds. Every run enforces the active count and swap-counter agreement and writes its process closure, input transcript, screenshots, measurement ledger and final render target. This entry does not fabricate a WARP or the generic perf-suite's full-memory crossing/native-engine receipts. Those broader replay qualifications remain caveats; they do not erase this measured active workload.

The corrected experimental WAT passed the 899-case shader VM test and 375-case software programmable pipeline test. Both the candidate and restored source passed the locked full build; the final utility was exercised by the actual default/steady fixed-work runs and normal process closures. `git diff --check` passed. Original runtime scopes are retained honestly: one transfer omitted fonts and exited before guest startup; one launcher preceded its tool upload; two native-inspection setup calls lacked metadata/tool paths. An optional eager compilation bootstrap exited before its controller handshake because V8 async compilation did not keep the process alive; adding the documented synchronous-compilation engine flag was verified first on the actual module, then in fresh game processes. A longer native run and a longer browser run crossed player death and are excluded from active performance claims. Each scope was closed; no stale controller endpoint was reused. No Wine reference run, guest cheat, dropped draw, worker launch or foreign frozen-scope edit occurred.

All 296 unique output files (102,619,705 bytes before compaction) were downloaded, SHA-256/size verified and fsynced before cleanup and stop. Owned runtime/source/media transfer copies were removed from the box. Box `bx_pjsy92pt` is **archived**, stop receipt `stop_05b5e21c2d982c53` completed at `2026-12-09T11:03:45.875Z`; created `2026-12-09T10:16:00.410Z`, expiry `2026-12-09T12:16:00.108Z`. The independent finite watchdog was disarmed only after verified archival. No other box was changed. Lossless profile compression, selected screenshots, snapshots and duplicate cleanup are recorded in the run's cleanup manifest.

The benchmark runtime was pinned and byte-verified against published main at task admission, before transfer. During the bounded experiment, other published commits changed `host.js`, `lib/guest-worker.js`, `src/09c0-window-table.wat` and `src/09c3a-dialog-runtime.wat`. The subsequent strict pull merged them before publication of this report/tool (`0668f08f0`). The measured module and source remain the admission revision above; no performance equivalence with those later runtime changes is asserted. The retained source inventory, module hashes and candidate patch define the measured builds exactly.

## Rasterizer quad loop: coverage first, early depth reject, SIMD setup (2026-12-10)

**Scope first:** in the browser, Quake's GL-GPS draws go to the WebGL executor. Everything below is the native software executor (`$d3d_software_step` + the WAT shader VM). It runs headless and in the browser only when there is no WebGL (software fallback). These numbers say nothing about browser WebGL frames.

Evidence: `scratch/runs/20261210T0430Z-quake2-raster/`. Box `bx_7bnrnv2c`: 4-vCPU x86-64, Node 24 / V8 13.6. Measured on main `1980763f2` with this same `perf-quake2-active.cjs` window (batches 1006–1507, 225 presentations), each module resuming from its own batch-1001 snapshot.

**Where the time went (A, normal tiering, 326 ms USER/presentation, `--profile`).** Self time by function:

| Function | Share |
|---|---|
| `$d3d_shader_vm_component` | 23.3% |
| `$d3d_software_step` (quad loop, helpers inlined) | 21.8% |
| `$d3d_shader_vm_run` | 18.3% |
| `sample_lod4` | 7.9% |
| `quad_plane_lod` | 3.5% |
| coalesce | 3.5% |
| `texel4` | 3.2% |
| output/blend | 2.7% |
| `heap_alloc` | 2.0% |

Counters over the window, taken with a temporary build that is not shipped:

- The loop visited 222.9M bounding-box quads. Only 62.1M (27.9%) covered a pixel, yet each of them paid three edge functions, three divides, depth, 1/W and fog for all four lanes before coverage was known.
- Of the covered quads, 61.9M had depth on and stencil off. In 15.8M of them (25%), every covered lane already failed the depth test before the shader ran.
- The pixel shader averaged about 20 VM steps per covered quad. One 20-packet program carries about 95% of the shaded samples.

**Changes in `src/09ah-d3d-software.wat`:**

1. **Coverage first.** For solid fill, the three edge functions, top-left ownership and the viewport test run on all four lanes at once (`$d3d_software_edge4`, `$d3d_software_inside4`). They use the same splatted scalar deltas and the same sub/mul/sub order, so each lane is bit-identical to `$d3d_software_edge`. An empty quad goes straight to the cursor advance. Wireframe and points keep the scalar loop.
2. **SIMD per-quad setup.** When there is no Glide/table-fog descriptor (`ctx+280` = 0), the barycentrics, interpolated Z, 1/W and vertex-fog lane are computed as f32x4, with the same operation order as the scalar code (`$d3d_software_interp4`). Depth quantization stays per lane through `$d3d_software_quantize_depth`.
3. **Early depth reject.** Before running the pixel program on a covered quad, the depth test is applied per lane against the current buffer. If every covered lane fails, the quad is skipped. This is exact because a failing lane writes nothing and adds nothing to the sample count. The skip requires all of:
   - depth test on and stencil off, since a failing stencil or depth test writes stencil;
   - a program with no flow-control packets (60..72);
   - an earlier successful run in the same step call whose `$d3d_shader_vm_depth_valid` was 0, so a program writing oDepth or texdepth is never skipped and error paths behave as before.

**Results (USER ms per presentation, 5 alternating reps per arm; A2 is A's module again as a noise arm):**

| Tiering | A | A2 (noise) | coverage + early-Z | + SIMD setup (landed) |
|---|---|---|---|---|
| default | 322.1 | 320.4 (−0.5%; paired −2.9..+2.3%) | 248.2 (−23.0%; paired −22.9..−24.2%) | **237.7 (−26.2%; paired −26.1..−27.7%)** |
| eager TurboFan | 353.3 | 344.1 (−2.6%; paired −4.9..+1.6%) | 267.8 (−24.2%; paired −22.1..−26.3%) | **260.4 (−26.3%; paired −21.7..−29.3%)** |

Single reps attribute the parts:

| Arm | default | eager |
|---|---|---|
| coverage first only | 284 (−9%) | 324 (−6%) |
| early-Z only | 275 (−12%) | 300 (−13%) |
| both | 242 | 265 |

Every rep of every arm has the same `end.png` and final render-target hash as A, and all 225 publications.

Not checked: the end-of-window full-memory hash. The VM temps of a skipped quad are not rewritten, so freed guest-heap scratch can differ. Pixels, depth, stencil and the sample count are unchanged, and `test/test-d3d-software-early-depth.js` proves that against the late-test-only path.

**Profile after the change (landed build, `--profile`, 245 ms/presentation; sampled wasm+JS 51.1 s against A's 69.5 s for the same window):**

| Function | A (ms) | Landed (ms) | Share after |
|---|---|---|---|
| `$d3d_software_step` | 15,149 | 6,059 | 11.9% |
| `$d3d_shader_vm_component` | 16,182 | 12,540 | 24.6% |
| `$d3d_shader_vm_run` | 12,710 | 9,696 | 19.0% |
| `sample_lod4` | 5,525 | 4,234 | 8.3% |
| `quad_plane_lod` | 2,424 | 1,832 | 3.6% |
| `texel4` | 2,200 | 1,643 | 3.2% |
| coalesce (`protected_impl`) | 2,419 | 2,404 | 4.7% |
| `$d3d_software_output` | 1,887 | 1,829 | 3.6% |

The shader VM and sampling are now about 59% of the window. They are the next target, and the shader-tier work owns them.

**Native code (x86-64 on the box):**

| Engine | A | Landed | What changed |
|---|---|---|---|
| SpiderMonkey Ion (`sm` from jsvu) | 5,988 B | 7,210 B | Ion does not inline wasm calls: `edge4`/`inside4`/`interp4` stay out-of-line, 3 calls each, and `quantize_depth` call sites go from 3 to 7. The SIMD path emits `divps` ×5 and a single `movmskps`. Frame-slot references go from 454 to 572. |
| V8 TurboFan (`d8` 16.1 from jsvu) | 26,560 B | 26,240 B | The helpers are inlined: `vdivps` ×3 for u/v/w, then 1/W and fog, and `vmovmskps` for the coverage mask. The function was already spill-heavy, and `%rbp` frame-slot references go from 959 to 970 (one `vdivps` takes its divisor from a stack slot). |

Caveat: `d8` 16.1 is not the V8 13.6 inside the measured Node, so the TurboFan listing shows structure, not the exact measured code. Listings are in the run folder.

**Negatives:** none measured worse. The two single-change arms (coverage first only, early-Z only) were not landed on their own, because the combined build beats both.

**Not done:**

- GTA III: its 614 MB media and module-bound snapshots live on another agent's box.
- SpiderMonkey timing.
