# UT2003 browser frame: where a presented frame goes (2026-12-11, ut2003-browser)

`ut2003_demo` in headful Chrome with Threads, measured end to end. The question
was what a browser frame waits on beyond the guest CPU profile in
[ut2003-where-time-goes-20261211.md](ut2003-where-time-goes-20261211.md).

Evidence: `scratch/runs/20261211T1800Z-ut2003-browser/` (`result.json`).

## Route

The route is the demo's own botmatch benchmark, the same command line as the
CLI fixed-work route (DM-Antalus, 12 bots, attract camera, `-benchmark
-seconds=77`). It is loaded through `index.html?app=ut2003_demo&perf&app-args=…`
with Threads on and the GPU stream null executor (`&d3d9-gps=null`; the
render Worker validates and counts records but draws nothing). This isolates
the guest and scheduler side from WebGL.

The benchmark renders **2311 frames in every run**, so the time from the
window title `(Running)` to `(Exiting)` is a fixed-work number.

The runs were on Boat box bx_wukabxtk: 4 vCPU x86-64, Chrome 151 headful under
Xvfb, `--mute-audio`, at load ≤1.7 with one browser. The sampler is
`ut-bench-web.js` in the run dir. Every 10 s it reads `tools/web-hold.js`
`workerTime()` (the guest Worker's `sliceStats`, the render drain and
WinePerf) and per-OS-thread CPU from `/proc`. One run also took a 6 s CDP
trace and `?rpc-census`.

The M1 laptop was at load 185–205 all session, so it gave no browser numbers.

## Per presented frame (control, gameplay samples)

| | ms per frame |
|---|---:|
| guest main Worker inside slices (x86 work; includes RPC waits) | 81–115 |
| … of which waiting on synchronous host RPCs | 0.5–1.8 |
| slice message round trip beyond the slice (post + reply delivery) | 3.5–12.9 |
| page gap between a reply and the next slice post | 1.5–5.6 |
| render Worker drain (null executor; WebGL on M1 was 2–10 ms/present) | ~0 |
| GC on the guest Worker (CDP trace) | 0.3 |

In other words, **86–134 ms of wall per frame (7.5–11.6 fps)**. The guest
Worker is idle 5.8–13.8% of it, waiting on the page. The ranges are six
control runs; the box state moved them (table below).

The page main thread is 20–25% busy (CDP: compositor `Commit`, the `perf`
HUD's rAF and `HandlePostMessage`). That busy time is what stretches each
round trip. The Worker for guest thread 1 shows ~88% "busy" in the trace, but
it uses only 3–4% CPU in `/proc`: it is parked in `Atomics.wait` on local
Sleeps. **The two guest threads are not serialized, and the main thread is
never blocked on thread 1.** Slice ends are budget ends (`ends["0"]`
≥ 95%).

### Host RPCs in gameplay (`?rpc-census`, 40 frames)

| import | per frame |
|---|---:|
| `get_window_info` | 2.9 |
| `wall_clock` | 1 |
| `di_mouse_receipt` | 1 |
| `get_mouse_buttons_live` | 1 |
| `input_pump_idle` (async) | 1 |

That is ~6 synchronous RPCs per frame at ~0.35 ms each. There is no per-call
GetTickCount / QueryPerformanceCounter / timeGetTime RPC, because the clock is
published to the Worker. The 170 K `fs_seek_result` / `fs_read_file_result`
calls are all from loading.

### D3D per frame

- 0 readbacks, 0 GPS syncs.
- 107–155 buffer/texture uploads per frame in the window.
- The D3D8 call mix is in the where-time-goes note (261 DrawIndexedPrimitive
  → 25.5 merged GPS draws, ~164 KB uploaded per present on M1).

The front end is ~1% of guest CPU.

## Browser vs Node MIPS (same box)

- Browser guest Worker, control: **14.8–20.9 M blocks per slice-second**,
  13.7–15.8 M blocks per wall second in the first runs. Patched: 19.4–20.0
  M blocks per slice-second.
- `node test/run.js` on the same box and route (`--d3d9-gps=null`,
  cpu-windows of 400 M blocks): **13.3–17.5 M blocks/s** in user CPU time,
  16.7 M blocks/s over the whole run.

The wasm itself runs at Node parity in Chrome. There is no browser-only engine
slowdown: GC is 0.3 ms/frame, and there was no tier-up gap, trace flag or SAB
polling cost. What the browser added was the idle round trips. They come from
a **100 K-block cap on the main Worker slice**: at UT2003's block cost that is
5–8 ms, i.e. 127–196 page round trips a second.

## Fix: worker slices are sized by time (host.js)

`_runThreaded` already re-learned the block count that fills 12 ms after every
full slice. But it clamped that count to the app's configured `stepsPerSlice`
(the cooperative-era 100 K default), so on a fast machine the time target
never applied. Now an Auto budget may grow up to 8× the configured count
(`WORKER_SLICE_GROWTH`) to reach `WORKER_SLICE_TARGET_MS`. A slice size
chosen in the debug toolbar is still a hard cap (`stepsPerSliceFixed`), and
input-burst slices stay at 1 K.

### Measured (box, fixed work: the 2311-frame benchmark span)

Arms were interleaved in two batches. In batch 2, `/proc/stat` steal was
0.0–0.4% for every run. `ab-summary.txt` in the run dir has every column.

| arm | span s | ms/frame: slice / round trip / gap | Worker idle | slices/s | M blocks per slice-s | page main CPU |
|---|---:|---|---:|---:|---:|---:|
| control web2 | 252.8 | 96.3 / 7.5 / 3.3 | 10.1% | 155 | 17.3 | 20% |
| control C1 | 308.1 | 115.2 / 12.9 / 5.6 | 13.8% | 127 | 14.8 | 27% |
| control C2 | 284.6 | 108.4 / 10.8 / 4.8 | 12.5% | 136 | 15.5 | 25% |
| control C3 | 199.9 | 81.3 / 3.5 / 1.5 | 5.8% | 196 | 20.9 | 13% |
| control C4 | 236.4 | 93.9 / 6.3 / 2.6 | 8.7% | 164 | 18.1 | 17% |
| control C5 | 270.3 | 102.4 / 9.0 / 4.0 | 11.3% | 144 | 16.3 | 22% |
| patched P1 | 213.2 | 86.5 / 2.9 / 1.4 | 4.7% | 76 | 19.4 | 15% |
| patched P2 | 368.7 | 137.4 / 15.2 / 6.3 | 13.6% | 68 | 12.2 | 33% |
| patched P3 | 205.7 | 84.7 / 2.3 / 1.1 | 3.9% | 77 | 20.0 | 13% |
| patched P4 | 209.4 | 87.2 / 2.9 / 1.4 | 4.7% | 76 | 19.4 | 15% |
| patched P5 | 218.5 | 87.1 / 2.8 / 1.4 | 4.6% | 76 | 19.4 | 15% |

- **Median span: 261.6 s for control and 213.2 s patched (−18%).** Within
  batch 2 alone the medians are 236.4 s and 209.4 s (−11%).
- Slices fall from 127–196 a second to 68–77. Worker idle falls from
  5.8–13.8% to 3.9–4.7%.
- Control is bimodal and noisy (200–308 s). Patched is tight (205–219 s),
  except P2, which ran during the first batch's slow period (C1 and C2 were
  slow too).
