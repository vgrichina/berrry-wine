# Quake II: where the time actually goes (2026-12-10)

**Question.** The owner sees Quake II run much slower than 1997 Quake did on old hardware. What is the cost, measured, and which levers are worth pulling before choosing the next optimization?

**Short answer.**

- **Default browser path (WebGL executor):** this path is **not slow**. On the M1 laptop Quake II runs at **75–80 presents/s**, against its own frame cap, with or without Threads.
  - The guest worker is ~42% idle.
  - The GPU, the WebGL executor, transfer and readback together cost about 1 ms of CPU per frame.
  - The only real cost is x86 emulation, about 6.5 ms per frame.
- **Software GL executor (`?gl-gps=software`):** the owner's :8080 tab used this URL. This path runs **6–8.5 presents/s** in the browser and 150 ms/present on the box.
  - 81% of that time is the single-threaded software rasterizer plus shader VM.
  - That code shades about **750K pixels per frame** (2.44× overdraw at 640×480) at **~160 ns per pixel**.
  - A specialized span loop runs the same work at **13 ns per pixel**.

Evidence: `scratch/runs/20261210T0740Z-quake2-profile/` (`result.json`).

- **Source:** origin/main 9909ab99d.
- **Module:** `bbcf7a58…`. The browser served the same build; its profile tag was `00a740b2`.
- **Box:** bx_7bnrnv2c, 4 vCPU x86-64, Node 24.22.1.
- **Laptop:** M1, Chrome 158 headful (ANGLE/Metal), `--mute-audio`.

Laptop numbers are smoke level: load average was 3–17. Shares and counts are the result here; absolute laptop milliseconds are indicative only.

## Path A — browser, WebGL executor (what users get by default)

**Route.** The page loads `?debug&perf&perf-stream`, and the driver launches `quake2_demo` with `+set vid_ref gl +map demo1`.

- After a 40 s load, the driver holds W and alternates right/left every 700 ms while firing.
- Each run then records three 10 s windows: a clean HUD window, a CDP CPU profile of the page and every worker (250 µs sampling), and a window that counts every WebGL and messaging call.
- A further 6 s run captured a Chrome trace with the `gpu`, `gpu.service`, `viz`, `cc` and `v8` categories.
- **Executor default.** `lib/host-imports.js` `_glGpsBackend` uses WebGL in any browser unless the GPU select says Software or the URL sets `?gl-gps=`.

| Mode | presents/s | page fps | CPU busy (share of wall) |
|---|---|---|---|
| Threads, WebGL (default) | 74.8 (HUD guestFps 78–79) | 60 | guest worker 57.5%, render worker 3.5%, page 9.6%, GPU process 16.7% (from the trace) |
| Cooperative, WebGL | 75.6 (HUD 79.7) | 60 | page main thread 79.5% |
| Threads, **software** | **8.5** | 60 | render worker 97%; guest worker 98%, of which 91% is `waitDrained` (blocked) |
| Cooperative, **software** | **6.2** | **19–23** (page janks) | page main thread 99.9% |

### Ranked: Threads + WebGL, ms per presented frame (laptop, 74.8 presents/s, 13.4 ms frame)

