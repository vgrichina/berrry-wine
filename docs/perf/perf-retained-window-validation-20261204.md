# Retained presentation window validation, 2026-12-04

T-797f7d86/T-114261b2: retained `perf-suite run --records` and
`perf-compare.cjs` now validate the original presentation window before
normalizing CPU. `validateRecord` previously copied capture declarations and
replaced `presentations` with the recipe count. It never called
`projectCapture`, although that helper already rejected conflicting boundary
clocks, per-instance counters and GDI display ledgers.

A valid empty or one-publication GDI ledger interval could therefore accompany
a recipe declaring two publications over ten guest seconds. Retained
aggregation and comparison accepted the mismatch; direct capture projection
rejected it. The fix uses the existing projection's validated denominator in
receipt validation. No CPU metric, weighting or threshold changes were made.

`test/test-perf-retained-window.cjs` authors all inputs in temporary disk
directories. Its 20 controls cover complete evidence, empty/partial ledger
intervals, zero/partial guest time, wrong batches, missing final publications,
stale declared counts, replay-window disagreement, mixed DirectX counters and
diagnostic-only route refusal. The empty and partial intervals independently
pass the GDI auditor; their mismatch with recipe work is the error. Both
retained consumers are exercised separately. Before the fix, the 18 mismatch
controls failed because consumers accepted the inputs; all 20 pass afterward.
The existing producer-schema test's progress-row input was updated to supply
the raw CPU counters its current helper requires.

These are protocol regressions with authored metadata and counters, not game
captures or measurements. They establish no performance or gameplay result.
Legacy canonical DirectX assertions retain their existing trust boundary;
this fix does not independently authenticate observations or rerasterize pixels.
Evidence: `scratch/runs/20261204-perf-retained-window/`.

Validation: 198 focused controls pass across the suite, comparison, producer
schema, new retained-window regression, gate and gate-job tests. Full
`flock /tmp/wine-build.lock bash tools/build.sh` passes. An exploratory run of
the foreign untracked `test-perf-receipt.cjs` still fails two stale expectations
for the already-expanded CPU metric result; that file was left untouched.
No benchmark box was created (ID/state/expiry/stop receipt are null).
