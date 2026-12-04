# GetPath allocated shared output, 2026-12-04

Run: `20261204-refill-1055-gdi-path-shared`.

This is Windows 98 emulator rendering compatibility for original games. The
fixture authors a tiny closed MoveToEx/LineTo path; no game binary, Wine
reference, browser route or Windows reference run is involved.

Search first found `test-wat-gdi-path.js` direct-helper coverage,
`test-wat-gdi-geometry-handlers.js` public linear/sparse coverage, and
`test-gdi-get-path-output-span.cjs` public VirtualAlloc page-boundary coverage.
None allocates the independent POINT and type destinations through public
HeapCreate(HEAP_SHARED)/HeapAlloc. The new fixture fills that missing contract.

The retained baseline module SHA-256 is
`e80c2ca515a2ecf437142ac789220224de5a4333fc9b77127072a86ccdda6ab5`.
Its linear output returns four points with literal POINT bytes
`efffffff17000000290000001700000029000000f7ffffffeffffffff7ffffff`
and types `06020203`. The first shared POINT output throws
`ESHAREDHEAP_LINEAR_ACCESS` before the existing GetPath fallback can run.
The initial shell slot wrapper accidentally reran the failed fixture in three
fresh processes; all three show the same linear pass/shared failure and complete
fixture cleanup. Its supervisor reports no tracked leaks. The corrected wrapper
distinguishes lock contention from a failing test and never retries a failed run.

The narrow repair belongs only to `$handle_GetPath` in
`src/09a4-handlers-gdi.wat`. Eager `g2w` translation is replaced by pointer
presence checks for query/error/empty paths. Valid nonempty output still uses
the existing affine-span check, temporary allocation, canonical coordinate
conversion and `gs8` scatter. No canonical path helper changes are needed.

The regression resolves public exports and executes actual x86 PUSH/CALL/RET
instructions. Independent shared POINT/type allocations are each compared
against linear controls, including both mixed pairs. Capacity zero, short,
exact and oversized calls check every byte of both output allocations, the
inactive destinations and an unrelated shared allocation. Null-output, invalid
DC and empty-path controls must write nothing. HeapSize/HeapValidate prove the
shared allocation route. Every call checks stdcall ESP, nonvolatile registers,
full stack guards and zero outstanding guest spans. Heap counters check that
GetPath releases its temporary buffer. The fixture aborts the path, deletes the
DC, validates/frees all shared blocks, destroys the heap, unloads its DLL and
frees every tracked guest allocation.

Validation: mandatory `flock /tmp/wine-build.lock bash tools/build.sh` passed.
The retained repaired module is
`b6d6d0969de9fa879e170fc5f3a66121827ac1d146167c0b70b29ce3584e4057`;
all 152 compiler-input hashes matched the tree when captured. The regression
passes 16 output/query cases and the additional null-output, invalid-DC and
empty-path controls (101 public compiled-x86 calls). Existing WAT path tests
pass 28/28 against that same module; the run-local loader substitutes only the
retained module for compilation. Test-tier membership passes. A final run of
the completed fixture against the baseline also reproduces the eager shared
pointer failure on a count-only query, with cleanup completed.

One control attempt found all three emulator slots occupied and started no
runtime; a fresh finite scope subsequently passed the path tests. An attempted
geometry control only required a module whose main guard did not execute;
its zero exit is **not** counted as geometry test validation.

The production file contains unrelated foreign SetMenu, pixel-format and text
handler WIP. Only this independent note is committed and published. The narrow
repair and its dependent regression remain tested, uncommitted WIP in the shared
tree; do not mistake note publication for production repair publication.
`repair.patch`, `test-new-file.patch`, relevant Git diff, compiler facts,
baseline/repaired modules and binary diff, logs and finite-scope receipts are
retained under the run directory. Recovery uses the recorded source commit,
relevant diff and owned new-file patch; no source tree or game media was copied.
No Boat box was created (box ID/state/expiry/stop receipt are all null).
