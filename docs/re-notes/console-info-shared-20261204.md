# GetConsoleScreenBufferInfo shared output — 2026-12-04

Bounded Windows 98 emulator game/API compatibility fixture. No terminal input,
game, browser, Wine reference, worker, or external box is involved.

Existing console cursor-info tests exercise all 21 split-page placements of the
22-byte structure, using default active-buffer state. Screen-buffer tests cover
independent dimensions/cursor/attributes; maximum-window tests cover reporting.
They do not allocate an actual HEAP_SHARED output. No equivalent case was found.

The new test resolves public Kernel32 exports and executes finite compiled x86
CALLs. One authored inactive console buffer is configured to 113 by 47 cells,
cursor (17,9), attributes 0x2e. The first ten expected bytes are independently
literal `71002f00110009002e00`. The unconfigured viewport and maximum-window
fields are agreement-only, comparing the complete 22 bytes from linear and
actual HeapCreate(HEAP_SHARED)/HeapAlloc outputs.

Each query checks the entire 64-byte active and inactive allocations plus an
unrelated 73-byte shared allocation. Every public call checks the full 4096-byte
stack, stdcall return, four nonvolatile registers, full 128-byte code allocation,
and released spans. Cleanup closes the console handle, frees both shared
allocations, destroys the heap, releases the DLL, and frees guest allocations.

Initial working-tree module: both queries PASS (33 public x86 calls), cleanup
PASS. No production defect reproduced; no production function inspected or
claimed, and no production edit made. This is coverage of the emulator's current
working tree, not a Windows reference or a claim that foreign WIP is clean HEAD.

Evidence: `scratch/runs/20261204-refill-1226-console-info-shared/`.
The final result records exact tested module identities/recovery references,
relevant uncommitted diffs, own patches, build and original-test outcomes,
resource bounds and provenance limits. Box ID/state/expiry/stop receipt: null.

Final canonical and compatibility modules both PASS: two queries and 33 public
x86 calls each, including cleanup. Mandatory locked build PASS; wall-time
budget warning only. All 152 compiler-input hashes matched at capture.
Production remains read-only. Exact runtime attribution is to the retained
modules plus shared working-tree host code; no clean-HEAD runtime isolation
was attempted. Relevant source and host diffs are retained as evidence.

Original screen-buffer, cursor-info, and maximum-window tests all PASS.