| # | Where | Share | ms/frame | Count per frame |
|---|---|---|---|---|
| 1 | **x86 emulation** on the guest worker | 83.7% of the guest worker's busy time (`$uop_fast` 38.6%, x87 ~10%) | **~6.5** | ~99K x86 blocks |
| 2 | Idle: Quake's own frame limiter (guest worker not busy) | 42% of wall | ~5.7 | – |
| 3 | GPU process: command-buffer decode and Metal submission (`CommandBuffer::Flush`, `RasterDecoder`) | 16.7% of wall in the trace | ~3.5 (at 48/s while tracing) | 4564 flushes / 6 s ≈ 16 |
| 4 | Page main thread: HUD and perf stream (13%), worker RPC (12.5%), present (6.7%) | 9.6% of wall | ~1.3 | 15.9 `Worker.postMessage` + 12.7 `MessagePort.postMessage`; 2.5 `drawImage` |
| 5 | GL front end in WAT (`gl_sw_triangle`, `gl_finish_immediate`, `glg_prim`, clip) plus GPS encode | 8.6% of the guest worker | ~0.66 | – |
| 6 | Render worker: WebGL executor JS + native WebGL + GPS transport | 3.5% of wall | ~0.47 | 9.2 drawArrays, 8.2 bufferData, 12.2 bindTexture, 10.2 colorMask, 5.6 useProgram, 3.9 uniform4fv; 39 ms per 10 s in `transferToImageBitmap` |
| 7 | GC (V8 scavenges on page and workers, background marking) | ~1% | ~0.1 | 16 minor GCs / 6 s on the page |
| 8 | GPU wait and readback | ~0 | ~0 | readPixels 0; HUD `readbacksPerFrame` 0; `CommandBufferHelper::Finish` 6 calls in 6 s (6 ms total); getError 4 calls per 10 s; guest `Atomics.wait` 0.4/frame, 0.015 ms |

**Cooperative WebGL** for comparison: all of this runs on the page main thread at 79.5% busy.

- **Shares of busy time:** x86 67.3%, GL front end in WAT 10.4%, host.js 4.7%, HUD 1.9%, WebGL executor JS 1.6%, native WebGL 1.3%, audio 1.3%.
- **WebGL calls per frame:** 31.7 drawArrays, 30.7 bufferData (~237 KB), 34.6 bindTexture, 32.7 colorMask, 15.6 uniform4fv, 8.1 useProgram, 1.7 texSubImage2D (~98 KB), 0 readPixels.
- **WebGL CPU time:** about 0.1 ms per frame in total.
- **Why the Threads draw count is lower:** these were two different runs and windows. The box executor reports 33.5 GL draws per executor present (13882 per 414), so ~30/frame is the representative figure.

Two wasted call patterns show up, both cheap: `isContextLost` (26–75 per frame) and `getExtension` (2.4–7.3 per frame).

**Verdict for A.** Nothing in the GL, WebGL, transfer, GPU or GC part is worth optimizing for speed. If the frame limiter were raised, the ceiling would be x86 emulation, about 150 fps on M1.

## Path B — software GL executor (box, `perf-quake2-active` window)

**Window.** Batches 1006–1507, 225 presentations, 640×480, `--no-threads`, Node software executor, same module `bbcf7a58`.

**Plain runs:** 152.7, 151.4, 144.8 USER ms/present; mean **149.6**.

- Same render-target hash in every rep.
- History of this number: 326 before the raster work, 237.7 after b421f1e14, 149.6 now that shader-tier and d3d-heap have also landed.

**Per-unit costs.** Shares come from a whole-window CPU profile (155.8 ms/present while profiling) and are applied to 149.6. Counts come from an uncommitted counter build (`counter-build.diff`). Its own window was 146.5 ms/present, so the counters do not distort the work.

### Ranked: software path, per present

