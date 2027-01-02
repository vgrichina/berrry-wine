# Release performance suite

One command measures a candidate build against the previous release on one quiet
benchmark box, in well under ten minutes, and records the result where its history
is visible:

```sh
BOX_TOKEN_FILE=~/.ascii-box-token \
  node tools/perf-suite.js --box=bx_ID --baseline=origin/release/2026-11-25 --candidate=origin/main [--publish] [--issues]
```

`tools/perf-suite.js` hands any invocation that starts with `--` to
`tools/perf-release-suite.js`. Its subcommands (`run`, `validate`, ...) are still
the separate replay/recipe protocol described in that file's header.

| Piece | File |
|---|---|
| Entry point (laptop): box, sync, builds, plan, analysis, publish | `tools/perf-release-suite.js` |
| Box runner: N parallel lanes, one JSON row per job | `tools/perf-release-runner.js` |
| Workload definitions (routes, windows) | `tools/perf-release-workloads.json` |
| Analysis, markdown, history, SVG charts (pure) | `tools/perf-release-report.js`, tested by `test/test-perf-release-report.js` |
| Micro group: synthetic x86 hot loops plus two Win32 synthetic PEs | `tools/perf-micro.js`, CI tripwire `test/test-perf-micro.js` |
| perf counting window from inside the process | `tools/perf-window.cjs`, `tools/perf-window-preload.cjs` |

## What it measures

Every game workload is `test/run.js` with a fixed `--input` route under
`--branch-clock`. Each build therefore executes the same guest work in a fixed
batch window `A..B`, for example Heroes II batches 2000..5000. The process runs as

```
perf stat --delay=-1 --control=fifo:CTL,ACK -e instructions:u,cycles:u,branch-misses:u,task-clock -- node --require tools/perf-window-preload.cjs test/run.js ... --cpu-window=A:B
```

The preload hooks the two `process.cpuUsage()` calls that `--cpu-window` already
makes at the tops of batches A and B. It switches the counters on and off there,
so boot is never counted. Each perf command waits for perf's ack. No line of
`test/run.js` changes, so the same harness measures a build from any 2026-11
release onward.

**Primary metric: native instructions retired (`instructions:u`) in the window.**
- Counts tend to vary less with load than timings, but scheduling and background
  compilation can change which instructions run inside the window.
- Regression: delta > max(1%, 2 x band). The band is the larger rep-to-rep
  spread, max-min over median, of either build.

**Secondary metric: `task-clock` CPU ms in the same window, all threads.** It
moves with box load and with co-scheduled lanes. Regression: delta > max(3%,
2 x band). Read it as a cross-check, never as the verdict.

**Deterministic emulator counters**, recorded per row:
- guest blocks retired in the window (from `--cpu-window`);
- API calls;
- presents;
- the end-frame SHA-256 at batch B+1.

**Correctness.** A series is **void**, and no delta is claimed, if:
- its own reps disagree on frame, API calls, blocks or micro checksum (the work was
  not fixed); or
- the candidate's output differs from the baseline's (the builds did different
  work); or
- a rep failed.

Per-build values of a series that is void only because the output changed still
enter the history.

**Startup** rows count the whole process to batch 60: Node start, wasm compile,
PE load and first paint. There is no window.

### Micro group

`tools/perf-micro.js` runs tiny hand-encoded x86 loops straight on a
`wine-assembly.wasm` instance. It needs no game files and no Win32. It reports,
per guest x86 instruction:
- handler **dispatches** and **block entries**, both deterministic;
- **native instructions** retired, under perf;
- wall **ns**.

Each loop also produces a **checksum** of the guest state it leaves, so a build
that gets faster by computing the wrong answer fails.

