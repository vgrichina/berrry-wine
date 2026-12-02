# New original gameplay quiet batch, 2026-12-02

Task T-797f7d86. One batch; evidence: `scratch/runs/20261202-bench-new-gameplay/`.
Exactly the newly released Pharaoh, Diablo II allocation-shadow-fixed, and MDK2
original gameplay capsules were frozen. Author releases are respectively
`657867a01`, `175bc26d2`, and `d1d50b641`. The maintained loader and planner
accept all three. No previously timed game, incomplete/excluded capture, old
Heroes III edgepan capsule, or retired/rejected module/action was executed.
No capsule or original evidence was rewritten.

| Game | Recipe SHA-256 | Batch interval | Actual guest ms | Presentation events | Instances |
| --- | --- | --- | ---: | ---: | ---: |
| pharaoh_demo | `61e5971775f7e82e54edc718313597499471ad3df8f15211c67c8db1d05f05e2` | 8873–8923 | 10000 | 21 | 4 |
| diablo2_demo | `59cff340dabe88bc84e604ec5e05458398391dcb1f8bd85edd1467fc2cd8c990` | 3475–3525 | 10000 | 12 | 3 |
| mdk2 | `b538a8b28e98534952789bc48d0cdda4cf2dd4f933c03f5f296fe533d7d72f1c` | 4853–4903 | 10000 | 223 | 2 |

All three author-pinned snapshot modules have SHA-256
`390fa221b88ef47d25adeded291eff01ab3758ddf1f28270f45db5187e157625`.
Their independent compiler/source provenance anchors remain distinct and are
retained in the recipes and producer proofs; identical module bytes do not
relabel their provenance as the current checkout. Original actual recorder
SHA-256 remains `c25d29d8687176949eac2119f1cccc05fb880b8ccb92fdc9b12e563ed9ab8268`
for all three. The subsequently maintained recorder repair is not attributed
to these older recordings.

## Admission and verification

`preflight.json` retains the exact recipe and every hash-pinned producer
receipt. A fresh static typed walk of each actual WARP and every segment
verifies module identity, SNAP globals/instances, balanced crossings, contiguous
MARKs, exact counts/run calls/FULL memory hash, and END at exact final EOF.
Both original raw endpoint observations contain all 4,323 mutable globals per
instance and retain the producer's successful all-global comparison proof.
The static check matches SNAP to the original starting globals, independently
decodes the actual presentation getter to its global, and checks both raw
counter endpoints against the all-instance presentation ledger. Guest clock
boundaries are checked separately: 63,860→73,860; 695,685→705,685; and
868,505→878,505 ms. Main presentation counters advance 21, 12 and 223;
all cooperative instances remain zero. MARKs and run calls are not frames.

Two task-local checker assumptions were corrected before allocation: Pharaoh
records its starting counter in SNAP/raw globals and has only ending getter
crossings, and the other producers use `replay-result.json` rather than the
checker’s initially assumed filename. The filename failure and both corrections
are retained. No producer value or gate was changed.

The maintained FULL mode checks memory/crossings and skips the guest GHASH.
To verify every mutable global in each timed repetition too, runner commit
`3acccdbc1` adds opt-in `requireAllGlobals: true`. It derives per-instance
full-word hashes (the existing FNV plus weighted sum, including each global’s
index/type/value words) from the unique hash-pinned original raw endpoints.
Every engine reads every mutable global in every actual instance at BOTH MARK
endpoints and must match those hashes; a missing/changed endpoint or receipt
fails. The observer never writes a guest/global value. Raw original values
and their SHA-256 binding remain retained, separately from these replay hashes.
The extra reads, hashing and verification are inside the measured engine CPU.

Synthetic tests cover actual Wasm globals, both raw schemas, identity/instance/
global/batch failures, changed starting/ending globals, missing endpoint,
constructor restoration, and absent/altered result proofs. Four focused test
entries and the full locked build pass before the explicit-path commit and
immediate strict pull/push. The initial authored fixture exposed an unsupported
root-relative receipt filename; the matcher now accepts that exact filename
with or without a directory prefix while preserving the unique pinned-file
requirement. Its failed test is retained. No recorder/core/emulator source
change was made.

## Whole-engine CPU results

