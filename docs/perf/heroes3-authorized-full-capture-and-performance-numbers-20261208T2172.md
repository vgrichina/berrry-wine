# Heroes III prepared-window measurements, 2172

The owner-authorized unchanged 2112 Day 1 gameplay window, batches 1876–1878,
completed one 800×600 DirectDraw compositor publication in 10,539 guest ms.
Five fresh native Node processes on a quiet benchmark box measured these numbers:

| Metric | Actual middle sample, sorted by user CPU |
| --- | ---: |
| fps (completed presentations / native user CPU second) | 9.404683532399135 |
| guestFps (completed presentations / guest second) | 0.09488566277635449 |
| cpuMsPerFrame (native user CPU ms / completed presentation) | 106.330 |

The selected numerator is **106,330 user microseconds**, and the denominator is
**one completed presentation**, renderer sequence 275→276 at batch 1877. User
CPU samples sorted ascending were 67,443; 74,212; 106,330; 110,420; 113,806 us.
`process.cpuUsage()` measures the native Node process across its threads over
only the prepared loop interval, including host/compositor work. Startup,
snapshot restore, full-state observation, and ordinary game exit are outside
that numerator. System CPU is retained separately and is excluded. No fixture
or replay wall time supplied these numbers. Logical game frames and physical
monitor FPS are unknown; this fps is a CPU-derived presentation rate.

All five runs crossed retired blocks 373618360→373671058 (52,698), guest time
74729679→74740218, and paused time 6007→6007. Each completed one presentation
and exited natively with code zero. A separate full original observation and
independent recording captured the same interval; their endpoints, crossings,
input coverage, and earned load proof compare exactly. Both guest legs exited
normally and released inputs. The completed original publication pixel SHA-256
is `c63cfc383a52d6934b01c36aaad300d31b3f43bc8516d1d2798abce643094996`.
The ordinary CPU samples have matching interval counters and presentation count;
full-state observers were excluded from those timed samples.

Five fresh-process V8 16.1.95 and five SpiderMonkey JavaScript-C163.0 replays
passed full-state hashes `[122324065,1017226850]`, marks 1876–1878, native exit
zero, and independent descendant custody checks. Their whole-process user CPU
medians, 1881.254 ms and 1083.286 ms respectively, include compilation, restore,
and verification. They are separate diagnostics, not the prepared-window CPU
numerator. The maintained suite qualification remains open: compressed endpoint
preparation reports **original input coverage mismatch**, although original and
independent-record coverage match each other. That gate is not waived. Earlier
closed failed scopes and their logs remain evidence; no further gameplay or
exit investigation was needed.

Measurement engine: Node v24.22.1, V8 13.6.233.17-node.58, executable SHA-256
`e32e2d16081cf644f88392934288086e7662529d0d43277c34f7aad2207cfafb`.
Hardware: AMD EPYC x86-64, four CPUs, four cores, one thread/core, KVM.
Box `bx_kjp2kz24` (`wine-bench-heroes2172-202612080932`) had a three-hour TTL
expiring 2026-12-08T12:32:53.283Z and an independent finite watchdog. All 178
retrieved evidence files passed SHA-256 verification and fsync before stop.
It was archived at 2026-12-08T09:53:52.187Z; stop receipt
`stop_13f4a4dbf676c4e3` is completed. Archival is normal cleanup; no delete call.

Published source base: `eb3d51490de23363c4c011b5c27cfff52c3d3d96`.
Canonical module SHA-256:
`065bad1a3c00863aa1ee71a61572cab5eeca871f16863343092e2720b5f358f6`.
Snapshot/replay twin SHA-256:
`1952fc87831dab3efb7976194c98c3e9f3cd95de1c2b632c5ed829907ece81bb`.
Both are preserved in shared run 2084. The unchanged 2112 seed SHA-256 is
`eed9efc9f74625b571b5b27223f51b79e4f2e045e0f6d83b754769e899ea5c9d`.
Sparse runtime transfer reused the authenticated 2124 source inventory and
instrumentation overlays rather than a whole repository copy. Full runtime file
pins, exact Git identities and patches are retained; capture4 source patch
SHA-256 is `9704e0f53530aafd960b12ad6db1357097906c474d73590a292d58bd9202e7c6`.
The host/instrumentation overlay is a provenance caveat beside the unchanged
published module and actual measurements.

Two narrow producer fixes permit post-window thread instantiation after sealed
observation and use the maintained 128 MiB bounded gzip segment limit instead
of 8 MiB. Both locked builds and focused actual native ExitProcess original /
record tests pass. Own commits `ab5768e128a0c7143a89f1ff41ad2674ce08784a` and
`6723131ccb7a5ed2e538f5ec952e64f80a2c7ab0` remain unpublished: strict pull
refused to overwrite eight foreign WIP files. No foreign changes were staged.

Numeric suite entry:
`scratch/perf-suite/heroes3_demo/authorized-full-capture-and-performance-numbers-20261208T2172.json`.
Evidence and final receipt:
`scratch/runs/heroes3-authorized-full-capture-and-performance-numbers-20261208T2172/`.
`retention.json` maps lossless compressed proof JSON, duplicate-module recovery,
byte-identical older WARP recovery, and superseded task-owned saves pruned after
verification. The newest original/record start/end saves and WARP chain remain;
shared seeds, module pair, selected 2112 scene PNG, and frozen evidence remain
untouched. No source-tree snapshot, media copy, or frame series was retained.
