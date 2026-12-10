# Tiled, deferred and multi-worker software rasterization (experiment)

Status: **on main. Browser default ON for the software renderer** (with
helpers, by core count; see "Default" below); **CLI default off.** Measured on Quake II and Quake III software
GL (`gl-gps=software`); evidence in `scratch/runs/20261210T1040Z-raster-tiles/`
(first cut) and `scratch/runs/20261210T1520Z-raster-tiles-browser/` (browser
helpers, binning, clone trim, snapshot quiesce). Code:
`src/09ah2-d3d-tiles.wat`, `lib/d3d-raster-tiles.js`,
`lib/d3d-raster-tiles-worker.js`, plus a 4-line bbox clamp in
`$d3d_software_prepare`.

### Default

The browser default is decided in one place, `D3DRasterTiles.resolve()`
(`lib/d3d-raster-tiles.js`), asked by the render Worker when the software
executor (`lib/gpu-stream-software.js`, the only caller of `install()`)
draws. That executor is what runs for `?gl-gps=software`,
`?d3d-renderer=software` (GPU select "Software"; D3D8/9, DX2-7 GPS, Glide,
GL) and the automatic fallback when no WebGL context exists. WebGL users
never reach it, so they are unchanged.

| Case | Result |
|---|---|
| WebGL executor | off |
| software, `navigator.hardwareConcurrency` ≥ 6 | 64-px tiles, 3 helpers |
| software, 4–5 cores | 64-px tiles, 1 helper |
| software, < 4 cores | off |
| software, helpers cannot run: no SharedArrayBuffer / shared memory, not `crossOriginIsolated`, no Threads render Worker (`helperRefusal()`) | off |
| `?raster-tiles=0` or `?raster-helpers=0` (alone) | off |
| `?raster-tiles[=SIZE]` and/or `?raster-helpers=N` | as given; a missing size is 64, a missing count is the core rule (so `?raster-tiles=64&raster-helpers=0` still forces tiles on one thread for A/B) |

Tiles on one thread are never the default: they cost +3% CPU on the box and
−9% presents/s in the browser. The core thresholds come from the box
(4 vCPU, 3 helpers −52–54% wall) and the M1 laptop (8 cores, 2.7×
presents/s). **Phones are unmeasured**; they take the same core rule
(most report 6–8, so 3 helpers). The page sends only the request
(`D3DRasterTiles.request(location.search)`, `{}` when no flag is given) in
`render-init`; a context the host did not configure (no render Worker)
honours only an explicit URL. The perf HUD (`?perf`) shows the live state
as `raster: tiles×3` (size, `url` source, or "1 thread" and the refusal
when they differ). Pinned by `test-raster-tiles-default.js`.

The headless CLI default stays **off**, so CI and snapshot/frame hashes do
not move:

- CLI: `test/run.js --raster-tiles[=SIZE] [--raster-helpers=N]`, or
  `WA_RASTER_TILES=SIZE`, `WA_RASTER_TILES_HELPERS=N`;
  `WA_RASTER_TILES_BIN=0` turns per-tile binning off (A/B only).

The questions were:

1. Does a visibility buffer pay off? You would rasterize triangle IDs and
   depth per tile first, then shade only the visible pixels.
2. Does running tiles on several workers pay off?

## Where the time is, and what each idea can remove

Quake II, from `docs/re-notes/quake2-where-time-goes-20261210.md`, at about
150 ms of CPU per present:

| Stage | Share |
|---|---|
| Shader VM | 27.6% |
| Texture sampling | 24.6% |
| Quad loop | 17.6% |
| Output | 5.9% |
| x86 | 7.5% |

On top of that, 749.6K pixels are written against 307.2K on screen, which is
2.44× overdraw.

### Overdraw census

A counting build (`scripts/census-patch.js` + `scripts/09ah9-census.wat`)
classifies every draw context. The window is 225 presents, and every figure
below is **per present**.

