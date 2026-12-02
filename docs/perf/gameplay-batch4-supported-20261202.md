# Supported quiet gameplay batch 4 — 2026-12-02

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
