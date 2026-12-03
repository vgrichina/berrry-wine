# Shared process receipt review, 2026-12-03

**One P2 intake defect demonstrated and fixed:** the new `observe` path in
`54c2f953c48c8fdeaecc4acf33e3486d024ca016` could associate one arm's stdout
with another arm's successful native process receipts. The extraction itself
preserved ordinary `acceptSample` behavior and its combined-CPU default.

This is offline correctness work on performance tooling for Wine Assembly,
the Windows 98 WebAssembly emulator. No guest, emulator, browser, replay,
benchmark, box, credential, missing fixture or reference Wine run was used.
Runtime qualification remains **UNSUPPORTED**; missing exact `648a6b87c`
inputs and the closed settings-aware full-state gate are existing limitations.

## Finding: native receipt association was incomplete

`observe` accepts four independently selected path/digest references. It
checked the job binding and settings in stdout, then passed stderr,
termination and custody independently to `acceptProcess`. Custody bound the
engine executable/version/flags/environment and counter identity, but carried
neither the job nor the sibling receipt hashes. Two arms using the same
engine and counter therefore passed these identity checks interchangeably.

The tiny authored production-JavaScript control supplied control-arm stdout
and arm-A stderr/termination/custody. Both receipts declared successful
termination and native no-descendant custody. The donor changed USER from
100,000 to 700,000 microseconds; SYS remained 900,000. `observe(plan,1,...)`
accepted the splice with `binding.arm === 'control'` and changed the reported
cost from **50 to 350 USER ms per original presentation** (two presentations).
No byte corruption, failed counter, changed engine, forged qualification or
statistical consumer was needed. This is incorrect association of an
unqualified observation, not an accepted runtime measurement.

The fix makes the six-arm transport pass a SHA-256 of the complete sealed job
to the existing native runner. Its independent custody output joins that job
to the exact stdout, stderr and serialized termination bytes it writes.
`observe` requires all four bindings before replay/process validation and CPU
normalization. A missing/partial binding, another job's custody, or a swapped
sibling receipt now rejects. Hashing stays in orchestration after child close;
it is outside the engine's wait4 CPU counter. These are local producer
receipts, not authenticated remote attestation against a party rewriting all
files and hashes. The change adds no setter/full-state/EOF qualification.

## Ordinary admission and denominator checks

The pre-extraction `acceptSample` and current implementation agree in all 157
authored receipt/metric/error-order cases. Ordering remains metric validation,
termination, exactly one replay result, full hash/settings/count/endpoints,
then process CPU and custody. The repeated termination check in the shared
helper does not alter ordinary JSON receipt behavior. `acceptProcess` and
`acceptSample` themselves are unchanged by this fix.

Both counters and their sum must be safe integers, the parsed counters are
nonnegative decimal integers, and selected CPU must be positive. USER zero
rejects USER selection even with positive SYS; omission retains combined CPU.
Missing, duplicate, partial, failed, negative, fractional or unsafe CPURUN
receipts reject. Each termination success field must be explicitly present;
failed/signalled/timed-out/error/overflow receipts reject. Missing custody
fields, no observation, descendants/leaks/gaps, changed identity and changed
counter also reject. `cpurun.c` reports the waited engine child's all-thread
rusage and propagates its exit/signal status, rather than replay timing.

The new binding is optional in the shared runner and enabled only by six-arm
transport. Actual serialized ordinary runners on both engine paths still
produce the existing unbound schema. Ordinary orchestration generates and
retrieves sibling files under one sample label; its validator is not an
authenticator for arbitrary externally recombined same-engine receipts. That
pre-existing trust boundary was not changed by extraction or this correction.
The new four-reference offline intake needed the explicit association check.

The producer checks original presentation/clock/batch/crossing declarations
against the ordinary projection, then normalizes USER against the original
presentation count. Neither 51 marks, 50 replay calls nor diagnostic timers
replace the two original presentations. Supplied guest work is only claimed
work; actual work and qualification remain null. The corrected observation
retains `runtimeQualified:false`, and admission remains closed.

## Checks and recovery

Evidence: `scratch/runs/20261203-uop-shared-process-receipt-code-review/`.
The baseline control ran before edits against pinned published source. It
retains the mixed receipt and both resulting observations. The corrected
control repeats 157 comparisons and two actual serialized ordinary-runner
checks with bounded filesystem/process substitutes. A first ordinary-runner
substitute omitted its environment-file read and failed; the retained log
records that harness omission, corrected before the final passing run.

`node test/test-uop-six-arm-producer.cjs` passes 44 maintained offline groups.
The actual serialized native runner's output passes through `observe` on both
engine paths, with exact job/receipt hashes asserted; swapped CPU is rejected.
Controls also reject swapping each sibling, swapping the entire donor process
receipt set, and deleting each binding field or the whole binding. No native
engine child is launched by these controls. No six-arm statistical-consumer or
stop/capacity review was repeated.

The required `flock /tmp/wine-build.lock bash tools/build.sh` passed with exit
0 (wall-time budget warning only) before the explicit own-path code commit.
Git, relevant binary diffs, the owned note
patch, test/build/publication logs and artifact hashes provide recovery;
`result.json` is sealed last. Prior owner RELEASE at 02:08:05 UTC was verified
before claiming the three source/test paths. Other WIP is preserved. No box
was created: ID, state, expiry, creation/deletion times and stop receipt are null.