| Measure | Value |
|---|---|
| Bounding-box quads visited | 990.7K |
| Covered quads | 276K (27.9%) |
| Quads rejected by early Z | 69.3K |
| VM quad runs: opaque, depth-tested, depth-writing (LESS/LEQUAL), no kill or depth output, solid fill ("deferrable") | 121.1K |
| VM quad runs: blended (the lightmap pass and effects) | 84.9K |
| VM quad runs: opaque but not deferrable | 0.7K |
| Lanes written, deferrable draws | 434.9K |
| Lanes written, blended draws | 314.8K |
| Pixels owned at end of frame | 305K (the screen is 307K) |

What this shows:

- Opaque overdraw is only **1.43×**. Most of the 2.44× is the blended
  lightmap pass, which must shade every pixel it covers whatever is done
  about visibility.
- An ideal whole-frame visibility buffer would shade 83.5K quads for the
  deferrable draws instead of 121.1K. That saves 37.6K quads, or 18% of all VM
  quad runs.
- A realistic visibility buffer has to resolve the deferred segment before
  every blended draw that reads its pixels. Counted segment by segment (2.66
  deferrable segments per present), it shades **91.0K** quads. That saves
  **30.1K**, or 14.6% of VM quad runs.
- Taking the VM plus texture share (about 78 ms), that is roughly **11 ms per
  present (about 7%)** before paying for the extra ID/depth pass.

**Conclusion for idea 1:** it is correct and modest for Quake II, about 7% at
best. It is not built in this experiment (see the correctness rules below).

## Correctness: what breaks "shade only the visible pixel"

A fragment may be deferred, meaning its shading is skipped unless it is the
final visible one, only when shading it has no effect beyond the colour it
writes. Per draw context:

| State | Deferrable? | Why |
|---|---|---|
| Alpha blending (`+224` bit 0), logic op | no | the result reads the previous colour |
| Alpha test (`+204` bit 0), texkill / clip, shader depth output | no | visibility depends on the shader |
| Depth test off, or depth writes off (`+100` bits 1/2) | no | later fragments cannot hide it |
| zfunc other than LESS/LEQUAL (EQUAL multipass, GREATER, ALWAYS) | no | ordering semantics differ |
| Stencil enabled (`+248`) | no | the stencil op runs per fragment, pass or fail |
| Occlusion query active | samples must still be counted | count at the ID pass, which is exact |
| Colour mask 0 (depth pre-pass) | yes, nothing to shade | |
| Point / wireframe fill | no (not clamped) | the footprint is computed in setup |

A blended or otherwise non-deferrable draw **ends the deferred segment** for
the pixels it touches. The segment must be resolved (shade the stored
winners) before that draw runs. So a deferred segment is resolved at:

- any non-deferrable draw;
- any clear, copy, readback, query or present;
- a texture release;
- a change of target.

These are exactly the flush points the tiled queue already uses (below). Per
tile, resolving is "shade the winners, then replay the remaining draws in
order", so the design is a per-tile draw list, each entry tagged deferrable
or ordered.

Bit-exactness is the hard part for idea 1. Today's VM runs a 2×2 quad and
takes derivatives (LOD selection, `dsx`/`dsy`) from helper lanes of the
*same triangle*. A deferred resolve must run the winning triangle's quad with
the same helper lanes. So the resolve has to be by (triangle, quad), not by
pixel: group the visible pixels by winner, then run each winner's quad once
with a coverage mask. That changes the VM entry contract (mask in, no depth
test), and that is `src/09ag` territory (shader-tier). It is a design for a
later round. It was not built here because the measured ceiling is about 7%.

## Step (a): tile binning and per-tile replay (built, exact)

How it works:

- `lib/d3d-raster-tiles.js` wraps a Device's `draw()`. Each draw is prepared
  and its triangle setup is validated exactly as before. The draw is then
  **parked** instead of rasterized.
