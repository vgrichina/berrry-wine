# Quake III WebGL on a real GPU: where the time goes (2026-12-10)

Evidence: `scratch/runs/20261210T1820Z-q3-webgl/` (driver
`scripts/q3-browser.cjs`, profiles, per-window JSON, `ab/` interleaved A/B,
`result.json`). Machine: this M1 laptop, headful Chrome 158, muted, WebGL
renderer **ANGLE (Apple, ANGLE Metal Renderer: Apple M1)** (not SwiftShader),
`crossOriginIsolated`, Threads mode (`&threads`), route `quake3_demo
+spmap q3dm1` with `?debug&perf&perf-stream`, W held and the view turned
left/right every 700 ms. Every window is 10 s at gameplay.

**Load caveat.** Other agents kept this laptop at load 20-36 for the profile
runs and 34-111 for the A/B. No number here was taken at load < 10, so the
absolute presents/s are low-confidence smoke data; the per-frame call counts
and the profile shares are the solid part.

## Verdict

Off SwiftShader, the present copy is not a cost: `drawImage` is 3 per present
and about 13 ms per 10 s on the page. Quake III in the browser is bound by
**one thread, the guest worker**, which is 86-88% busy. The render worker is
4.5% busy and the page 13%, and there are 0 readbacks.

Before the fix, a quarter of the guest worker was the WAT GL front end, and
the reason was Quake III's draw path. `r_primitives 0` picks
`glDrawElements` only if `GL_EXT_compiled_vertex_array` is advertised
(`qglLockArraysEXT != NULL`). We advertised only `GL_ARB_multitexture`, so it
used `R_DrawStripElements`: one x86 `glArrayElement` call per index plus a
`glBegin`/`glEnd` per strip. That meant 4,000-12,000 GL API calls per frame,
each going thunk → `$win32_dispatch` → `$handle_gpu_api` →
`$gl_wat_encode_call_locked` → `$gl_state_intercept`, plus one span (packed
draw) per strip.

## Time split (guest worker is the bottleneck)

CDP sampling at 250 µs, page plus both workers, one profile window each.
Categories come from `scripts/cpuprof-cat.js` with `build/watx-facts.json`.

| thread / bucket | base 2bd2ae32b (load ~36) | CVA fix (load ~20) |
|---|---|---|
| **guest worker busy** | **87.6%** (8843 ms / 10 s) | **85.9%** (8685 ms) |
| ├ x86 emulation (uop tier, threaded code) | 67.2% | 77.0% |
| ├ GL front end + GPS encode (WAT) | 24.5% | 14.9% |
| ├ Win32 API handlers | 2.3% | 0.7% |
| └ worker RPC / postMessage / Atomics / GPS transport JS | 5.5% | 6.4% |
| `$handle_gpu_api` inclusive (% of guest wall) | 19.8% | 12.1% |
| `$gl_finish_immediate` (WAT T&L, `gl_sw_draw`) inclusive | 11.3% | 7.1% |
| **guest-worker ms per present** | **50 ms** (177 presents) | **34 ms** (256 presents) |
| **render worker busy** (WebGL executor + WebGL API + GPS transport) | 4.5% | 4.6% |
| **page busy** (worker RPC 20%, perf HUD 13%, host.js 11%, drawImage ~1%) | 13.0% | 12.9% |
| readbacks | 0 | 0 |

The GPU process and compositing are not visible to CDP sampling. The page
holds 60 fps and its `present` phase is about 3 ms per 10 s, so nothing waits
on compositing.

## GL traffic per presented frame

From `gl_wat_stat_*` in the guest worker and the WebGL prototype wrappers in
the counts window:

| per present | base | CVA fix |
|---|---|---|
| GL API calls into WAT (`gl_wat_stat_calls`) | 4,178-12,149 | 548-1,163 |
| spans (packed draws) | 593-1,676 | 41-87 |
| `gl.drawArrays` (render worker) | 59.7 | 29.8 |
| `gl.bufferData` | 58.7 | 28.8 |
| `gl.bindTexture` | 72.7 | 37.3 |
| `gl.uniform4fv` | 31.6 | 9.6 |
| `gl.useProgram` | 26.6 | 17.6 |
| `gl.isContextLost` / `gl.getExtension` | 143 / 24.5 | 77 / 15.6 |
| page `postMessage` (Worker + MessagePort) | 40 | 33 |

The executor still calls `isContextLost` about 2.5 times and `getExtension`
once per draw. That is redundant, but the render worker is under 5% busy, so it
is not worth chasing until the guest worker stops being the ceiling.

