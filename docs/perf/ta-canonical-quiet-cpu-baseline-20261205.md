# TA canonical Commander movement: first quiet CPU baseline

Five repetitions per game per engine passed on one quiet box, twenty total.
BG2 is a same-box reference. These are absolute fixed-work measurements;
there is no optimization A/B, speedup or achieved-FPS claim.
Evidence: `scratch/runs/ta-canonical-quiet-cpu-baseline-20261205T195151/`.

| Capture | Engine | Median USER+SYS ms | USER ms, same receipt | SYS ms, same receipt | CPU ms / guest second | CPU ms / presentation |
| --- | --- | ---: | ---: | ---: | ---: | ---: |
| TA Commander movement | V8 | 3395.446 | 3085.775 | 309.671 | 339.545 | 8.027 |
| TA Commander movement | SpiderMonkey | 3083.445 | 2679.397 | 404.048 | 308.344 | 7.289 |
| BG2 party continuation | V8 | 10220.418 | 9821.737 | 398.681 | 1040.776 | 34.528 |
| BG2 party continuation | SpiderMonkey | 12730.757 | 12373.583 | 357.174 | 1296.411 | 43.009 |

CPU is wait4 USER+SYS for the whole native engine process and all threads,
including startup, compilation, restore, tier-up and verification. Each median
is the actual middle receipt sorted by integer USER+SYS; component counters
come from that receipt. The emulator host is absent during isolated WARP replay.
Replay pureMs/windowMs are elapsed diagnostics, not CPU measurements.
Presentation events are audited API publications, not logical frames or
physical/browser FPS.

TA reuses the unchanged canonical S26980..27605 WARP: 10000 actual guest ms,
423 presentations, 3126 run calls, four instances. Ordinary Commander movement
and arrival/standby were already observed in retained evidence. No fresh game
or additional gameplay qualification was run. The independently established
normal checkpoint restore matches all 512MiB, 4411 globals on each of four
instances and 19 host parts; resave differs only in savedAt, with identical PNG.
BG2 S77202..78002 covers 9820 guest ms, 296 presentations, 5631 run calls and six
instances. Its reviewed party continuation is unchanged; post-END arrival is
outside the measured work.

Both use the exact retained snapshot module
`bb1ea90e3bfe2327cb5b49668a1db13cd2abfd358b76db22498fab39f4c94fea`.
TA recipe: `753c4e22cd0c27f2e2e60d99be683e8306c72bd05de635d3af4dcc6f28682815`.
TA replay: `611f7df0d83b1ba0d95ef010f48ed983b5e9bd0c57cf3f4f6e813e7376f06e4d`.
BG2 recipe: `ca65a32a6cc8ede670e040308f1cd9ec6600182d1e8db145996718c88bd7f197`.
Recipe/input/snapshot/module/replay/producer identities were checked before
allocation and on re-admission. No identities were rewritten for admission.

Every repetition verifies FULL 512MiB memory hashes at BOTH endpoints and all
4411 mutable globals on every actual instance at BOTH endpoints, plus exact
MARK/run/crossing counts, the final FULL replay hash, empty settings and loose
mismatches, no flush, successful native termination and sampled independent
procfs no-descendant/no-leak receipts. Sampling is not a kernel process journal.
The task-local runner adds read-only endpoint memory hashing to maintained
bench-box without changing its code; verification CPU is included in every
sample. `runner.cjs`, `enhanced-shell-identities.json` and
`endpoint-memory-proofs.json` pin that extra work. All five perf-suite record
sets and independent median/normalization arithmetic passed. All 81 required
remote result files were retrieved and SHA-256 verified before STOP.

Host: **AMD EPYC**, **4 cores**, x64.
Engines: **V8 version 16.1.72** and **JavaScript-C162.0**.
V8 executable: `c4fceeccad6762d4b405fbe68b3d81413cc7f6d41894d8ec79cd2b1b032df102`.
SpiderMonkey executable: `336846f8870c7c7dba0cd2f2ec203f4b187f1f7b4b94a99efd074c37c2d7f4ba`.
Full lscpu, flags, library path, ELF identities and counter identity are retained
in `quiet/remote/environment.json`. Engine/work mismatches are incomparable.
Earlier BG2 timings are explicitly **incomparable** to this batch because the
additional full-memory endpoint verification changes measured work, regardless
of matching engine identity. TA and BG2 have distinct game workloads and these
numbers are not a cross-game or cross-engine speedup claim.

The account-wide capacity check found 0 running benchmark boxes
before allocation; maintained locked admission enforced the two-box fleet limit.
Only required replay modules/payloads and three standalone replay JavaScript
files were uploaded, with native counter source supplied via stdin. No game
binaries or repository copy were transferred. Detached finite watchdog armed
before creation; server TTL also bounded. Box **bx_d6qzpa49**, named
**wine-bench-ta-canonical-quiet-cpu-baseline-202612051954**, created **2026-12-05T19:54:12.643Z**,
expiry **2026-12-05T22:44:12.643Z**, hard deadline **2026-12-05T22:54:10.511Z**.
Verified **archived**, stopped **2026-12-05T19:57:38.183Z**,
verified at **2026-12-05T19:57:38.709Z**, operation
**stop_268c0bdb0266e583**. Distinct archive-transition timestamp and
delete time/receipt are null; verified archival is clean.

The new TA entry is
`scratch/perf-suite/total_annihilation_demo/cpu-baseline-20261205.json`.
BG2 same-box entry is `bg2-same-box-reference.json` in this run; its existing
canonical baseline is unchanged. Original media, source recovery, inputs,
recipes and historical UNKNOWN/rejected scopes remain untouched. No maintained
code changed in this task; no build was required for the documentation commit.
Recovery uses Git 820c329ad7072348c2b1c342d12b1363bc53bbc1, the retained relevant-source.diff, and task-local
scripts; final publication/process closure is in the root result.json, written last.