- The control's own in-slice rate moves with how busy the page main thread
  is: 20.9 M blocks per slice-second at 13% main CPU, 14.8 at 27%. So the
  round trips cost more than their idle time. The best control run, C3,
  matched the patched runs.
- So the honest reading is: the patch removes half the round trips and with
  them most of the variance. On a quiet page it is worth a few percent; on a
  busy one, up to ~20%.

The wasm module did not change (JS scheduler only), so no native disassembly
was taken. Tests: `test/test-worker-input-slice-wake.js` passes the full
compiled-guest run on the box, with new growth / cap / hard-cap assertions,
and `test/test-browser-worker-run-slice.js` passes.

`?d3d9-gps=null` / `?gl-gps=null` now also work with Threads. The render
Worker builds the same `NullExecutor` the page-local route uses (it used to
throw "Unknown GPU stream renderer").

## Left

- With the idle gone, the browser frame is the guest CPU frame. Further
  speed comes from the guest-side levers in the where-time-goes note:
  1. hot-table thrash and repeat compiles (uop-hottable lane)
  2. the remaining threaded x87, ~10.8%
  3. ESP-relative icalls and SSE packed forms in the tier
- M1 numbers are owed when the laptop is quiet: browser vs `node test/run.js`
  on the same route, plus a WebGL (not null) run.

## M1 laptop, Chrome with real WebGL (2026-12-12, m1-browser)

Run `scratch/runs/20261212T0120Z-m1-browser/ut2003/` (`ab-summary.txt`, per-run dirs). Apple M1, Chrome 158 headful, ANGLE Metal (not the null executor), Threads. The route is the same 2311-frame botmatch benchmark span. Before = ef0de6e3c (75fc7fcfb^), after = 75fc7fcfb. Both builds have the same wasm (7c4477ae). 4 reps per arm, interleaved. Load is the 1-min average during the run (other agents shared the laptop).

| rep | before s (load) | after s (load) |
|---|---|---|
| 1 | 353.0 (3.4-6) | 279.4 (3-9) |
| 2 | 304.2 (spike to 15-24, contaminated) | 276.2 (2-5) |
| 3 | 315.7 (3-6) | 292.1 (2-5) |
| 4 | 251.1 (1-2) | 250.8 (1-2) |

- Fixed work, medians: before 310.0 s (315.7 without b2), after 277.8 s [250.8-292.1]. That is -10% to -12%.
- On a quiet laptop (rep 4, load about 1.5) the two arms are equal. At load 3-6 the after arm is 7-21% faster. This matches the box conclusion: the fix removes round trips, and that only pays when the page or the machine is busy.
- Worker slices per second drop from 114-157 to 79-80. Worker idle drops from 2.6% to 1.2-1.7%.
- A first after run was cut off at 480 s by a load spike to 34-38. It is kept as `ut2003/x-a1-truncated-loadspike` and not counted.
