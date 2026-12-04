# SetViewportOrgEx previous POINT aliases shared coordinate storage

Task: one Windows 98 emulator GDI compatibility case, production read-only.
Evidence: scratch/runs/20261204-refill-1335-gdi-viewport-origin-previous/.

## Contract and coverage selection

The supported public export is gdi32 SetViewportOrgEx(HDC, int x, int y,
LPPOINT previous), api_table.json id 657, four stdcall arguments. The handler
uses gs32 for both previous signed LONG coordinates, updates the per-DC origin,
returns BOOL 1 and consumes 20 stack bytes including the return address. The
old handler comment's number 592 is not the public table id. No registration
or production change is needed.

[Microsoft SetViewportOrgEx](https://learn.microsoft.com/en-us/windows/win32/api/wingdi/nf-wingdi-setviewportorgex)
documents by-value x/y, optional previous POINT output, and nonzero success.
[RestoreDC](https://learn.microsoft.com/en-us/windows/win32/api/wingdi/nf-wingdi-restoredc)
documents -1 as the latest saved state. These current documents establish the
API contract; their current minimum-client table is not a Windows 98 reference
run. No Windows VM or Wine reference was used.

Existing test-gdi-viewportorg-shared.js covers shared GetViewportOrgEx outputs,
not non-NULL setter output. test-gdi-dc-origin-pixels.js covers linear previous
POINTs and restored pixels. test-gdi-origin-validation.cjs covers signed state
and independent DCs. The selected uncovered case combines exactly one setter
call whose output aliases its caller's allocated shared x/y source storage;
it does not repeat the existing linear/shared matrix.

## Case and oracle

The new test loads the existing PE fixture and resolves the real DLL exports.
HeapCreate(HEAP_SHARED), HeapAlloc, HeapSize and HeapValidate establish a live
40-byte high-address allocation, plus an unrelated 73-byte shared decoy. On a
6 by 6 top-down 32-bit DIB with default MM_TEXT/window origin, the DC's saved
viewport origin is (-1,-2). Shared bytes at +16 contain new coordinates (-2,1).
Authored x86 PUSH [absolute guest address] instructions load each coordinate
before calling SetViewportOrgEx with that same shared+16 previous-POINT pointer.
The signature takes values, not input pointers; this is ordinary caller-storage
aliasing, not a claim that the API accepts coordinate pointers.

The full allocation must equal its prior bytes except for literal little-endian
POINT bytes fffffffffeffffff at +16. SetPixel logical (4,3), COLORREF 00332211,
must write BGRX 00112233 at device (2,4). RestoreDC(-1) must preserve pixels;
a second SetPixel at the same logical point with COLORREF 00665544 must write
BGRX 00445566 at device (3,1), retaining the first pixel. Both checkpoints compare
all 4096 DIB allocation bytes, including all 36 logical pixels and unchanged tail.
The test also compares the entire shared output/32 guard bytes, decoy, 40-byte
bitmap header, and 36-byte bits-pointer output with 32 guard bytes. Each public
call checks the complete 4096-byte stack frame, pushed argument values, x86 code
immutability, stdcall ESP, EBX/ESI/EDI/EBP and released guest spans.

Cleanup restores any outstanding saved state, reselects the original bitmap,
deletes the bitmap and DC, validates/frees both shared allocations, destroys the
heap, unloads the DLL, frees fixture allocations and checks the initial DC count
and zero guest spans/overflows. The new test reads no run artifacts.

## Validation and limits

Initial focused run passed on module
23af183798377320dd476597d208cf6ff9da134929b54df8ec4ad20b757b97de:
42 public calls including cleanup, two draws, 62 guest allocations freed.
The mandatory flock /tmp/wine-build.lock bash tools/build.sh passed. On that
same module, the new test passed again (42 calls), the existing shared viewport
getter test passed (36 calls, four queries), and the existing DC origin pixel
test passed (36 calls, four draws). Native scopes exited zero, with no tracked
process leaks. No production defect reproduced. Exact receipts are recorded
in the run result and logs. The source checkout contains concurrent foreign WIP;
this test does not establish a clean committed-source build or qualify that WIP.
No game/browser route, performance claim, invalid-handle matrix, mapping-mode
matrix, thread behavior, Windows 98 native behavior or pixel-provider comparison
is claimed. No box was created: box ID/state/expiry/stop receipt are null.
