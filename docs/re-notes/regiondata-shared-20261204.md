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

## Bounded repair completion, 17:40

Run `20261204-refill-1740-region-data-output` adopts the released single-handler
repair and dependent fixture. A fresh execution against the retained original
module (`5896805d55a5f8551ec0e57c9e4b3009b26af8c7f1b87c6b689eec987487c9e7`)
independently reproduces the linear literal-48 success followed by
`ESHAREDHEAP_LINEAR_ACCESS` on the allocated shared output. That scope exits 1
with successful resource cleanup; it is retained as a failure, not retried.
This historical module is used in place and is not a current-tree baseline.

The fixture's original literal byte oracle is unchanged. The bounded extension
checks NULL-output queries with capacities 0, 48 and 64, then exact (48) and
larger (64) sufficient buffers in both linear and allocated shared memory, and
a final NULL query. Each output is poisoned anew before calling, so repeated
writes must independently match the authored header and rectangle. Full active,
inactive, unrelated and stack guards, stdcall, nonvolatile registers, zero
span retention/overflow, region lifetime and resource cleanup remain checked.
Expected size is authored as 32 header bytes plus 16 RECT bytes rather than
copied from a production result. No production output becomes an oracle.

The earlier non-NULL/zero-capacity observation remains **unproven and unchanged**.
The current Microsoft API page describes insufficient-capacity failure but its
minimum-client table starts at Windows 2000; this task makes no new Windows 98
boundary-conformance claim. No failure-buffer atomicity, LastError, invalid
handle or complex-region behavior was added to the fixture or implementation.

The first mandatory locked build fails on another owner's active
`CLASS_SMALL_ICON` region addition before compilation. Its owner supplies the
missing globals and generated mirror; the failed scope is retained. The repair
itself is unchanged from the released required-size/span/writeback adapter.

Fresh mandatory `flock /tmp/wine-build.lock bash tools/build.sh` passes after
those prerequisites change. Both canonical and compatibility builds pass the
extended fixture: 50 public compiled-x86 calls each, four guarded size queries
and four independent literal readbacks each, with all ABI/span/cleanup checks.
`test-wat-gdi-public-bitmap-region.js` passes 6/6 checks and its 120 span cases /
1810 public calls. `test-wat-gdi-region.js` passes 19/19 checks. Every finite
native scope closes with `leaked:false`; the initial historical-module failure
and initial build failure remain separate failures in the evidence.

These are shared-tree results, with foreign WIP included in the compiled
module and host JavaScript. They are not a clean-HEAD or isolated-commit test.
Only the `handle_GetRegionData` hunk and this task's dependent test/note are
eligible for staging; all neighboring GDI changes remain foreign. The run
records compiler-input/module hashes and exact relevant Git diffs for recovery,
without copying sources, modules or media. No game, browser, Wine or Windows
reference run, benchmark box or deployment was used. Boat box ID, state, expiry
and stop receipt are null.

At focused-test entry all 152 compiler inputs match the recorded manifest.
A later concurrent build replaces the build-directory modules after the focused
calls: the before/after manifests differ only in another owner's
`RegisterClassExA/W` source fragments. The focused logs identify the actual
loaded hashes (`ad68c4d7...` canonical, `2001185b...` compatibility). The owned
handler, test, region/span helpers and observed host imports remain unchanged;
no passing result is transferred to the later replacement modules.
