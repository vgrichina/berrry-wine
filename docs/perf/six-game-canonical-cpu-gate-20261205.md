# Six-game canonical CPU regression gate

The maintained `tools/canonical-cpu-gate.cjs` command now selects RA95, BG2,
Solitaire, Heroes III, AoEII and Claw as one fixed suite. This extends the
[original gate](canonical-cpu-gate.md); the three-game tables there remain
historical evidence. No scheduler or separate acceptance step is added.

Run with Node 24 (retained snapshots need native zstd):

```sh
/home/user/.nvm/versions/node/v24.18.1/bin/node tools/canonical-cpu-gate.cjs plan
/home/user/.nvm/versions/node/v24.18.1/bin/node tools/canonical-cpu-gate.cjs run scratch/runs/NEW_ID
# Later, compare against this complete six-game cohort:
/home/user/.nvm/versions/node/v24.18.1/bin/node tools/canonical-cpu-gate.cjs run scratch/runs/NEXT_ID scratch/runs/NEW_ID
/home/user/.nvm/versions/node/v24.18.1/bin/node tools/canonical-cpu-gate.cjs compare scratch/runs/NEXT_ID scratch/runs/NEW_ID
```

The immutable manifest retains every original RA95/BG2/Sol identity and adds
the original Heroes III exact-checkpoint capture-boundary, AoEII and Claw
current-level gameplay recipes. Recipe, module, WARP and segments, work,
presentation denominator and both memory/global endpoints must match exactly.
The original raw-globals selector fix `bb5116df6` remains in effect; no hash,
layout or globals admission rule is weakened. The prior independent baselines
in `36e07819d` are unchanged and are not silently reused as this cohort.

All six workloads must pass native V8 and SpiderMonkey preflight before any
allocation. Preflight uses pinned replay tools, the exact remote-to-local file
mapping (including segmented WARPs), strict FULL replay, all 512 MiB of memory
and every mutable global in every instance at BOTH endpoints. It uses global
emulator flocks and finite native supervision. Local timing is disabled.
The retained local ELF identities may differ from the timed remote ELF pins;
preflight makes no performance comparison between engines or machines.

One quiet `wine-bench-*` box then executes five repetitions per engine per game:
60 native processes, sequentially. The maintained bench runner enforces the
global two-box cap, independent watchdog and server TTL below three hours.
Only pinned replay modules, WASNAP/WARP data and standalone replay tools are
uploaded. All 241 required remote files (environment plus four receipts per
sample) must be retrieved and match sealed SHA-256 and size before STOP.
Final audit requires the exact planned filenames, validated custody and exit
receipts, original hashed perf-suite records and independently verified archive.

CPU is whole-process wait4 USER+SYS, including startup, compilation, restore,
tier-up and correctness checks. Audit recomputes each median from the five raw
integer receipts; USER and SYS come from the same middle receipt. Normalization
uses actual guest time and original presentation events. Solitaire's two GDI
changed-display publications remain explicitly labelled; logical frames remain
null. These are not achieved browser FPS numbers.

The first six-game invocation establishes a baseline without a historical
regression or optimization claim. Comparable later results fail only for a
strictly greater than 3% increase; exact 3% passes using integer arithmetic.
Changed workload, module, engine ELF/version/flags, host class, runner, counter
or verification scope remains incomparable without a percentage. Stored
report medians cannot replace raw receipt admission.

Candidate builds still use the maintained code-only qualifier. Frozen 17809
versus current 17819 function declarations remain INCOMPARABLE; this suite
extension does not remap declarations or establish a current-main speedup.
Distinct capture modules are distinct tested builds even within this suite.

Validation uses authored synthetic tests for all six selections, each capture's
identity refusals before allocation, twelve recomputed medians, invalid counter
aliases, >3% and exact-3% boundaries, strict candidate semantics and remote
digest verification. Recovery and execution evidence live in
`scratch/runs/six-game-canonical-quiet-regression-gate-20261205T210523/`.
The canonical entry is
`scratch/perf-suite/six-game-canonical-cpu-gate-20261205/`.

## Bounded execution outcome

