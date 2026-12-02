# CPU census collector repair and bounded attribution preflight — 2026-12-02

Task T-cdda2617. **Postprocessor repair published; fresh census not admitted.**
Evidence: `scratch/runs/20261202-census-profile-completion/`. No new shared hot
path ranking or original-game CPU measurement is supported by this run.
The [previous clean attempt](clean-corpus-cpu-census-20261202.md) and
[unranked corpus report](corpus-hotpaths.md) retain their original identities
and limitations: 38 complete archives, 12 single profiles, and an UNKNOWN
termination cause for the 39th trial's `perf inject`. Its missing signal/error
receipt cannot establish timeout, OOM, engine failure or review rejection.
Neither old box nor any old command endpoint was contacted. No historical or
rejected emulator module/snapshot was executed.

## Maintained repair

`tools/wasm-replay-profile.cjs` now exports `runBounded` and `postProcess`.
Sampled CLI `collect CONFIG.json` invokes the maintained postprocessor after
successful native replay instead of leaving callers to recreate an unbounded
or incomplete wrapper. Programmatic callers can invoke `postProcess` after
`collect`; they must remove any older ad hoc inject/script wrapper.

Each inject/script subprocess has a finite deadline, combined output limit,
a separate process group and SIGKILL on deadline/overflow. Inject runs as the
owning user against the collector's already-readable `perf.data`, allowing
its group to be killed without a root helper. There is no automatic retry.
The JSON receipt preserves actual close status and signal, structured spawn
error, separate timeout/overflow flags, kill result, timestamps, configured
bounds, observed byte count, and stdout/stderr file hashes. Partial output is
retained up to the bound; truncation is explicit. No failure is relabeled OOM.
The parser runs only after successful inject and script receipts. Raw sample
text and UNKNOWN/native/JS residual remain available. No V8 attribution is
used for SpiderMonkey.

The original new test file, `test/test-wasm-replay-profile-postprocess.cjs`,
fails against the pre-repair source and passes against the repair. It runs
real child processes for success, exit 23, SIGTERM, ENOENT, deadline SIGKILL
and output overflow, verifies the saved receipts/output, and drives the
maintained inject/script pipeline through an executable JavaScript perf
fixture. The latter preserves UNKNOWN on success and verifies that inject
exit 41 saves its exact stderr and prevents script execution. This fixture
is not native perf evidence. Both authored tests, the existing profiler /
ACK tests, and `flock /tmp/wine-build.lock bash tools/build.sh` passed.
Initial repair commit: `b4502dadc`; the report's commit also connects the CLI.
Each code commit uses explicit owned paths and immediate strict pull/push.

## Frozen finite cohort and admission stop

A strict all-global planning attempt for Claw/Cave/Caesar refused with
`unique pinned raw global endpoints required`. That static refusal is
retained in `older-plan-refusal.json`; no gate or old capsule was changed.
A separate plan then accepted the newly qualified actual Pharaoh, Diablo II
allocation-repair and MDK2 capsules, matching the prior sealed quiet-batch
plan exactly. Their [producer/batch report](new-gameplay-quiet-batch-20261202.md)
remains the source of their original gameplay and correctness claims.

| Capsule | Immutable recipe SHA-256 | Marks | Guest ms | Presentation events | Instances |
| --- | --- | --- | ---: | ---: | ---: |
| Pharaoh | `61e5971775f7e82e54edc718313597499471ad3df8f15211c67c8db1d05f05e2` | 8873–8923 | 10000 | 21 | 4 |
| Diablo II | `59cff340dabe88bc84e604ec5e05458398391dcb1f8bd85edd1467fc2cd8c990` | 3475–3525 | 10000 | 12 | 3 |
| MDK2 | `b538a8b28e98534952789bc48d0cdda4cf2dd4f933c03f5f296fe533d7d72f1c` | 4853–4903 | 10000 | 223 | 2 |

All retain author module
`390fa221b88ef47d25adeded291eff01ab3758ddf1f28270f45db5187e157625` and
their distinct original provenance. Nothing was relabeled current. The plan
contains all 4,323 mutable globals in every instance at both endpoints,
full-memory end hash, exact crossing/count/MARK/run-call expectations and
five required repetitions. Planned collection was three games × two engines
× three matched-tier modes (plain/symbols/sampled) × five repetitions = 90
trials / 30 profiles. Matched tiers were V8 TurboFan and SpiderMonkey Ion;
whole-engine wait4 CPU controls were required, including compile, restore and
verification. These are **planned requirements, not new measured results**.
The profiler's `collect` path still needs its mandatory both-endpoint memory
and global observer integration before admitting these original trials; this
repair adds no such correctness claim.

Before uploading the 857,683,737-byte original payload, one fresh quiet box
ran a tiny newly authored Wasm fixture exporting `profile_probe`, which
returns 7. Both native shells printed `FIXTURE-PASS`, exited 0 with null
signal/error, and were absent after close. Neither timed out nor exceeded
its output bound. This was a symbol-delivery probe, not an original-game
CPU sample, benchmark or five-repetition result.

| Engine | Version / ELF SHA-256 | Actual symbol result |
| --- | --- | --- |
| V8 | 16.1.15 / `97d368540bea587a427ad0d408d614549a35ff9896a3c665248e0432fbd050ee` | 2,547 jitdump code-load records; exact Wasm label `JS:profile_probe-3-turbofan` |
| SpiderMonkey | JavaScript-C162.0 / `c0da70d59f492cf481f44d423a7a13217375b91ade7901744f208903b3ea9198` | No jitdump file or code-load record through the tested route |