| Shape | What it covers |
|---|---|
| `alu_flags` | add/adc/sub/sbb/imul/shl/rol/test/setcc |
| `branchy` | data-dependent CMP/TEST + Jcc on an LCG |
| `call_ret` | direct CALL/RET and `call [table+idx*4]` |
| `mem_direct` | load/add/store over 1 MB in the direct g2w window |
| `mem_sparse` | the same over `guest_map_alloc` memory (sparse translation) |
| `rep_string` | REP MOVSD + REP STOSD, 4 KB each |
| `x87_chain` | FLD m80, FMUL/FDIV/FADD m64, FSQRT, FSTP, FILD/FISTP |
| `mmx` | MOVQ, PADDW, PMADDWD, PADDD, MOVQ store |
| `sse` | MOVAPS, MULPS, ADDPS |
| `smc` | patch an imm8 in the callee every iteration: invalidate and re-decode |
| `page_walk` | 128 code pages chained by JMP: block entry and code-page lookup |

The micro group also runs:
- two synthetic Win32 PEs, measured like games: `api_storm`
  (GetTickCount + PeekMessageA) and `thread_pingpong` (two threads trading
  auto-reset events);
- the checkout's own primitive benchmarks, CPU only: `tools/bench-raster.js`
  (software D3D9 quad: setup, 8-op pixel shader, bilinear) and
  `tools/bench-gdi-blit.js`.

`test/test-perf-micro.js` runs in the ordinary unit tier, so on every push. It
gates only on correctness (check and checksum against
`tools/perf-micro-expect.json`) and on dispatches/blocks per instruction, at
+25% + 0.05. It is a tripwire for a tier silently switching off, not a benchmark.
Hardware counters and time are printed only. After an intended change, refresh the
expectations with `node test/test-perf-micro.js --update`.

## Workloads and budget

| workload | what | window (batches) | job wall, baseline / candidate |
|---|---|---|---|
| heroes2 | Heroes II adventure map (GDI, 8bpp) | 2000..5000 | 9.8 s / 9.0 s |
| moorhuhn | Moorhuhn shooting round (DirectDraw) | 800..5900 | 46.9 s / 7.4 s |
| castle_gm5 | GameMaker 5 (Delphi runner) platformer level 1-1 | 4600..4900 | 1.2 s / 29.3 s |
| jazz2 | Jazz Jackrabbit 2 level (MMX blitters) | 14500..25000 | 54.7 s / 31.4 s |
| quake2_soft | Quake II demo1, software renderer, walking/firing | 1200..2400 | 17.5 s / 12.4 s |
| starcraft | StarCraft Terran mission 1 (Tips dialog over live map) | 4800..5300 | 57.5 s / 55.3 s |
| heroes3 | Heroes III adventure-map minimap drag (Miles audio thread) | 1945..2445 | 28.4 s / 27.0 s |
| startup_notepad | notepad.exe boot to its first painted window (whole process: node + wasm compile + PE load) | whole run to batch 60 | 0.5 s / 0.4 s |
| startup_calc | calc.exe boot to its first painted window (whole process) | whole run to batch 60 | 0.4 s / 0.5 s |
| micro | tools/perf-micro.js synthetic x86 hot loops (one row per shape) | whole tool run | 7.0 s / 7.0 s |
| api_storm | synthetic PE: GetTickCount + PeekMessageA loop (Win32 dispatch cost per API call) | 50..2000 | 0.9 s / 2.5 s |
| thread_pingpong | synthetic PE: two threads ping-pong auto-reset events (thread switch per round trip) | 50..4000 | 0.8 s / 1.0 s |
| raster | software D3D9 rasterizer, one 640x480 quad: sliver (setup only), flat8 (8-op pixel shader VM), bilinear (texture sampling) | whole tool run | 8.3 s / 8.0 s |
| gdi_blit | WAT GDI rasterizer BitBlt/StretchBlt paths, 800x600 | whole tool run | 7.8 s / 8.2 s |

Sum of job wall over all 56 jobs: 14.7 lane-minutes.

Timeline of the headline run (2026-11-25 vs main, `--reps=2 --lanes=4`): file sync 5 s (rsync, nothing changed),
box prep + building the new main commit 33 s, 56 jobs on 4 lanes 233 s, analysis + publish ~35 s: **5.1 min wall** by the suite's clock and 5.7 min
by `time` including the laptop-side git fetch. When both builds are new, add one ~20-40 s build (the two build in parallel). A first
run on a fresh box also pays the clone, `npm install`, and the game-file upload (294 MB; upload-bound, minutes on a home uplink).

