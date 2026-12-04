# GetRegionData shared output, 2026-12-04

Run: `20261204-refill-1115-regiondata-shared` (ignored evidence under
`scratch/runs/`). This is Windows 98 emulator game compatibility engineering.

Existing `test-wat-gdi-public-bitmap-region.js` exercises region serialization
through handler wrappers and linear buffers. The region-import fixture authors
input RGNDATA; scrolling fixtures read linear output. None supplies an actual
`HeapCreate(HEAP_SHARED)` / `HeapAlloc` output to public compiled-x86
`GetRegionData`. No complex-region matrix was added.

The independent contract is Microsoft's [GetRegionData documentation](https://learn.microsoft.com/en-us/windows/win32/api/wingdi/nf-wingdi-getregiondata),
[RGNDATAHEADER layout](https://learn.microsoft.com/en-us/windows/win32/api/wingdi/ns-wingdi-rgndataheader),
and [RGNDATA layout](https://learn.microsoft.com/en-us/windows/win32/api/wingdi/ns-wingdi-rgndata).
One authored rectangle `(-17,29,103,211)` needs 48 bytes: four DWORDs
`32,1,1,16`, its bounding RECT, then its single rectangle. The test contains
literal little-endian bytes independent of production serialization code.
It first queries with NULL output and checks the returned size.

The initial module returned the literal 48 bytes to the linear control, then
threw `ESHAREDHEAP_LINEAR_ACCESS` for the actual shared allocation. The initial
scope exited 1, with successful region/heap/DLL/guest cleanup and no tracked
process leaks. This failure is retained, not counted as a passing shared test.

The narrow repair changes only `handle_GetRegionData`: query the required
length, preserve existing no-output/error decisions, gather exactly that span,
serialize using the unchanged region helper, then write back through authority
operations. It does not translate a shared pointer with raw `g2w`.

The authored x86 fixture resolves public exports, checks stdcall ESP and all
four nonvolatile registers, checks the complete 4096-byte call stack, all 96
bytes of each active/inactive allocation, and all 73 unrelated shared bytes.
It checks region type and representative point membership after reads, then
deletes the region and verifies its handle is retired. Shared allocations,
heap, loaded DLL, guest allocations and host audio close in `finally`.

The repaired module `5f7e63a30612f5174e93594f8b7004e66d7efac3c857184bde185e1585c0a90f`
passes two literal readbacks and 39 public compiled-x86 calls with all guards,
ABI, span and cleanup assertions. Its compiler manifest matched all 152 source
inputs at the recorded check. Existing `test-wat-gdi-public-bitmap-region.js`
passes all six checks and its 120 span cases (1810 calls, zero failures).

The first mandatory build and first original regression compilation failed on
another owner's active `AdjustWindowRectEx` edit (`sizeof` instead of WATX
`size-of`). Both finite scopes closed; the owner corrected their own handler.
Those failed attempts remain in the evidence.
The fresh mandatory `flock /tmp/wine-build.lock bash tools/build.sh` passes
(supervised exit 0, no tracked process leaks). No emulator slot was held while
waiting for the build lock.

This source file already contains foreign changes. The single-handler repair
and its dependent new test remain uncommitted in the shared tree; the isolated
`repair.patch` passes `git apply --reverse --check`, and `test.patch` retains
the new file. Only this independent investigation note is eligible for commit.
No game/browser route, Windows/Wine reference, deployment or benchmark box was
used. Final box ID/state/expiry/create/stop receipt are all null.
