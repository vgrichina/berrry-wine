# Cave Story recorder construction failure cleanup

The recorder can open its output and start scanner Workers before a later
initialization error makes `create()` throw. Previously the production runner
and ordinary CLI had not yet assigned the recorder, so their finalizers could
not await those scanners or close the partial output.

The synchronous factory now starts rollback immediately and optionally delivers
a failed-construction owner before rethrowing the original exception. Both
maintained callers retain that owner for their existing asynchronous finalizer.
Rollback references the scanners until their actual exit events arrive, then
aborts output without publishing a successful END or transport manifest.
Repeated close shares one retirement promise and preserves the original error,
including falsy exceptions. Secondary cleanup and diagnostic-logging failures
remain separately reported and do not skip the remaining resources.

After successful rollback, final report rows are copied and rollback callbacks
are released. Cleanup failures retain ownership. This is not a measurement of
immediate garbage collection or a claim that failed retirement releases memory.
Successful construction remains synchronous; normal recording policies and
window admission are unchanged.

This is capture lifecycle correctness needed by P1 Cave Story, using authored
fixtures for Windows 98 emulator engineering. No original game, capture-cost
attempt, full ORIGINAL/RECORD pair, performance entry, benchmark box or public
deployment is part of this change. Cave Story's existing full-window cost
blocker remains open.

Evidence: `scratch/runs/P2-cave-recorder-constructor-retirement-20261223/`.
[Recovery and checks](../perf/recipes/cave_story_en/recorder-constructor-retirement-20261223/README.md).

## Validation

The discovered unit test `test/test-perf-recorder-constructor-retirement.js`
passes with small authored shared memory and real maintained scanner Workers.
It covers failure before acquisition, second-worker startup failure, later raw
and gzip setup errors, secondary scanner/output/callback/logger failures,
legacy callers without a failure callback, repeated close, and independent
report snapshots. Worker entry is observed through the maintained scanner's
workerData read; independent exit callbacks must match the recorder rows before
fixture completion. Serial and threaded successful fixture logs match byte for
byte.

The test also executes maintained production attach with an actual failing
recorder and the ordinary CLI with an authored PE. The latter must reach the
intended late constructor error, observe all four scanner exits, close output,
and only then write its report. The CLI's actual exit is 1, as expected for the
injected error; its stdout/stderr reach EOF with complete, fsynced gzip.

The existing `test/test-perf-recorder-failure-retirement.js` and
`test/test-wasm-replay-export-ranges.js` also pass. The normal physical locked
FULL passes with NODE_OPTIONS unset and explicit Node24.18.1 PATH; all build
steps pass, with compiler peak RSS 310.9 MiB under the unchanged budget.
The fixture module is the physical build, not authority for original gameplay.
Unrelated WIP and owner-held work remain uncommitted.

Three failed development scopes are retained. The first surfaced missing CLI
events and exposed inadequate failure-log retention in the new test harness;
its removed inner log cannot establish the earlier CLI error. Subsequent logs
show desktop startup ECONNECTION before recorder construction. Clearing inherited
desktop authority alone did not resolve it. The same tracked test passes after
the supervisor uses a short disk-backed TMP directory instead of a path long
enough to exceed Unix socket addressing limits. No production desktop bypass or
weakened assertion was introduced. Failed fixtures now remain available for
diagnosis.

Passing scopes are `focused-04`, `affected-retirement`, `normal-recording` and
`locked-full`. Maintained native supervision records actual zero exits, no
tracked leaks and no resource trigger; outer pipes have EOF/gzip/fsync receipts.
The exact owner disk/RAM floors and physical runtime locks were retained.