30/30 native process repetitions accepted: five each V8 and SpiderMonkey per
game, alternating engines within each game. Quiet host: AMD EPYC, 4
cores, x64. Engines: V8 version 16.1.15;
JavaScript-C162.0. Exact native ELF hashes/flags/environment,
`lscpu`, and counter source/binary hashes are in
`quiet-box/remote/environment.json`.

CPU is wait4 whole-engine user and user+system over all engine threads,
including startup, compilation, restore, tier-up and verification. Each column
is its own median of five observations. Speed is actual guest ms divided by
median user+system CPU ms. Presentation ceiling is actual presentation events
×1000 divided by that same CPU median. Neither is measured browser FPS or a
shared ops-box CPU result. This batch is not an optimization A/B.

| Game | Engine | Median user CPU ms | Median user+system CPU ms | Guest ms / CPU ms | Presentation ceiling / CPU s |
| --- | --- | ---: | ---: | ---: | ---: |
| pharaoh_demo | V8 | 1011.913 | 1312.690 | 7.618 | 15.998 |
| pharaoh_demo | SpiderMonkey | 780.363 | 924.102 | 10.821 | 22.725 |
| diablo2_demo | V8 | 3623.856 | 4012.582 | 2.492 | 2.991 |
| diablo2_demo | SpiderMonkey | 3689.885 | 3860.656 | 2.590 | 3.108 |
| mdk2 | V8 | 42168.375 | 42672.219 | 0.234 | 5.226 |
| mdk2 | SpiderMonkey | 56045.372 | 56427.669 | 0.177 | 3.952 |

Pure replay time is diagnostic only: it excludes host imports and startup,
compile and restore work, and must not replace the CPU results above.

| Game | Engine | Median pure ms (diagnostic) |
| --- | --- | ---: |
| pharaoh_demo | V8 | 337.009 |
| pharaoh_demo | SpiderMonkey | 450.558 |
| diablo2_demo | V8 | 497.117 |
| diablo2_demo | SpiderMonkey | 489.052 |
| mdk2 | V8 | 4938.109 |
| mdk2 | SpiderMonkey | 6157.235 |

`metrics.json` retains every observation, separate user and total medians,
both user- and total-based speed/ceiling formulas, and CPU normalization per
guest second/presentation. `validate-results.cjs` reaccepts all 30 native raw
receipts, global endpoint proofs and suite records, exercises all five retained
suite aggregates, and rechecks every immutable producer receipt. Each engine
exits normally, with native identity unchanged, no observed descendants/leaks,
exact FULL memory/crossing/count/END acceptance, no loose changes/settings/flush,
and all 4,323 globals checked in all instances at both endpoints.

## Lifecycle and recovery

Box `bx_9nqj42t4` was created 2026-12-02T15:49:41.434Z, with server expiry 2026-12-02T18:39:41.434Z.
The maintained global lock/capacity reservation and independent finite watchdog
were armed; the hard deadline is retained in the lease. Only exact pinned
modules, WASNAP/WARP segments and the three standalone replay tools were
uploaded. No games or repository copy were sent. The native CPU counter is
compiled from its pinned source through stdin by the maintained runner.

Each accepted record and raw receipt was saved locally before the next engine
started, independently of final cleanup. All unique results were fetched before
STOP. Stop operation `stop_885d5f9742f2c2fb` reports stopped at
2026-12-02T16:00:24.845Z, independently verified **archived** at
2026-12-02T16:00:25.023Z. A separate final API GET and file timestamp/hash
checks are retained. The final API GET reports creation at 15:49:41.036Z,
398 ms earlier than the allocation response; both original timestamps are
preserved without reconciliation. Archived/stopped is successful cleanup. Delete time and
receipt are null; no DELETE was attempted and no foreign box was acted on.

`manifest.json` freezes the three recipes, five repetitions and the mandatory
all-global check. `quiet-box/plan.json` is the actual execution plan;
`run-plan.cjs` admitted that plan only after checking maintained tool pins and
disk reserve. `quiet-box/records/rep-{0..4}/` and `remote/` retain the
suite-consumable records and raw native evidence. `RECOVERY.md` and the
explicit Git patches record source recovery without source/media archives.
`telegram-table.txt` is prepared for coordinator delivery; this worker sends
no unsolicited owner message. Root `result.json` is written last after final
publication, evidence readback and owned-process closure.
The task stops after this one batch.