- Anything that can observe or change pixels, depth, stencil, samples or
  textures flushes the parked draws first. That covers everything going
  through `Device.idle()` (clear, readback, copy, queries, present,
  `prepare` of a draw that releases textures), plus `releaseTextures`,
  `cancel` and `destroy`.
- The queue also flushes on a change of colour or depth target, past 256
  draws (or 32 contexts with helpers), and when the arena cannot set up the
  next draw (park, flush, retry).
- Streamed/split draws, points and wireframe are not parked: they flush the
  queue and run as before.
- A flush calls `d3d_tiles_work`. For each tile, and for each parked context
  in submission order, it resets the context's triangle cursor and runs
  `$d3d_software_step`. `$d3d_software_prepare` intersects each triangle's
  bounding box with the tile rectangle (4 lines, `$d3d_tile_x0..y1` globals;
  the defaults are a no-op).

Why this is exact:

- Tiles are even-aligned and the bounding-box minimum is already `& -2`, so
  every quad keeps its untiled grid, coverage and 2×2 helper lanes.
- Each pixel sees the same fragments in the same order.
- Early Z only skips quads that cannot change anything.
- Samples are summed.

Verified on Quake II, 225 presents. These all match main byte for byte:

- the render target (`952bf400d270c0b0`);
- the end PNG (`1c5e245aff708a1f`);
- depth and stencil (`af0fc1bd3503bcef` / `974d2ef5cb9a00cd`).

The d3dim/legacy/GPS-software test files pass with `WA_RASTER_TILES=16`,
exactly as they pass with the flag off.

Without real binning, each tile re-runs triangle setup for every parked
triangle. Each triangle is rejected cheaply by its empty clamped bounding
box, but this is the reason single-threaded tiling **costs CPU** (see the
results). Real binning, a per-draw list of tiles per triangle, is the
remedy. It matters only if tiling must be free on one thread.

Memory: tile state is nothing beyond the 16 bytes per tile rectangle. The
parked draws keep their own arena blocks (vertices, indices, textures, VM
context) until the flush. Quake II parks about 23 draws per flush, with a
maximum of 75.

## Step (c): helper workers (built, exact, Node and browser)

A context is mutable while it rasterizes: the cursor, triangle scratch and
the pixel VM's register banks. So every participant replays its own
**clone** of each parked context:

- `d3d_tiles_clone` copies the 288-byte header and the 74,176-byte VM
  context.
- It relocates the VM's two self-pointers: sampler+36 to its mip record, and
  mip+8 to its level table.
- Vertices, indices, programs, textures and the targets stay shared and are
  only read. The exception is target pixels, each owned by exactly one tile.

