# Quake II demo: what a main-menu frame costs on the software executor (2026-12-10)

Owner report: "software renderer seems pathologically slow even in menu"
(`?gl-gps=software`). Evidence: `scratch/runs/20261210T1545Z-q2-menu/`.
Related notes: `quake2-where-time-goes-20261210.md` (gameplay, path B),
`docs/shader-vm-tier.md`, `docs/software-quality.md`.

## The menu is not an empty scene

ref_gl draws the menu over a **full-screen console background**, then a
**full-screen fade quad** (Draw_FadeScreen), then the menu pics and the
characters. At the 640x480 internal size that is two full-screen per-pixel
passes per frame before any menu content. Draw census, by a probe that
buckets every `prepareBatch` by pixel program and state. The window is the
fixed `--menu` window of `tools/perf-quake2-active.cjs` (batches 1006-1507,
20 ms ticks, `--no-threads`), with 751 executor presents:

| Draw | Program | Draws/present | Tris/present | Samples/present | ms/present | ns/sample |
|---|---|---|---|---|---|---|
| console background (conback, 256x256 tex, alpha test) | ps7, 20 packets, TEX | 1 | 3 | 307,200 | 37.2 | 121 |
| Draw_FadeScreen (untextured, blend SRCALPHA/INVSRCALPHA) | ps11, 8 packets | 1 | 3 | 307,200 | 19.8 | 65 |
| characters (conchars 128x128) | ps10 | 2 | 1,626 | 14,553 | 9.5 | 652 |
| menu pics (4 textures) | ps10 | 8 | 16 | 28,795 | 4.3 | 140-217 |

These are box (EPYC) numbers from the M baseline, measured in Node with the
probe. The executor share is ~71 ms of a ~90 ms user-CPU executor present.
The rest is the guest, the GPS stream and present.

How the costs rank:

1. **Per-pixel shading of the two full-screen quads (~80% of the frame).**
   Uploads, clears and the 640x480 present copy are each a few percent. The
   menu pics are uploaded once, not every frame.
2. **The texture sampler inside ps7.** A no-inline profile of the
   `q2conback` bench-raster arm:
   - `$d3d_shader_vm_run` 25%;
   - the sampler chain ~36% (sample4 8.9, texel4 7.9, sample_lod4 5.4,
     log2 3.6, vm_range 3.0, address 1.9, quad_plane_lod 1.8,
     sample_level4 1.6, component 1.9);
   - rasterizer step 6.8%, output 6.4%, quad varyings 3.6%.
3. **The fade, at 65 ns/px.** The cost is VM dispatch, output (blend) and
   step. There is no sampler.
4. **Character triangles.** 1,626 tiny triangles at ~9 px each cost
   ~2.9 us per triangle in setup. Raster setup, not shading.

The executor is chosen after the GPS stream is encoded, so the WebGL path
consumes the same stream: the same draws, uploads and clears in the same
order. The software path adds no draws or uploads of its own. The difference
is the per-pixel work and the 640x480 present copy. It is slow because a full-screen textured quad costs
~120 ns/px in the VM, against ~0 on a GPU.

## Cache: compute-bound, not memory-bound

`perf stat`, window only (`-D -1 --control fifo:`), menu, M baseline, first
box host. Of 228.7G cycles and 1.19T instructions:

- **L1-dcache-load-misses:** 0.6G. That is ~1.2 per output pixel, of 494M
  pixels shaded.
- **LLC (cache-misses):** ~0.2G, ~0.4 per pixel.
- **dTLB misses:** ~9.5M, ~0.02 per pixel.
- **Frontend stalls:** 7-9% of cycles.

So Morton texture layout, colour+depth tile locality and pointer chasing
through g2w cannot pay much on this window. That is about one L1 miss per
pixel, mostly the streaming framebuffer and texture rows. The cost is
instructions: ~2,400 per shaded pixel. 

Gameplay (`perf-quake2-active`, 225 presents, same resumed host):

- instructions 564-569G for 155-200G cycles (IPC ~3.7);
- L1 misses 1.18-1.30G, ~5.5M per present;
- LLC misses 0.32-0.37G;
- dTLB misses 14-18M;
- frontend stalls ~10%.

These counts include the guest emulation, not just the executor.
Shrinking the texture footprint 4x (the +1 LOD-bias quality arm) left L1
misses unchanged (1.30G), which rules out texture layout (Morton tiling) as a
lever on this window.

On the resumed host the same menu window counted 2.2G L1 misses against
0.6G before the archive. That host is noisier (CPI 0.26-0.36 between
identical arms), so read the cache counts as shape, not as precise numbers.

## Fix: interior bilinear fast path in `$d3d_shader_vm_sample4`

For RGBA8-family formats (format 0, 21, 22) where the 2x2 footprint lies
strictly inside the level (`0 <= x < w-1`, `0 <= y < h-1`, unsigned compare,
so a saturated coordinate cannot wrap), sample4 loads the four texels
directly from `pixels + y*pitch + x*4`. It converts them with the same
per-component sequence `$d3d_shader_vm_texel4` uses, the `vm-texel-word`
macro including the divide by 255, and lerps in the same order. Edges,
borders, other formats and wrap modes take the old path.

`$d3d_shader_vm_sample_lod4` also drops its per-lane context range and magic
check. Its only caller is `component` under `run`, which already validated
the context. The stage bound stays.

