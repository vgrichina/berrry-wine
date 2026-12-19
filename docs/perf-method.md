# Performance method

## Measure fixed work, not wall clock

A performance number is CPU time for a fixed amount of guest work: save a snapshot at a gameplay moment (`--snapshot-save=B+N`), record a replay window from it, and replay that window with `tools/wasm-replay.js`. Do not quote headless fps or wall-clock time from a shared, loaded machine. Final numbers come from a quiet machine; on the ops box that means an ephemeral benchmark box, not the shared one. The mechanics are in [snapshot.md](snapshot.md); the per-game suite lives in `scratch/perf-suite/<appId>/`.

Start from a saved snapshot whenever you can, for tests and reproductions as well as benchmarks: booting a game to gameplay costs thousands of batches each time.

A/B arms that differ only in µop tier flags (`--no-uop-sse`, `--uop-retry-ladder=N`, `--uop-opt=MASK`, `--uop-hot-age`, `--block-exec-walk-k`, `--no-uop`, ...) share ONE snapshot: those flags are translation-only, out of the fingerprint, and a load under other ones rebuilds every translation under its own flags. Pass `--snapshot-retranslate` to every arm so the arm whose flags match the save starts cold too, and `--branch-clock` to every arm. `--uop-census` also works from a snapshot. Details: [snapshot.md](snapshot.md#translation-only-flags-µop-tier-policy-and-census).

perf counts every thread of the node process, including V8's GC and
background compile threads. Their work lands inside or outside a window
depending on timing, so a game whose host JS allocates a lot can split
into modes even though the guest work is identical. GTA III spread 7%
across runs this way, with the same blocks, API calls and frame
([uop-tier-design.md §44.8](uop-tier-design.md)). For instructions:u
A/Bs, run node as `node --predictable`, which makes GC and compiles
single-threaded and deterministic. That took GTA III's null spread to
0.23% and Deus Ex's to 0.02%, at about +8% absolute instructions in
every arm. To see where a split comes from, `perf record -e instructions:u
-c 2000000` and sort by `comm,dso`
(`scratch/runs/20261213T0900Z-uop-remeasure/scripts/rec.sh`).

## No GPU: use the null graphics driver

On a machine without a GPU (every Boat box), emulator CPU benchmarks of 3D games
must pass `--null-gpu` to `test/run.js`. The emulator still does all its own
work (API calls, transforms, texture decode, command encoding), but nothing is
drawn. Without it the software executor, a JS rasterizer no player with a GPU
runs, is counted as emulator time. It covers OpenGL, Glide, D3DIM and D3D8/9;
`tools/uop-game-ab.js` passes it by default (`--gl=software` draws instead).

- Pictures are blank, so a picture match proves nothing. Compare the
  `[null-gpu] hash=` line printed at exit: it covers every command and its data.
  Do one separate `--gl=software` run for the picture.
- Readbacks return zeros. If `readbacks=` is not 0 the game may behave
  differently; check its route with the software executor first.
- It measures the emulator, not frame rate. Never quote it as fps. A benchmark
  of the rasterizer itself, or of presentation, needs a drawing executor.

## Optimization variants: native disassembly required

For every new interpreter/JIT optimization variant, including stacked variants,
inspect the generated native disassembly from **both V8 and SpiderMonkey**
alongside benchmarks. Compare against the matching control, and inspect both
the laptop ARM64 and remote x86-64 code when measuring those architectures.
Record module hashes, engine versions, compilation tier and capture commands.
Use `tools/wasm-native.js` and the existing native-capture helpers. Check hot
dispatch paths, register allocation, spills, FP state access and memory-helper
calls before choosing the next optimization. Static disassembly shows code
structure; use profiles to establish where time is spent. Explicitly report
missing captures or engine/tier mismatches; do not treat an older variant's
disassembly as evidence for a new one.

Boat bench boxes (x86-64 Linux) start without engine shells. Install them
first; it takes about 10 s and needs no root:
`cd ~ && npx -y jsvu@latest --os=linux64 --engines=v8,spidermonkey`.
That gives `~/.jsvu/bin/v8` and `~/.jsvu/bin/sm`, which `tools/wasm-native.js`
finds on its own; `objdump` is preinstalled. Verified 2026-12-12 (V8 16.1.149,
SpiderMonkey 163.0b3), so "the box had no shell" is not a valid missing-capture
reason.

## Explicit CPU metric selection

`perf-suite.js run` and `perf-compare.cjs` accept
`--cpu-metric=user` or `--cpu-metric=user+system`. The default remains
**user+system**. Their JavaScript APIs accept `{cpuMetric:'user'}` in the
existing options object. Reports label `cpuMetric`; `cpuMilliseconds`,
`cpuMsPerPresentedFrame` and `cpuMsPerGuestSecond` use that selection, while
`userCpuMilliseconds` and `systemCpuMilliseconds` retain the separate figures
(baseline/candidate figures in comparison rows). CPU still covers the entire
engine process and all threads, including compilation, restore, tier-up and
verification. USER is neither replay `pureMs` nor fixed-window-only CPU.
Both counters must be valid nonnegative safe integers; selected CPU must be
positive. USER zero rejects even when SYS is positive.

For `perf-gate-job.cjs prepare/consume`, set `"cpuMetric":"user"` in the
submission JSON alongside the existing suite/batch paths. Omission retains
combined CPU. `observe` accepts `--cpu-metric=user`. The native batch protocol
does not change: every repetition retains both counters. Every sample is
validated using the selected metric, then the actual middle receipt per app
and engine is selected by that metric (at least five odd repetitions). No
independent medians of USER and SYS are combined. `nativeMedians(dir,suite,
{cpuMetric:'user'})` returns `cpuMetric` on the side and provenance; both
loaded sides carry the same explicit metric through the gate API to the
comparator. One missing or conflicting side declaration, or a conflicting
explicit comparator option, rejects. Undeclared sides retain the legacy default.
Direct comparator use still requires upstream repeated-sample selection;
it does not establish quiet-host provenance or prove medians itself.

The general regression threshold remains strict **>3%**, for both engines and
the same declared presentation-event denominator. Marks and replay timing do
not replace presentations; logical game frames and physical FPS are not
inferred. The separate optimization requirement of no game more than 1%
slower remains distinct; a general gate result does not authorize an optimization.
This option adds no measurements or performance improvement claim.

## More

- Measurement policies and every perf tool: [tools.md](tools.md).
- Browser and iPhone performance: [browser-perf.md](browser-perf.md).
- Tracing overhead and profiling: [tracing-performance.md](tracing-performance.md).
