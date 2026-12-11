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

## What is left (ranked)

1. x86 emulation, about 70% of the guest worker: uop tier (uop-hottable's lane).
2. WAT GL front end, 19-23%. Memoize `$glg_prim`'s state/shader key per draw
   instead of per triangle; add a float-array fast path in
   `$gl_state_array_element`; for indexed draws, transform each vertex once per
   lock/draw instead of once per index.
3. Q2: `$win32_dispatch` overhead above `$handle_gpu_api` (~7%) for 20K
   immediate-mode calls per frame. A batched GL thunk path would remove it.
4. Laptop M1 Chrome and WebKit fps before/after were not measured (laptop load
   15-200 all session). Re-run `scripts/q3-browser.cjs --threads=1` there at
   load < 8.
