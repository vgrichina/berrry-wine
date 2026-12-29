## Measuring jank in the browser (`lib/perf-hud.js`)

### Automated samples

Open `?app=mspaint98&perf-stats` to collect counters without drawing the HUD.
Read `window.__winePerf.snapshot()` twice over a fixed interval. Each snapshot
is frozen. Divide the change in `presents` by elapsed seconds for guest
presents per second. The other basic counters are `uploads` and `blocks`.
`bootMs` records the first occurrence of each phase on the page's
`performance.now()` clock. A missing phase has yet to be observed.

For attribution, add `&perf-imports` for `hostImports` and `importsByName`,
or `&perf-uops` for `uops`. Either flag starts collection. Disabled probes
return `null`. The counters cover the main cooperative instance or the
guest workers and update at slice boundaries. They exclude other cooperative
instances and page-side broker calls in worker mode. The uop histogram
counts operations executed by the uop engine only. Both probes add overhead,
so leave them off when timing gameplay. Reload between workloads.

### Reading the HUD

The browser run loop is a `setTimeout(step, 0)` chain in `host.js`: each step runs a guest slice, then the worker threads, then a repaint — all on the main thread. So a dropped frame is never "rendering was slow", it is "one step held the thread too long", and the question is always *which phase*.

Turn on **FPS graph** in the `?debug` toolbar (or load `?debug&perf` to start it enabled). The overlay draws, per step, a stacked bar of `guest` / `threads` / `paint` / `other` against 16.7ms and 33ms guides, plus the rAF frame-interval line underneath. A tall bar is literally a step the browser could not interrupt; its color says who to blame.

**`PRESENT/s`, application FPS, and `page fps` are different measurements.** The page may composite at 60 while the emulated machine advances slowly. `PRESENT/s` counts explicit DirectDraw/OpenGL presents, falling back to dirty canonical-surface flushes for GDI-only programs; an application may present more than once per logical animation frame, so its own FPS counter is authoritative for gameplay speed. `M blocks/s` reports actual retired basic blocks, not requested budgets or x86 instructions. Blocks have variable cost. Always name the metric when quoting it.

`throttled%` is the share of steps where the worker budget (`maxWallMs` in `host.js`) expired with work still pending. **A high number is not automatically the bug** — measured on Blobby: 100% throttled, but quadrupling the budget *lowered* guest fps from 29 to 17 and produced 240 long tasks. It means the game loop always has work, not that the scheduler is starving it. The ceiling there is interpreter throughput, so look at what costs instructions, not at the budget.

**`?perf` does not slow the guest; `?perf-verify` does.** An app's
`perf.logicalFrame.verifier` is a second address counted through the `--count`
hit counters, which turn off block chaining and the micro-op tier for the
session. Until 2026-12-18 the HUD armed it by itself, so browser numbers taken
with the HUD open on an app that names a `verifier` in `lib/apps.js`
understate it: Disciples II's map reads 16-20 presents/s
armed and 43-51 not. Add
`?perf-verify` only to check the game-step address against its verifier, and
never quote fps from such a run. CLI `--count=` costs the same.

### Null GPU executor (every 3D API)

`?null-gpu` puts OpenGL, Glide, DirectDraw/Direct3D 2-7 (D3DIM) and D3D8/9
on the GPU stream null executor, the browser twin of `test/run.js
--null-gpu`. One API at a time takes its own parameter, each
`webgl|software|null`, and that parameter wins over `?null-gpu`:

| API | Parameter |
|---|---|
| OpenGL | `?gl-gps=` |
| Glide | `?glide-gps=` (old spelling `?glide-renderer=`) |
| DirectDraw + D3D 2-7 | `?d3dim-gps=` |
| D3D8/9 | `?d3d9-gps=` (also `none`: no executor, CreateDevice fails) |

