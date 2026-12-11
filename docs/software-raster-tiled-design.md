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
- Assignment/partitioning (A/B only, see "Assignment and partitioning"):
  `?raster-order=NAME` / `--raster-order=NAME` / `WA_RASTER_ORDER`,
  `?raster-tile-h=N` (non-square tiles), `?raster-stats[=items]` (per-flush
  rows on `dev.rasterTiles.rows`), `WA_RASTER_REGIONS=N` (that many regions
  or interleave groups whatever the participant count, to price the
  redundant walk on one thread). The default order is `dynamic`.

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

## Assignment and partitioning (2026-12-11 study)

The question: does it matter how a flush's pixels are split between the
coordinator and its helpers, and is tiling the right split at all? Every
scheme below is in the code behind `?raster-order=` / `WA_RASTER_ORDER`
(names in `parseOrder()`, `lib/d3d-raster-tiles.js`). None changes a pixel:
each pixel belongs to exactly one item and sees its fragments in submission
order, so all of them are exact — **all 289 Quake III and all
375 Quake II timed runs below have the render target and end PNG of
the untiled run**, and `test-d3d-raster-tiles.js` covers every scheme with
0, 2 and 3 helpers.

| Family | Names | How work is cut and handed out |
|---|---|---|
| Tiles, binned (today) | `dynamic` (default) | 64-px tiles, row-major, one shared atomic cursor |
| | `morton`, `hilbert`, `col`, `cost` + `/dynamic` | same cursor, other claim orders (`cost` = largest estimated area first, from the bin pass) |
| | `bands` (`row/static`), `cols` | contiguous equal-count chunks of tiles, no sharing |
| | `chunked-steal`, `hilbert-steal` (`ORDER/steal`) | chunks, then take the *last* tile of another participant's chunk (owner front, thief back, one i64 CAS) |
| | `cost-balanced` (`row/balanced`) | chunks of equal estimated area, then steal |
| Regions, unbinned — the owner's candidate | `split` (horizontal bands), `split-v` (vertical strips), `split-grid` (rows × cols; primes degenerate to strips) | one rectangle per participant; it replays **every** parked draw in order, clipped to its rectangle; a draw whose precomputed vertex bbox (`d3d_tiles_bounds`, once per flush by the coordinator) misses it is skipped whole, then each triangle's clamped bbox rejects before any edge setup (the existing `$d3d_software_prepare` clamp) |
| | `split-balanced` | horizontal bands cut from the measured per-row cost (8-row buckets) of the same flush ordinal in earlier frames (a readback = present ends a frame) |
| | `split-est` | horizontal bands cut from *this* flush's estimate: rows covered by each draw's vertex bbox, weighted by its width |
| Scanline interleave | `interleave-N` | every participant walks the whole flush; participant k owns quad rows with `(y / N) mod P = k` (N even, so a 2×2 quad never straddles owners) |

