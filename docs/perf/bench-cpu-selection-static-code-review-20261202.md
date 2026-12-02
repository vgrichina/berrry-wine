# Bench selected-CPU static review — 2026-12-02

No established finding in the selected-metric data flow added by
`5de81bf9b0dd08afb51303e5836c4ae7cc36205b`. This is a CPU-light code review,
not measured performance or qualification of a quiet host.

Evidence: `scratch/runs/20261202-bench-cpu-selection-static-code-review/`.
`sources.json` pins the read sources and starting HEAD; `relevant.diff` retains
their working-tree differences, and `reviewed-commit.diff` pins the change.
The reviewed bench source SHA-256 is
`8818f7dd60dfabbad22094b47b8b39d16e821c8ab48e3f5812e74847f127079d`.

| Boundary | Review conclusion and exact source lines |
| --- | --- |
| Plan creation/load | `tools/bench-box.js:360–399` validates and stores the selection; `:731–738` replans the manifest for CLI plan/run. JSON round trips preserve it. There is no benchmark resume CLI: cleanup and watchdog recover lifecycle/results, not engine execution. Omitted plan metrics use the shared combined default (`tools/perf-suite.js:528–535`). Runner hash checks still apply; compatibility does not promise old producer bytes pass current provenance gates. |
| Every sample | `tools/bench-box.js:483–495` parses integer wait4 counters and calls `cpuValues` (`:44–49`). Both counters and their sum must be safe/nonnegative; selected CPU must be positive. USER zero rejects even with positive SYS. `:565–572` propagates selection through acceptance, record validation and observation aliases. |
| Middle receipt | `tools/bench-box.js:574–605` rederives aliases, rejects metric conflicts and validates all observations before sorting by selected integer microseconds. Row components come from that actual receipt. No sum of independent component medians supplies selected CPU. |
| Partial/final labels | `tools/bench-box.js:589–599` leaves partial median/components/CPU ratios null. `:609–616`, `:724–725` label progress/final selection; `:656–658` preserves progress selection and rows on interruption, with legacy combined fallback. `:741–748` preserves existing result metric/rows during cleanup. These lifecycle statements were inspected statically. |
| Denominators/diagnostics | `tools/bench-box.js:596–604` uses guest milliseconds and recorded `work.presentedFrames`, never marks/runCalls. CPU ceilings use selected CPU; `legacyPure*` and old `medianPureMs/replaySpeed/fpsCeiling` aliases use pure time and explicitly declare their diagnostic scope. They do not claim achieved FPS. `:548–551` checks planned work and presentation provenance against the capture. |
| Comparison handoff | `tools/bench-box.js:548–559,619–630` retains raw USER/SYS receipts and explicitly aggregates with the batch metric. Raw records are metric-neutral, not preselected median sides. `tools/perf-gate-job.cjs:187–249` revalidates every repetition under the requested metric, reselects an actual middle receipt and declares that metric on side/provenance. `tools/perf-compare.cjs:40–48` rejects missing/conflicting side declarations or a conflicting explicit option; `:86–101` uses selected integer CPU for regression and preserves components. A consumer requesting another metric reselects from all receipts; forwarding bench summary medians directly is not this handoff. |

Run the retained authored control with:

```sh
node scratch/runs/20261202-bench-cpu-selection-static-code-review/control.cjs
```

`control.log`: 49 checks PASS. Authored pairs in microseconds are
`(1000,9000),(2000,1000),(3000,17000),(4000,1000),(5000,1000)`.
USER selects repetition 2 at 3 ms; combined selects repetition 4 at 6 ms,
where independent USER/SYS medians would incorrectly sum to 4 ms. Controls
exercise exported plan, acceptance, row and empty-side comparator APIs:
metric serialization/defaults, invalid choices, SYS-only changes, mixed labels,
stale aliases, malformed/nonfinite/unsafe counters, zero USER off the median,
partial rows, and 100 presentations versus 51 marks/50 calls. Comparator
controls check declaration handling only, not a full retained comparison.

Limits: existing passing tests were read as evidence, not rerun or treated as
proof. No production source/test/TODOS/config/media changes, builds, API/key
access, boxes, subprocess engine execution, games, browser, replay, timing,
downloads or workers. No full lifecycle or on-disk median-consumer execution;
those conclusions are static. No defect or measured speed/FPS claim is inferred
from absence of a failing control. Box ID/state/expiry/stop receipt: all null.
