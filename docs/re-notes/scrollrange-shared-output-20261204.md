# GetScrollRange allocated shared-heap output (2026-12-04)

Run: `20261204-refill-1108-scrollrange-shared`. This is Windows emulator game UI
compatibility, using an authored ordinary window and public compiled-x86 calls.
No Wine or native Windows reference was used.

Existing scrollbar keyboard/thumb/control tests exercise SetScrollRange and
GetScrollPos, but no equivalent public GetScrollRange test with an actual
HeapCreate(HEAP_SHARED)/HeapAlloc allocation was found.

The new `test/test-scrollrange-shared-output.js` registers a guest class whose
compiled x86 procedure jumps to public DefWindowProcA, creates an ordinary window
with both scrollbars, and authors horizontal range (-12345, 67890) and vertical
range (-22222, 33333) through SetScrollRange. The literal little-endian DWORDs are
`c7cfffff`/`32090100` and `32a9ffff`/`35820000`, respectively. Each query writes
minimum and maximum into distinct allocations, testing all four linear/shared
combinations twice on both bars (16 queries). Every 36-byte allocation is checked
in full, including 32 guard bytes; inactive allocations and an unrelated 73-byte
shared allocation must remain unchanged. HeapSize/HeapValidate establish actual
allocation authority. Calls check full 4096-byte stack contents (window lifecycle
callbacks check the upper half), exact stdcall cleanup, EBX/ESI/EDI/EBP, and span
closure. Cleanup destroys window/class, frees shared allocations, destroys the
heap, unloads USER32, frees all guest allocations, and stops host audio.

Baseline linear/linear passed. A shared minimum with linear maximum threw
`ESHAREDHEAP_LINEAR_ACCESS`; a fresh isolated linear-minimum/shared-maximum run
failed independently at the other output. Both failed processes completed all
resource cleanup. Logs and exact baseline module are retained in the run.

Only `$handle_GetScrollRange` is repaired: replace its two `g2w` + `i32.store`
outputs with existing `$gs32` authority-aware DWORD writes. Range lookup, return,
NULL-output handling and stack adjustment remain as before. No shared helper or
GetScrollInfo edit belongs to this task. Other agents own unrelated changes in
the same source file, so the repair and dependent regression remain uncommitted
tested WIP with an isolated recovery patch; this independent note is publishable.

The focused rebuilt module passed 16 queries / 58 public compiled-x86 calls,
including complete cleanup. The existing `test/test-win16-scroll-control.js`
also passed. Two initial mandatory build scopes failed on concurrent edits:
undefined `guest_read32` in GetScrollInfo, then the GetMenuString A/W drift gate.
Those handlers were corrected by their owners; this task did not modify them.

The final mandatory `flock /tmp/wine-build.lock bash tools/build.sh` passed.
Its retained module again passed all 16 queries / 58 public calls and cleanup;
SHA-256: `5896805d55a5f8551ec0e57c9e4b3009b26af8c7f1b87c6b689eec987487c9e7`.
All 152 compiler input hashes matched the source audit. Test-tier membership and
JavaScript syntax checks passed. The isolated repair patch reverse-checks cleanly.

Final results and artifact identities are recorded in the run's
`result.json`, written after logs and patches. No game media, browser route,
benchmark box or deployment is involved.

## Repair completion (17:40 refill)

Run `20261204-refill-1740-scroll-range-output` adopts the released two-store
repair and the existing fixture without changing its bytes or expanding its
matrix. The intervening 15:36 attempt stopped below the 6,000,000,000-byte disk
floor before runtime or build; it was not a completed equivalent repair.

The mandatory locked build passed. Its canonical module passed all 16 queries /
58 public compiled-x86 calls, including allocation guards, ABI, span closure
and complete resource cleanup. The original `test/test-win16-scroll-control.js`
also passed. These are current mixed-working-tree results, not an isolated
HEAD-only build: unrelated GetScrollInfo, AdjustWindowRect and other changes
remain outside this task. The commit contains only the GetScrollRange output
hunk, its unchanged dependent fixture and this note. Historical baseline
failures and concurrent build failures above remain failures of those runs.

The new run retains exact Git identities, relevant binary diffs, the isolated
repair and fixture patches, module hash and finite supervisor receipts. No
source/module/media copies or benchmark boxes were created. `result.json` is
written last after publication and resource closure.
