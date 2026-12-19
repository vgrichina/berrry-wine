# Original KKnD Xtreme Evolved Walkover — 8016

The restored original Windows `kknd_xtreme_demo` now has proven owned-infantry
control, an earned gameplay snapshot, a complete original WARP and verified quiet
V8/SpiderMonkey CPU receipts. The canonical entry is
`scratch/perf-suite/kknd_xtreme_demo`. The author run is
`scratch/runs/kknd-xtreme-owned-gameplay-20261218T8016`.

The matched control leaves selected infantry at (382,282); an ordinary left
command sends it to (450,285), and a later command returns it. The two-batch
selection pulse spans actual game polling (`0x8001`, then `0x8000`) despite
containing no presentation. The longer destination hold spans seven genuine
presentations. No emulator repair or claim that a longer hold was necessary
follows from these observations. Original assets are unchanged.

The actual measurement snapshot is batch 5501, earned by resuming the verified
5500 bootstrap and running one million blocks. Fresh A/C/R passes all 512 MiB,
5150 mutable globals per instance, all 21 Host parts, 51,587 import crossings
and digest, PNG and non-META round trip. Every recorder START memory byte,
original mutable global value and Host part matches that snapshot. Its exact
page-delta envelope and payload depend on the retained original 5500 save;
keep all of them. The canonical entry links these dependencies explicitly.

The complete original 5501..5533 window contains 32 run calls, 32,000,000 blocks,
15,907 API calls, **115 presentation events**, 6,400,000 virtual guest
milliseconds, 59,374 export crossings and 52,274 import crossings. Four scanner
workers joined. Strict replay matches all 512 MiB and every one of 14,006 raw
global values across both instances. Original START/MARK/actualEND Host parts,
matched ordinary full state/API/crossing report and PNG all pass. Both endpoints
were personally reviewed. The canonical recipe SHA-256 is
`f5d0f826b5d22318436e947cc985945f4cf1f0222808f8e69892289d3a4b83f5`.

Canonical WAT comes directly from Git
`fad7c0f265aa6ee71cf3eac07ba19846a11056c3`, compiled through the maintained
compiler without foreign WAT WIP. Its original module SHA-256 is
`7b44bfee1a637556d41bf16ff22024499370607ba3c8d6c47a805e35a062d8a6`;
the exact maintained snapshot/replay twin is
`4ede8a3d32cabd5656056ee231090613af12a4c8efb4b876ef20b7e8d44c1037`.
The latter adds only the snapshot run-depth cell to the original 7002-global
prefix. Actual host JavaScript uses `55020e2de…` plus a retained exact
worker-owned `tools/fold-capture.cjs` patch for complete instance boundary
counters. All 175 actually compiled capture source pins cold-recover exactly;
no loaded source changed during capture. This worker does not commit the
other worker's JavaScript or interpreter optimization.

The quiet batch contains KKnD and a retained Total Annihilation reference,
five original repetitions per engine, **20/20 verified samples**. Each sample
retains independent native ELF/counter/process custody, complete WARP counts,
full memory endpoints and all 5151 mutable global values per instance. The
metric is whole-process wait4 **user+system**, including all threads, startup,
compile, restore, tier-up and verification. These are corpus costs, with no
optimization gain or achieved browser FPS claim.

| Engine | Median CPU ms | CPU ms / presentation | Five CPU samples, ms |
| --- | ---: | ---: | --- |
| V8 16.2.50 | 1409.638 | 12.257722 | 1506.273, 1385.261, 1409.638, 1391.909, 1525.508 |
| SpiderMonkey JavaScript-C163.0 | 1641.077 | 14.270235 | 1641.077, 1608.808, 1617.799, 1661.027, 1703.768 |

The quiet box is four-core AMD EPYC, `bx_4q2ggs5n`, created
2026-12-18T10:19:44.646Z. Unique evidence was fetched and verified before the box
was archived at 10:20:57.685Z, verified 10:20:57.900Z, operation
`stop_ae6d5b8f2239b0af`. Its recorded expiry is 13:09:44.646Z. The independent
finite watchdog was installed before allocation. The outer scope closes 0,
both EOFs, no tracked leaks or veto; the final receipt records any post-exit
watchdog cleanup. No unassigned box was touched.

`recipe.json` is the exact small suite recipe; `recovery.json` pins the inputs,
module/source/engine identities, original box receipt and recovery instructions.
Git holds source and recovery metadata. Original evidence and ignored binaries
remain in the author run and canonical hardlinks. The authenticated gzip and
snapshot dictionary reproduce all 21,214,852 RAW WARP bytes with SHA-256
`ba007390c0e8e66dd1fbd7d1c3da301da210b637b94ff9783b9e5819e5e02891`.
Failed seed observer, checker/probe/compactor attempts, cancelled first capture,
RAM refusal, first packaging error, preallocation directory error and initial
publication-checker error remain separate. Their later fresh successful scopes
do not relabel those failures. See the [dated author note](../../../../re-notes/kknd-xtreme-owned-gameplay-8016-20261218.md).

## 2026-12-19 recorded-module rerun

Five exact repetitions per native engine now also have explicit USER CPU
baselines: V8 1352.610 ms and SpiderMonkey 1653.359 ms. These repeat the
recorded module, not current main. See the [dated evidence and scope](../../../../re-notes/rts-recorded-user-cpu-baselines-20261219.md).
