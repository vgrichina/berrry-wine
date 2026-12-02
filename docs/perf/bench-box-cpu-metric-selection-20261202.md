# Bench box CPU metric selection (2026-12-02)

Set `"cpuMetric":"user"` or `"cpuMetric":"user+system"` in the
`tools/bench-box.js plan/run` manifest. Omission, including old plans and
undeclared old samples, retains combined CPU. Invalid choices reject.
This uses the perf-suite metric convention introduced in `de383f5b1`.

Plan, progress, final result and each observation/row label the selection.
Every repetition retains raw USER and SYS counters plus separately named
`userCpuMilliseconds` and `systemCpuMilliseconds`. Rows choose the actual
middle repetition by selected integer CPU microseconds; `medianRepetition`
identifies it and row USER/SYS figures belong to that receipt. They are not
independent component medians. Derived CPU per guest second, per actual
presentation and CPU ceilings all use that selected median. Conflicting
sample labels or arithmetic aliases reject. USER must be positive in every
USER sample, even outside the median. Both counters must remain valid.

Legacy `pureMs` diagnostics and their existing aliases remain separately
labeled; none supplies suite CPU or achieved FPS. Whole-process CPU still
includes startup, compilation, restore, tier-up and verification.
Archive cleanup, capacity and durable progress rows keep their existing
semantics, including interrupted and partially completed batches.

Validation: `node test/test-bench-box.cjs --synthetic-only` exercises actual
planning/retention/progress/final paths with injected transport. Five-sample
controls select repetition 2 (USER 3 ms, SYS 17 ms) in USER mode versus
repetition 4 (USER 5 ms, SYS 1 ms) in combined mode. Adding SYS alone leaves
USER CPU unchanged and changes combined CPU. Tests distinguish 100 actual
presentations from 51 marks/50 calls, cover malformed/zero USER, old plans,
partial failures, and interrupted cleanup labels. The flag skips the existing
native subprocess controls; default test behavior retains them.

Evidence: `scratch/runs/20261202-bench-box-cpu-metric-selection/` includes the
focused log, ordinary locked full-build receipt and final `result.json`.
Synthetic controls only; no measured improvement or FPS claim, remote access,
box allocation, engine/game/browser execution or replay.
