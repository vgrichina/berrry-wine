# Bounded ordered ValueProbe entry observations

Evidence: `scratch/runs/20261203-value-probe-bounded-ordered-records/`.
This diagnostic observes emulated guest state solely to make old Windows games
work. No game, emulator instance, browser, snapshot, replay or timing run is
executed for this change. No WAT or instance expansion is needed.

The [UT selected Fire investigation](ut348-selected-fire-readiness-store-observation-20261203.md)
shows why a frequency-sorted histogram cannot distinguish two different
observation orders or pair a particular selected actor with later values.
Dungeon Keeper callback diagnostics have the same need for explicit observation
order. This change adds the missing convenience primitive; it establishes no
new original-game result, store, callback completion or rendering claim.

`--value-probe-records=N` enables a budget of 1..256 first observed tuples in
the existing main CLI ValueProbe. Validation is before child bootstrap and
host imports/build/guest execution, including bare/missing, duplicate,
overflow, fractional and nondecimal forms. With no spec the flag installs the
control hook just like bare `--value-probe`. Normal exit emits one bounded
recording summary; explicit reports/files carry it alongside the original
histograms. Default output/report shape and histogram behavior remain intact.

Each tuple has sequence, generation, probe index, slot, configured site,
actual observed EIP, spec and copied evaluated values. The evaluator runs once
per selected expression; the same scalar feeds the histogram and recording.
Unreadable/NaN values and nonfinite f64 values have explicit JSON markers.
No exports, mutable memory views or deferred guest reads are payloads.
Ordered metadata is rejected above 4096 characters/spec, 32 expressions/spec
or 512 characters/expression; ordinary histogram expressions keep their
existing behavior. Reports return independent copies.

The cap applies across all probes for the lifetime of the CLI's single main
observer. Reset/rearm cannot bypass it. Arm and reset advance generations;
disarm leaves the generation unchanged. Reset still clears histograms; arm
still replaces probes. Previous records retain their original identities;
observed and suppressed counts continue across those operations. Later hits
still evaluate expressions and update histograms but retain no more tuples.
Suppression is explicit, never a claim of full execution coverage.

There is no call-pairing token or cooperative/worker/child observation claim.
Configured sites must be actual decoded block entries. Sequence alone does
not establish an interior store, a particular invocation, selected-object
lifetime or absence of execution. This does not resolve UT's missing stdole32
fixture; the posted laptop request and earlier prelaunch failure stand.

The worker waited for selector worker PID2820724's explicit 01:15:51 UTC file
and source-lease release before claiming/reading its completed implementation.
Exploratory reads precede retained source pins; a fresh before/read/
after pin set is retained. The normal shared build lock covers edits, focused
tests, ordinary full build, explicit-path commit and strict SSH publication.
No unrelated owned files are edited or committed.
The first ordinary build identified the new recording array as a host-state
holder; its required one-line `transient` snapshot-coverage classification is
included. Recordings are process-local diagnostics, not serialized guest state.

`test/test-value-probe-ordered.cjs` uses production parsing/evaluation and the
actual CLI enable/constructor/onTag/summary closures with authored memory and
exports. It covers interleaving, identical repeated values, copies after memory
mutation, unreadable/selector values, exact read counts, cap/suppression,
reset/rearm generations, metadata limits, early invalid-cap rejection and
exact legacy report/write compatibility. Existing segmented and entry-observer
controls are also run; no tracked test reads a retained run directory.
The run's logs and final result record outcomes, source pins, exact commit and
owned-file patch/hash evidence. No module copies are retained. Evidence stays
below 20 MB and free disk above 6 GB. Box ID/state/expiry/stop receipt are null.

Validation: before implementation, one legacy group passed and seven new
groups failed. After implementation all eight new groups pass, along with
52 maintained segmented checks, eight entry-observer groups and 12 API-exit
observer groups. The final full ordinary build passes after the required
transient classification; its wall-budget warning is informational, with no
performance claim. No guest or original-game behavior is qualified here.
