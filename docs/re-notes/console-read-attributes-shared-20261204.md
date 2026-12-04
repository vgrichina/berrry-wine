# ReadConsoleOutputAttribute shared outputs — 2026-12-04

This bounded Windows 98 emulator API compatibility task stopped at an unavailable
resource prerequisite. No production code or new test was written. It involved
only emulated guest console output, with no terminal input or real-user capture.

Inspected the existing tests before authoring:

- `test/test-console-output-attribute-read.js` checks explicit attribute WORDs,
  row wrapping, clipping, counts, stdcall cleanup and destination bounds.
- `test/test-console-count-boundaries.js` checks count DWORD writes across sparse
  page boundaries, including ReadConsoleOutputAttribute.
- `test/test-console-stream-boundaries.js` checks distinct literal attributes
  across noncontiguous sparse pages with row wrapping and clipping.

These are related coverage, but do not exercise both attribute and count outputs
in actual HeapCreate(HEAP_SHARED)/HeapAlloc allocations versus process-linear
allocations through compiled guest calls. That additional case remains untested;
no equivalent-coverage or defect claim is made.

The first original attribute-test scope was terminated by the native supervisor's
disk guard at 2026-12-04T12:36:35Z. Its first sample was 6,442,000,384 free bytes
on /home, below the required 6 GiB (6,442,450,944 bytes). The scope produced no
test output, received SIGTERM and closed with `leaked: false`. Its result is
UNKNOWN, not PASS or an API failure. No runtime retry was made. The original
count/stream tests, proposed shared-output fixture and mandatory locked build
were not run after this prerequisite failed. Shared activity later recovered
space; that does not establish compliance during the failed scope.

Production remained read-only; `src/09a2-handlers-console.wat` had no diff at
inspection. The investigation HEAD was
`e7bed165f42607ffd2c763eecbc3298084d82cdd`. No tested module exists for this task,
so its identity is null. Foreign work was preserved. Only this independent note
is eligible for publication; there is no code commit or dependent test patch.

Evidence: `scratch/runs/20261204-refill-1235-console-read-attributes-shared/`.
It retains the finite scope receipt, empty output log, source state and this
note's reverse-checked patch; `result.json` is written last. No boxes, workers,
Wine reference, game/browser boot or deployment were used. All box fields are
null. Ownership is released when the evidence is finalized, then this task stops.
