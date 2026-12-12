# Quake III and Quake II WebGL: per-frame breakdown and the Worker slice fix (2026-12-11)

Successor to `quake3-webgl-where-time-goes-20261210.md` (CVA fix) and
`quake2-where-time-goes-20261210.md`. Evidence:
`scratch/runs/20261211T1720Z-q3-fps/` (scripts, box CLI profiles) and
`scratch/runs/20261211T1805Z-q3-fps-slice/` (slice A/B, tests).

**Machines.** The laptop (M1, Metal) stayed at load 15-200 all session, because
another project was running qemu, zig and chromium builds. No laptop browser
timing was taken. Timing comes from box `bx_8wkvcrhp` (4 vCPU x86-64, Node
24.22, headful Chrome on Xvfb, SwiftShader WebGL) at f9ea62b67. That box's page
is starved by SwiftShader: page fps is about 20, and the page's gap between
slices is 25-43 ms per present and scales with resolution. So its presents/s
are a floor, not M1 numbers. The guest-worker numbers and per-frame counts
carry over.

## Per presented frame (Quake III q3dm1, Threads, WebGL, box Chrome)

`sliceStats` / render-worker stats from `tools`-style driver
`scripts/q3-browser.cjs` (10 s windows, W held, view turning):

| per present | before (10k slices) | after (100k slices) |
|---|---|---|
| guest-worker run time (`sliceMs`) | 14.8-21.2 ms | 16.7-22.9 ms |
| page round trip (`roundTripMs`) | 20.1-26.9 ms | 18.0-24.3 ms |
| round-trip overhead (roundTrip - slice) | **5.3-5.7 ms** | **1.3-1.4 ms** |
| Worker slices | **18-28** | **2.3-3.7** |
| page gap between slices (`gapMs`) | 38.6-40.1 ms | 34.8-39.8 ms |
| sync / async RPCs | 4.1-4.4 / 3.1 | 4.0-4.2 / 2.5-2.7 |
| render-worker drain | 1.9-2.6 ms | 1.5-2.2 ms |
| WebGL draws | 57-81 | 40-50 |
| texture uploads / readbacks | 0 / 0 | 0 / 0 |
| GL API calls into WAT | 830-1,430 | (same route) |
| triangles | 1,850-3,770 | 1,475-2,720 |

Guest-worker split from the box CLI null-executor CPU profiles (same
build, `--gl-gps=null`, fixed windows: Q3 batches 4801-5102, Q2 1006-1507):

| share of user CPU | Quake III | Quake II |
|---|---|---|
| x86 emulation (uop tier + threaded) | 69.3% | 57.7% |
| WAT GL front end (encode → state → T&L → GPS) | 19.0% | 23.0% |
| executor JS (render-worker work, null here) | 8.7% | 14.5% |
| `$win32_dispatch` overhead above `$handle_gpu_api` | ~2% | ~7% |

The top GL self times are `$gl_sw_draw`, `$gl_finish_immediate`,
`$gl_state_array_element`, `$glg_prim` (which rebuilds its whole
texture/sampler/shader key **per triangle**) and `$gl_sw_emit_vertex`. Each is
2-3.5%; none dominates. Q2 averages 33.6 draws and about 2,400 triangles per
present, and about 20K GL calls per present (immediate mode, `glBegin`/`glEnd`).
On the 12-10 M1 Metal profile the page was 13% busy and the render worker
4.6%, and the guest worker was the one saturated thread.

## Top cost and the fix

The dominant cost is the guest worker: x86 emulation is about 70%, and that
is uop-tier work. But in the browser the guest worker was also **idle or
messaging for much of every frame**. Quake II and Quake III carry
`runSlice: { cooperative: 10000 }`, a budget chosen so cooperative (no-Worker)
mode yields the page thread often. `resolveRunSlice` returned it in Worker mode
too, because only an explicit `worker` key overrode it. So the guest-main
Worker ran 10k-block slices of about 0.8 ms, about 20-28 page round trips per
frame. Each round trip is post → run → large `sliceDone` reply → page step →
post. That cost 5.5 ms of round-trip overhead per frame on top of the page's
scheduling gaps, while the Worker sat waiting.

