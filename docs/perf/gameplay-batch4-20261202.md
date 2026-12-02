# Quiet gameplay benchmark batch 4 — 2026-12-02

Evidence: `scratch/runs/20261202-bench-gameplay-batch4/`. Preflight verifies the newly qualified Disciples II and Civilization II MGE capsules, corrected Captain Claw control, and immutable Caesar III control. The coordinator's messageboard instruction at 10:20:07.296Z adds Caesar III to retain the maintained four-game minimum. Canonical recipes and artifacts remain unchanged.

## Immutable fixed work

| App | Recipe SHA-256 | Actual guest ms | Presentations | Presentation source | WARP segments | Guest instances |
|---|---|---:|---:|---|---:|---:|
| disciples2_demo | `928a1602d4085f40a14a352f363780fe94eece4fdf68029a458695053e10dfcd` | 10000 | 300 | Per-instance DirectX present_pace counters; main 1359→1659, other four saved instances zero | 7 | 5 |
| civ2_mge | `560dc4e5584a17e76b5ed3860eed0ccd93f07e98017be20bd742d0cb28ab47ad` | 9820 | 36 | `gdi-only-changed-display-publications-v1`; 46 completed publications, zero mixed; uploads excluded | 2 | 2 |
| captain_claw_demo | `caccd81bf25ed82ee7ab7c0c797696c0dc33bdad7f712588cf323bcf40ed4cb9` | 10000 | 100 | Per-instance DirectX present_pace counters; corrected 1700–1800 window | 1 | 2 |
| caesar3_demo | `0908c18b955383b3b43ad26a5162170982511fd0c43cf36db3d7663bbd4bca19` | 10000 | 41 | Per-instance DirectX present_pace counters; main 9428→9469, T1 zero | 1 | 2 |

Qualification commits `8cf312126` and `8a482a753` and their retained evidence were read. `capsule-verification.json` binds 202 recipe/input/patch/module/snapshot/log/segment checks over 198 distinct files. `module-pairs.json` proves each retained base transforms byte-for-byte to its pinned snapshot twin and agrees with its paired region mirror. `stream-audits.json` independently walks each complete WARP grammar, balanced crossings, contiguous marks and segments, SNAP, expected full memory hash, counts and final END. These checks do not time or execute guest gameplay on the ops box.

MGE's actual clock is 83180→93000 guest ms. Its independent original display-ledger audit reproduces 36 changed GDI-only display publications of 46 completed, not the 2520 raw uploads. Main and T1 DirectX deltas and mixed publications are zero. Logical game frames are unknown. Changed final display publications include chrome and geometry in that scene. Strict WARP replay verifies guest memory and crossings; it does not rerasterize host display pixels. The old zero-DX capsule is excluded. Disciples II has 4178 run calls and 601 marks; neither count supplies presentations. Claw uses its corrected 100-presentation window, never its old two-mark service window.

## Measurement status

This attempt is blocked before allocation; no performance rows were accepted. Box ID/state/expiry/create/verified-stop time/stop receipt are all null. CPU model/core count and native engine identities are null because no measurement host exists. No STOP or DELETE was attempted. The initial maintained four-game planner attempt refuses Disciples II with `disciples2_demo: missing full replay hash`. Its immutable capture evidence uses `expectedFullMemoryHash`, `expectedCounts`, and `segments` including the first WARP file, rather than the planner's `replayWindow` and continuation-only `replaySegments` fields. The precise MGE denominator is retained separately in `presentationDenominator`; its portable recipe still uses the generic `presentation-events` tag. Both projection/denominator issues were reported on the board to `perf-crossbuild-qualify`, which owns `tools/bench-box.js` and `tools/perf-suite.js`. No shared tool edit or canonical relabeling was performed here.

The unexecuted measurement plan is five separate native V8 and SpiderMonkey replays per game on one quiet box. Pure replay milliseconds measure run-export intervals minus host imports; speed is actual guest ms / median pure ms, and diagnostic ceiling is presentations × 1000 / median pure ms. Native whole-process CPU is separately measured by wait4 user+system over all engine threads, including startup, compilation, restore, tier-up and verification. Neither diagnostic ceiling nor whole-process CPU establishes measured browser FPS.
