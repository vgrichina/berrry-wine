# Cave Story capture producer retirement on failure

This change addresses emulator capture lifecycle correctness, using authored PE
fixtures only. It changes no exact-byte reader semantics, scanner defaults,
gameplay, capture window or performance admission rule. The permanently
disk-stopped parallel cost remains closed; recorder2 was never selected in it.

The CLI's ordinary replay recorder is mutually exclusive with perfProduction.
Its finalizer therefore cannot retire the independent WARP recorder owned by
perfProduction. Previously an error before successful complete() could close
only the crossing reader and skip the recorder's awaited scanner exits.

Production close now memoizes one retirement promise, attempts both independent
producers even if the first fails, and writes each report once. The existing
recorder close performs finish and actual exit-event joins; failure still
retains its report. Success requires the configured number of successful joins,
zero exit codes and no reported error or forced retirement. Missing joins
remain unknown and reject success. No stop flag or absent process proves a join.
The CLI finalizer awaits cleanup on success and failure, retaining the original
error object while logging secondary cleanup failures. Repeated close cannot
reopen exclusive reports or retry a partial gzip flush.

The discovered unit test `test/test-perf-recorder-failure-retirement.js` runs the
maintained CLI at full512 memory with `node-parallel-full` and two independent
WARP scanners. Failed ORIGINAL metadata supplies direct RECORD's invocation
and input identity; it supplies no accepted ORIGINAL authority. Both modes
exercise active100 rejection after END and an earlier missing-END failure.
Direct RECORD's early report must retain `window final batch 4 never reached`.
Every reader and recorder join is checked against an independently observed
actual Worker exit0 event. Recorder gzip finish and segment/manifest fsync
are observed before child completion; both CLI log streams require EOF,
gzip finish and fsync. No failed fixture may create accepted evidence, capture,
recipe, request, qualification or measurement plan.

Local producer controls execute maintained configure/attach/close logic with
fault injection: no startup, reader-only startup, both close errors, failed
report generation, missing joins, forced retirement, nonzero exits, incomplete
thread count and repeated close. The helper also holds a close promise to prove
awaiting, preserves falsy rejections, and proves first-error identity and
secondary diagnostics. These controls complement the actual CLI proof.

Evidence: `scratch/runs/P2-cave-recorder-failure-retirement-20261223/`.
[Recovery](../perf/recipes/cave_story_en/recorder-failure-retirement-20261223/README.md).
Code **ecc78e3a0** is published after all13 maintained focused suites and the
exact normal physical locked FULL passed with NODE_OPTIONS unset. The
author's affected published CLI regression also passes all four cases, with
actual exit joins, recorder finish/fsync and BOTH EOF receipts. All seven native
scopes have actual joins and physical PID/group/TMP closure; all four runtime
leases are free. Foreign16, held14, the dirty physical module and untracked
native-boundary files remain unchanged. Three development assertion failures are retained:
undefined versus null recorder error, earlier missing-snapshot exit3 versus1,
and expected earlier recorder failure versus an assumed success. The source loader also refused a foreign untracked create-cleanup test before
it could execute; that WIP is preserved and excluded from maintained-suite
claims. They do not qualify a window. No game, cost diagnostic, full ORIGINAL/RECORD, native speed
measurement, benchmark box or perf entry is attempted.