Per-draw parallelism was dropped (owner's direction). Pipeline overlap is
answered by the serial-fraction numbers below rather than built.

Instrumentation (always on, a few clock reads per flush): `binMs`,
`cloneMs`, `parMs` (coordinator's notify → last participant checked out),
`mergeMs`, `busyMs` / `idleMs` / `slotMs` (per-participant start/end
stamps; **imbalance = idle tail ÷ (P × parallel time)**). `?raster-stats`
adds one row per flush (contexts, triangles, blended contexts, per
participant busy, end lag, contexts touched); `=items` adds per-item times.

### Method

Two 8-vCPU boxes (`bx_6sdnskv2` steady; `bx_sjytwg39` drifted ±30% between
reps, so Quake II was re-run on the steady box), Node 24.22, `--no-threads`
CLI, the existing fixed-work drivers (Quake II demo1, 229 presents; Quake
III q3dm1, 197 presents), each run restoring one snapshot pinned to the
wasm. Arms interleaved round-robin, 3 reps, medians. CPU is
`process.cpuUsage` user time over all threads. M = main `16f6a4bc6`
(`348ab75f…`), everything else this build (`1075a306…`), N = this build
with tiles off. Evidence: `scratch/runs/20261211T1800Z-raster-order/`.

### Quake III (q3dm1): wall ms/present (vs N) / CPU vs N / imbalance

N = 115.9 ms wall, 122.2 ms CPU (3 reps; a second N in the follow-up pass:
119.1 / 124.7).

| layout | 1 helper | 2 | 3 | 4 | 5 | 6 | 7 |
|---|---|---|---|---|---|---|---|
| **dynamic 64** | 79.4 (−31%) / +2% / 1% | 67.3 (−42%) / +3% / 1% | 62.5 (−46%) / +8% / 2% | 57.8 (−50%) / +7% / 4% | 60.4 (−48%) / +18% / 5% | 55.5 (−52%) / +16% / 6% | 58.7 (−49%) / +30% / 7% |
| interleave-2 | 78.8 (−32%) / +0% / 2% | 68.5 (−41%) / +5% / 5% | 65.2 (−44%) / +9% / 7% | 60.5 (−48%) / +11% / 15% | 59.7 (−48%) / +17% / 19% | 58.8 (−49%) / +21% / 19% | 58.1 (−50%) / +26% / 19% |
| interleave-8 | 79.3 (−32%) / +1% / 3% | 68.2 (−41%) / +3% / 5% | 62.6 (−46%) / +6% / 9% | 60.7 (−48%) / +8% / 16% | 59.7 (−49%) / +14% / 20% | 64.7 (−44%) / +35% / 18% | 58.0 (−50%) / +25% / 22% |
| split (h-bands) | 98.1 (−15%) / +1% / 33% | 81.7 (−30%) / +1% / 38% | 74.4 (−36%) / +6% / 41% | 69.3 (−40%) / +5% / 43% | 67.9 (−41%) / +10% / 46% | 69.7 (−40%) / +20% / 47% | 68.4 (−41%) / +25% / 47% |
| split-v | 87.4 (−25%) / +2% / 17% | 73.7 (−36%) / +3% / 22% | 68.6 (−41%) / +5% / 27% | 65.8 (−43%) / +9% / 30% | 63.1 (−46%) / +13% / 33% | 63.2 (−45%) / +19% / 34% | 64.1 (−45%) / +29% / 34% |
| split-grid | 84.8 (−27%) / −1% / 17% | 73.2 (−37%) / +2% / 22% | 76.5 (−34%) / +5% / 44% | 64.4 (−44%) / +9% / 29% | 67.3 (−42%) / +8% / 47% | 62.9 (−46%) / +19% / 34% | 72.3 (−38%) / +30% / 50% |
| split-balanced, first cut (one EMA over all flushes) | 104.6 (−10%) / −1% / 41% | 95.3 (−18%) / +2% / 53% | 86.5 (−25%) / +2% / 58% | 85.6 (−26%) / +7% / 62% | 80.0 (−31%) / +7% / 64% | 75.7 (−35%) / +7% / 65% | 84.7 (−27%) / +25% / 67% |

Follow-up pass (its own N, same box, 3 reps), the two balanced region
layouts against controls:

| layout | 1 helper | 2 | 3 | 4 | 5 | 6 | 7 |
|---|---|---|---|---|---|---|---|
| dynamic 64 | 81.4 (−32%) / +2% / 1% | 68.0 (−43%) / +2% / 1% | 64.0 (−46%) / +9% / 2% | 59.4 (−50%) / +8% / 4% | 58.8 (−51%) / +15% / 5% | 56.8 (−52%) / +19% / 6% | 56.9 (−52%) / +21% / 8% |
| interleave-2 | 82.6 (−31%) / +3% / 3% | 67.7 (−43%) / +2% / 4% | 66.0 (−45%) / +10% / 8% | 62.7 (−47%) / +11% / 16% | 63.3 (−47%) / +25% / 17% | 60.0 (−50%) / +21% / 19% | 58.5 (−51%) / +24% / 20% |
| split-balanced (per flush ordinal) | 83.4 (−30%) / +0% / 9% | 70.2 (−41%) / −0% / 13% | 68.2 (−43%) / +6% / 17% | 64.8 (−46%) / +10% / 21% | 63.9 (−46%) / +18% / 23% | 60.6 (−49%) / +17% / 25% | 58.9 (−51%) / +18% / 27% |
| split-est | 86.9 (−27%) / −1% / 17% | 78.3 (−34%) / +9% / 25% | 73.1 (−39%) / +7% / 32% | 72.0 (−40%) / +14% / 37% | 68.9 (−42%) / +18% / 38% | 65.0 (−45%) / +15% / 40% | 61.8 (−48%) / +16% / 40% |

Tile orders at 3 / 7 helpers (wall, vs N, CPU vs N, imbalance):
`hilbert-steal` 60.3 (−48%) +3% 5% / 54.9 (−53%) +15% 12%;
`cost-balanced` 60.7 (−48%) +3% 5% / 56.6 (−51%) +23% 11%;
`bands` 77.0 (−34%) +11% 42% / 65.5 (−44%) +14% 49%;
32-px dynamic 61.5 (−47%) +7% 1% / 55.1 (−52%) +26% 4%;
128-px dynamic 61.8 (−47%) +2% 10% / 58.5 (−50%) +20% 23%.
Box spread is ±5–10% per arm, so the orders and sizes that stay within
±3 ms of `dynamic` are ties.

One thread (P = 1), pricing the partitioning itself: tiles 116.9 ms
(+0.9%, CPU +0.2%); 4 regions (`split-grid` with `WA_RASTER_REGIONS=4`)
112.8 (−2.7%, CPU −3.0%); 8 bands 115.2 (−0.6%, −1.2%); interleave-2 in 4
groups 115.6 (−0.3%, −0.9%). Walking every draw once per region costs
nothing measurable: the per-draw bbox skip and the per-triangle bbox reject
are noise next to shading, and the smaller footprint per pass may even help.

### Quake II (demo1)

Steady box, 31 arms × 3 reps (the noisy box's full 1–7 sweep agreed on
the order and on imbalance, but its walls moved ±30% between reps and its
helpers often never joined, so its walls are not reported). N = 96.3 ms
wall, 99.9 ms CPU; M (main) 94.5 / 98.0, i.e. the instrumented build is
within noise of main.

| layout | 1 helper | 3 | 5 | 7 |
|---|---|---|---|---|
| **dynamic 64** | 74.2 (−23%) / +24% / 0% | 52.6 (−45%) / +20% / 2% | 47.1 (−51%) / +23% / 3% | 45.9 (−52%) / +31% / 5% |
| interleave-2 | 78.3 (−19%) / +26% / 8% | 55.4 (−42%) / +21% / 12% | 49.1 (−49%) / +24% / 17% | 49.3 (−49%) / +39% / 17% |
| split | 76.0 (−21%) / +18% / 13% | 58.2 (−40%) / +19% / 24% | 51.0 (−47%) / +20% / 28% | 51.8 (−46%) / +36% / 29% |
| split-grid | 80.3 (−17%) / +20% / 18% | 58.7 (−39%) / +16% / 29% | 54.6 (−43%) / +27% / 33% | 52.3 (−46%) / +30% / 37% |
| split-est | 72.0 (−25%) / +12% / 13% | 57.0 (−41%) / +14% / 25% | 53.5 (−44%) / +25% / 31% | 51.1 (−47%) / +33% / 33% |
| split-balanced | 69.1 (−28%) / +12% / 8% | 53.8 (−44%) / +13% / 17% | 51.7 (−46%) / +26% / 23% | 49.3 (−49%) / +33% / 27% |

`hilbert-steal` at 3 helpers 52.8 (−45%, 3.5%), 32-px dynamic 53.4 (−45%,
0.7%): ties. Quake II's flushes are heavier (858 triangles on average,
against 476) and its screen more uniform, so the regions' imbalance is
lower than in Quake III (13–37% against 17–50%) and `split-balanced` comes
within noise of `dynamic` at 1–3 helpers — but never ahead of it.

One thread here is not free for regions: tiles 94.2 ms (−2%, CPU +6%),
4 regions 99.8 (+4%, CPU +12%), 8 bands 104.6 (+9%, CPU +18%) — the rep
ranges overlap N's, but the direction is consistent: with ~860 triangles
per flush, every extra walk of the draw list pays per-triangle setup up to
the bbox reject, about 1 ms per present per extra region.

### Why regions lose: per-flush cost is not spread like the screen

Per-flush rows (`--raster-stats`, Quake III, 1210 parallel flushes, 18.6
draws and 476 triangles per flush on average; "draw-heavy" = top quartile,
1058 triangles):

| scheme, P | all flushes: parallel ms / imbalance | draw-heavy: parallel ms / imbalance / min–max participant busy | blended-majority flushes: imbalance |
|---|---|---|---|
| dynamic 64, 4 | 3.56 / 2% | 9.02 / 1% / 8.71–8.96 | 8% |
| interleave-2, 4 | 3.79 / 9% | 9.65 / 9% / 8.14–9.60 | 9% |
| split-est, 4 | 4.77 / 31% | 10.41 / 21% / 6.53–10.35 | 42% |
| split, 4 | 5.35 / 41% | 12.95 / 38% / 1.14–12.91 | 54% |
| split-grid, 4 | 5.87 / 44% | 15.04 / 45% / 3.14–15.00 | 47% |
| dynamic 64, 8 | 2.26 / 8% | 5.54 / 5% / 4.71–5.43 | 23% |
| interleave-2, 8 | 2.90 / 19% | 7.19 / 19% / 4.36–6.97 | 24% |
| split, 8 | 4.50 / 49% | 10.62 / 46% / 0.61–10.46 | 62% |

- A frame is ~6 flushes, and each is a different *pass* (sky, world,
  lightmaps/effects, weapon, HUD), each concentrated somewhere else on the
  screen. A fixed rectangle per participant is therefore wrong for most
  flushes, whatever its shape: 33–50% of the parallel slot time is
  participants idling behind the one whose rectangle holds this pass.
  Balancing by *last frame's same flush* recovers most of it (imbalance
  41–67% → 9–27%) but never beats small dynamic tiles, which balance any
  distribution on the spot; balancing by this flush's draw bboxes is too
  coarse (a draw's bbox is not its cost).
- **The redundant walk is cheap.** A region participant that owns none of a
  draw-heavy flush finishes in 0.6 ms (split, 8) against 10.5 ms for the
  busiest — that 0.6 ms is the whole cost of skipping 32 draws / 1058
  triangles it does not own. In Quake III the one-thread pricing arms say
  the same; in Quake II (heavier flushes) one thread walking 8 bands pays
  ≈ +9% (above), so the walk is cheap, not free.
- Interleave is load-balanced by construction but **every participant sets
  up every triangle** (100% of draws touched); its floor (min busy, 4.4 ms of
  7.2 at P = 8 on draw-heavy flushes) is that duplicated setup, which grows
  with P. It ties `dynamic` up to 3 helpers and falls behind after.
- Blended (lightmap/effect) flushes are small (0.9 ms parallel on average)
  and imbalanced under every scheme; opaque flushes carry 90% of the
  parallel time. No scheme wins on one class and loses on the other, so
  there is no case for picking a scheme per flush.

### Serial fraction (Amdahl) and pipeline overlap

On one thread the flushes take 78 ms of Quake III's 116 ms per present
(67%) and 63 of 94 ms for Quake II (67%); the rest (≈38 / ≈32 ms) is x86, the GL
front end, draw setup and present, all serial in `--no-threads`. The
ceiling is therefore 116 / 38 ≈ **3.0×** with infinitely many helpers and
116 / (38 + 78/8) ≈ 2.4× with 8 participants; the measured best is 2.1×
(55 ms; Quake II 2.1×, 46 ms, against a 2.9× ceiling). Inside a flush the serial part is tiny: binning 0.25 ms, clones
and merge < 0.1 ms, notify/join ≈ 0.6 ms per present. Overlapping the
coordinator's setup/binning with the helpers' raster (pipeline split) could
recover at most ≈ 1 ms of 55, so it was not built. The 38 ms serial part
is what the browser's Threads mode already overlaps (guest Worker runs x86
while the render Worker rasterizes), which is why the browser gain is
larger than these `--no-threads` numbers.