`index.html` resolves these into `window.WineD3D` and `host.js` hands them to
`lib/host-imports.js`. The bridges live on the page in Threads mode too: the
guest Worker kicks its ring to the page, and the page opens the render
Worker's endpoint with the chosen backend (`lib/gpu-stream-render-worker.js`
accepts `null`). The toolbar's GPU select and the live switch leave a `null`
or `none` choice in place. A null bridge in the render Worker drains on
doorbells and reports no counters to the page, so read the ring's `done_seq`
to see it consume. `tools/profile-web-frames.js --null-gpu` adds the
parameter. Evidence: `scratch/runs/20261221-browser-null-gpu/`.

### Null OpenGL diagnostic

Load `?debug&perf&gl-gps=null` before launching an OpenGL game: the GPU stream
null executor validates every ring record and draws nothing. Guest CPU
execution, WAT transform/lighting and the producer's lowering stay; the
executor's rasterization and presentation go. Completed swaps still count in
`PRESENT/s`, but no new GL image appears; GDI menus may remain visible.
Compare against the same build, scene, resolution, thread mode and window
with the default (`gl-gps` unset). Exclude loading and verify gameplay
independently of the blank image; the difference is executor CPU work and
presentation, not a GPU timing measurement.

### Threads mode: where a frame's time goes

With threads on, the guest runs in a Worker and the page only orchestrates, so the HUD's `guest` bar is not the guest's CPU. The split comes from four counters, which `tools/web-hold.js` logs:

- `GuestThreadHost.sliceStats` (`lib/guest-thread-host.js`):
  - `guestMs`: time the Worker spent running x86.
  - `roundTripMs`: post to reply, which is ≥ `guestMs` (test-worker-guest asserts this).
  - `gapMs`: from a reply to the next slice post. This is page time: the page's own work and any idle wait for the event loop.
  - `rpcWaitMs`: time the Worker sat in `Atomics.wait` on page RPCs (`lib/guest-rpc.js` `stats.waitMs`).
- The render Worker's `drainMs` (`lib/gpu-stream-render-worker.js`).

Read it like this:
- If `guestMs` is near 1000 ms/s, the frame is interpreter-bound.
- If `gapMs` is large, the page or the machine is starving the loop.
- If `rpcWaitMs` is large, a host call is the bottleneck.

The CPU profiler counts `Atomics.wait` as busy, so do not read a Worker's "self time" as work.

**The main guest slice is sized by time.** `_runThreaded` in `host.js`
re-learns the block count that fills `WORKER_SLICE_TARGET_MS` (12 ms) after
each full slice. An Auto budget may grow up to `WORKER_SLICE_GROWTH` (8×) the
app's configured `stepsPerSlice`; a slice size chosen in the toolbar is a hard
cap. Every slice is a page round trip that the Worker sits idle for.

UT2003 on x86-64 Chrome at the old 100k cap made 127–196 round trips a
second, with 5.8–13.8% idle. Grown, it makes ~76, the idle falls to ~4.5%,
and the 2311-frame benchmark's median span drops 18%
([ut2003-browser-frame-20261211.md](re-notes/ut2003-browser-frame-20261211.md)).
`?null-gpu` (or one API's `?d3d9-gps=null`, `?gl-gps=null`,
`?glide-gps=null`, `?d3dim-gps=null`) works in Threads mode too, for the
same guest-only split.

Measured on Deus Ex, D3DDrv at 32-bit, 2026-12-11 (`scratch/runs/20261211T0250Z-deusex-perf/`):
- The quiet M1 (load 3–6) gives Chromium 40/31/32/24 fps on intro/menu/Training-walk/Training-turn. Playwright WebKit gives 40/31/34/23.
- The guest Worker is busy 86–96% in both browsers, with 22–40 ms of guest CPU per frame.
- `rpcWaitMs` is under 17 ms/s. The WebKit page gap is 55–106 ms/s against 24–73 in Chromium. The render drain is 190 ms/s against 85.

