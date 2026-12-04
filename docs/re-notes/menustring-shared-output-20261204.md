# GetMenuString allocated shared output, 2026-12-04

Run: `20261204-refill-1108-menustring-shared` in `scratch/runs/`.
This is emulator guest game UI compatibility, using an authored ordinary popup
menu through public USER32 exports and compiled x86 calls. No Wine reference,
game media, browser route, Windows VM reference, or benchmark was used.

## Existing coverage and oracle

Inspection found `test/test-menu-popup-text.js` calling
`menu_handle_copy_label` with a translated linear output. It does not exercise
public GetMenuStringA/W with an allocated HEAP_SHARED destination. The concurrent
`test/test-menu-item-info-shared-output.js` exercises a different public API.

The new `test/test-menustring-shared-output.js` authors `RuN-7!qZ`, command
`0x3471`, with CreatePopupMenu/AppendMenuA. Its expected eight characters and
literal Latin-1/UTF-16LE bytes are independent of emulator menu helpers.
Microsoft's [GetMenuStringA documentation](https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-getmenustringa)
and [GetMenuStringW documentation](https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-getmenustringw)
specify a capacity including NUL, a return count excluding NUL, truncation with
termination, and length queries for NULL output or zero capacity.

The matrix covers A/W, command/position selection, linear/allocated shared
output, capacities 1, 5, 8 (short), 9 (exact including NUL), 16 (larger),
NULL output, and zero capacity. A/W spelling can be selected using
`MENUSTRING_ENCODING=A` or `W` for separate fresh-process diagnosis.

The shared addresses come from public HeapCreate(HEAP_SHARED)/HeapAlloc,
validated by HeapSize/HeapValidate; no fabricated high pointer is used.
Every query checks the entire 80-byte allocation, inactive output, and an
unrelated 73-byte shared allocation. Every public call checks the complete
4096-byte stack outside argument/return slots, stdcall ESP, original arguments,
EBX/ESI/EDI/EBP and zero guest-span occupancy. Cleanup destroys the menu,
frees every shared allocation, destroys its heap, unloads USER32 through the
normal DLL service, and frees every owned guest allocation, including x86
call stubs, strings and stack. Native finite supervision closes process scopes
and releases the weighted emulator slot, including failed baseline scopes.

## Reproduction and bounded repair

Retained baseline module SHA-256:
`813c0710b2d7f53fc2eac136f0af3205d943bcd5dfba96faf73693932a1c098b`.
Baseline A linear short/exact/larger/NULL cases passed, but non-NULL zero
capacity returned 0 instead of the documented length 8. A separate fresh run
passed linear capacity 1 then failed allocated shared capacity 1 with
`ESHAREDHEAP_LINEAR_ACCESS`. Both failed runs completed resource cleanup.
The baseline W matrix passed 28 queries with cleanup.

Only `handle_GetMenuStringA` and `handle_GetMenuStringW` in
`src/09c5-menu.wat` are repaired. ANSI measures before translation, limits its
span to the possible text plus NUL, adapts the existing linear helper using
`guest_span_in`/`guest_span_writeback`, and treats zero capacity as measurement.
Wide delegates lookup/truncation/stdcall to ANSI while retaining its staging
and widening, keeping the mandatory A/W single-core gate satisfied. Its
allocation-failure path retains its own stdcall cleanup. No menu helper,
GetMenuItemInfo implementation, export table or host memory authority changed.

The initial ANSI-only repair triggered the mandatory A/W drift gate; its failed
build log is retained. The final implementation restores delegation rather
than changing the gate. Foreign in-progress menu changes are preserved.

## Publication and recovery

The menu source already contains unrelated uncommitted changes. The two-handler
repair and dependent regression therefore remain tested, uncommitted WIP;
only this independent investigation note is eligible for publication.
The run retains `repair.patch`, the owned new-test patch, exact relevant Git
and module binary diffs, tested modules, finite supervisor receipts and logs.
Recover source from the recorded Git commit and relevant diff, rather than a
source-tree copy. Final validation, module identity, publication and resource
closure are recorded in the run's `result.json`, written last.

## Validation result

Final mandatory `flock /tmp/wine-build.lock bash tools/build.sh` passed.
The retained final module passed all 56 queries and 96 public compiled-x86
calls including cleanup. All 152 compiler-input hashes matched the captured
facts. Existing popup text coverage passed 14 checks; existing wide menu-item
information ownership coverage passed. Syntax, test-tier membership and A/W
census checks passed. Failed baseline scopes and the initial A/W gate failure
are retained honestly; all supervisor scopes reported `leaked: false`.
No Boat box was created; box ID/state/expiry/stop receipt are null.
