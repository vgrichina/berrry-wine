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
- They do not depend on box load or on what else runs at the same time, so lanes
  run in parallel and two reps resolve about 0.1%.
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
| heroes2 | Heroes II adventure map (GDI, 8bpp) | 2000..5000 | 14.2 s / 13.8 s |
| moorhuhn | Moorhuhn shooting round (DirectDraw) | 800..5900 | 65.3 s / 11.1 s |
| castle_gm5 | GameMaker 5 (Delphi runner) platformer level 1-1 | 4600..4900 | 0.1 s / 35.5 s |
| jazz2 | Jazz Jackrabbit 2 level (MMX blitters) | 14500..25000 | 67.9 s / 38.6 s |
| quake2_soft | Quake II demo1, software renderer, walking/firing | 1200..2400 | 24.6 s / 16.9 s |
| starcraft | StarCraft Terran mission 1 (Tips dialog over live map) | 4800..5300 | 60.2 s / 58.6 s |
| heroes3 | Heroes III adventure-map minimap drag (Miles audio thread) | 1945..2445 | 37.1 s / 36.8 s |
| startup_notepad | notepad.exe boot to its first painted window (whole process: node + wasm compile + PE load) | whole run to batch 60 | 0.6 s / 0.6 s |
| startup_calc | calc.exe boot to its first painted window (whole process) | whole run to batch 60 | 0.6 s / 0.7 s |
| micro | tools/perf-micro.js synthetic x86 hot loops (one row per shape) | whole tool run | 10.0 s / 9.7 s |
| api_storm | synthetic PE: GetTickCount + PeekMessageA loop (Win32 dispatch cost per API call) | 50..2000 | 1.1 s / 3.2 s |
| thread_pingpong | synthetic PE: two threads ping-pong auto-reset events (thread switch per round trip) | 50..4000 | 1.2 s / 1.2 s |
| raster | software D3D9 rasterizer, one 640x480 quad: sliver (setup only), flat8 (8-op pixel shader VM), bilinear (texture sampling) | whole tool run | 11.9 s / 12.7 s |
| gdi_blit | WAT GDI rasterizer BitBlt/StretchBlt paths, 800x600 | whole tool run | 11.1 s / 11.4 s |

Sum of job wall over all 56 jobs: 18.6 lane-minutes.

Dropped, with reasons:
- **Spelunky Classic**: 70-135 s of GameMaker boot before its window. The
  GameMaker/Delphi runner is covered by `castle_gm5`.
- **Crusaders of Might and Magic**: no recorded route; the level load is
  about 240k batches.
- **GTA III**: not a registered app. The world appears at about 290k batches, and
  the alley needs ctl-driven input.
- **Quake II/III active tools**: 84-112 s windows. `quake2_soft` covers Quake II
  in budget.
- **VLAN packet cost**: only a headful two-browser harness exists. The headless
  test is spin-paced, so its CPU measures nothing.

A route's batch numbers mean something only at its batch size and clock. Routes
come from `scratch/runs/20261130-bench-more-apps/routes-all.json`, and Heroes
III's from `scratch/runs/20261210T0500Z-h3-profile`. Windows were shortened to
5-10 s of CPU on the box. Instructions do not need long windows; CPU would, which
is one more reason it is secondary.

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

The latest run's table is the newest file under `summaries/` on the `perf-history` branch.