Dropped, with reasons:
- **Spelunky Classic**: a source-pinned software-rendered tutorial run now
  reaches terrain/HUD and player movement, with a live music thread and
  changing PCM over batches 29400..29800. See the [2026-12-15 live mixer
  census](re-notes/spelunky-classic.md#supersound-live-mixer-census-and-exactness-boundary-2026-12-15-worker6364).
  That run establishes gameplay and thread activity; it supplies no measured
  instruction or CPU-time window. Release-suite inclusion still needs an exact
  replay and measured gameplay workload. The mixer investigation also found a
  threaded/uop NaN payload mismatch, so it landed no optimization.
- **Crusaders of Might and Magic**: no recorded route; the level load is
  about 240k batches.
- **GTA III**: registered locally as `gta3` (portable 1.0), but the complete
  `test/binaries/candidates/gta3/portable-1.0/` tree is absent on this box;
  registered CLI launch fails before the guest on its missing `gta3.exe`.
  Full-tree/CD-audio manifest generation and software D3D selection are
  prepared. The two present-keyed logo presses await media calibration.
  Prior gameplay is documented in [the GTA note](re-notes/gta3.md), but no
  current fixed-work route, CPU window, timing, capture or seal was produced.
  `scratch/perf-suite/gta3/recipe.json` records preparation only; GTA remains
  excluded from measured suite workloads pending fixture sync and route verification.
- **Quake II/III active tools**: 84-112 s windows. `quake2_soft` covers Quake II
  in budget.
- **VLAN packet cost**: only a headful two-browser harness exists. The headless
  test is spin-paced, so its CPU measures nothing.

A route's batch numbers mean something only at its batch size and clock. Routes
come from `scratch/runs/20261130-bench-more-apps/routes-all.json`, and Heroes
III's from `scratch/runs/20261210T0500Z-h3-profile`. Windows were shortened to
5-10 s of CPU on the box. Instructions do not need long windows; CPU would, which
is one more reason it is secondary.

### Clock

Every `gameplay` and `intro` workload names its guest clock in `args`
(`--tick-ms-per-batch=N`, or `--clock=...` for builds that know it); the suite
refuses to start otherwise (`validateWorkloads` in
`tools/perf-release-report.js`, tested by `test/test-perf-release-report.js`).
Without one, `test/run.js` picks its default, and that default changed on
2026-11-10 (5d02d4d2e: batch clock -> 5000 blocks/s service clock). The same
StarCraft build then did different work per game step (+79% native
instructions per step, different data digest and µop op mix), so every row
across that date compared two workloads under one name
(`docs/re-notes/starcraft-shareware.md`, 2026-12-10). The games that had no
clock now pin `--tick-ms-per-batch=200`, the pre-11-10 default, which every
release understands. A changed definition (args, route, window, pin) starts a
new series: `history()` drops points measured under an older definition.

### Step-pinned windows (cross-release comparability)

A batch is emulator time: a build that parks a spin or boots differently
reaches a different game state at batch `A`. That is why most game rows are
void before 11-25. A workload with `"pin": {addr, start, frames, maxBatches}`
(usually a `_steps` twin with `"from": <base id>`, reusing the base route)
is measured over the game's own steps instead:
- `tools/perf-window-preload.cjs` (`PERF_PIN=`) arms the decoder's step marker
  at `addr` (`lib/apps.js` `perf.logicalFrame`) on every instance and opens and
  closes perf at steps `start` and `start+frames`. It needs no run.js change
  and works on every release since 2026-10-05.
- The primary metric is native instructions per counted step.
- Rows are **exact** (equal guest branches over the window), **equivalent**
  (within 5%), or void.

Every workload carries a `class`: `gameplay`, `intro`, `startup` or `micro`.
Design, evidence and migration: [perf-comparable-design.md](perf-comparable-design.md).

### Same-build A/B (runtime switches)

To measure a runtime switch rather than a commit, give both roles the same
commit and the flags per role:

```sh
node tools/perf-suite.js --box=bx_ID --baseline=SHA --candidate=SHA --variant=null --reps=3
node tools/perf-suite.js --box=bx_ID --baseline=SHA --candidate=SHA --candidate-args="--no-fold=rle-run" --reps=3
```

- `--variant=NAME` picks a preset (`VARIANTS` in `tools/perf-release-suite.js`).
  `null` (identical flags) is the noise arm: run it alongside every A/B. The
  fold presets used for docs/uop-tier-design.md §35 (`x87-folds`, `no-copy64`)
  went with the folds they switched.
- `--baseline-args` / `--candidate-args` append `test/run.js` flags to that
  role's game and startup jobs; `--baseline-set` / `--candidate-set` pass
  `perf-micro.js --set=export:value,...` to the micro group, which calls those
  exports after load and refuses one the build does not have. The micro group
  runs the threaded tier only (`$uop_enabled` is 0 in a raw instance), so it
  measures what a fold does to threaded code, not what reaches the µop tier.
- A variant also runs the workloads marked `"extra": true` (`mcm`,
  `ut2003`): x87- and MMX-heavy apps outside the release set (the fold targets of uop-tier-design.md §35). Name them in
  `--workloads` to include them without a variant.
- The commit is built once. A run with role flags is never `--publish`ed:
  perf-history is one point per build.
- Identity still voids a series: a switch that changes the end frame or API
  counts is a correctness finding, not a speed one.

## Speed

- **Builds are cached** on the box per commit (`~/perf-suite/builds/<sha>`) and
  reused forever, so a release is built once.
- **Game files** are rsynced to `~/perf-suite/files` from this machine's
  `test/binaries`, using exactly the files `tools/app-files-feed.js list` names for
  the apps. rsync's size+mtime check means an unchanged file costs nothing. The
  files are symlinked into each build.
- **Jobs run longest-first** across 4 lanes with both builds interleaved. Boot is
  paid per rep, because snapshots are not portable across builds: `docs/snapshot.md`
  requires the same wasm for a load.
- **perf** needs `kernel.perf_event_paranoid <= 1`; the suite sets it with
  `sudo -n`. If perf is unavailable, the suite falls back to CPU and emulator
  counters and says so.

## Publishing

`--publish` does four things:
1. commits `results/<candidate>-<run>.json` and `summaries/<...>.md` to the
   append-only **`perf-history`** branch, with a regenerated `history.json` and a
   static `index.html` that charts every series over releases;
2. writes `docs/stats/perf-history.json` into this checkout;
3. rewrites the block between `<!-- perf-history:start -->` and
   `<!-- perf-history:end -->` in `PROJECT_STORY.md`'s "Performance over time"
   section, as static inline SVG charts with no script;
4. tells you to run `node tools/gen-site-pages.js` and commit `story.html` with
   the two files above.

The story charts a game by its step-pinned `_steps` twin when one exists, and
drops that game's batch-window row from the story. The row stays on the
`perf-history` page.

`--republish` re-renders `history.json`, `index.html` and the story block from the results already on the branch. Use it after changing
the chart code; it adds no new result.

It never deploys. GitHub Pages is not enabled for this repository; the branch's
`index.html` is ready if it ever is.

History points are taken only from runs on the same CPU model as the newest run.
Within one CPU model the instruction counts are comparable; across V8 versions
they are not, so the box's Node version is recorded in every result.

`--issues` (off by default) opens one GitHub issue per regressed series, unless an
open issue with the same title prefix exists.

## Evidence

Each run writes `scratch/runs/<UTC>-perf-suite/`. It holds:
- `plan.json`
- `rows.jsonl` (raw, one row per job)
- `runner.log`
- `results.json` (everything plus the analysed series)
- `summary.md` (the release-notes table)
- `result.json` (written last)

## Results

First published run, 2026-12-10, run `20261210T065006Z` (results: `results/main@2a2222d8c-20261210T065006Z.json` on the
`perf-history` branch). Back-points 2026-10-05 -> 2026-10-23-uplink -> 2026-11-25 were run the same day. Most game rows are void across
those older pairs, because a month of compatibility work changes what the scripted input reaches. The micro group compares cleanly
all the way back.

Box: AMD EPYC (4 vCPU), Node v24.22.1, V8 13.6.233.17-node.58. Baseline `0b9673de5`, candidate `2a2222d8c`. 2 reps per build, suite wall time 5.1 min.

Compare runs with equivalent work and output. **Instructions** counts native user-space instructions retired. A drop alone cannot establish a speedup because instruction costs vary. **CPU** measures processor time across threads. The suite flags changes beyond twice the noise band with a minimum threshold of 1% for instructions and 3% for CPU time. Micro rows are native instructions per guest x86 instruction. "void" means the work was not identical (reps disagreed, or the candidate produced different output), so no delta is claimed.

| workload | primary | baseline | candidate | delta | band | CPU delta | verdict |
|---|---|---:|---:|---:|---:|---:|---|
| castle_gm5 | instructions | - | 78.578 G | - | - | - | void (baseline: 2 rep(s) failed: guest exited before the window closed (at batch 4123, window 4600..4900): this build does not run the route) |
| heroes2 | instructions | 86.393 G | 81.090 G | -6.14% | 0.04% | -9.92% | improved |
| heroes3 | instructions | 109.336 G | 102.254 G | -6.48% | 0.29% | -5.17% | void (output changed: frameSha baseline 0c669bed107d9fde vs candidate 3024e808bf8a70d0) |
| jazz2 | instructions | 396.678 G | 89.011 G | -77.56% | 0.11% | -77.01% | void (output changed: frameSha baseline 50d7d62231e4f42c vs candidate 7bf147e34accd37c) |
| moorhuhn | instructions | 699.891 G | 83.578 G | -88.06% | 0.00% | -87.72% | void (output changed: frameSha baseline 408d52cc62163c9f vs candidate 6fbe5fd7487f8834) |
| quake2_soft | instructions | 146.714 G | 102.725 G | -29.98% | 0.05% | -29.74% | void (output changed: frameSha baseline 4d92887c91797066 vs candidate 70b982e1c3d71131) |
| starcraft | instructions | 133.338 G | 127.975 G | -4.02% | 0.06% | -4.96% | improved |
| startup_calc | instructions | 3.156 G | 3.692 G | +16.96% | 16.63% | +7.52% | same |
| startup_notepad | instructions | 3.464 G | 3.384 G | -2.29% | 3.91% | -5.27% | void (output changed: frameSha baseline a20d659e25aefb1b vs candidate fe7c69982f6a21dc) |
| api_storm | instructions | 6.496 G | 32.946 G | +407.19% | 1.23% | +390.43% | **regressed** |
| micro/alu_flags | nativeInsnPerInsn | 86.04 | 85.88 | -0.19% | 0.00% | +5.97% | same |
| micro/branchy | nativeInsnPerInsn | 105 | 100 | -4.17% | 0.00% | -4.31% | improved |
| micro/call_ret | nativeInsnPerInsn | 177 | 151 | -14.59% | 0.00% | -18.62% | improved |
| micro/gdi-1-1-800x600-16bpp | cpuMs | 0.02 ms | 0.02 ms | +16.29% | 41.22% | +16.29% | same |
| micro/gdi-1-1-800x600-24bpp | cpuMs | 0.02 ms | 0.02 ms | -0.31% | 10.86% | -0.31% | same |
| micro/gdi-1-1-800x600-32bpp | cpuMs | 0.14 ms | 0.14 ms | +1.81% | 2.44% | +1.81% | same |
| micro/gdi-1-1-800x600-8bpp | cpuMs | 15.25 ms | 13.01 ms | -14.69% | 7.25% | -14.69% | improved |
| micro/gdi-downscale-800x600-517x389-24bpp | cpuMs | 0.27 ms | 0.25 ms | -5.48% | 0.76% | -5.48% | improved |
| micro/gdi-upscale-517x389-800x600-24bpp | cpuMs | 0.63 ms | 0.63 ms | +0.75% | 9.55% | +0.75% | same |
| micro/mem_direct | nativeInsnPerInsn | 88.61 | 88.86 | +0.28% | 0.10% | -4.08% | same |
| micro/mem_sparse | nativeInsnPerInsn | 103 | 106 | +2.39% | 0.08% | -5.36% | **regressed** |
| micro/mmx | nativeInsnPerInsn | 145 | 174 | +20.17% | 0.01% | -0.06% | **regressed** |
| micro/page_walk | nativeInsnPerInsn | 124 | 108 | -12.76% | 0.12% | -2.66% | improved |
| micro/raster-bilinear | cpuMs | 45.00 ms | 36.24 ms | -19.47% | 24.87% | -19.47% | same |
| micro/raster-flat8 | cpuMs | 43.75 ms | 40.55 ms | -7.30% | 8.33% | -7.30% | same |
| micro/raster-sliver | cpuMs | 6.31 ms | 1.66 ms | -73.77% | 7.25% | -73.77% | improved |
| micro/rep_string | nativeInsnPerInsn | 403 | 403 | +0.07% | 10.31% | -18.92% | same |
| micro/smc | nativeInsnPerInsn | 820 | 931 | +13.53% | 0.33% | -18.26% | **regressed** |
| micro/sse | nativeInsnPerInsn | 128 | 128 | -0.19% | 0.35% | -11.11% | same |
| micro/x87_chain | nativeInsnPerInsn | 168 | 453 | +169.86% | 0.00% | +108.02% | **regressed** |
| thread_pingpong | instructions | 6.101 G | 4.443 G | -27.17% | 1.93% | +26.42% | improved |

Wasm: 2026-11-25 2471 KB (build ? s) -> main@2a2222d8c 2671 KB (build 18.3 s).

Read with care:
- **api_storm +407%** is an increase in instructions per call. It is the same 1.33M GetTickCount/PeekMessageA calls in the same blocks, at 4.9k -> 24.7k
  native instructions per call.
- **x87_chain +170%** is the x87 fuse pass being off on main (x87-refold is restoring it).
- jazz2 / moorhuhn / quake2 drop 30-88%, but each ends on a different frame than the release. Part of that is behaviour, not speed, so
  they are void.
- `startup_*` counts all threads, including V8's background compile. Its band is 2-17%, which is why it rarely gives a verdict.

## Notes (2027-01-02)

- `--publish` refuses a run in which most jobs failed (`publishBlocker`), and the
  suite looks for a `perf` binary that really counts on the box's kernel. Before
  that, perf-history commit 4b016f940 was published with 56 of 68 jobs void; the
  next entry replaces it.
- `warcraft3` is an `extra` workload: see docs/re-notes/warcraft3-demo.md.

## Daily run

`tools/perf-daily.js` runs once a day at 11:00 UTC from the `wine-perf-daily`
systemd user timer on the Boat box. It compares origin/main with the last build
recorded on perf-history, on a temporary box it creates and stops (no snapshot is kept), and publishes.
The first run took 7.3 minutes.
A day on which no measured file changed is skipped.

- Short on purpose: games run once per build, micro and startup twice, and only a
  workload flagged regressed or improved is run twice more (`--game-reps=1 --confirm`).
- `noisePct` on a workload raises its threshold: Heroes III lands on one of two
  instruction counts 2.5% apart on any build.
- starcraft, jazz2 and moorhuhn are measured through their step-pinned twins only.
- Results on main: [perf-log.md](perf-log.md), one row per run, its chart
  `docs/stats/perf-chart.svg` and the data `docs/stats/perf-history.json`, committed by the run itself. Full results: the
  perf-history branch; raw evidence: `scratch/runs/<day>-perf-daily-<commit>/` on Boat.
  `--record-only` rebuilds the log. It does not touch PROJECT_STORY.md;
  `node tools/perf-suite.js --republish` refreshes that.
- Logs: `journalctl --user -u wine-perf-daily`. Run now: `systemctl --user start wine-perf-daily`.
  Stop: `systemctl --user disable --now wine-perf-daily.timer`.
