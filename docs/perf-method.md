# Performance method

## Measure fixed work, not wall clock

A performance number is CPU time for a fixed amount of guest work: save a snapshot at a gameplay moment (`--snapshot-save=B+N`), record a replay window from it, and replay that window with `tools/wasm-replay.js`. Do not quote headless fps or wall-clock time from a shared, loaded machine. Final numbers come from a quiet machine; on the ops box that means an ephemeral benchmark box, not the shared one. The mechanics are in [snapshot.md](snapshot.md); the per-game suite lives in `scratch/perf-suite/<appId>/`.

Start from a saved snapshot whenever you can, for tests and reproductions as well as benchmarks: booting a game to gameplay costs thousands of batches each time.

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

## More

- Measurement policies and every perf tool: [tools.md](tools.md).
- Browser and iPhone performance: [browser-perf.md](browser-perf.md).
- Tracing overhead and profiling: [tracing-performance.md](tracing-performance.md).