| # | Where | Share | ms/present | Count per present | Unit cost |
|---|---|---|---|---|---|
| 1 | `$d3d_shader_vm_run`: packet loop and tier ALU | 27.6% | **41.3** | 206.8K VM runs (quads) × 20.06 packets = 4.15M packets; 95.0% on the inline tier | **200 ns per quad, 10 ns per packet** |
| 2 | `$d3d_software_step`: quad walk, edges, coverage, barycentrics, early-Z, write loop | 17.6% | **26.3** | 990.7K bounding-box quads visited, of which 27.9% (276K) are covered; 25.1% of covered quads are rejected by early-Z | 26.6 ns per visited quad, 95 ns per covered quad |
| 3 | **Texture sampling**: `vm_component` (TEXLD path) 9.2%, `sample4` 6.9%, `texel4` 5.1%, `log2` (LOD) 3.4%; `sample_lod4` and `quad_plane_lod` are mostly inlined | **24.6%** | **36.8** | Per VM run: 1 TEXLD, 1 `quad_plane_lod`, 1 `log2`, 4 `sample_lod4`/`sample4` (one per lane), 16 `texel4` (2×2 bilinear per lane) | **178 ns per quad, 44 ns per lane sample**; `texel4` 2.3 ns per call |
| 4 | `$d3d_software_output`: pack, blend, framebuffer write | 5.9% | 8.8 | 749.6K pixels written | 11.8 ns per pixel |
| 5 | x86 emulation (`$uop_fast`, x87) | 7.5% | 11.2 | – | – |
| 6 | Node presentation (`raster-canvas.js` drawImage/fillRect/putImageData; Node only, native in a browser) | 5.4% | 8.1 | 414 executor presents | – |
| 7 | Software executor JS (`prepareBatch`, `_draw`, `_vertices`, `d3d-shader-ir.js`) | 3.5% | 5.2 | 61.7 draws (13882 over the window; 414 executor presents for 225 completed), 4.6 uploads (~183 KB) | – |
| 8 | GL front end in WAT plus GPS encode | 2.2% | 3.3 | 4.3K triangles (966K over the window) | – |
| 9 | GC, heap, Win32 | 1.8% | 2.7 | – | – |

**Raster + VM total** (rows 1–4 plus small raster functions and the executor JS): about **81%, ~121 ms/present**.

### Per pixel

| Measure | Value |
|---|---|
| Screen | 640×480 = 307.2K pixels |
| Pixels written per present | 749.6K = **2.44× overdraw** |
| Lanes shaded per present, including 2×2 helper lanes | 827K = 2.69× screen |
| Covered lanes per shaded quad | 3.58 |
| Raster CPU per written pixel | **~162 ns**; ~200 ns counting the whole frame |
| Raster CPU per covered lane, early-Z rejects included | ~122 ns |
| **Ideal span loop** (`scripts/ideal-span.js`, box, Node 24, scalar, no SIMD) | **13.0 ns per pixel** (two runs: 12.99 and 12.93), 4.0 ms per 640×480 frame |

The ideal loop does what the hot pixel program does: depth test and write, perspective divide per pixel, 2×2 bilinear RGBA8 fetch with wrap, modulate by an interpolated colour, clamp, pack and store.

**Instructions per pixel: not measured.** The box has `perf_event_paranoid=4` and changing it needs root, so there are no hardware counters. At the box's ~2.5–3 GHz, 162 ns is roughly **400–500 cycles per written pixel**.

### What the shader VM is actually running

Five pixel programs ran over the whole run. They are all D3D9 fixed-function programs lowered to ps code. One carries **89.7%** of all samples:

```
DEF DEF MAX MIN TEXLD MAX MIN MOV MOV MAX MIN MOV MOV MAX MIN MOV ADD MAX MIN MOV   (20 packets)
```

That program does almost no useful work.

- **Useful:** TEXLD and one ADD (specular/colour add), plus the final MOV into oC0. That is 3 of 20 packets.
- **Overhead:**
  - 10 packets are MAX/MIN saturate clamp pairs (5 pairs);
  - 2 are DEF, which re-materializes the same two constants for every quad (417K DEF packets per present);
  - 5 are MOVs between temporaries.
- **Lighting is not in the program.** There is no MUL: in this mode Quake II's GL modulates lightmaps through framebuffer blending in a second pass. That is part of why overdraw is 2.44.
- **Sample-weighted op mix:** MOV 5.66, MAX 4.85, MIN 4.85, DEF 2.0, ADD 1.0, TEXLD 0.95, MUL 0.085 packets per run.
- **Overhead share:** about **85% of executed packets** are decode, swizzle or mask work with no useful math. On the ~41 ms `vm_run` row that is ~35 ms per present.

## Top 3 levers

Lever 0 needs no engine work at all.

