# Supported quiet gameplay batch 4 — 2026-12-02

> **Provenance correction, 2026-12-02:** Disciples II, Captain Claw and Caesar III timing rows are withdrawn. Civilization II MGE rows are withheld pending actual compiler-input provenance. Actual compiler-input evidence links the withdrawn modules to the retired, rejected GetCaps source patch. These historical results must not support release gates, current performance claims or optimization priorities. Original tables and run artifacts remain preserved below. Proof: `scratch/runs/20261202-published-perf-provenance-correction/` and `scratch/runs/20261202-historical-c343-provenance/`. Fresh clean recordings require new measurements.


Evidence: `scratch/runs/20261202-bench-gameplay-batch4-supported/`.
The maintained four-game minimum remains unchanged. This batch uses the immutable
Disciples II and MGE qualifications (`8cf312126`, `8a482a753`), corrected Claw
control and Caesar III control. The prior blocked preflight (`390ca2e87`) is
historical context; all actual capsule bytes, module pairs and complete WARP
streams are checked again before allocation.

| Game | Recipe SHA-256 | Actual guest ms | Presentations | Source | Segments / instances |
| --- | --- | ---: | ---: | --- | --- |
| disciples2_demo | `928a1602d4085f40a14a352f363780fe94eece4fdf68029a458695053e10dfcd` | 10000 | 300 | Per-instance DirectX present_pace counters, all five saved instances | 7 / 5 |
| civ2_mge | `560dc4e5584a17e76b5ed3860eed0ccd93f07e98017be20bd742d0cb28ab47ad` | 9820 | 36 | `gdi-only-changed-display-publications-v1` | 2 / 2 |
| captain_claw_demo | `caccd81bf25ed82ee7ab7c0c797696c0dc33bdad7f712588cf323bcf40ed4cb9` | 10000 | 100 | Per-instance DirectX present_pace counters, corrected 1700–1800 window | 1 / 2 |
| caesar3_demo | `0908c18b955383b3b43ad26a5162170982511fd0c43cf36db3d7663bbd4bca19` | 10000 | 41 | Per-instance DirectX present_pace counters | 1 / 2 |

## Immutable producer projection

Released tools at `038174fcd` still refused Disciples II with “missing full replay
hash.” `perf-suite.projectCapture` now reads the published alternate producer
schema without changing its canonical recipe or evidence. Its explicit
`expectedFullMemoryHash`, `expectedCounts`, and inclusive `segments` must agree
with hash-pinned strict correctness, complete END/empty-stack grammar audit,
run-export/instance counts, every segment's hash/size, exact guest-clock boundaries
and every saved instance's presentation counter. Missing or conflicting values,
ambiguous receipts, alternate/legacy schema mixtures and noncontiguous segments
fail closed. The maintained planner independently hashes all uploaded inputs;
a fresh full-stream audit additionally walks the actual bytes before allocation.

MGE's separately retained denominator is validated against its original display
ledger and exact boundary cursors, including zero DirectX and mixed output. The
precise source and caveats survive planning, durable progress and individual
records; record validation rejects absent or changed producer provenance. Its
46 completed display publications include 36 changed GDI-only publications and
ten unchanged publications. Its 2520 uploads are not frames. Logical game frames
are unknown. Strict WARP verifies guest memory and crossings; it does not
rerasterize host display pixels. The older zero-DirectX capsule is excluded.

The first locked build hit an existing source-read budget failure (52.145 passes,
limit 50.457). A small build repair stops `region-layout`'s sorted law-global scan
once every required operand has been found. Later files already could not replace
those first definitions. Each call still rereads the complete relevant prefix,
rediscovers moved operands and fails on missing operands; no budget or freshness
guarantee is relaxed. Authored mutation tests cover those properties.

## Measurement contract

Five separate actual native V8 and SpiderMonkey processes per game on one quiet
`wine-bench-*` box; only replay inputs and standalone WARP helpers are uploaded.
Pure replay milliseconds exclude host imports/startup. Diagnostic speed is actual
guest milliseconds / median pure milliseconds; diagnostic FPS ceiling is actual
presentations × 1000 / median pure milliseconds. This ceiling is not measured
browser FPS. Native whole-process CPU is separately measured with wait4 user plus
system over all engine threads and includes compile, restore, tier-up and full
verification. Independent native executable/no-descendant receipts are required.
Each accepted sample is durable before the next process and before cleanup.

