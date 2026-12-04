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

## Distinct small icon repair (20261204-refill-1740-class-info-small-icon)

The released 1536/1545 distinct-icon fixture was syntax-only because those
runs stopped at the disk prerequisite. This run first executed that fixture:
the first query failed with large icon 13369345 in hIconSm instead of the
independently created small icon 13369346. Cleanup passed; the failure is
retained and was not retried unchanged.

RegisterClassExA (`09a-handlers2-runtime.wat`) and RegisterClassExW
(`09a5c-handlers-wide.wat`) previously passed only the embedded 40-byte
WNDCLASS to `class_table_register_encoded`. The 48-byte internal class record
contains hash + atom + WNDCLASS, leaving no room for hIconSm.
`class_table_register_icons` now publishes a separate per-slot small icon
under the same class writer lock, before publishing the hash, for both new
and replacement registrations. A 256-byte shared region holds 64 handles;
unregister clears the slot. The existing encoded-registration wrapper keeps
the legacy WNDCLASS large-icon fallback. `get_class_info_ex` reads the saved
small icon for ordinary classes; system/common-control fallback stays zero.
Keyboard synchronization and unrelated window-table changes are preserved.

The next focused run passed the four queries for the first linear registration,
then exposed shared registration's existing `g2w` assumption with
`ESHAREDHEAP_LINEAR_ACCESS`. Cleanup passed and the failed scope closed.
Both Ex registration handlers now gather the embedded 40-byte WNDCLASS with
`guest_span_in` and release it after the locked copy. This covers the actual
shared input already present in the adopted fixture, without changing its
oracle or broadening its matrix.

The dependent test retains four A/W × linear/shared registrations and sixteen
A/W × linear/shared queries. It creates 32×32 and 16×16 icons, validates their
independent bitmap dimensions and center metadata via GetIconInfo/GetObjectA,
and checks them again after class removal. Returned bitmap copies are deleted
and independently proven invalid; each private icon succeeds at destruction
once and fails on a second destruction. Full output/input/stack guards,
stdcall cleanup, nonvolatile registers, guest spans and resource cleanup
remain checked. No drawing or real Windows reference claim is made.

Final validation: mandatory `flock /tmp/wine-build.lock bash tools/build.sh`
PASS; focused normal and compatibility modules each PASS, sixteen queries and
104 x86 calls, with full guards/ABI/spans/resource cleanup. Existing
`test-class-info-mapping.cjs` PASS (6,423 calls),
`test-class-info-atom.cjs` PASS (8,552 calls, also rerun after the shared-input
repair), and `test-get-class-info-ex-common-control.js` PASS.

All 152 compiler input hashes matched the captured source. Normal module:
`c3681452eff0f96bd64f122874a010ce0d848dbb03a400f4cbf8f2a8f087b415`;
compatibility module:
`b03f610d6cf99d3729d4d14fd0f339d0221590295bf6d411ecd3cab2ed800e5e`.
Validation used the current mixed tree, including the pre-existing mapping-test
and keyboard/window WIP; it does not establish isolated committed-HEAD results.
Only the owned production hunks, dependent test and this note are published.
Initial missing-region-mirror and stale-generated-map build failures are
retained alongside both runtime failures. No failed assertion was classified
as contention or retried unchanged. All finite process scopes closed without
tracked leaks; disk monitoring remained above 6,000,000,000 bytes at samples.
No Boat box was created (ID/state/expiry/create/stop receipt all null).
