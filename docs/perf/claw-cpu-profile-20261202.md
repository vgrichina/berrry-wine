# Captain Claw native CPU profile, 2026-12-02

T-cdda2617 collected real Linux CPU samples over the immutable original-game
Claw WARP window. Five V8 recordings contain **948 in-window samples**;
`$uop_fast` is the largest named leaf, **206 samples / 21.73%** of sampled user
CPU. These are measurements of native strict replay, not an estimate made from
execution counts. No optimization was implemented or ranked.

SpiderMonkey produced **1,044 real samples**, but the installed release shell
does not supply usable JIT symbols. Its attribution remains **100% unknown**.
V8 results do not establish SpiderMonkey hot paths. This report provides a
usable V8 profile and an evidenced limitation for this specific SM platform.

Evidence root: `scratch/runs/20261202-claw-cpu-profile/` (ignored). All paths
below are relative to that root unless explicitly prefixed. Raw samples, native
perf data, JIT dumps, maps, receipts, failed probes and exact recovery patches
are retained there. Historical recipes and census reports were not edited.

## Exact work and symbol identities

| Identity | Value |
| --- | --- |
| Canonical recipe | `scratch/perf-suite/captain_claw_demo/recipe.json` |
| Recipe SHA-256 | `caccd81bf25ed82ee7ab7c0c797696c0dc33bdad7f712588cf323bcf40ed4cb9` |
| Executed snapshot twin SHA-256 | `08c54b7678067b060f07db85992516226b0d1a16b17dc7d049a6267de1210cb8` |
| Original base module SHA-256 | `c343bec435d201d9c9864b593bfa3aba1a316bf5ccddc3b8080f96efdae68644` |
| WARP SHA-256 | `aa5c2f44846aa5f83a546bb2d4baf2b9852500c54fd7590dfebbdb3ce32d6be9` |
| Snapshot SHA-256 | `fdf6ff4ccecd01d58b3cdc759aaf41b891c82254e8810e205ea2acc064b496a6` |
| Source Git identity | `daeb4075c1656aa829fb972a69acf112743ada1a` plus canonical history source patch |
| Source patch SHA-256 | `60d98d8a473c5f764c442ddceae7032c8821e41570d4f90e375e88bed4521afc` |
| Compiler fingerprint | `1222cc916258b28ab9c352dd27e6f0e98ffb788d5de299a30ec2d03d8a27bf56` |
| Retained compiler facts SHA-256 | `e6122ad22f3dfb4795e647a96f70bcf2cc4698a00b981eb4c623692503a63ce2` |
| Bound name map SHA-256 | `8cdedd559dd46c0a7ca242bde81373d19d6c8bfcc0383048feda6204e0b9008e` |

`bind-map.cjs` / `function-map-binding.json` verify all 152 compiler source
input hashes against that Git commit plus the canonical history patch, in
memory. Archived compiler facts are tied to the base by the retained archive
manifest. All 17,701 original function bodies match the snapshot twin byte for
byte at preserved indices; applying `prepareModuleBytes(base)` reproduces the
entire executed twin. Its appended depth wrapper keeps its binary name.
`compiler-facts.json`, `function-map.json` and binding receipts are retained.
Current build facts were not substituted for historical names.

The newer census `1e166cf7c2` describes a different module. Neither its counts
nor historical whole-process CPU receipts normalize these samples.

The independent `warp-audit.json` establishes marks 1700 through 1800, guest
time 169951 through 179951 ms, 100 main presentations (615 through 715), zero
T1 presentations, 500 `run` exports (**T0 400, T1 100**), 15,406 exports and
86,973 imports across both instances, with zero MEM records. There are 101
marks; marks are not frames. Every accepted replay strictly checks arguments,
results and full memory hash `[1712863497,1621611938]`, with no loose matches,
settings or flush. The original-game export work is reproduced; no new local
game run or local CPU benchmark was performed.

## Native route, boundaries and coverage

The maintained `tools/wasm-replay-profile.cjs` uses Linux perf rather than a
count census. Its only replay-core change is an optional synchronous `onMark`
observer. The generated engine script pauses at the first and last marks.
The controller enables/disables `cpu-clock:u` sampling at 997 Hz using perf's
control FIFO and acknowledgement FIFO. It records monotonic timestamps before
and after each acknowledgement. Restore, compilation before the first mark,
and final full-memory verification follow different sides of these boundaries.
Replay's logical clock is a constant zero; it supplies no CPU timing.

`perf --clockid mono --call-graph fp` retains actual leaf IPs and raw stacks for
all inherited engine threads. `analyze.cjs` includes only timestamps between
the first enable acknowledgement and the last disable request, excluding
uncertain acknowledgement edges. **Zero samples were excluded as edges**, and
zero foreign process samples occurred in either aggregate. Timestamp text has
1 microsecond resolution. Small synchronous boundary callback tails and
background work while the main thread is paused can still be sampled; these
are not claimed to be guest instruction CPU. Frame-pointer stacks can be
incomplete; this report uses exclusive leaf periods, never summed inclusive
frames. No hardware-cycle attribution or kernel CPU coverage is claimed.