Participant 0 (the executor's own thread) replays the originals. After the
join, `d3d_tiles_merge` adds each clone's sample count into its original.

How the helpers work:

- Helpers are `worker_threads`, each a fresh instance of the same module
  over the same shared memory with inert host imports (the render-worker
  pattern). Each parks in `d3d_tiles_helper`, which is
  `memory.atomic.wait32` on a job generation word.
- Tiles are claimed with `i32.atomic.rmw.add` on a shared cursor.
- The coordinator bumps the generation, notifies, works itself, then waits
  with `Atomics.wait` until all participants check out. Only helpers whose
  ready bit is set take part, so a flush never waits on a helper that is
  still starting.
- The job lives in one persistent mapped block. Clone slabs are 32 contexts
  × 74.5 KB per helper (2.4 MB each).
- Helpers allocate nothing and run no x86. They take a lock identity
  (`0x5000000x`) no guest thread or render worker has.

### Browser helpers

`lib/d3d-render-worker.js` loads `lib/d3d-raster-tiles.js` when `render-init`
carries a `rasterTiles` request (the page's `host.js` reads it from
`location.search` through `D3DRasterTiles.request`, `{}` when absent; the
library resolves it, see "Default"). It publishes
`{module, memory, sigs, workerUrl}` for the library, which starts the helpers
lazily at the first flush with `new Worker('d3d-raster-tiles-worker.js')` and
one `postMessage` each. The protocol is the Node one unchanged: the
coordinator (the render Worker) may `Atomics.wait`; the page never runs a
coordinator. `helperRefusal()` names why helpers are off (no shared memory,
not a dedicated Worker, not `crossOriginIsolated`, no `Worker`); the
default is then off, and an explicit URL request tiles on one thread. Lifecycle: [lifecycle.md](lifecycle.md) §3
(helpers stop and leave the job inside `Device.destroy`, before
`d3d_render_retire_heap`).

### Binning (step 2 of the first cut's next steps)

With more than one tile, a flush runs `d3d_tiles_bin_count` and
`d3d_tiles_bin_fill` once over every parked triangle: each triangle's setup
runs once with no tile clamp, its clamped bbox becomes a u16 tile rectangle,
and each tile gets a list of *runs* (context, first triangle, end triangle;
consecutive triangles of one context share a run). A tile then replays only
its runs (`$d3d_tiles_run_range`), so no tile re-runs setup for triangles
that miss it. Submission order per pixel is unchanged, so the result stays
exact.

### Clone trim (step 3)

`d3d_tiles_clone` copies the 288-byte header, the VM header plus only the
temp registers the program can reach (`vm+28`, at most 8 KB), and the rest
of the VM context from the input bank on. Inputs, constants, samplers and
mip records are all still copied: they are written per draw and the copy is
the simple proof the clone is equal. The saving is up to 8 KB of 74 KB per
context.

### The render arena

Parked draws hold their arena blocks until the flush. A draw's transient
scope used to stay open while parked, which would have routed unrelated
`$d3d_render_alloc` calls to the transient stack; the wrapper now *parks* the
scope (`d3d_tiles_scope_park`, no leak accounting) and resumes it at the
flush (`d3d_tiles_scope_resume`), so between draws no scope is open. Job,
tile lists, bins and clone slabs are mapped blocks (`guest_map_alloc`),
never the guest heap; helpers allocate nothing.

### Snapshots

A save calls `quiesceTiles()` on every software Device
(`lib/snapshot/gps-part.js`, and the render Worker's journal reply): flush,
stop and join helpers, free their blocks, and uninstall the wrapper, so the
saved Device is a plain one and nothing of the experiment is serialized. The
next draw reinstalls it.

Verified with `tools/snapshot-verify.js` on Quake II (save at batch 1100,
compare at 1130, `--no-threads`): tiles off PASS, **tiles on one thread
PASS**. With 3 helpers the PNG and every part digest match but the memory
hash does not, and two restores of the same snapshot differ from each other
the same way: 535 pages, all in the sparse backing window, in a repeating
28 KB + 20 KB + 4 KB pattern -- VM-context scratch (temp/input banks, cursor)
of the contexts and clones, whose final contents depend on which participant
ran which tile last. Guest image, heap, stack and every other region are
identical, and so are all rendered outputs. So with helpers on, a run is
exact in everything the guest or the screen can see but not bit-reproducible
in emulator-private render memory; VERIFY-exact replay needs helpers off (or
the normalization in Next steps).

## Results, browser-helpers build (box `bx_7bnrnv2c`, 4 vCPU x64, `--no-threads`)

Evidence `scratch/runs/20261210T1520Z-raster-tiles-browser/`. Five
alternating reps per arm; each rep restores a snapshot pinned to its wasm and
measures a fixed input window (Quake II 225 presents, Quake III q3dm1 194
presents). CPU is `process.cpuUsage` user time over all threads, wall is
elapsed; medians with [min–max]. M is main (`fe2eca27a`) and N is this build
with tiles off: M and N differ by the noise of the box (±3%), so read every
tiled arm against both. **Exact** = render target and end PNG (and, for
Quake II, depth/stencil) equal M in every rep: **all 50 tiled reps exact.**

Quake II demo1:

| Arm | What | CPU ms/present | Wall ms/present |
|---|---|---|---|
| M | main | 145.4 [141.1–152.6] | 135.9 [131.8–146.1] |
| N | tiles off | 141.1 [140.1–154.3] (−2.9%) | 134.3 [130.3–147.7] |
| T1 | 64 px, one thread, binned | 149.7 [142.4–153.5] (+2.9%) | 139.4 [133.0–143.7] (+2.5%) |
| T1nb | 64 px, one thread, not binned | 154.2 [147.4–162.9] (+6.1%) | 143.5 [138.9–151.7] (+5.6%) |
| H1 | 64 px + 1 helper | 153.7 [146.7–166.3] (+5.7%) | **87.9** [84.2–95.5] (**−35.3%**) |
| H3 | 64 px + 3 helpers | 161.1 [155.0–171.8] (+10.8%) | **62.5** [60.1–67.9] (**−54.0%**) |

Quake III q3dm1 (Quake III needed the pressure-retry fix below; the first
attempt crashed every tiled rep at batch 4857):

| Arm | What | CPU ms/present | Wall ms/present |
|---|---|---|---|
| M | main | 209.4 [204.2–216.9] | 203.2 [198.9–213.9] |
| N | tiles off | 214.3 [205.1–216.0] (+2.4%) | 205.6 [200.5–211.0] |
| T1 | 64 px, one thread, binned | 214.1 [206.4–221.9] (+2.3%) | 209.2 [201.7–211.6] (+2.9%) |
| H3 | 64 px + 3 helpers | 219.4 [213.4–223.6] (+4.8%) | **98.4** [88.0–122.0] (**−51.6%**) |

Reading it:

- Binning halves the single-thread cost on Quake II (unbinned +6.1% →
  binned +2.9% against M; −3% between the two arms of the same wasm). It
  does not make tiling free: the bin pass is one more setup per parked
  triangle, and a triangle that spans several tiles is still set up once per
  tile it touches. On Quake III a single thread is level with N.
- Helpers' extra CPU did not move from the first cut (+11.1% → +10.8% on
  Quake II): binning saves setup but the clones, the join and the per-tile
  re-setup of spanning triangles remain. Quake III pays less (+4.8%) because
  its frame is more raster-bound.
- Quake III's flushes: 1185 per window (6.1 per present), 1182 parallel,
  162 of them forced by arena pressure (`pressureFlushes`).

**Arena pressure.** Parked draws hold their arena blocks, and Quake III's
fixed-function compiler reports an allocation miss as "native fixed-state
validation or lowering rejected" rather than "arena exhausted". The wrapper
now retries *any* setup failure once after flushing the queue; a real
rejection fails the same way on the empty queue.

### Browser (laptop, Quake II demo1, Threads, `?gl-gps=software`)

Apple M1 (4P+4E), headful Chrome for Testing (puppeteer 25.7), muted, page
`?debug&perf&gl-gps=software[&raster-tiles=64&raster-helpers=N]`, one fresh
browser per sample; 30 s warm-up after the first presents, then guest
presents/s over 20 s from `WinePerf.snapshot().presentsTotal`. Three
alternating reps (one h3 rep hit a page-load timeout and was repeated). **The
laptop was at load average 27–93 from other sessions throughout**, so these
are direction and ratio, not what the game does on an idle machine.

| Arm | presents/s, median [min–max] | vs off | parallel flushes |
|---|---|---|---|
| off | 3.49 [3.02–3.49] | | – |
| tiles, 0 helpers | 3.19 [2.99–3.34] | −9% | – |
| tiles + 1 helper | 6.19 [5.54–6.34] | **1.77×** | 1393/1403 |
| tiles + 3 helpers | 9.44 [8.59–9.60] | **2.70×** | 2055/2065 |

The guest's x86 runs in its Worker while the render Worker rasterizes; the
guest waits on the drain, so a shorter raster pole is a direct gain in
presents/s. That makes the browser gain larger than the box's `--no-threads`
wall gain, where x86 and raster are serial.

## Results, first cut (Quake II demo1, box `bx_7bnrnv2c`, 4 vCPU, `--no-threads`, 225 presents)

Five alternating reps per arm. Each rep restores a snapshot pinned to its
wasm (batch 1001) and measures 501 batches. Values are medians, with
[min–max] in brackets.

- **CPU** is `process.cpuUsage` user time, summed over all threads.
- **Wall** is elapsed time over the window.
- **Exact** means the render target, end PNG, and depth/stencil hashes
  equal arm M in every rep. 25 of 25 reps were exact.

| Arm | What | CPU ms/present | Wall ms/present | Exact |
|---|---|---|---|---|
| M | main (4de170127) | 150.8 [144.0–151.9] | 139.8 [134.0–140.8] | yes |
| N | this build, tiles off (null arm) | 147.3 [143.3–161.4] (−2.3%) | 135.7 [133.1–151.3] | yes |
| T | 64×64 tiles, single thread | 154.3 [151.8–159.8] (+2.3%) | 142.9 [141.4–149.1] (+2.2%) | yes |
| **H3** | **64×64 tiles + 3 helpers** | 167.6 [161.5–171.0] (**+11.1%**) | **64.6 [63.0–65.7] (−53.8%, 2.16×)** | yes |
| H3t32 | 32×32 tiles + 3 helpers | 179.0 [173.6–182.3] (+18.7%) | 66.7 [66.2–68.6] (−52.3%) | yes |

How to read this:

- The null arm moved −2.3%, inside its own spread, so the hook in
  `$d3d_software_prepare` is free.
- Single-threaded tiling costs about +2–3% CPU. That is the price of setting
  up every parked triangle once per tile (no binning), not a win.
- Three helpers more than halve wall time, for about 11% more total CPU:
  clone copies, re-run triangle setup per tile, cache traffic, and the
  coordinator's spin/wait.
- 32×32 tiles double the per-tile setup overhead and lose on both measures.

Tile load balance (snapshot run `h3s`, counters from restore to the end):

- The executor ran 29.5% of the tiles, and each helper about 23.5%.
- About 3.1 flushes per present (706 / 225), with an average of 18.6 parked
  draws per flush.
- 705 of 706 flushes ran in parallel.

Overdraw does **not** change in any of these arms, by design. The tiled
replay shades exactly the fragments main shades: 749.6K written pixels per
present against 307.2K on screen, which is 2.44×. Only the visibility buffer
(idea 1, not built) would remove the opaque part, at most 1.43× → 1.0×.

## The guest and the raster in parallel (the 91% `waitDrained`)

In Threads mode the render worker already overlaps the guest with raster.
The guest then waits on the drain because raster is the long pole: about
150 ms against about 11 ms of x86. Helper tiles shorten exactly that pole.
Wall time per present becomes roughly

    max(x86 + submit, raster / (N+1) + flush overhead)

The draw stream is already asynchronous: the guest blocks only at
present/readback fences. So on that path, helper parallelism shows up
directly as fewer milliseconds the guest spends waiting.

The Amdahl limit:

- On this headless `--no-threads` run, the x86 interpreter, GL front end,
  setup and presentation stay serial, about 35 ms per present.
- 4 threads (3 helpers plus the executor) brought about 150 ms of wall time
  to about 63–65 ms.
- On a phone with 4–6 big+little cores, expect about 2× rather than 4×.

## Next steps

1. Measure on a phone (needs the owner to open the page on the device; the
   laptop browser runs were taken at load 30–90 and only show direction).
2. Normalize helper scratch so a helpers-on run is VERIFY-exact: run
   participant 0 on clones too and re-copy (or zero) the used clone bytes
   after the join; estimated +1–2% CPU.
3. Cache triangle setup between the bin pass and the tile replay (or bin at
   draw-parse time), so single-threaded tiling is free and spanning
   triangles are set up once.
4. Visibility-buffer resolve (idea 1) only together with the shader-tier
   owner: it needs a masked quad entry in the VM. The ceiling is about 7% on
   Quake II.
