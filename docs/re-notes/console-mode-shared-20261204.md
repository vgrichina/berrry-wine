# Console mode shared-output investigation, 2026-12-04

This bounded Windows 98 emulator API compatibility task concerns emulated
guest console input only. No real terminal input was read.

Requested coverage: choose supported input flags with valid `SetConsoleMode`,
check the independently authored DWORD with `GetConsoleMode` into both a
process-linear allocation and an actual `HeapCreate(HEAP_SHARED)` allocation,
then restore the prior mode. Production remained read-only.

Existing coverage was inspected before authoring. `test-console-input.js`
checks mode 3 through its input helper; `test-console-count-boundaries.js`
checks mode DWORD writes at all three page splits with mode zero. Neither
demonstrates the requested guarded shared-heap comparison. The existing
`test-console-info-shared-output.js` supplies a public-x86 guarded allocation
pattern, but tests a different API. No equivalent fixture was identified.

Prerequisites were unavailable, so no new test was authored:

- Original `test/test-console-input.js`: FAIL before runtime, compiler error
  `duplicate protected export test_call_CloseHandle`.
- Original `test/test-console-lifecycle-ctrl.js`: UNKNOWN, terminated by the
  supervisor disk guard at 6,436,352,000 free bytes, below 6 GiB.
- Original `test/test-console-count-boundaries.js`: PASS, including
  `GetConsoleMode` DWORD writes across all three splits. The harness compiled
  in memory; its exact module bytes/hash were not retained or emitted.
- Mandatory `flock /tmp/wine-build.lock bash tools/build.sh`: UNKNOWN,
  terminated by the disk guard at 6,441,742,336 free bytes. Empty build log;
  no completed build or compiler-input identity claim.

The requested shared-output behavior is **untested**, and no defect was
reproduced. There is no source ownership claim, production edit, new test,
ABI/cleanup acceptance claim, or substitute task. Foreign WIP was preserved.
All four supervised scopes closed without tracked leaks. Emulator scopes used
one available global slot each; the build held no emulator slot. The 6 GiB
floor was violated during shared activity; guards terminated the affected
scopes. This is a limitation, not a claim of continuous floor compliance.

Evidence: `scratch/runs/20261204-refill-1235-console-mode-shared/`, including
logs, supervisor receipts, relevant source diff, post-execution source hashes,
this note's new-file patch, and `result.json` written last. Hash sampling after
execution does not establish source stability during the runs. No module or
source-tree copies were created. No benchmark box was created: box ID, state,
expiry, create time and stop receipt are all null.
