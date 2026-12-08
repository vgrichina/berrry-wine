# Heroes III LDX32 candidate: measured negative result, 2384

One within-arm window-base reuse candidate was built and measured on the exact
compact2372 ACTIVE109 route. It does not establish a useful gain, so the
experimental interpreter change was removed. The focused semantic regression
test remains. This is Win98 emulator compatibility/performance engineering;
no guest instructions, input route, memory, trap or clock semantics were patched.

Five alternating USER pairs on quiet owned `bx_xkxvvjag` (AMD EPYC, four CPUs):

| Pair | Order | Control ms | Candidate ms | Change |
|---|---|---:|---:|---:|
|1|control, candidate|7594.642|6701.281|−11.7630%|
|2|candidate, control|6689.874|6495.592|−2.9041%|
|3|control, candidate|6467.885|6525.854|+0.8963%|
|4|candidate, control|6607.207|6652.867|+0.6911%|
|5|control, candidate|6678.084|6925.719|+3.7082%|

Actual USER middles: **6678.084 → 6652.867 ms (−0.377608%)**.
Ranges:6467.885..7594.642 /6495.592..6925.719ms.
CPUms/presentation:61.2668256881 →61.0354770642.
Only2/5pairs faster; paired middle change+0.691064%; final pair+3.708174%.
No repeatable benefit or optimization acceptance is claimed.

Each side runs batches1873..1985,112batches,109 completed original compositor
presentations,53 terrain changes,52326.949 service-clock guest seconds.
`fps=guestFps=count/guestSeconds=0.0020830566674162484`; physical monitor FPS
and logical game frames are unknown. CPU is native `process.cpuUsage` USER
delta across the prepared window, all process threads/concurrent tier-up
included; compile/restore and endpoint serialization are excluded. SYS is
retained separately. No whole-process replay CPU or cross-box comparison.

The immutable source is published2fb6bad8e929b5d0aaeb50d9fe3e2fe6f6829104,
compiler6d5fa61471d9c3bf72916e035709c1a59647fabb. Both sides use exactly the
2376 RasterCanvas overlay5fe0a05b12a72cc4c1c9b669c50ff1a3efd231e5.
Control moduleSHA7c3d1f98135c50a5fdd281a0b35d48eff91c3f90f3df2e8d4fe499c9cb405436;
candidateSHA b0c1cdcc4623585d3c804b1e6ba147d3528e63b12fa241350532c9e92cbb5656.
Pinned compilation reproduces all control noncustom sections. Candidate
replaces only the code section and retains identical noncode/custom sections;
new locals have no mutable-global or layout effect. The retained patch and
compiler read manifests bind the actual source, including macro expansion.
The original snapshot/container/META remain unchanged: the run adapter
explicitly selects the candidate prepared execution twin after checking equal
mutable-global schema. Actual compiled twin SHA is recorded in every receipt;
this is an experimental code-only substitution, not general crossbuild/WARP
qualification or a fresh current-tip performance claim. Full endpoint memory,
all saved instance globals and all19 canonical host parts compare exactly.

Both engines have fresh matching control AND candidate native inspections:
V816.1.107 TurboFan21952→22080bytes, SpiderMonkey JavaScript-C163.0
Ion21160→21160bytes. The candidate removes V8's duplicate base load, keeps
register subtraction and adds LEA to reconstruct the address. Ion already read
once and adds an ADD. No added helper calls or spills in this integer arm;
whole-function register allocation/layout can change. Additional forced
TurboFan captures compile the exact actual prepared twins on the timing
Node24.22.1/V813.6.233.17-node.58 executable:24192bytes on both sides,
duplicate base read removed with an extra ADD. This separate structural
capture does not identify every dynamically selected gameplay tier. Module,
engine ELF, code and listing hashes and actual capture commands are retained
in `native-inspection.json`. x86-64 only; no ARM64 claim.

The focused test passes28 authored wrap/guard/miss/trap/alias/hist cases on
pinned control, pinned candidate, changed shared build and restored shared
build. It covers a destination overwriting the next op's window base.
The existing entry-state test passes on the candidate. Both changed and final
restored shared trees pass `flock /tmp/wine-build.lock bash tools/build.sh`.
The first build correctly refused the changed function's census identity;
the own experimental identity review was added, then removed with the rejected
source change. Shared builds are validation only; foreign WIP was never the
measured runtime. The original source file is restored byte-for-byte.

All ten timing processes and four separate proof processes pass60 route
checks: all23 canonical chunks at both endpoints, clock,109presentations,
delivered input, explicit actual candidate twin identity and successful
supervisor closure. Both sides' scene and authentic DirectDraw observers match
all109 event/pixel/full chains against2372. No deeper play or costly fullWARP
capture. Missing SpiderMonkey actual-gameplay timing and missing full crossing
observations remain explicit caveats; no cross-engine speedup is claimed.

The initial proof command's remote polling deadline returned UNKNOWN while
its queue was still running. Its owned queue and native processes were stopped,
the entire cohort excluded, and fresh separately named proof2 scopes completed.
An initial static-capture command found no jsvu installation and exited before
native capture; engines were then installed for fresh captures. These failures
are retained. No stale guest control endpoint was contacted.

Evidence is `scratch/runs/heroes3-ldx32-measured-runtime-candidate-20261208T2384/`;
unique2384 prepared-gameplay/summary JSON in `scratch/perf-suite/heroes3_demo/`
retains all pairs, exact denominators, hashes and limits. Git blobs and original
shared input paths recover the runtime; no source tree/media copy is retained.
The final result records SHA/fsync retrieval, box stop/expiry/receipt,
publication outcome and ownership release. No interpreter optimization commit.
