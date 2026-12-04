# GetKeyboardLayoutList allocated shared output, 2026-12-04

Run: `20261204-refill-1115-keyboardlayoutlist-shared`.
This is emulated Windows input for guest games, never real user input capture.

Existing `test-keyboard-layout-boundaries.js` calls handlers directly with
sparse pages. `test-keyboard-layout-namew.cjs` uses dispatcher wrappers and
checks the list as a control. Neither executes compiled x86 calls with an
actual `HeapCreate(HEAP_SHARED)` / `HeapAlloc` destination. The new
`test/test-keyboardlayoutlist-shared-output.js` supplies that missing coverage.

The independent [Microsoft API contract](https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-getkeyboardlayoutlist)
defines capacity in HKL elements, returns the number copied, and returns the
required element count when capacity is zero. The test deliberately uses the
project's fixed single US-English configuration: literal 32-bit HKL
`0x04090409`, little-endian bytes `09 04 09 04`. This exact HKL is a project
configuration assertion, not a claim that every Windows installation uses
that device handle. The expected bytes are independent of observed output;
`GetKeyboardLayout(0)` additionally verifies the configured public state.

The authored PE loads USER32, resolves public exports with GetProcAddress,
and executes x86 PUSH/CALL/RET sequences through the normal interpreter.
HeapCreate uses flag `0x04000000`; HeapAlloc returns an authority-backed
address, checked with HeapSize and HeapValidate. A process-linear allocation
is the control. Seven list queries cover NULL/zero size discovery and
capacities 0, 1, 2 in each memory domain. Positive capacities write exactly
four bytes; capacity 2 retains its unused second HKL and capacity 0 writes
nothing. No invalid-pointer or negative-capacity Windows behavior is inferred.

Every output query checks its entire 64-byte allocation, the complete inactive
destination, and an unrelated 73-byte shared allocation. Every public call
checks all 4096 stack bytes against the exact legal call frame, stdcall ESP,
EBX/EBP/ESI/EDI preservation, bounded return, and released guest spans.
Cleanup runs in finally, frees both shared allocations, destroys the heap,
unloads USER32 through the public API, frees guest allocations, and stops
host audio. Execution uses a finite native supervisor, a free weighted
emulator flock slot, and a 6 GiB free-disk guard.

The initial and final retained modules passed all seven queries and 32 public
compiled x86 calls each, including cleanup. No defect was reproduced; handlers
remained read-only and foreign WIP was preserved. The final module SHA-256 is
`5f7e63a30612f5174e93594f8b7004e66d7efac3c857184bde185e1585c0a90f`;
all 152 compiler-input hashes matched the checkout when retained. Nine target
and heap/access functions, plus the shared heap authority/import path, match
HEAD independently of unrelated foreign changes in the same source files.

Mandatory `flock /tmp/wine-build.lock bash tools/build.sh` passed on the final
attempt. The initial attempt failed on another worker's active
AdjustWindowRectEx `sizeof` form; its owner corrected the syntax, and the
failed scope and log are retained. Both runtime scopes and both build scopes
closed with no tracked processes leaked. Publication and resource details
are recorded in the run's `result.json` and logs.
