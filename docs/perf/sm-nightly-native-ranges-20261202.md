# Official SpiderMonkey nightly native ranges — 2026-12-02

T-cdda2617's bounded engine prerequisite **passes**: an official Linux x86-64
nightly emitted a native Wasm code-load record that was parsed and checked
against executable process mappings **before release and normal process exit**.
Evidence: `scratch/runs/20261202-sm-nightly-native-ranges/`. This establishes
symbol availability, not CPU attribution or census completion.

## Verified acquisition and configuration

Use the dated [Mozilla nightly archive directory](https://archive.mozilla.org/pub/firefox/nightly/2026/12/2026-12-02-09-56-09-mozilla-central/),
not the mutable latest directory. `acquire.cjs` downloads its shell ZIP and
matching JSON/TXT/mozinfo/checksums, verifies the ZIP against Mozilla's SHA-256
and byte count, then extracts it locally. No build, jsvu replacement or game
download is needed. Retained archive and `engine-recovery.json` recover the
removed extracted duplicate.

| Identity | Exact value |
| --- | --- |
| Shell | `JavaScript-C163.0a1`, Linux x86-64 |
| Official build ID | `20261202095609` |
| Official source revision | `0b40e8928709e7947b220f1a0815cbf0d936d62c` |
| ZIP | `jsshell-linux-x86_64.zip`, 19,759,702 bytes |
| ZIP SHA-256 | `ce48af3b12cb24f8a7ef1567f2e2b0ee14f5f78c533cd0a7e18af06be2ad1909` |
| ELF SHA-256 | `d76a528c95e06578317209efd0eb41d4ff692d8beb5988c0c2dabb17e0b3c448` |
| GNU build ID | `f63167785be2394f3d3fd7bf1f8a000e0ba95cf0` |
| Runtime flags | `--wasm-compiler=ion` |
| Environment | `IONPERF=func`; absolute writable `PERF_SPEW_DIR`; archive directory in `LD_LIBRARY_PATH` |

The source revision is the dated archive's official JSON/TXT provenance,
consistent with its build ID; archive membership is verified by its checksums.
Runtime `getBuildConfiguration()` reports x64, non-debug,
`release_or_beta: false`, `profiling: true`, `jitspew: false`; the complete
object is retained. The companion mozinfo describes the official nightly PGO
browser build and its mozconfig path, not a recovered shell configure command.
The builder's complete generated configuration remains unavailable.

[Exact-revision configure source](https://hg.mozilla.org/mozilla-central/file/0b40e8928709e7947b220f1a0815cbf0d936d62c/js/moz.configure)
maps `--enable-jitdump` to `JS_ION_PERF`, with a nightly default on Linux/macOS.
[Mozilla's profiling documentation](https://firefox-source-docs.mozilla.org/performance/jit_profiling_with_perf.html)
documents `IONPERF` and `PERF_SPEW_DIR`. Enablement here is demonstrated by
actual code-load output, not inferred solely from that default or from the
separate `profiling` configuration property.

## Exact fresh fixture and live range

The newly authored 141-byte module has SHA-256
`d4402aa5be467a259e6bc0c4e35d3589b3d58ec8a5a7c20b14b9afe53d055b10`.
It has no imports and one function, index **0**, named and exported as
`nightly_native_probe_20261202` in module `nightly_native_fixture_20261202`.
It adds 19 to an i32 parameter. The primary instance returns 42 before the
hold and 20 after release. Runtime `wasmFunctionTier` reports `optimized`.

In the successful final scope, PID **1899906**, both pre-release observations
copied the live 2,097,152-byte jitdump, `/proc/PID/stat` and `/proc/PID/maps`.
Each parsed 4,953 complete code-load records, leaving an explicitly incomplete
464-byte buffered tail. The primary record is complete:

| Field | Observed value |
| --- | --- |
| Absolute half-open native range | `[0x1391030dd040, 0x1391030dd069)` |
| Native size | 41 bytes |
| jitdump code index | `606` (distinct from Wasm function index 0) |
| Native byte SHA-256 | `e095c861b551f77ee3f534bb173a398b5f94f6c80aaa77aee028de453e46b20f` |
| Symbol suffix | `Function nightly_native_fixture_20261202.nightly_native_probe_20261202 [optimized] (WASM:0)` |

The full symbol names the absolute `fixture-buffered.js` creation site at
line 4. Exactly one primary record matches this site; it lies wholly inside
a live executable mapping. The first verification timestamp is
`2026-12-02T16:26:20.535Z`, before closure at `16:26:20.792Z`.
The [exact-revision Wasm label source](https://hg.mozilla.org/mozilla-central/file/0b40e8928709e7947b220f1a0815cbf0d936d62c/js/src/wasm/WasmCode.cpp)
binds this label's name, tier and `WASM` index to the code range. Trampoline
labels are retained in raw output and are not confused with this function.
Both candidate perf-map paths were absent; the supported route is jitdump.

## Buffering, failed harness scope and reproducibility

The initial normal tiny run produced two empty **live** jitdump copies;
its 104,061-byte post-exit dump contains the named optimized function, but
does not satisfy live-range proof. The
[exact-revision PerfSpewer source](https://hg.mozilla.org/mozilla-central/file/0b40e8928709e7947b220f1a0815cbf0d936d62c/js/src/jit/PerfSpewer.cpp)
sets a 2 MiB stdio buffer. The successful fixture therefore retains 2,400
additional modules/instances compiled from the **same 141 bytes**, validating
each result. This finite symbol-only padding flushes the primary record;
references keep its code alive. It does not enlarge the fixture module or
constitute an application workload or timing measurement.

The first buffered harness failed parsing a shared mapping's permission
letter `s` and deliberately killed its shell. Its actual SIGKILL/error and
no-leak receipt remain in `probe-buffered/` and `native-scope-buffered/`.
That scope was closed permanently. The corrected parser was checked offline
against every saved map line and the live dump before launching the separate
fresh final scope. The final scope exited 0 with null signal/error/failure,
printed `FIXTURE-PASS`, and its native supervisor reports no leaks.

Run the retained offline checks without starting an engine:

```sh
node scratch/runs/20261202-sm-nightly-native-ranges/verify.cjs
```

For fresh reproduction, recover the archive using `engine-recovery.json`,
use a new empty output directory in `probe-final.cjs`, and run it under
`tools/native-supervise.cjs` with finite epoch deadlines (60 seconds runtime,
70 seconds cleanup). The script bounds output and child lifetime, guards
the disk floor, copies and parses output before releasing stdin, checks
executable containment, then checks normal closure. Never contact an old PID.
`parse-jitdump.cjs` is a run-local decoder; no maintained collector changed.
Focused offline checks include wrong-header, truncated-record and incomplete
tail rejection. Documentation-only publication requires no code build.

## Remaining work and lifecycle

The beta162/local158 compiled-out findings and old UNKNOWN shares remain
unchanged. No V8 substitution, game run, CPU measurement, full90trial cohort,
remote box, worker, public deployment or automatic-review rejection occurred.
The collector's separate mandatory both-endpoint memory/global observer
integration remains outstanding. This proves native symbol delivery for the
exact nightly and fixture, not sampled attribution correctness or matched
observer overhead. No collector adapter was needed or added.

All owned native scopes are closed without leaks. Box ID/state/expiry/create/
stop receipt/delete are all null. Disk observations stayed above 1.5 GB;
only the task's recoverable extracted duplicate was removed. Git plus the
owned documentation patch archive the tracked change; the manifest hashes
retained evidence and `result.json` is written last.