Fix (`lib/apps.js resolveRunSlice`): in Worker mode a `cooperative` budget
smaller than the default no longer applies. The Worker gets `DEFAULT_RUN_SLICE`
(100k) unless the app gives an explicit `worker` value, or a cooperative
budget larger than the default. Worker responsiveness is already handled
elsewhere: keyboard input cuts a slice through INPUT_WAKE plus short burst
slices, and host.js adapts the budget down to about 12 ms of measured work. The
fix is generic. It also moves Half-Life Uplink's Worker start from 10k to 100k
until its renderer policy applies its measured per-renderer Worker ceilings.

## A/B (box Chrome, SwiftShader, interleaved, 10 s windows)

A = Auto (10k), B = explicit 100k (what the fix selects). Runs alternate
A/B per app (`~/ab-slice.sh` on the box; outputs `ab-s1-<app>-<arm>-<rep>`):

| app | arm | rep 1 presents/s | rep 2 presents/s | mean |
|---|---|---|---|---|
| Quake III | A 10k | 15.0 16.0 17.0 | 13.4 13.4 15.3 | **15.0** |
| Quake III | B 100k | 18.0 15.6 18.7 | 27.5 19.5 22.1 | **20.2 (+35%)** |
| Quake II `+map demo1` | A 10k | 24.3 23.5 24.1 | | **23.9** |
| Quake II `+map demo1` | B 100k | 28.0 26.4 27.8 | | **27.4 (+15%)** |

Q2 per present: slices 13.7-15.3 → 2.8-2.9, round-trip overhead 3.9-4.2 →
1.0-1.3 ms, gap 28.8-29.5 → 25.6-27.7 ms. In Q3 rep 2 the guest's own
`sliceMs` per present also fell, 18-24 → 12-15 ms, because each slice
carries fixed Worker-side cost: the sliceDone reply, the thread wave and the
mm-timer service. The box's page gap (SwiftShader composite, about 25-40 ms per
present) still bounds both arms. On M1, where the page gap is small and the
guest worker is the saturated thread, the freed time goes straight into frames.

Frame identity: scheduling only, no guest semantics changed. A slice boundary
is invisible to the guest; the same halts (budget, yield, input wake) apply.

## GL front-end levers (gl-frontend, 2026-12-12)

Evidence: `scratch/runs/20261211T2215Z-gl-frontend/`. Five changes landed as
one commit:

- **Transform cache** (`$gl_sw_xform_cached`, region `$GL_SW_XCACHE`). A
  64-slot cache, keyed by draw epoch, maps a source vertex's bytes to its clip
  record, so an indexed vertex is transformed once per draw instead of once
  per index. It is bypassed in render workers, without the GL lock, and under
  `$gl_sf_active`. The per-draw `proj*mv` product is memoized bitwise
  (`$gl_sw_mvp`).
- **`$glg_prim` memo.** A triangle whose texture, sampler and TMU1 inputs
  match the previous primitive reuses the resolved texture, sampler and
  shader ids. The memo is cleared at draw begin, on any texel write, and when
  the executor is re-entered.
- **Float fast path** in `$gl_state_array_element` (`$gl_af_z`/`$gl_af_n`): a
  GL_FLOAT element that fits in one guest page is read with direct f32 loads.
- **glBegin/glEnd** join the `$gl_imm_dispatch` fast path. Q2 issues 228K of
  each per run. They are declined while a writer session is open.

Pixel identity: the laptop software executor produced 6 of 6 identical frame
PNGs (Q3 4850/4950/5002, Q2 1050/1150/1202) against base, with identical
gl-gps draw and triangle counts. On the box, end.png and the render target
were identical across all 6 arms × 3 reps.

**Box results** (EPYC, 4 vCPU). `perf stat instructions:u`, gated to the
measured window (`PERF_CTL_FIFO`, install..finish), `--optimized-wasm`,
median of 3, cumulative ladder:

| arm | Q3 null exec | Q2 null exec | Q3 software exec | Q2 software exec |
|---|---|---|---|---|
| base | 69.22G | 53.23G | 475.3G | 440.9G |
| + xform cache | -1.1% | +1.3% | -0.2% | -0.4% |
| + prim memo | -5.3% | -0.2% | -0.2% | -0.2% |
| + float path | -3.8% | +0.1% | -0.7% | -0.6% |
| + Begin/End | -3.7% | -1.7% | -0.5% | -1.0% |
| + MVP memo (landed) | **-7.3%** | **-2.5%** | -0.3% | +0.5% |

Run-to-run spread within one arm is 2-6% (null) and 1-2% (software), so only
the Q3 null-executor total is clearly outside noise. Per-lever steps are not
resolved.