The output is bit-exact: frame hashes are equal across the A/B, and
bench-raster asserts that the outputs are equal.

### A/B (box, window-only perf stat, M = control at bab608167, Q = M + this change)

| Window | M instructions (arms) | Q instructions (arms) | Change | Noise band (M arms) | Frame hash |
|---|---|---|---|---|---|
| menu, 751 presents | 1192.2G, 1206.1G | 1154.9G, 1169.8G | **-3.1%** (1.597G -> 1.548G per present) | +-0.6% | equal (`698e81e6`) |
| gameplay, 225 presents | 569.4G, 568.6G, 564.1G, 566.2G | 543.4G, 543.9G, 538.1G | **-4.5%** (2.520G -> 2.408G per present) | +-0.5% | equal (`952bf400`) |

User CPU per executor present, same arms:

- menu: M 114 / 149 ms, Q 100 / 126 ms;
- gameplay: M 188-274 ms, Q 196-224 ms.

The host's CPI moved +-30% between identical arms, so these ms figures
cannot resolve a 3-5% change. The instruction counts carry the result.

Before the archive, the first host measured the menu at ~90 ms user CPU per
executor present (67.9 s over 751 presents), about 11 fps-equivalent.
The census table above comes from that host.

The browser check was laptop M1 Chromium, headful and muted, at
`?gl-gps=software&debug&perf`, `+menu_main`, 20 s window, laptop load 22-55
(other agents' runs), one sample per arm:

- before (main 733d33837): 6.91 presents/s;
- after: 7.06/s;
- after with `&sw-quality=fast`: 7.19/s.

All three are within noise of each other, and that is consistent with -3%.
The menu stays at ~7 fps in the browser. **The owner's complaint is not
fixed by this change.** The menu costs two full-screen per-pixel quads
through the general shader VM, and only a different execution shape
removes that cost. See "Not done here".

Native code for the variant (`tools/wasm-native.js`, both engines, both
architectures; `scratch/runs/20261210T1545Z-q2-menu/native/`).
`$d3d_shader_vm_sample4` (M index 9825, Q 9826):

- **x86-64 (box):**
  - SpiderMonkey Ion 155: 779 -> 1491 bytes;
  - V8 TurboFan 16.1.127: 3520 -> 7936 bytes. The inlined
    `vm-texel-word` conversions are the growth: four texels, each with
    its `divps` by 255.
- **arm64 (laptop):** Ion 824 -> 1344 bytes, TurboFan 2208 -> 5344 bytes.
- **Call sites** (`call`/`bl` lines; texel4 and friends on the edge path):
  - x64 Ion 7 -> 7;
  - x64 TurboFan 10 -> 20;
  - arm64 Ion 7 -> 7;
  - arm64 TurboFan 10 -> 20.
  TurboFan duplicates the edge-path calls across its inlined copies.
- **Frame stores** (register to frame slot, M -> Q):
  - arm64 TurboFan `str [sp]`: 19 -> 0;
  - x64 `(%rbp)`: Ion 15 -> 19, TurboFan 18 -> 9.

No per-call cycle count is claimed from this. The instruction counts above
are the measurement.

## Not done here

- Fixed-function 2D blit kernels (conback = MODULATE(tex, diffuse) +
  saturate + alpha test; fade = constant colour blend). This is the "state-keyed
  FF kernels" item in `docs/shader-vm-tier.md`, and the remaining large
  lever for the menu. Each full-screen quad would drop from 65-120 ns/px to a
  few ns/px. It needs 09aj to emit a kernel id beside the cascade packets.
- Triangle setup for tiny character quads (the 652 ns/sample row). This
  belongs with the tiled raster work (`src/09ah2-d3d-tiles.wat`).

## Phase 2 (execution shape) summary, 2026-12-10

All steps are bit-exact in the default (exact) mode. Box bx_7bnrnv2c,
`perf stat` instructions over the fixed `tools/perf-quake2-active.cjs`
windows, own boot per arm. Boot-to-boot spread is 2-3% on the menu and well
under 1% on gameplay, so rows measured on different boots are comparable only
to that precision.

| step | commit | menu | gameplay |
|---|---|---|---|
| before phase 2 | 5dd9c6534 (main) | 1388.1G | 646.0G |
| 1: read-varying mask | e2f44f607 | 1294.3G | 619.3G |
| 2: op-major batches | 149a7e2a4 | 846.0G | 431.3G |
| 3: quad sampler | cf940351b | 813.0G | 436.5G |
| 4: channel-major quad output | e97894185 | 789.0G | 431.5G |
| point quad sampler (POINT only) | 505b8f315 | POINT path only, not run at q0 (in kn) | same |
| opt-in quality bits 8/16 | c5cdb5885 | off in every preset (in kn) | same |
| step-2 trims | 6c0c4b69e | 759.2G (kn 789.0G) | 395.3G (kn 405.95G) |

Menu 1388G -> 759G (-45%). The render-target hashes never moved: menu
698e81e6956093b6, gameplay 952bf400d270c0b0, Quake III q3dm1
4258365c2e950430 (png bdd78f9018e3ef4f).

Not done: the state-keyed fixed-function kernels (conback MODULATE +
saturate, fade constant blend). Estimated upside after these steps is 8-11%
of the menu window, so they were left for a later pass. Evidence:
`scratch/runs/20261210T1945Z-q2-phase2/`.
