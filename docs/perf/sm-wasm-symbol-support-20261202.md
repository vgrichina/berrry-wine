# SpiderMonkey Wasm symbol prerequisite — 2026-12-02

T-cdda2617 prerequisite investigation. **The exact SM162 release ELF does not
provide the tested native Wasm symbol delivery. Obtain a Linux shell built
with `--enable-jitdump` (`JS_ION_PERF`) and prove delivery before admitting
SpiderMonkey function attribution.** No native function ranges, CPU shares or
cross-game ranks are established here. Evidence:
`scratch/runs/20261202-sm-wasm-symbol-support/`.

## Exact engines and fresh fixture

The official [162.0b4 shell archive](https://archive.mozilla.org/pub/firefox/releases/162.0b4/jsshell/jsshell-linux-x86_64.zip)
reproduces the preceding quiet-box ELF exactly; it was extracted into the
owned evidence directory without replacing the local installation.

| Engine | ELF SHA-256 | GNU build ID |
| --- | --- | --- |
| JavaScript-C162.0, official 162.0b4 | `c0da70d59f492cf481f44d423a7a13217375b91ade7901744f208903b3ea9198` | `7214c508e012b010dfda73c4fb3b18220c76e098` |
| JavaScript-C158.0, installed local jsvu 158.0b4 | `e5b337cb041aac1d5c2781bfa0e172e71b2fb7bf38a585c83e7f2cfbf9955538` | `cbb13a36840ce8aaac8dbc2c7b146e8d789cd076` |

The newly authored module exports `sm_named_probe_20261202`, function index
0, adding 7 to an i32 parameter. Its exact 124-byte module SHA-256 is
`431756eacc98a2120a63e8666d2b5637bfeaad548965cdf9b8e78c4201e33c6d`.
Each engine compiled these same bytes with `--wasm-compiler=ion`, reported
`wasmFunctionTier(...) === "optimized"`, and verified results 42 and 8 before
and after an input hold. Both printed `FIXTURE-PASS`, exited 0 with null
signal/error, and had no remaining process. This tests symbol delivery, not
CPU performance.

`IONPERF=func`, an existing writable absolute `PERF_SPEW_DIR`, and each
engine's own library directory were passed directly to the native ELF.
While each process was alive and blocked on `readline()`, two observations
retained `/proc/PID/stat`, executable identity and `/proc/PID/maps` before
releasing it. Both observations explicitly tested `/tmp/perf-PID.map`,
`PERF_SPEW_DIR/perf-PID.map` and `PERF_SPEW_DIR/jit-PID.dump`: all were absent
with ENOENT on both engines. Directory inventories are retained. The test
would have copied any present file before release. Absence after process
exit is not used as evidence of live absence.

## Compile/config prerequisite

The runtime build configurations are retained in each fixture's stdout.
Both report release/beta, non-debug, x64, `profiling: false` and
`jitspew: false`. These do not expose the complete configure invocation.
In particular, [`profiling` tests `MOZ_PROFILING`](https://github.com/mozilla-firefox/firefox/blob/7c856b1c53a6b0c0783a0bbbcf9668d9b9e260cb/js/src/builtin/TestingFunctions.cpp#L515),
which is a different macro from the jitdump gate.

The exact release-tag [configure source](https://github.com/mozilla-firefox/firefox/blob/7c856b1c53a6b0c0783a0bbbcf9668d9b9e260cb/js/moz.configure#L464)
maps `--enable-jitdump` to `JS_ION_PERF` on Linux/macOS, with a nightly-only
default. This beta release therefore requires explicit enablement.
[Mozilla's perf documentation](https://firefox-source-docs.mozilla.org/performance/jit_profiling_with_perf.html)
also describes nightly defaults and the `IONPERF`/`PERF_SPEW_DIR` route.

The tagged [PerfSpewer implementation](https://github.com/mozilla-firefox/firefox/blob/7c856b1c53a6b0c0783a0bbbcf9668d9b9e260cb/js/src/jit/PerfSpewer.cpp#L384)
calls `CheckPerf()` only under `JS_ION_PERF`. Both inspected ELFs lack its
`PERF_SPEW_DIR`, `jit-%d.dump` and invalid-option diagnostic literals. A
separate metadata-only SM162 discriminator with an invalid `IONPERF` value
printed the script's `CONFIG-CONTINUED` sentinel, exited 0, and emitted no
diagnostic. With the tagged `CheckPerf` compiled and invoked, that value
instead diagnoses and exits before script evaluation. Together with the
live observations, this supports a compiled-out jitdump path for this ELF.
The original builder's complete flags/generated header remain unavailable;
the inference is not presented as a recovered configure command.

The precise next prerequisite is an engine with verified `JS_ION_PERF`
enablement, preferably retaining its generated configuration and exact source
revision, followed by this tiny fixture proving absolute native code ranges
bound to its module SHA, function name/index and actual tier. No switch in
the existing collector can enable code omitted from an ELF. Neither the
Gecko profiling-stack API nor relative `wasmExtractCode` offsets alone bind
asynchronous sample IPs. No alternative engine was built or substituted.

## Verification, scope and recovery

`verify.cjs` in the evidence directory checks archive-to-ELF identity, exact
fixture module/name/index, both runtime tiers and normal exits, all four live
observations, tagged configuration gates, the metadata discriminator and the
native supervisor's no-leak receipt. It launches no engine. Run it with:

```sh
node scratch/runs/20261202-sm-wasm-symbol-support/verify.cjs
```

An initial local harness scope exited 1 before launching any engine because
its output directory collided with the extracted engine directory. Its
receipt remains in `native-scope/`; the corrected fresh fixture scope is
`native-scope-fixture/`, exit 0/no leaks. No failed engine was revisited.
The extracted duplicate engine was removed after closure; the verified
official archive, ELF hash and unzip recipe remain in `engine-recovery.json`.
Git plus the owned documentation patch recover the only tracked change.
No collector code changed, so no code build was required.

No game, original-game payload, CPU recording, benchmark, remote box,
worker, public deployment or automatic-review rejection occurred. Box ID,
state, expiry, stop receipt and delete time are all null. Observed free disk exceeded
1.5 GB. Old UNKNOWN shares and their original reports remain unchanged;
V8 symbols were not used. The existing collector's separate mandatory
both-endpoint memory/global observer integration remains outstanding. This
bounded prerequisite result does not complete the census.
