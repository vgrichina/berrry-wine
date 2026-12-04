# GetClipCursor allocated shared output, 2026-12-04

Run: `20261204-refill-1107-clipcursor-shared`.

This is guest Windows input compatibility inside Wine Assembly. The fixture
does not capture or confine real user input: its mouse-position and clip
publication imports are isolated test functions.

`test/test-clipcursor-mapping.cjs` was inspected first. It covers literal RECTs,
direct dispatch, and separately backed synthetic VirtualAlloc pages. It does
not allocate a shared heap or execute the public calls as compiled x86.

The new `test/test-clip-cursor-shared-output.js` loads the authored PE fixture,
resolves USER32 exports using public GetProcAddress, and executes x86
push/call/ret sequences. Public HeapCreate(HEAP_SHARED), HeapAlloc, HeapSize,
and HeapValidate establish a real 48-byte allocation in the shared authority
range. GetClipCursor writes at offset 16, leaving 16-byte guards on both sides.
A separate linear allocation provides the control; a 73-byte shared allocation
and the inactive destination must remain unchanged in full.

The configured display is 800 by 600. Public ClipCursor authors the asymmetric
in-bounds RECT `(37, 59, 613, 431)` from independent literal little-endian bytes
`250000003b00000065020000af010000`. Both destinations must receive exactly
those 16 bytes. After ClipCursor(NULL), both must receive the independent
display RECT `(0, 0, 800, 600)`, bytes
`00000000000000002003000058020000`. Expected output is never derived from
handler globals or from another output buffer.

All public calls check stdcall ESP, EBX/ESI/EDI/EBP, bounded return, complete
stack guards outside the argument/return area, argument preservation, and
zero outstanding guest spans. Cleanup restores the old effective clip and its
activation, checks the restored RECT, frees both shared allocations, destroys
the heap, unloads USER32, and frees every guest fixture allocation.

Initial result: PASS, four readbacks and 32 public compiled-x86 calls including
cleanup. No production defect was reproduced. GetClipCursor already stores
through gs32, which routes shared addresses through the shared-heap authority;
ClipCursor reads through gl32. Both handlers, gl32/gs32, shared_heap_address,
and the shared_heap host import match HEAD. Production remains read-only.

Evidence is ignored under `scratch/runs/20261204-refill-1107-clipcursor-shared/`:
retained tested module and compiler facts, exact relevant Git differences,
new-file patches, logs, finite-supervisor receipts, and final result metadata.
The first existing-mapping compile and mandatory build failed on another
owner's temporary GetScrollInfo calls to undefined guest_read32; those scopes
closed without leaks and their failures are retained. The owner was notified
on the append-only board; this task did not edit that handler.

After the owner corrected the temporary helper names, the existing mapping
regression passed all 402 calls with zero failures. One intervening attempt
exited 75 before starting a fixture because all three emulator slots were
occupied; the successful fresh run used a finite wait for one slot.

Final validation: the mandatory `flock /tmp/wine-build.lock bash tools/build.sh`
passed. The new fixture passed again on retained module SHA-256
`3cf9beb80c32627cda875824d7f3d56b8820e72ed99f8e09cc1002e70670213d`:
four readbacks, 32 calls including cleanup, zero outstanding spans. Test
manifest/timeout gates passed. Compiler facts identify all 152 inputs; 151
still matched at capture, while another owner had subsequently edited
`09c5-menu.wat`. That unrelated source race is recorded explicitly; both clip
handlers and their shared-memory access helpers remain HEAD-identical.