V8 used `--no-liftoff --no-wasm-lazy-compilation --perf-prof` and its matching
snapshot blob. SpiderMonkey used `--wasm-compiler=ion`, `IONPERF=func`,
`PERF_SPEW_DIR` pointing at its existing writable output directory, and the
jsvu library path. `environment.json` records actual ELF identities, versions,
AMD EPYC CPU model and four cores. The probe module SHA-256 is
`0fbb8a624e222d288786454a47b019087a7cc1ca8a384d7036793c163e7356e7`.
Offline `check-symbol-fixture.cjs` binds the actual V8 label's name AND index
to this exact fixture module, using an explicitly synthetic one-period
record solely to exercise the decoder. It is not a CPU observation.

**Exact attribution blocker:** the tested jsvu SpiderMonkey jitdump route
did not deliver native Wasm code ranges for even this successful fixture.
No supported SpiderMonkey function CPU attribution was established. The probe
did not pause to retain a possible live `/tmp/perf-PID.map`; its absence after
exit would not prove it never existed. This result does not prove that the
engine can never support another profiler configuration, nor identify its
compile-time feature flags. Mozilla's [PerfSpewer implementation](https://raw.githubusercontent.com/mozilla-firefox/firefox/main/js/src/jit/PerfSpewer.cpp)
describes the conditional jitdump path; source capability is not evidence
that this particular ELF enabled it.

The finite collection therefore stopped at admission: **0/90 original trials,
0/30 accepted original profiles, no five-repetition medians or candidate
ranking**. No perf inject ran on a new original. The repaired real-perf path
remains unvalidated on an original cohort. Old UNKNOWN shares of
99.65–100% on SpiderMonkey are retained, not converted to zero Wasm CPU.
Handler/API/internal-uop/guest-PC shares, fixed-window observer overhead and
CPU-weighted shared priorities remain unsupported. Any future admission must
establish actual symbols and strict ALL memory/globals at both endpoints,
then matched observer controls and all five repetitions on both engines.

## Lifecycle, evidence and recovery

Only the standalone replay helpers, maintained profiler and tiny fixture
module were uploaded. No original capsule payload, game media, source tree,
repository or credential was sent. No game or engine CPU timing was taken on
the ops box. No emulator/game scope was launched there; compiler/test work
and the metadata-only local SpiderMonkey build-configuration query are
separately labeled. No new worker, public deployment or review rejection
occurred.

| Field | Receipt |
| --- | --- |
| Owned box | `bx_mzwbtqu4`, `wine-bench-census-profile-202612021607` |
| Create response UTC | 2026-12-02T16:07:34.034Z |
| Later server creation UTC | 2026-12-02T16:07:33.762Z (both preserved) |
| Server expiry UTC | 2026-12-02T18:57:34.034Z |
| STOP / final state | 2026-12-02T16:09:54.289Z / independently verified **ARCHIVED** |
| Stop receipt | `stop-receipt.json`; operation ID null |
| Delete time/receipt | null; no DELETE attempted |

Global two-box capacity was checked under the maintained shared lock (zero
running at allocation). A finite three-hour watchdog was started before
CREATE, server TTL was 10,200 seconds, the orchestration ran under finite
`native-supervise.cjs`, and a separate 1.7-GB disk guard was armed. Its final
observation exceeded the required 1.5-GB floor.

The successful remote probe command and both engine scopes closed normally.
The local runner then exited 1 because cleanup tried to fetch an optional
`support.error.json` that successful execution does not create. Its absence
was subsequently proved HTTP 404 through file capability, recorded, and
removed from the expected-result list. No command endpoint was revisited.
All actual unique output, including the native jitdump and raw logs, had
already been fetched and archive-hash verified before STOP.

The first STOP verification exceeded the maintained 60-second polling
window while the box was `archiving`; this is not an engine failure. A
bounded read-only verifier observed ARCHIVED, then completed the registry
cleanup without another STOP. The original STOP operation ID was not
retained by the wrapper on its failed verification path and remains null.
The native supervisor also swept the runner-descended watchdog on runner
exit; its independent lifetime did not survive that cleanup. Server TTL
remained armed, and the later separate bounded lifecycle verifier completed
archive confirmation. These local lifecycle limitations are retained in
`outer-error.json`, `optional-error-absence.json`, `stop-pending-state.json`,
`native-scope/receipt.json` and the final receipts, not erased by success.

Fresh current compiler source inputs were pinned before/actual-read/after;
`compile-complete/` records the widened dependency inventory, actual read
journal and exact named-module SHA. The initial narrower inventory and its
limits remain retained. Compilation was static only; that module was never
executed or substituted for an original capsule. Git, relevant binary diff,
owned file patches, pinned receipts and retained unique modules are the
recovery recipe, without a source-tree snapshot. `artifact-manifest.json`
hashes retained evidence; `result.json` is written last.

Read-only regeneration of this run's symbol check:

```sh
node scratch/runs/20261202-census-profile-completion/check-symbol-fixture.cjs
```

This command launches no engine. The run is closed with a precise remaining
pipeline blocker; the census goal is not claimed complete.