**WebKit render Worker: how a frame reaches the page** (Spelunky Classic, 960x720 WebGL, M1, 2026-12-12, `scratch/runs/20261212T1040Z-spel-webkit/`).
In WebKit the render Worker, not the guest, capped Spelunky's level at ~40 presents/s against 60 in Chromium. Wrapping every WebGL, executor and post call in the Worker showed where its 18–19 ms per present went:
- The ~210 draws per present cost 4–5.5 ms, and the GL calls themselves only 0.6–1.8 ms. JSC is not slow at the executor.
- The rest was presenting. The backend copied the WebGL canvas into a 2D OffscreenCanvas (7.6 ms), and postMessage of the ImageBitmap took another 3 ms.
- Dropping the copy (`WebGLBackend` option `presentationCopy: false`; the Worker transfers the WebGL canvas itself, byte-identical over 120 frames) only moved the cost. postMessage of a WebGL-backed ImageBitmap then took 8–17 ms per frame on average. Most frames take ~1 ms, with long stalls between them that grow over the session.
- That cost is not GPU work: `gl.finish` and a 1x1 `readPixels` sync before the transfer take under 1 ms, and skipping every draw or every page-side drawImage leaves postMessage just as slow. An isolated 960x720 probe posts the same bitmap in 0.3 ms, so the in-game stall is still unexplained.
- `readPixels` of the frame into a transferred buffer costs 3–5 ms in WebKit, and the page puts it with putImageData. In Chromium the bitmap post costs 0.04 ms and readPixels 2.7.

So the render Worker picks the transport per browser by timing both on live frames (`presentTransport` in `lib/gpu-stream-render-worker.js`, default `auto`): 30 bitmap frames, then 30 pixels frames, every 1800 presents, keeping the lower *mean*. `stats.presentTransport`, `presentBitmapMs`, `presentPixelsMs` and `presentMs`/`presentFrames` report it. Force one with `presentTransport` in the endpoint options or `WINE_GPS_PRESENT` on the Worker global. Chromium stays on bitmap (0.038 against 2.7 ms), and WebKit moves to pixels (17.1 against 5.5 ms). Both paths gave byte-identical 960x720 frames over 60 live presents in both browsers.