The software executor is about 85% of the window's instructions (475G vs
69G), so the front end is a small share once the raster runs in the same
process. The 19-23% front-end figure above is the WebGL Threads worker, where
the executor runs elsewhere. There the null-executor column is the relevant
one.

Lever 5 (serial raster part) found no new serial work outside the flush in
this config. The serial part is x86 plus the WAT front end plus present, and
the front-end levers above are the share of it that this work shrank.

## What is left (ranked)

1. x86 emulation, about 70% of the guest worker: uop tier (uop-hottable's lane).
2. WAT GL front end: per-triangle `$gl_sw_emit` / `$glg_tri` setup is now the
   largest remaining front-end cost. The Q2 vertex/colour/texcoord calls each
   still go through `$gl_imm_dispatch` one at a time. Batching whole
   Begin..End runs in one thunk visit would remove the per-call dispatch
   entirely.
3. ~~Q2 PeekMessageA costs ~1.4 s per window~~ **Retracted (peekmsg,
   2026-12-12): a profiler stall, not message-lane work.** In the laptop
   profile (`local/q2-null.cpuprofile`, load 15-200) that figure is three
   single samples carrying 262-349 ms time deltas each
   (`$shared_post_queue_total_count_tid` 1 sample/297 ms, `$lock_wnd_acquire`
   1 sample/263 ms, `P.takeInput` 1 sample/349 ms): the main thread was
   descheduled and the sample landed there. Q2 calls PeekMessageA only ~2
   times per frame (470 calls in the 500-batch window). On a quiet box
   (null executor, same window) PeekMessageA is 0.26% inclusive, and 0.6%
   with the box oversubscribed 3x; lock and queue count are ~0. The real
   idle-poll cost was a 256-slot window walk in `$user_queue_nc_pending`
   (now an O(1) early-out: api_storm -26% instructions); Q2/Q3 do not move.
   Evidence `scratch/runs/20261212T0340Z-peekmsg/`.
4. Executor JS (software raster) dominates whenever it runs in-process.
5. Laptop M1 Chrome and WebKit fps before/after were not measured (laptop load
   15-200 all session). Re-run `scripts/q3-browser.cjs --threads=1` there at
   load < 8.

## M1 laptop, Chrome (2026-12-12, m1-browser)

Run `scratch/runs/20261212T0120Z-m1-browser/` (`q3q2/`, `raster/`, `summary.json`). Apple M1 laptop, Chrome 158 headful, real WebGL (ANGLE Metal), crossOriginIsolated, Threads. Before = 94ff8ce52 (f44c35444^), after = f44c35444. The two builds have the same wasm (sha 4c8d70b1), so only the JS changed. Driver: `q3-browser.cjs --threads=1`, the same route as the box run, 3 x 10 s windows per run. The arms were interleaved, with 3 reps each. Other agents shared the laptop. Every run started with 1-min load < 4, and load during the windows was 2-9 (logged per window).

| | before (f44c35444^) | after (f44c35444) |
|---|---|---|
| Quake III presents/s, median [range] | 46.8 [46.5-64.6] | 64.7 [55.6-64.9] |
| Q3 per present: wall / slice / round trip / page gap | 21.4 / 18.6 / 20.3 / 0.97 ms | 15.5 / 14.9 / 15.2 / 0.30 ms |
| Q3 Worker slices per present | 16.9 | 1.76 |
| Quake II presents/s | 79.3 [58.8-80.2] | 80.3 [78.7-80.5] |
| Q2 Worker slices per present | 14.0 | 4.0 |

- On the M1 the fix is worth +38% in Quake III. One before rep (b2, load 3.3) already reached 64.6, and the other two ran at load 5-7. The before arm is therefore sensitive to page load, and the after arm is not.
- Quake II sits at about 80/s in both arms, which looks like a game cap. The fix only lowers its slice count. The before rep b3 (58.8) ran at load about 6.
- Render drain is 1.1-1.3 ms per present. The guest slice is the whole frame cost on the M1.

### Software raster helpers (Quake III, `gl-gps=software`, M1 Chrome, current main b71dc6c51)

| | presents/s median [range] | render drain ms/present |
|---|---|---|
| tiles off (`raster-helpers=0`) | 10.5 [10.5-11.8] | 86.7 |
| default, 3 helpers (HUD "raster: tiles×3") | 22.4 [21.0-34.8] | 36.4 |

The helpers give about 2.1x on the M1. Real WebGL (64.7) is still about 3x faster than software raster with tiles.
