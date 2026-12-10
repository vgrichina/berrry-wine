# Tiled, deferred and multi-worker software rasterization (experiment)

Status: **experiment on branch `exp/raster-tiles`, default off.** Measured on
Quake II software GL (`gl-gps=software`), evidence in
`scratch/runs/20261210T1040Z-raster-tiles/`. Code:
`src/09ah2-d3d-tiles.wat`, `lib/d3d-raster-tiles.js`,
`lib/d3d-raster-tiles-worker.js`, plus a 4-line bbox clamp in
`$d3d_software_prepare`. Enable with `test/run.js --raster-tiles[=SIZE]` or
`WA_RASTER_TILES=SIZE`, plus `WA_RASTER_TILES_HELPERS=N` for helper threads
(Node only, for now).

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

## Step (c): helper workers (built, exact, Node)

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

Not done yet:

- Browser helpers (Web Workers from the render worker, same protocol).
- Snapshots: a restored Device gets tiles installed lazily at its next
  draw (both executor draw sites check). All measured snapshots were saved
  with tiles off. Saving *with* draws parked has not been verified, so the
  snapshot writer should call `flushTiles()` before this leaves experiment
  status.

## Results (Quake II demo1, box `bx_7bnrnv2c`, 4 vCPU, `--no-threads`, 225 presents)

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

1. Browser: start helper Web Workers from the render worker (same module and
   memory; the protocol is unchanged) behind `?raster-tiles`, then measure
   wall time per present in Threads mode on the laptop and on a phone.
2. Bin triangles per tile at setup time, so single-threaded tiling is not a
   cost and the context count per flush can grow.
3. Clone only the VM context's live part (registers plus bound samplers),
   not all 74 KB. That is 32 × 74 KB = 2.4 MB copied per flush per helper today
   (estimated, not profiled).
4. Visibility-buffer resolve (idea 1) only together with the shader-tier
   owner: it needs a masked quad entry in the VM. The ceiling is about 7% on
   Quake II.