### Verdict

- **Tiling is worth it** — but only with helpers (−45…−52% wall per
  present at 3–7 helpers in both games). On one thread it buys nothing
  (Quake III ±3%; Quake II tiles −2% wall, +6% CPU), so it stays off when
  no helper can run.
- **Keep dynamic 64-px tiles as the default.** It is the best or tied-best
  layout at every helper count in both games, with the lowest imbalance
  (1–8%). No order (Morton/Hilbert/cost/steal) or tile size beats it
  beyond the box's noise. Region-per-worker, the primary candidate, loses
  5–30% wall at equal helper counts in its static forms (Quake III worst,
  where passes sit in different screen areas) and still trails when
  balanced from the previous frame's same flush (ties within noise in
  Quake II at 1–3 helpers); interleave ties up to 3 helpers and loses
  above, because every participant repeats triangle setup.
- **Helpers:** wall gains flatten after 4 participants (3 helpers: −46%;
  4: −50%; 5–7: −48…−52%) while total CPU climbs to +15–30%. The core
  rule (≥ 6 cores → 3 helpers) stays.
- Not covered: no D3D8/9 title with heavy pixel shaders runs the tiled
  executor in a fixed-work route yet (MechWarrior 3 is D3D3 with its own
  span rasterizer; the d3d9 chess title is a static board), so the
  heavy-shader class is unmeasured. Browser: `test-raster-tiles-helpers-web.js`
  (headless Chromium, real Workers) stays exact with the changed job layout;
  no new browser timing was taken (laptop load 8–18 during this study).

## Next steps

1. Measure on a phone (needs the owner to open the page on the device; the
   laptop browser runs were taken at load 30–90 and only show direction).
2. Normalize helper scratch so a helpers-on run is VERIFY-exact: run
   participant 0 on clones too and re-copy (or zero) the used clone bytes
   after the join; estimated +1–2% CPU.
3. Cache triangle setup between the bin pass and the tile replay (or bin at
   draw-parse time), so single-threaded tiling is free and spanning
   triangles are set up once.
4. If a balanced split is ever revisited: the only variant within noise was
   `split-balanced` keyed by flush ordinal; anything static per frame
   loses to the pass structure of a Quake frame.
5. Visibility-buffer resolve (idea 1) only together with the shader-tier
   owner: it needs a masked quad entry in the VM. The ceiling is about 7% on
   Quake II.
