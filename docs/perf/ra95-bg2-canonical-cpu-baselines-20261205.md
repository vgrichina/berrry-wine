# Canonical Red Alert95 and Baldur’s Gate II CPU baselines, 2026-12-05

Twenty of twenty quiet-box replays passed: five repetitions per game per engine
in one batch. These are absolute fixed-work baselines, with no optimization,
15% speedup, cross-engine A/B or achieved-FPS claim. Evidence and reproducible
recovery: `scratch/runs/ra95-bg2-canonical-cpu-baselines-20261205T193447/` (`RECOVERY.md`,
`verification.json`, `quiet/records/rep-{0..4}`).

| Game | Engine | Median USER+SYS ms | Same-receipt USER ms | Same-receipt SYS ms | CPU ms / guest second | CPU ms / presentation |
| --- | --- | ---: | ---: | ---: | ---: | ---: |
| Red Alert95 | V8 | 5288.039 | 4948.634 | 339.405 | 527.117 | 36.219 |
| Red Alert95 | SpiderMonkey | 5743.153 | 5565.879 | 177.274 | 572.483 | 39.337 |
| Baldur’s Gate II | V8 | 7545.543 | 7195.110 | 350.433 | 768.385 | 25.492 |
| Baldur’s Gate II | SpiderMonkey | 9730.342 | 9417.814 | 312.528 | 990.870 | 32.873 |

CPU is integer wait4 USER+SYS for the entire native engine process and all its
threads, including startup, compilation, restore, tier-up and verification.
Each median selects the actual middle receipt by the integer sum; USER and SYS
above come from that same receipt. No sum of independently selected medians is
used. The emulator host is absent during WARP replay. `pureMs` and `windowMs`
are elapsed diagnostics, not replay-only CPU; no replay-only CPU counter is
provided. Presentation events are recorded API publications, not MARKs,
logical game frames or physical/browser FPS.

| Canonical capture | Guest ms | Presentations | run calls | Instances |
| --- | ---: | ---: | ---: | ---: |
| Red Alert95 S32290..32594 | 10032 | 146 | 2432 | 2 |
| Baldur’s Gate II S77202..78002 | 9820 | 296 | 5631 | 6 |

RA uses original SNAP clock 1065537 and END 1075569; later parked query 1075602
is excluded. Its ordinary vehicle movement remains qualified without damage,
destruction or mission-completion claims. BG2 covers the previously reviewed
party continuation; directly selected Minsc arrival occurs after END and is
excluded. No new gameplay qualification, recording, game media or ops-box CPU
measurement was needed. Original inputs, load recipes and capture files remain
unchanged; historical rejected and UNKNOWN scopes are untouched.

Both captures use the exact same retained snapshot module:
`bb1ea90e3bfe2327cb5b49668a1db13cd2abfd358b76db22498fab39f4c94fea`.
RA recipe SHA-256 is `830314d77287c1a47d2ca7bb98563c9d46fc9508bb3fcab5dd057118e9ef12ec`;
BG2 is `ca65a32a6cc8ede670e040308f1cd9ec6600182d1e8db145996718c88bd7f197`.
Every recipe, input, snapshot, module, recording and pinned producer receipt was
rehashed through maintained loadRecipe/projectCapture before allocation and
again on receipt re-admission. Canonical baseline entries are
`scratch/perf-suite/ra95-incremental-20261205/red_alert_95_demo/cpu-baseline-20261205.json`
and `scratch/perf-suite/bg2-canonical-20261205/baldurs_gate2_demo/cpu-baseline-20261205.json`.
Each references all five maintained perf-suite record sets and raw receipts.

The host was AMD EPYC, four cores, x64. Engines were
**V8 version 16.1.72** and **JavaScript-C162.0**.
V8 executable SHA-256:
`c4fceeccad6762d4b405fbe68b3d81413cc7f6d41894d8ec79cd2b1b032df102`;
SpiderMonkey:
`336846f8870c7c7dba0cd2f2ec203f4b187f1f7b4b94a99efd074c37c2d7f4ba`.
Exact lscpu, native ELF identities, flags/library path and counter identity are
in `quiet/remote/environment.json`. The previous BG2 canonical measurements
(15062.355ms V8, 19852.065ms SpiderMonkey) used these same versions and executable
hashes; they are retained as historical whole-process USER+SYS context only.
This task makes no before/after optimization inference.

Every timed repetition requires exact FULL end-memory hash, original crossing
counts and MARK/run-call boundaries, empty settings/loose mismatches, no flush,
all 4411 mutable globals on every instance at both endpoints, successful native
termination and independent sampled procfs no-descendant/no-leak evidence.
Original pinned producer proofs separately retain FULL 512MiB memory checks at
both endpoints (and RA’s every-final-byte check). Sampling is not a kernel-wide
process journal. Re-admission of all five record sets, independent middle-receipt
sorting and denominator arithmetic passed. All 81 required remote results were
downloaded and SHA-256 checked before STOP.

Only required wasm/WARP/WASNAP inputs and three standalone replay JavaScript
files were uploaded; no repository or game binaries. The maintained planner
now admits two useful games and resolves explicitly producer-pinned relocated
global logs, including RA’s proof/ directory. Ambiguous, mismatched and foreign
paths remain rejected. Code commit `1b01964eb` passed synthetic bench-box,
all-global/retention tests and the full locked build, then immediate strict
pull/push. No unrelated WIP was committed.

The account-wide capacity check found zero running benchmark boxes before
allocation. Assigned box **bx_8223se8c**, named **wine-bench-ra95-bg2-canonical-cpu-baselines-202612051937**, created
**2026-12-05T19:37:51.055Z**, server expiry **2026-12-05T22:27:51.055Z**, independent hard
deadline **2026-12-05T22:37:48.546Z**. Detached watchdog armed before creation;
only this box was operated on. Verified **archived**, stopped
**2026-12-05T19:42:53.058Z**, archival state verified
**2026-12-05T19:42:53.310Z**, stop operation
**stop_9430c7d5c73c8c38**. The API does not expose a distinct archive
transition timestamp; it is null in the retained entry. Deletion time/receipt
are null; verified archival is clean. No owned guest, engine or box remains
running. Final local process/ownership closure and publication are retained in
the root result.json, written last.
