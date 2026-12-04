# GetConsoleCursorInfo shared output — 2026-12-04

Scope: Windows 98 emulator API compatibility, with emulated guest input only.
No real terminal input, game, browser, Wine reference, or production edit.

Inspected `test/test-console-cursor-info.js` first: it covers cursor state,
invalid inputs/handles, per-buffer state, and all seven eight-byte sparse-page
splits, with adjacent guards and unrelated backing. The console boundary tests
contain no GetConsoleCursorInfo reference. Existing
`test/test-console-info-shared-output.js` exercises a different 22-byte API.
No equivalent allocated HEAP_SHARED cursor-output fixture was found.

Prepared `test/test-console-cursor-shared-output.js` using the existing public
compiled-x86 fixture pattern: one owned console buffer, authored DWORD size 37
and BOOL FALSE, literal eight bytes `2500000000000000`, process-linear and actual
HeapCreate(HEAP_SHARED)/HeapAlloc outputs. Assertions cover the full active and
inactive 64-byte allocations, unrelated 73-byte shared allocation, full 48-byte
input, 4096-byte stack, 128-byte code, stdcall, nonvolatile registers, span
release, heap validation, and console/heap/DLL/guest cleanup. These assertions
have **not run**; syntax validation alone passed.

Runtime/build prerequisite unavailable: after fixture preparation, actual
`/home` free space sampled 6,377,193,472 bytes, below the required 6,442,450,944.
Initial free space was 6,559,014,912. Shared activity consumed the headroom;
no unrelated cleanup was performed. No runtime, emulator slot, or build lock
was acquired, and the mandatory locked build was not attempted. No defect or
runtime pass is established. The new test remains uncommitted because build
and focused/original runtime checks could not complete. Production remained
read-only. No function ownership was claimed.

Evidence: `scratch/runs/20261204-refill-1235-console-cursor-shared/` contains the
initial commit, relevant source diff, reverse-checked new-file patches, and
`result.json` written last. No tested module exists for this task; no module
copy was made. No box was created (ID/state/expiry/create/stop receipt null).
This bounded task stops at the unavailable prerequisite.