Implementation `c4f1c10aa` passed 21 focused tests, the synthetic bench lifecycle
tests and `flock /tmp/wine-build.lock bash tools/build.sh`, then was immediately
pulled and pushed on main. The complete six-game plan passes immutable artifact
admission; the first three manifest entries equal their original values.

The single maintained `run` attempt stopped before allocation. RA95 passed
native V8 and SpiderMonkey strict FULL replay with all 512 MiB of memory and
all 4411 globals in both instances at BOTH endpoints. At BG2 V8 admission,
all three global slot flocks returned reserved exit 200, with no engine
started, no signal and no leaked process. The run exited 1 with
`no free local replay slot; no runtime started`. Per the bounded-attempt rule,
there was no retry. BG2, Sol, Heroes III, AoEII and Claw were not replayed in
this attempt, and a complete preflight was not achieved.

No quiet box was allocated and no timed sample was collected. CPU, box ID,
state, creation, expiry and stop receipt are null. There is no six-game measured
baseline or cross-run comparison from this attempt. Earlier three-game
measurements, including `bx_ktg92nvj`'s verified archived state, remain historical
evidence. The fixed suite implementation is ready for a later invocation when
preflight resources are available; this outcome does not qualify performance.

## Bounded local slot admission

Local preflight now waits at most 180 seconds for each engine's slot admission,
with one deadline shared across all three slot probes and subsequent polling.
Only reserved exit 200 with no signal or leaked process is retried: no engine
has started in that case. Each probe closes before the next, so no lock is held
while waiting for another. SIGINT/SIGTERM cancels admission immediately; a
started engine is never retried, and its 240/255-second runtime/cleanup deadlines
remain unchanged. Exhausted admission refuses the run before box allocation.
Authored tests cover real flock contention followed by release, the shared
deadline, cancellation while waiting and after a probe, and no retry of started
or uncertain runtimes. Evidence for the fresh invocation is
`scratch/runs/six-game-gate-bounded-slot-admission-20261205T211614/`.

## Complete six-game baseline (bounded admission run)

Implementation `d6a906956` passed 25 focused tests, synthetic bench lifecycle
tests and the full locked build, then was published immediately. The one fresh
maintained invocation completed all twelve strict native preflights and all
60 quiet trials. Actual RA95 admission exercised 13 reserved busy probes before
probe 14 acquired slot 2; only one engine then started. Every original capture,
module, segmented WARP, work identity and engine binding stayed unchanged.

Median whole-process wait4 USER+SYS milliseconds (five receipts per cell):

| Capture | V8 ms | SpiderMonkey ms | Guest ms | Presentations |
|---|---:|---:|---:|---:|
| red_alert_95_demo | 6207.112 | 6718.674 | 10032 | 146 |
| baldurs_gate2_demo | 8415.611 | 10160.333 | 9820 | 296 |
| sol | 1596.978 | 931.502 | 10000 | 2 |
| heroes3_demo | 2858.448 | 2293.514 | 10000 | 13 |
| aoe2 | 2534.261 | 1677.659 | 10000 | 45 |
| captain_claw_demo | 1570.787 | 1199.460 | 10000 | 100 |

Solitaire presentations are audited GDI changed-display publications; logical
game frames remain null. The retained report provides the corresponding
CPU ms per actual guest second and per recorded presentation, with USER and
SYS from each selected middle receipt. This is the first complete six-game
cohort; no historical regression percentage, speedup or browser FPS is claimed.
The frozen/current declaration mismatch remains INCOMPARABLE without mapping.

The single quiet box, `bx_bd7b9z9n`, had four AMD EPYC cores, V8 16.1.72
and SpiderMonkey C162.0 with the manifest ELF identities. It was created
2026-12-05T21:20:40.812Z, with expiry 2026-12-06T00:10:40.812Z.
All 241 required files were retrieved and independently SHA-256/size verified
before actual STOP 2026-12-05T21:30:24.990Z (operation
`stop_88843920cc155e78`). A separate API read confirmed archived state.
The runner and independent watchdog exited; no owned replay process remains.
Evidence is in `scratch/runs/six-game-gate-bounded-slot-admission-20261205T211614/`
and its new isolated perf-suite entry; historical baselines remain unchanged.