## The fix: EXT_compiled_vertex_array in WAT

- `src/01-header.wat`: GL_EXTENSIONS is now `GL_ARB_multitexture GL_EXT_compiled_vertex_array`.
- `src/09a8e-gl-state.wat`: real `glLockArraysEXT`/`glUnlockArraysEXT`. They
  implement the spec's errors: `INVALID_VALUE` for first<0 or count<=0, and
  `INVALID_OPERATION` inside Begin/End, on a double lock, or on an unlock
  without a lock. The lock range is per-context client state (state slot
  offsets 392/396, slot grown to 400 bytes) and can be queried through
  `ARRAY_ELEMENT_LOCK_FIRST/COUNT_EXT` (0x81A8/0x81A9). The calls are not
  compiled into display lists. The lock caches nothing: `glDrawElements`
  already walks the arrays in WAT in one call, so locking needs no snapshot,
  and data changed while locked is read fresh (the test checks this).
- `api_table.json` handler fields, `tools/gen_dispatch.js` native list,
  regenerated dispatch table.
- `test/test-gl-compiled-vertex-array.js` covers the extension string, both
  lookup routes, the state, the errors, GL_COMPILE, stdcall cleanup, and
  identical pixels for the glArrayElement path against locked and unlocked
  `glDrawElements`.

With the fix, Quake III takes `glDrawElements` per surface. It makes about
8x fewer GL calls and 15x fewer spans per frame, the GL front end's share
falls 24.5% → 14.9%, and guest-worker time per frame falls about 30%.

Frame identity: the software rasterizer produces byte-identical pixels for the
strip path and the `glDrawElements` path on the same mesh (unit test). The
browser start/end screenshots of both arms (`base-thr-prof1/`,
`fix-thr-prof1/`) show the same q3dm1 scene with the same lighting and HUD.
In both, the bot has already fragged the player, so the windows mix live
movement with the scoreboard/respawn state; this is a limit of the route, not
of either arm. Gameplay
under live input is not deterministic, so whole-frame hashes across the two
arms are not comparable, and a deterministic headless hash at q3dm1 needed
about 5 minutes per arm at the box's load, which was not run.

## A/B, interleaved, headful Chrome, Threads (presents/s, page fps 60 throughout)

Runs are in `ab/<app>-<arm>-<n>/`. Base and fix alternate, each run is three
10 s windows after a 75 s load wait, and the 1-min load is recorded at each
run start. Windows still in level load (<5 presents/s) are dropped. The page
held 57.8-60 fps in every window.

| app | arm | 1-min load at start | gameplay windows, presents/s | mean | median |
|---|---|---|---|---|---|
| Quake III | base | 89, 98, 34 | 20.7 15.9 10.0 · 20.3 23.0 · 14.7 17.7 20.7 | **17.9** | 19.0 |
| Quake III | fix | 111, 45 | 18.7 30.4 · 19.5 23.8 29.2 | **24.3** | 23.8 |
| Quake III (profile runs) | base / fix | 36 / 21 | 19.3 17.0 21.8 / 25.3 24.5 23.4 | 19.4 / 24.4 | |
| Quake II `+map demo1` | base | 93, 49 | 45.3 43.2 41.4 · 33.5 37.1 42.7 | 40.5 | |
| Quake II `+map demo1` | fix | 50, 44 | 42.2 42.8 38.6 · 51.8 52.7 53.1 | 46.8 | |

Quake III gains about +30% presents/s and about -30% guest-worker time per
frame. The third fix run timed out twice in page navigation, at load 40-53
(`ab/quake3_demo-fix-3*`).

Quake II is unaffected, as expected. Its GL traffic is the same in both arms
(about 6,500-7,450 calls and 400-465 spans per present), because Quake II
locks arrays only under `gl_vertex_arrays 1`, which is off by default. Its
spread of 33-53 is laptop load; Q2 measured 75-80 on this laptop in a quieter
hour (`quake2-where-time-goes-20261210.md`).

**Safari:** not measured. `safaridriver` is installed (Safari 26.4), but
"Allow Remote Automation" is off (`com.apple.Safari AllowRemoteAutomation`
unset), and turning it on needs the owner's Develop-menu toggle.

## What is left

The ceiling is now x86 emulation of the engine itself: 77% of a fully busy
guest worker, about 4.5-5M blocks/s at gameplay against 12-25M during load,
with `uop_fast` the biggest single function. That is CPU-tier work, not GL
glue. In the GL front end, the next cost is `$gl_finish_immediate` /
`$gl_sw_draw` (7%), the WAT T&L of every vertex.