Each receipt binds the engine PID, process start token, ELF SHA, flags, script
SHA, collector SHA, module/WARP SHA, boundary counts and strict verdict.
Both boundaries retain `/proc/PID/maps`, live perf maps if present, thread and
descendant lists. Identity checks are boundary observations, not a continuous
kernel custody journal. Both guest instances execute within the one engine
process; their shared compiled code prevents a per-instance CPU split.
Final audit found all native engines absent, 12 successful sampled captures
(ten batch plus two final collector checks), and no recorded perf loss records.
Absence of recorded loss does not prove absence of sampling bias.

The host was a quiet four-core x86-64 AMD EPYC Boat box, Linux perf 6.8.12.
Unprivileged perf was denied (`perf_event_paranoid=4`); `sudo -n perf` worked.
The engine child was dropped back to UID/GID 1000. Only replay dependencies,
the exact Wasm/WARP and orchestration were uploaded; no game files or repo copy.

| Engine | Exact native identity | Tier / map route |
| --- | --- | --- |
| V8 16.1.9 | SHA `0f06ec7cea437609c447c91cfb1d786f0894752c0bbd58143a6811fb225b628f`; ELF build ID `27acfa92f568d80c` | `--no-liftoff --no-wasm-lazy-compilation`; TurboFan; `--perf-prof`, then `perf inject --jit` |
| SpiderMonkey jsvu 162.0b4 / JavaScript-C162.0 | SHA `c0da70d59f492cf481f44d423a7a13217375b91ade7901744f208903b3ea9198`; ELF build ID `7214c508e012b010dfda73c4fb3b18220c76e098` | `--wasm-compiler=ion`; `IONPERF=func`, `PERF_SPEW_DIR`; no usable JIT map |