**JavaScriptCore is not the bottleneck for this workload.** The same Training walk at load 40–118 (other agents' builds) gave 4–10 fps in either browser. That is the "Safari 10 fps" report: a single-thread-bound Worker on a contended laptop.

### Streaming a real session

`?debug&perf&perf-stream` posts batched samples to `tools/dev-server.js`, which prints one line per second and can append NDJSON. Use it when someone reports jank *they* experienced — a scripted run is a different session on a different machine load:

```bash
node tools/dev-server.js --perf-log=/tmp/perf.ndjson
# then open http://127.0.0.1:8080/?debug&perf&perf-stream and play
04:24:15 ssnalq game  59fps  page 60  steps 28.0M/s  step p50 2.3 p99 3.6ms  guest 3% thr 94%  throttled 0%    ▁▂▂▁▂▂
04:24:19 ssnalq game  29fps  page 60  steps 10.5M/s  step p50 14.8 p99 21.2ms  guest 0% thr 99%  throttled 100% ▅▅▅▆▆▇
```

The example above is historical: its `steps` values were requested-budget counters,
not measured instruction throughput. Current output labels actual work `blocks`.
Throttling now also includes the main cooperative slice's elapsed-time cutoff;
individual WASM calls/native handlers remain non-preemptible.

`?perf-stream=URL` aims it elsewhere; the sink accepts cross-origin posts so the page can be served from another port.

`host.js` feeds it through `window.WinePerf.{stepBegin,mark,stepEnd}` — four `performance.now()` calls per step, and the seam is null unless the HUD is on. `window.WinePerf.snapshot()` returns the same numbers as JSON, so headless runs get real phase attribution instead of inferring it:

```bash
node tools/profile-web-frames.js --app=blobby_volley --seconds=20 --query='?debug&perf' \
  --report-eval='JSON.stringify(window.WinePerf.snapshot())'
```

**`--headful` when the number will be quoted.** Headless Chrome has no compositor surface and no display refresh to pace rAF against, so its frame intervals describe a browser nobody runs — pass `--headful` for anything presented as what the app feels like, and keep headless for pass/fail checks that only need the page to work. `--cpu-profile` is what answers "what is it spending time on" (V8 self time; resolve the `wasm-function[N]` names with `node tools/func-index.js N`), and `--guest-key=VK@atSec:holdSec` holds a guest key down *during* the sample, which is how you measure a scrolling map rather than an idle one.

**Check `uptime` before trusting any of it.** This box regularly sits at load 20-40 with several agent sessions running sweeps, and at that load the browser numbers measure the machine, not the emulator. `profile-web-frames.js` prints `loadavg` either side of every sample and flags anything above 4 for exactly this reason.

**Rule:** before adding a `console.log` to source, check that none of the above already covers it. If tracing a new primitive that isn't wrapped yet, add a `wrap(...)` entry to the `gdi` block (or the appropriate one) — that investment pays off on every future session. Source stays clean between sessions; tracing is a runtime flag, not an edit.

### WebGL executor per-draw cost (render Worker)

The GPU-stream WebGL executor (`lib/gpu-stream-webgl.js` on
`lib/gpu-backend.js`) is plain JS run per draw: Spelunky Classic makes ~217
draws per present, dx_boids ~118, Quake III ~37. Since 2026-12-12 a draw
builds no strings, arrays or closures on its hot path: the program choice is
memoized per shader (`_programMemoHit`: same layout, raster fields the key
reads, and per-slot texture/sampler identity or same-shape image), the draw
uniforms are numbered (`U`, `U_NAMES`) with a per-program value mirror
(`_u4`/`_u1`) in front of `setUniform`, blend/stencil/logic state use integer
keys and tables built once (`getExtension` once, not per draw), attribute lists
are cached per layout, 2D texture parameters per program memo, and the
backend's capability/viewport/depth/stencil/cull setters compare before they
allocate. Measure it by replaying a GPSD dump (`test/run.js
--gpu-stream-dump=F`) through the executor in a Worker on an OffscreenCanvas,
skipping draws before the timed window and timing per PRESENT record; frames
are hashed per present for the exactness check. Laptop M1, load 30-56,
4 interleaved reps, mean of the middle two rep means, ms per present base →
fix: WebKit Spelunky 3.16 → 1.34, boids 1.40 → 0.59, Quake III 0.77 → 0.54;
Chrome Spelunky 2.89 → 2.20, boids 1.40 → 1.12, Quake III neutral. Frames
were byte-identical base/fix in Chrome, WebKit and headless-gl. Scripts and
data: `scratch/runs/20261212-webgl-draw/` (`scripts/bench-browser.js`).

### Tiled software raster helpers (on by default for the software renderer)

Whenever the native software executor rasterizes (`?gl-gps=software`,
`?d3d-renderer=software`, `?d3d9-gps=software`, or the fallback when WebGL is
unavailable) the render Worker splits its raster into 64×64 tiles replayed by
itself plus helper Web Workers: 3 helpers at ≥ 6 cores, 1 at 4–5, off below 4
or without shared memory / `crossOriginIsolated` / Threads. WebGL is
unaffected. `?raster-tiles[=SIZE]` / `?raster-helpers=N` override it;
`?raster-tiles=0` or `?raster-helpers=0` turn it off (the A/B control).
Phones are unmeasured and follow the same core rule. The CLI stays off
unless `--raster-tiles`. The perf HUD shows `raster: tiles×N` when it runs
([software-raster-tiled-design.md](software-raster-tiled-design.md#default)). It
shortens the render Worker's raster pole, so it shows up as guest presents/s
only when the guest is waiting on the drain; the executor's
`stats().rasterTiles` (on the GPU-stream bridge's `device.stats`) counts
flushes and parallel flushes, and names why helpers were refused.

### Guest Worker dispatch and RPC (Threads)

In Threads mode the guest runs in a Worker and every *synchronous* host import
is a `postMessage` plus an `Atomics.wait` until the page answers
(`waitForResponse` in a Worker profile). Load `?rpc-census` and read
`wine.guestWorker.broker.stats().calls` for the per-import counts; divide by
presents (D3D) or seconds (DirectDraw/GDI) before comparing arms. The same
query makes every guest Worker keep `[calls, ms waited]` per import
(`sliceStats.rpcByName`); `tools/rpc-waits-report.js` turns two readings into
per-second rows per thread. The 2026-12-15 corpus census, what was moved into
the Worker and what is left:
[re-notes/worker-sync-rpc-census-20261215.md](re-notes/worker-sync-rpc-census-20261215.md).

What the 2026-11-27 investigation (`scratch/runs/20261127-browser-dispatch`)
found and changed:

- **Geometry reads are cached in the Worker.** `get_screen_size` and
  `get_window_client_size` share `get_window_rect`'s cache in
  `lib/guest-rpc.js` (valid until `SLOT.GEN` moves or the thread makes any
  other blocking call). A live window's WAT-recorded client rect is read
  locally and never cached, because WAT rewrites it with no host call.
  Spelunky Classic: 10.4 → 2.7 synchronous RPCs per present.
- **Constant imports never leave the Worker.** A page import marked
  `constantResult` (host-window's unarmed `check_input_token`, asked after
  every PeekMessage poll) is answered locally; `GuestThreadHost` forwards the
  marks only for a single shared import table. **`input_pump_idle` is async**
  and collapses consecutive duplicates: the page reads its flags only when it
  dequeues input, inside a `check_input` round trip, which flushes the batch
  first. An idle Heroes II map made ~4,700 of *each* per second and spent
  about half of its Worker time in `waitForResponse` (7.8-9.0 s of a 15.6 s
  profile); after, 0.13 s, and the guest's PeekMessage loop runs ~2-3x as
  many blocks a second at the same (game-paced) ~10 presents/s.
- **`$pending_entry` / `$pending_pop` are gated at the call site** on
  `$pending_armed` (with `$dao_status` for pop), exactly as 07d already did.
  Chrome inlines `$pending_entry` into `$branch_end_at`, Node does not, which
  is part of why `$branch_end_at`'s browser self time (~9%) looked so much
  larger than the CLI's (~1.6%): the same desk work is attributed differently.
  The other part is the window itself -- the CLI window was ~82% of a GM8
  pacing spin inside one uop program, so desk trips were a small share.
- **`?branch-clock` / `?block-clock`** select the budget clock in the browser
  (it could not be set at all before). `?uop-opt`'s trace cut exits, the deopt-at-RET
  exit and seam accounting compile only under the branch clock (07e; RETX
  works on both clocks since 2026-12-21), and with it
  Spelunky makes 13% fewer desk trips and ~10% less Worker CPU per GM step.
  **It is not the default**: per-app worker slice ceilings (`runSlice`) are
  in block-clock units, so on the branch clock Spelunky's slices ran ~5x
  shorter (p50 1.3 vs 6.4 ms), with 3-5x more >50 ms present gaps and no
  GM-steps/s gain. Make the ceiling clock-aware before flipping it.

## Debugging a real iPhone (`tools/ios-selftest-server.js`, `tools/ios-eval.js`, `tools/ios-lab/`)

**Chrome device emulation is not iOS and cannot reproduce the phone-only bugs.** It has no
retractable toolbars, so `vh`, `svh`, `lvh` and `dvh` are all the same number there and nothing
about the scroll-to-collapse mode can be tested in it. Safari Web Inspector over USB needs the
cable and a Mac in front of the device. So the page talks back instead:

```bash
node tools/ios-selftest-server.js --log=/tmp/diag.ndjson   # serves the repo on 0.0.0.0:8099
# on the phone: http://<lan-ip>:8099/?diag=1     (the app, instrumented)
#               http://<lan-ip>:8099/tools/ios-lab/   (the lab, no emulator in it)
node tools/ios-eval.js 'innerHeight'                       # a REPL into whatever page is open
```

- `lib/phone-diag.js` is inert without `?diag`. With it, the page posts a snapshot twice a second
  and the server prints one line per *change* — verdict, plus `AUDIO` (context state, whether the
  clock is moving, analyser RMS, `navigator.audioSession.type`) and `SCROLL` (document vs viewport
  height, scrollY, touchmove count, and an `elementFromPoint` hit test on the swipe strip).
- `tools/ios-lab/` is four one-file pages with no emulator in them, each isolating one hypothesis:
  A plain document, B an invisible `200svh` spacer, C the app's exact shape (fixed full-viewport
  panel that eats touches + a swipe strip), D an inner scroller as the known-negative control.
  C's shape is query-driven (`?spacer=dvh|svh&gutter=N&right=N&autohide=0`) so one page A/Bs two
  layouts on the device without an edit. Each page names itself in the log.
- `tools/ios-eval.js` posts an expression, the page evals it and posts the answer back, and the
  server holds the HTTP response open so the shell command prints what the device said. This is
  how a candidate fix gets tried on the phone before it is written into `index.html`.
- `test/test-web-ios-lab.js` only checks the lab pages *load* — a page that throws halfway through
  its setup still shows a readout and still reports, which is worse than no reading at all.

**The unit matters and is the bug we already hit:** `dvh` is the *dynamic* viewport and tracks the
toolbars as they move, so a `dvh`-sized spacer grows mid-gesture and the scroll target runs away
from the finger. `svh` (bars visible) and `lvh` (bars retracted) are constants. Size overflow in
`svh`; test "are the bars down?" as `innerHeight >= 100lvh - 8`.
# Asset cache diagnostics

With `?debug`, asset fetches log `[asset-cache]` response metadata: path (without
query parameters), method, requested range, HTTP status, Cache-Control, ETag,
Content-Range, Content-Length, CDN cache status, and Age. This covers whole-file,
split-part, and range-provider requests without consuming response bodies or
changing fetch cache policy.

`browserCache: unknown: service worker hides cache attribution` means the page
cannot determine whether the worker's underlying fetch used the browser cache.
It does not mean caching is disabled. `cdnCache: HIT` describes the CDN response,
not a browser cache hit; headers themselves can also come from cached responses.
The logged Content-Length is response size, not proof of network bytes transferred.
Normal mode emits no asset-cache diagnostics.

## Native 16-bit textures: measured, not worth it (2026-12-19)

The producers widen every texture to RGBA8. Keeping 565, 1555 and 4444 as
RGB565, RGB5_A1 and RGBA4 was benchmarked by replaying real upload sequences
(convert, arena copy, upload, one small draw) on an M1. Milliseconds per frame
that uploads, 32-bit then 16-bit; run `scratch/runs/20261219-tex16-play/`:

| Sequence | Uploads per such frame | Chrome | Firefox | WebKit |
|---|---|---|---|---|
| Midtown Madness race | 33 | 2.55 / 2.51 | 2.56 / 2.42 | 4.66 / 4.62 |
| Forsaken, Volcano level | 28 | 2.51 / 2.53 | 2.89 / 2.87 | 4.95 / 4.99 |
| Carmageddon 2 race | 3.6 | 0.47 / 0.45 | 0.52 / 0.44 | 0.39 / 0.37 |
| Diablo II rat fight | 7 | 0.80 / 0.78 | 0.98 / 0.77 | 0.77 / 0.75 |
| Expendable, mission running, player not joined | 1 | 0.37 / 0.35 | 0.45 / 0.38 | 0.27 / 0.26 |
| Driver, recorded demonstration drive | 2 | 0.71 / 0.60 | 1.46 / 0.77 | 0.59 / 0.46 |

Need for Speed III's race uploads are almost all 8-bit palettes. Rollcage's race
was not reached; Re-Volt, Tony Hawk 2 and Darkstone were not tried in play.
Intro, menu and loading sequences gave the same verdict
(`scratch/runs/20261219-tex16-games/`).

Small uploads cost per call, not per byte. Midtown re-sent its HUD text and
gauges and Forsaken its 8x8 glyphs every frame: over 99% of both games' uploads
repeated an image already sent. Since the keyed sprite cache
([gpu-stream-v2.md](gpu-stream-v2.md)) they are reused. The same replay, source
hash included, before and after (ms per frame, run `20261219-tex-reuse`):

| Sequence | Chrome | Firefox | WebKit |
|---|---|---|---|
| Midtown Madness race | 2.61 / 0.46 | 2.59 / 0.48 | 4.86 / 0.35 |
| Forsaken, Volcano level | 3.10 / 0.39 | 2.85 / 0.38 | 5.59 / 0.31 |
