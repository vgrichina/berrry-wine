# SpiderMonkey live jitdump diagnosis — 2026-12-06

T-797f7d86 remains incomplete. The failed LF2/Solitaire batch selected jsvu's
**162.0b5 beta**, whose exact executable lacks the jitdump implementation's
path and diagnostic strings. The evidence supports compiled-out jitdump as the
cause, rather than a wrong collector filename or a merely buffered live dump.
No collector code change is justified by this diagnosis. No new profiles,
optimization, shared hot path, CPU timing or FPS result is claimed.

Evidence: `scratch/runs/spidermonkey-live-jitdump-capture-20261206T1930/`.
The prior V8 profiles (LF2 2,002 samples, Solitaire 89) remain unchanged in the
verified original `native-evidence.wce`; neither old command endpoint nor the
archived box `bx_c85w5b79` was contacted.

## Exact engine and source evidence

The prior setup receipt explicitly downloaded
`https://archive.mozilla.org/pub/firefox/releases/162.0b5/jsshell/jsshell-linux-x86_64.zip`.
This task fetched that public archive into bounded memory, verified its SHA-256
against Mozilla's [release checksums](https://archive.mozilla.org/pub/firefox/releases/162.0b5/SHA256SUMS),
and inflated only its `js` member in memory. Nothing was executed or extracted
to disk. Archive SHA-256:
`c845c58546a0781276d8e1c4aa6704b6b243803400453d2cc033cd3d25d533e3`.
The ELF is 44,805,752 bytes, SHA-256
`336846f8870c7c7dba0cd2f2ec203f4b187f1f7b4b94a99efd074c37c2d7f4ba`,
matching both failed trials' retained same-process executable custody.

The [162.0b5 configure source](https://raw.githubusercontent.com/mozilla-firefox/firefox/FIREFOX_162_0b5_RELEASE/js/moz.configure)
defaults `--enable-jitdump` to nightly builds and maps it to `JS_ION_PERF`.
The [matching PerfSpewer source](https://raw.githubusercontent.com/mozilla-firefox/firefox/FIREFOX_162_0b5_RELEASE/js/src/jit/PerfSpewer.cpp)
places `CheckPerf`, `openJitDump` and the call from `PerfSpewer::Init` behind
that macro. The exact beta ELF contains `IONPERF`, but **does not contain**
`PERF_SPEW_DIR`, `%s/jit-%d.dump`, the missing-directory diagnostic, or the
function-granularity usage diagnostic. An `IONPERF` string alone is not proof
of jitdump support. Generated builder headers/configure arguments are not
retained; compiled-out support is an inference from this combined source,
exact-ELF and actual-output evidence, not from the beta version name alone.

As a positive control, the previously qualified official 2026-12-02 nightly
archive was independently fetched and inflated in memory. Its ZIP and ELF
match the [prior qualification](sm-nightly-native-ranges-20261202.md):
`ce48af3b12cb24f8a7ef1567f2e2b0ee14f5f78c533cd0a7e18af06be2ad1909`
and `d76a528c95e06578317209efd0eb41d4ff692d8beb5988c0c2dabb17e0b3c448`.
All four missing beta strings occur in that ELF. This is static comparison,
not a fresh live-range qualification or permission to substitute its identity
in an existing profile.

## Format, path, environment and flushing

The source reads `IONPERF=func`, requires `PERF_SPEW_DIR`, and opens
`<absolute-spew-directory>/jit-<getpid()>.dump` before writing the header.
The collector's existing absolute output path and environment names match.
Its sampled command forwards these variables after sudo/setpriv, as checked
by the focused command-construction tests. The old trial did not retain live
`/proc/PID/environ`; command construction is not an actual environment receipt.
Both retained SM process-map endpoints lack a jitdump mapping, and the complete
closed original inventory contains neither endpoint nor exit SM jitdump.

The [matching Jitdump structures](https://raw.githubusercontent.com/mozilla-firefox/firefox/FIREFOX_162_0b5_RELEASE/js/src/jit/Jitdump.h)
use jitdump version 1: a 40-byte header, 16-byte record headers and 56-byte
code-load fixed header, followed by NUL-terminated symbol and code bytes.
This matches the maintained parser. Non-Android output uses a 2 MiB stdio
buffer; the implementation closes it on shutdown and exposes no explicit
live flush in this source. Buffering can leave an existing file empty or
partially written, but does not explain an implementation that lacks the
path/open machinery. No artificial compile padding, post-exit substitution,
looser binding or alternate-process native code was used.

## Corrected collection recipe and admission blocker

Use an explicitly pinned **jitdump-capable** SM build, with its complete
provenance and independent actual live-range proof, rather than assuming
jsvu's current beta has this feature. The dated nightly above is an existing
positive example. A future admitted batch must declare its changed engine
identity, prove the actual capture configuration offline, then collect both
original games once with the strict unchanged BEGIN/COMPLETE_END checks,
same-process maps/JIT identities and disassembly. It must still reject missing
or incomplete live native binding. This is an engine-selection correction;
there is no demonstrated collector path defect to patch.

Fresh local storage admission **failed before any box API call**. The unchanged
100,000,000-byte retrieval cap, 1,048,576-byte metadata budget and 65,536-byte
write overhead require **1,601,114,112 bytes** free above the 1.5 GB floor.
The measured planner input was **1,507,774,464 bytes**, short by
**93,339,648 bytes**. Both original SM trials are named in that finite storage
plan. No cleanup or cap reduction was attempted; remote space remains unknown.
No allocation, engine run, emulator slot, snapshot/WARP creation or watchdog
was needed. Box ID/state/expiry/create/stop receipt are all null.

## Verification and closure

All 114 outer archive member identities and both lossless ELF bundles' inner
member identities were reverified in memory. All four original strict replay
and full 512 MiB/4,412-global BEGIN/complete-END observations were independently
rechecked. Existing V8 evidence stays intact; SM accepted sample counts stay
null, rather than zero.

The task-owned offline suite passed the real full-512-MiB scanner fixtures,
all recorded raw global values, the unchanged constructed shell/configuration,
crossing-count negatives and expected/actual final-mark negatives. Existing
`test/test-wasm-replay-profile-native-observers.cjs` and
`test/test-wasm-replay-profile-end-flush.cjs` passed: real-format SM native
binding, wrong identities/sites/ranges, malformed/partial jitdump, both endpoint
negatives and final flush ordering. These are offline correctness checks, not
new native profiles. Source bytes/hashes, exact recipes and checks are retained
in the run. No maintained code changed, so no build or code-fix claim is made.
Both perf-suite supplements remain excluded with CPU/FPS null. Ownership is
released and `result.json` is written last.