These are forced native tiers, not default browser tiers. The supported V8
route follows [V8's Linux perf documentation](https://v8.dev/docs/linux-perf).
The SM feasibility probe follows the JIT map mechanism described in
[Mozilla's profiling documentation](https://firefox-source-docs.mozilla.org/performance/jit_profiling_with_samply.html).
Exact commands and environment are in `plan.json`, per-trial `receipt.json`
and `environment.json`.

## Measured V8 leaves

Percentages below divide sampled leaf periods by all included V8 periods,
including native, JS and unknown work. Each recorded period was 1,003,009 ns;
the sum is 950,852,532 sampled period-ns over five repetitions. This is a
statistical weight, not an independently normalized fixed-window CPU receipt.

| Named leaf | Samples | Share of sampled user CPU |
| --- | ---: | ---: |
| `$uop_fast` | 206 | 21.73% |
| `$th_load32_rop` | 43 | 4.54% |
| `$memcpy` | 32 | 3.38% |
| `$branch_end_at` | 21 | 2.22% |
| `$guest_page_affine_span` | 21 | 2.22% |
| `$page_watch_write_one` | 19 | 2.00% |
| `$page_resolve` | 18 | 1.90% |
| `$handle_IDirectDrawSurface_BltFast` | 14 | 1.48% |
| `$dx_ckey_copy_rect` | 14 | 1.48% |
| `$uop_run` | 11 | 1.16% |

All Wasm leaves total 71.94%. Named JIT leaves account for 8.12% (including
`GraphReducer::ReduceTop` and code generation), named replay-host leaves 3.06%,
named GC leaves 0.21% (including `Scavenger::ScavengePage`), other native/JS
residual 13.92%, and unresolved leaves 2.74%. JIT/GC/replay-host labels are
heuristic symbol matches and **lower bounds**, not complete cost accounting.
Residual work can include additional JIT, GC, bridges or replay activity.
`analysis.json` retains every leaf and per-thread/per-repetition counts.

This establishes named hot paths, not an optimization benefit prediction.
The 948 samples are too few for precise small-leaf shares; samples within a
short replay can be correlated. No confidence interval assuming independent
samples is asserted. Internal operations inside `$uop_fast`, guest PCs,
per-import CPU and per-instance shares remain unknown.

Recorded imports execute replay callbacks rather than original browser host
implementations. Original rendering/audio/other host import body CPU is
therefore outside this measurement and **unknown**, not zero. All recorded
crossings are verified, but their frequency does not assign CPU to them.

## SpiderMonkey limitation, bounded checks

`diagnostics/sm-build-probe.json` reports
`getBuildConfiguration().profiling === false`. Neither the documented
`IONPERF=func` route nor retained live map checks supplied usable JIT address
names. Two initial native captures (189 and 208 samples) and five final batch
captures consistently left the sampled code unresolved. The batch's 1,044
samples are retained as 100% unattributed; GC/JIT/Wasm/host splits are unknown.

The small `wasmExtractCode` feasibility probe returned relative code offsets
without an absolute code base, insufficient to bind ASLR IPs. The shell's
`readGeckoProfilingStack` inspects the current stack, not asynchronous CPU
samples; single-step profiling is limited to other architectures in this
build. These are not substitutes for a sampling map. Raw build/help/extract
probes, process maps and samples are retained. The next requirement for SM is
a profiling-enabled, symbolizable native shell with the same replay verified
again; this task did not build another engine or infer SM shares from V8.

## Overhead and normalization limits

The quiet batch ran five repetitions of each engine in three modes: plain,
map-enabled, and map-enabled plus perf sampling (30 strict replays). Order
reverses on odd repetitions. Fresh matching `wait4` receipts measure the
engine child and all its threads, user plus system CPU, including compilation,
restore and final hashing. They are descriptive whole-process overhead checks,
**not** the fixed-window CPU denominator. No mismatched historical receipt was
reused. The sampler process's own CPU is not included in these child receipts.

| Engine / mode | Median whole-process CPU ms | Range ms |
| --- | ---: | ---: |
| V8 plain | 8826.948 | 8210.901–9096.309 |
| V8 maps | 9137.851 | 8262.490–9453.052 |
| V8 sampled | 8437.442 | 7962.748–9021.428 |
| SM plain | 1870.263 | 1637.104–1896.247 |
| SM maps | 1860.437 | 1617.794–2051.401 |
| SM sampled | 1767.577 | 1621.169–1817.600 |

V8 median maps/plain is +3.52%, sampled/maps −7.66%, sampled/plain −4.41%.
SM equivalents are −0.53%, −4.99%, −5.49%. Overlapping variability and
compilation outside the sampled window prevent a reliable overhead estimate;
negative ratios are not speedups. **Fixed-window sampling overhead remains
unresolved**, and no unperturbed exact-window CPU total is claimed. Native
sampling itself and JIT instrumentation can perturb the distribution.

## Reproduction, failures and retained evidence

Run only on an owned quiet bench box. Recover canonical module/WARP from the
recipe, verify the identities above, and provide config fields shown in each
receipt (`engine`, native `executable`, `flags`, `environment`, `wasm`, `log`,
`start:1700`, `end:1800`, `instances:2`, unique `output`, wait4 `counter`,
`mode`, `frequency:997`, finite `timeoutMs`). Then:

```sh
node tools/wasm-replay-profile.cjs collect CONFIG.json
sudo -n perf inject --jit -i OUTPUT/perf.data -o OUTPUT/perf.jit.data
sudo -n perf script -i OUTPUT/perf.jit.data -F comm,pid,tid,time,period,event,ip,sym,dso > OUTPUT/samples.txt
node tools/wasm-replay-profile.cjs decode OUTPUT/samples.txt OUTPUT/module-map.json ENGINE_PID
```

`batch.cjs`, `trial-remote.cjs`, `analyze.cjs` and `bind-map.cjs` retain the
actual run and stricter monotonic boundary filter/map binding. Decode alone
reports binary indices for stripped internal names; it never silently loads
current compiler facts. `profiles/<engine>-<mode>-<0..4>/` holds the receipts
and raw captures; final validation directories hold two additional native
checks, excluded from the five-repetition aggregates. Per-trial `.index.json`
files hash the archives; `extra.index.json` hashes the diagnostic archive.

The 30-run batch used collector SHA
`44812462eca7f7473c4f3adbc4b56c1386b758ae41a4f331bf5f3f573f2f81c4`.
The published collector SHA is
`84b6ffddab761f2281152cf3a54270d68ed8d49a4c6b2c0c06fdb379caf753d2`.
The only subsequent collector change made acknowledgement waits nonblocking
and finite. `published-to-batch-collector.patch` recovers the exact executed
batch source, and `collector-versions.json` pins both. Two fresh final native
captures using the published collector passed strict full-hash replay.

Excluded feasibility failures remain visible: the first V8 collector consumed
four bytes of a five-byte perf ACK and failed at the second boundary (killed,
excluded); a fresh V8 scope passed replay but its first decoder rejected
multiline perf output (decoder corrected, scope excluded). Initial SM scopes
did not provide maps. An initial SM help call used the wrong argument form;
the fresh corrected probe passed. A packaging scope failed after audit; a
separate recovery scope retained and hash-verified the diagnostics. Early
cleanup initially refused 32 prospective `.error.json` paths that successful
trials never created; `cleanup-inventory-correction.json` checks their success
receipts and removes only those nonexistent failure-only paths. All unique
produced evidence was verified locally before STOP. No failed endpoint was
reused to continue its failed runtime scope.

Focused synthetic two-instance boundary/hash/decoder/partial-ACK/deadline
tests and all 12 replay-settings checks passed. The full locked build passed
(`focused-tests-publish.log`, `build-publish.log`). No optimization changes or
shared census/bench-tool edits were made.

Box `bx_8nkpqb35`, `wine-bench-claw-profile-202612020955`, created
2026-12-02T09:56:03.919Z, expiry 2026-12-02T10:54:23.919Z, is **archived**.
Independent finite watchdog was armed before allocation. STOP operation
`stop_330f69b253abff92` stopped it at 2026-12-02T10:22:10.384Z; subsequent
independent GET verified archived state. See `fetch-before-stop.json`,
`stop-receipt.json`, `independent-stop-verification.json` and `lease.json`.
No DELETE was attempted; delete time is null. `result.json` is written last
after publication and final evidence checks.
