# CPU denominator and verdict code review — 2026-12-02

Bounded review of `tools/perf-compare.cjs` and its `tools/perf-suite.js`
validation/aggregation path. One P2 incompatibility with the requested USER CPU
metric is reproduced below. No arithmetic defect was established against the
tools' existing, explicitly documented **user+system** contract. No policy or
implementation was changed. This is code review, not acceptance of another
worker, a game measurement, or an optimization verdict.

Evidence: `scratch/runs/20261202-perf-compare-cpu-verdict-code-review/`.
`source-pins.json` identifies reviewed source bytes and Git revision;
`reviewed-source.diff` preserves relevant working-tree differences. All authored
inputs and outputs are **synthetic test data**, never game measurements.

**P2 — USER CPU verdicts cannot be obtained from the current comparator.**
`tools/perf-compare.cjs:81` adds system CPU before its exact regression check;
`tools/perf-suite.js:568`–571 likewise returns only the combined milliseconds.
The derived rows/totals and comparison deltas do not expose separate user and
system metrics. Raw input receipts retain both counters, but the report's
`cpuScope: whole-process` alone does not identify which CPU components it uses.
Whole-process USER includes all engine threads and startup/compile/restore/
tier-up/verification; it is not replay `pureMs` or fixed-window-only CPU.

Minimal reproductions use one app, both required engines, identical original
work, seven declared presentation events, and valid synthetic receipts:

| Authored counters (microseconds) | Actual general-gate verdict | USER-only interpretation |
|---|---|---|
| Baseline USER 1,000,000 / SYS 0; candidate USER 1,000,000 / SYS 40,000 | Regression (+4% combined) | Unchanged USER |
| Baseline USER 1,000,000 / SYS 100,000; candidate USER 1,040,000 / SYS 0 | No regression (combined decreases) | USER regresses 4% |
| Baseline USER 1,000,000 / SYS 0; candidate USER 0 / SYS 1,000,000 | Accepted, no regression | Zero USER accepted; unsuitable for a positive USER baseline contract |

Run `node scratch/runs/20261202-perf-compare-cpu-verdict-code-review/synthetic.cjs`.
Exact receipts and resulting reports are in `synthetic-inputs.json` and
`synthetic-results.json`. This finding concerns using these tools for the
requested USER-based assessment; summing the counters is intentional in
`perf-suite.js:20`–23 and `ops/README.md`'s maintained-job contract, not an
undocumented numerical error. A USER metric would need explicit separately
labeled output and an explicit caller/consumer contract change. Do not silently
reinterpret the existing combined metric or its policy.

Other checked behavior and limits:

- **Medians:** `perf-suite.js:586`–587 requires exactly one receipt per app and
  engine. Neither reviewed function computes repeated-sample medians or proves
  that an input is a median. Duplicate repetitions reject. The maintained job
  documents at least five odd repetitions and `perf-gate-job.cjs:244`–247
  selects the actual middle observation by **user+system**. With fixed
  presentations this is the median combined CPU per event, not the median
  USER CPU per event. This separation is a documented caller boundary, not a
  second demonstrated implementation defect. Direct comparator invocation
  alone cannot establish median sampling or quiet-host provenance.
- **Presentation denominator:** `perf-suite.js:570`–571 and 606–608 use
  `recipe.work.presentedFrames`; marks, run calls, and replay elapsed/pure time
  do not replace it. The authored case gives 1000/7 synthetic milliseconds per
  event despite 100 batch intervals and 1000 run calls. Cross-revision work
  drift rejects at `perf-compare.cjs:65`–66. Original artifact identities and
  app/engine environment must match. These are presentation events, not
  established logical game frames; logical game frames remain **UNKNOWN**.
- **Provenance boundary:** `loadRecipe` checks capture assertions and retained
  log hashes (`perf-suite.js:188`–205), but the direct retained comparator does
  not itself call `projectCapture` or reconstruct a raw presentation ledger.
  The stronger producer projection checks instance counter differences
  (`perf-suite.js:479`–487), GDI publication ledgers (497–511), and window
  producer counters. Those checks are upstream of this review's comparator
  contract. Hash validity alone does not prove that a claimed original
  denominator is honest or that gameplay occurred. No retained game suite was
  inspected, and no fabricated-denominator acceptance is claimed as a new
  defect under the documented reviewed-capture trust boundary.
- **Missing/invalid samples:** missing/duplicate engines, extra repetitions,
  missing CPU, zero combined CPU, negative system CPU, invalid/zero/missing
  presentation counts, incomplete replay and UNKNOWN termination reject.
  Zero system CPU is valid. Zero USER with positive system is accepted, as
  reproduced above. Empty sides remain `no-measurements`; one empty side is
  `incomplete`. Neither means a measured zero or a passing gate.
- **Coverage:** exact required app identities are necessary for `targetMet`;
  a count of games never substitutes for them. Unspecified identities remain
  null/UNKNOWN, missing required apps remain incomplete, and each measured
  app requires both d8 and SpiderMonkey. Synthetic reports never pass, although
  a synthetic regression can deliberately return regression/exit 2.
- **Threshold:** `perf-compare.cjs:82` uses integer cross multiplication and
  strict **>3%**, with equal presentation denominators. Exactly +3% is not a
  regression; one microsecond beyond the boundary is. Focused tests also cover
  large safe-integer counters. The general gate matches TODOS Dashboard
  T-114261b2. The owner optimization requirement in T-d77a4343 is **no game more
  than 1% slower**, a distinct policy: a synthetic +2% passes the general
  comparison boundary but does not satisfy that optimization requirement.
  A general-gate no-regression result cannot authorize an optimization.

Validation: `node --test test/test-perf-compare.cjs test/test-perf-suite.cjs`
passed **117/117**; the authored harness passed **27/27** checks. The first
harness invocation failed before loading source due to an authored relative
path error; its log is retained, the harness path was corrected, and the final
invocation passed. Shared implementation/tests were read only. No build,
emulator, game, browser, native engine, replay, download, profile, benchmark
box, or performance measurement ran. Uop arms and corpus pooling were not
reviewed. Box ID/state/expiry/stop receipt are all null. Evidence is under
10 MB and free disk remained above 6 GB at recorded checks.