**0. Run the WebGL executor.** It is already the browser default. The owner's tab used `?gl-gps=software`, which is 9–12× slower on the same laptop (8.5 vs 75–80 presents/s). If a launch path, a device or a fallback silently lands on software GL, fixing that is the biggest win there is.

**For the software executor itself:**

1. **Specialize the fixed-function pixel program.** Owner: shader-tier. Expected gain −30 ms/present, about −20%.
   - Fold each saturate MAX/MIN pair into the write, as one `sat` flag.
   - Hoist DEF out of the per-quad loop.
   - Copy-propagate the MOVs.
   - Even better, recognise the FF signature TEXLD + ADD + sat and run a fused kernel.
   - This takes the hot program from 20 packets to 2–3 and `vm_run` from ~41 ms to ~8 ms. The work is pure overhead removal, so it is safe.
2. **A specialized texture fetch.** Expected gain −15 to −20 ms/present, about −12%.
   - The TEXLD path costs 178 ns per quad: one `component` call, LOD through `log2`, four `sample4`, sixteen `texel4` with a per-texel format and border dispatch.
   - A per-quad RGBA8 bilinear path would decide format, wrap and mip once, then gather 16 texels with SIMD.
   - Roughly halving that would bring the 36.8 ms row to ~18 ms. The ideal loop does a full bilinear fetch inside its 13 ns per pixel.
3. **Run the rasterizer on several threads, and overlap it with the guest.** Owner: d3d-heap/raster. Expected gain about −50% wall.
   - Raster is 81% of the frame and runs on one core.
   - **In the browser the guest does not overlap with the raster.** The guest worker spends 91% of its time in `waitDrained` (113 ms per frame) while the render worker rasterizes (~111 ms per frame) and the guest's own x86 takes only ~8.5 ms. Pipelining one frame recovers that ~8–11 ms.
   - Binning triangles into screen stripes across 3–4 workers (M1 has 8 cores, the box 4) would take raster from ~121 ms to ~35–40 ms per present on the box.
   - Smaller, in the same area: 72% of bounding-box quads are empty, so a coarse tile reject or edge walk would save part of `step`'s 26 ms, perhaps 8–10 ms.

**What the levers could add up to, set against the ideal bound.** Raster is ~121 ms per present today; a specialized span loop would need ~13 ms for the same pixels. A frame at the ideal is ~40 ms: about 11 ms of x86, ~17 ms of executor JS, presentation and front end, and ~13 ms of raster. That is about 3.7× faster single-threaded, before threads.

Levers 1 and 2 together would remove about 50 of the 121 ms. Getting the rest needs the VM out of the per-pixel path altogether, i.e. specialized FF span code.

## Why is it slower than 1997 Quake?

On the default WebGL path it is not slower: Quake II hits its frame cap (75–80 fps on an M1).

The comparison only holds on the software GL executor. That path does about 10× the pixel work of 1997 Quake, and it does it about 10× less efficiently per pixel than a purpose-built renderer would.

**Per frame, 1997 Quake drew:**

- 320×200 8-bit pixels (64K);
- about 1× world overdraw, thanks to the BSP and its edge-sorted spans;
- one nearest-texel fetch per pixel, from a surface cache that already had the lighting baked in;
- a perspective divide every 16 pixels.

On a Pentium 90 that took around 20 cycles, about 200 ns, per pixel.

**Per frame, this path draws through Quake II's OpenGL renderer at 640×480:**

- 750K RGBA pixels (4.8× the resolution, 2.44× overdraw because lightmaps are a second blended pass);
- every pixel through a general D3D9 shader VM, interpreting a 20-packet fixed-function program of which 17 packets are clamps, constants and moves;
- float bilinear filtering with per-quad LOD;
- 2×2 quads including helper lanes.

All of it on one thread, at about 160 ns per pixel.

So the per-pixel cost is roughly what a P90 paid, while there are about 12× more pixels. A specialized span loop does the same pixel in 13 ns.

The gap is the generality of the VM plus 12× more pixels. It is not wasm speed, the GPU, or the WebGL plumbing.