## Quiet result

Status: **complete**. 40/40 accepted native process repetitions. Host: AMD EPYC, 4 cores, x64. V8: V8 version 16.1.11; SpiderMonkey: JavaScript-C162.0. Native ELF hashes, exact flags, environment, counter binary/source hashes and full lscpu output are retained in `quiet/remote/environment.json`.

| Game | Engine | guest ms | Presents | Median pure ms | Speed | Diagnostic FPS ceiling | Native CPU ms / guest s | Native CPU ms / presentation | Accepted |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| disciples2_demo | V8 | 10000 | 300 | 17788.641 | 0.56216 | 16.86469 | 2452.7722 | 81.75907 | 5/5 |
| disciples2_demo | SpiderMonkey | 10000 | 300 | 17234.70264 | 0.58022 | 17.40674 | 2110.592 | 70.35307 | 5/5 |
| civ2_mge | V8 | 9820 | 36 | 1283.197 | 7.65276 | 28.05493 | 530.5945 | 144.73439 | 5/5 |
| civ2_mge | SpiderMonkey | 9820 | 36 | 1662.23438 | 5.90771 | 21.6576 | 487.05754 | 132.85847 | 5/5 |
| captain_claw_demo | V8 | 10000 | 100 | 192.747 | 51.88148 | 518.81482 | 118.8079 | 11.88079 | 5/5 |
| captain_claw_demo | SpiderMonkey | 10000 | 100 | 226.79712 | 44.09227 | 440.92271 | 79.8127 | 7.98127 | 5/5 |
| caesar3_demo | V8 | 10000 | 41 | 469.612 | 21.29417 | 87.30612 | 158.15 | 38.57317 | 5/5 |
| caesar3_demo | SpiderMonkey | 10000 | 41 | 448.1853 | 22.3122 | 91.48002 | 108.2989 | 26.41437 | 5/5 |

The presentation sources are those in the immutable-work table above. Native CPU columns use the median of five whole-process CPU totals, separately from the median pure replay time. Ceilings describe replay compute capacity for these fixed windows; they are not measured browser FPS or logical game-frame rates. These are control capsules at their retained source/module identities, not an optimization A/B or a comparison of current build performance.

Box `bx_aj4t43te`, created 2026-12-02T10:49:27.475Z, server expiry 2026-12-02T13:39:27.475Z. Unique result files were fetched before STOP; the independently verified final state is **archived**. STOP operation `stop_f04a80bc58d401c1`, stopped at 2026-12-02T10:58:01.302Z, verified at 2026-12-02T10:58:01.695Z. A separate final API GET is retained in `independent-box-state.json`. No DELETE was attempted. Archived is complete cleanup.

The runner persisted each accepted record and raw stdout/stderr/termination/custody receipt before the next process and before cleanup. The independent custody mechanism is the maintained /proc task-children poll with executable/start-token checks; it is not a kernel fork journal. Every accepted replay has the exact full hash, crossing counts, marks, run calls, no loose changes/settings/flush, normal exit and no observed descendants/leak. `final-verification.json` rechecks retained native receipts and all canonical hashes after measurement.

Validation: 202 fresh canonical capsule checks before allocation, four exact
base/twin/mirror pairs and four complete stream grammar/hash/count/END audits;
214 canonical/pair hash checks and all 40 native receipts pass after the batch.
All canonical bytes remain unchanged. The published adapter passed focused
producer conflict tests, 70 suite tests, benchmark lifecycle/partial-result tests,
crossbuild tests and region freshness/shake checks; the final locked full build
passes. The earlier failed build and corrected authored-fixture failures are
recorded in `verification-status.json`.

The allocation response reports creation at 10:49:27.475Z; the independent final
GET reports 10:49:27.088Z. Both original values are retained rather than reconciled.
The name and box ID match, STOP timestamps agree, and no elapsed-time performance
quantity uses either creation timestamp.
