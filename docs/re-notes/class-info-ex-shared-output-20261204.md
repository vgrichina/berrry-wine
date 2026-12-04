# GetClassInfoExA/W: actual shared-heap WNDCLASSEX output

Run: `20261204-refill-1117-classinfoex-shared`.

This is emulated Win32 window-class metadata compatibility for Windows 98 game
UIs. No game binary, real input capture, Wine reference or Windows reference run
is involved.

## Existing coverage and bounded addition

Inspected `test-class-info-mapping.cjs`, `test-class-info-atom.cjs`, and
`test-get-class-info-ex-common-control.js`. Their Ex coverage uses handler or
dispatcher wrappers with linear/synthetic sparse mappings. None combines
compiled x86 calls to public exports with actual `HeapCreate(HEAP_SHARED)` and
`HeapAlloc` output. The public APIs are implemented. The separate
`test-class-info-shared-output.js` exercises 40-byte WNDCLASS, not this contract.

`test/test-class-info-ex-shared-output.js` loads an authored PE, resolves USER32
exports with GetProcAddress, and executes x86 PUSH/CALL/RET sequences. It
registers exactly one ordinary ANSI class through RegisterClassExA and queries
GetClassInfoExA/W once each into linear and actual shared-heap buffers. There
are four queries, not a class/atom/encoding/failure matrix.

The independent 48-byte literal contains cbSize=48, style=0x23, cbClsExtra=24,
cbWndExtra=48, the authored PE instance, icon=0x11223344, cursor=0x55667788,
brush=0x99aabbcc, menu resource=71, and hIconSm=0x11223344. Dynamic procedure
and name addresses are inserted only after independently validating their
referents: the authored stdcall procedure executes and returns 0x12345678,
and the registration name matches literal ANSI bytes including NUL. The W
lookup name has its own UTF-16 encoding check. Handles are supplied metadata;
this test does not claim that they are valid drawable resources. Equal
supplied large/small icon handles intentionally bound this task to output
storage; distinct-small-icon persistence is not covered.

Each destination has 32-byte guards on both sides. Assertions cover the entire
112-byte allocation, inactive output allocation, unrelated 73-byte shared
allocation, all owned registration inputs, full 4096-byte stack, exact stdcall
cleanup, EBX/EBP/ESI/EDI preservation, and absence of retained/overflowed spans.
cbSize is initialized to 48 before each query; both cbSize at +0 and hIconSm
at +44 are checked explicitly. Cleanup unregisters the class, frees both
shared allocations, destroys the heap, unloads USER32 and frees guest buffers.

## Contract and validation

Layout and initialization requirements:
[WNDCLASSEXA](https://learn.microsoft.com/en-us/windows/win32/api/winuser/ns-winuser-wndclassexa).
Public query and registration contract:
[GetClassInfoExA](https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-getclassinfoexa).

Initial focused run: PASS, four queries and 31 x86 calls, including the
independent procedure call; cleanup PASS. No output-mapping defect reproduced.
Production handlers remain read-only. Source comparison found the Ex helper,
both Ex handlers, RegisterClassExA and six class lookup/registration/cleanup
helpers identical to HEAD despite unrelated foreign edits in their files.

Mandatory `flock /tmp/wine-build.lock bash tools/build.sh`: PASS. Final focused
regression: PASS on normal and compatibility modules, each four queries and
31 x86 calls with complete guards/ABI/referents/cleanup. Normal module SHA-256:
`830e6f8a1c7f6166acb5efc3eee93ffa9433e6e2355e7427f7a41c4759d3997d`.
All 152 compiler input hashes matched the captured source. The build contains
unrelated shared-tree work; its exact diff and compiler facts are retained,
and only this independently ready test and note are committed.

Evidence is retained only in the ignored run directory, including logs, exact source
diffs, owned new-file patches, module identities and finite-scope receipts.
No Boat box was created; box ID/state/expiry/create/stop receipt are all null.
