# Public GetObjectA/W shared LOGPEN contract

Run: `20261204-refill-0953-gdi-getobject-shared-logpen`.

Coverage inspection found a literal LOGPEN assertion in
`test/test-wat-gdi-state.js`, using direct handler exports and linear memory.
`test/test-gdi-straddled-out-structs.js` covers sparse BITMAP output through a
private handler wrapper. Public pen preflight coverage uses linear storage.
None supplies the public compiled-x86, allocated HEAP_SHARED LOGPEN contract
established by `test/test-gdi-getobject-shared-logpen.js`.

The focused fixture loads an authored minimal PE and calls public loader/API
thunks through compiled x86 instructions against the ordinary built module.
It creates one pen with `CreatePen(PS_SOLID, 7, 0x00563412)`, never selects it,
and calls both GetObjectA and GetObjectW with exactly 16 output bytes. Each
call runs once with independent linear storage and once with a live allocation
from public `HeapCreate(HEAP_SHARED)` / HeapAlloc. HeapSize and HeapValidate
confirm the allocation. Readback uses guest memory accessors throughout.

The independent literal oracle is
`00000000070000000000000012345600`: style 0, width POINT (7,0), and COLORREF
RGB(0x12,0x34,0x56). Every output compares the entire 48-byte allocation,
including distinct 16-byte prefix and suffix guards. Both entry points must
return exactly 16. Every public call checks stdcall ESP cleanup, argument and
stack guards, EBX/ESI/EDI/EBP preservation, and released guest spans.

Cleanup deletes the unselected created pen, checks its handle is retired,
frees/destroys the shared heap, unloads the DLL, and frees every fixture
allocation. No DC, selected font, selected bitmap, or general object matrix
is involved. This is emulator guest drawing compatibility; no Wine or Windows
reference recording is used.

The existing module passes all four output cases (28 public x86 calls).
No production defect or production edit is claimed. The existing GDI state
test and mandatory locked full build also pass. Evidence retains the tested
modules, relevant Git diffs, new-file patches, logs, and finite native
supervision receipts. Each emulator fixture takes one free weighted slot;
the build waits without holding a slot.

Run after building, inside a free emulator slot:
`node test/test-gdi-getobject-shared-logpen.js [optional-module-path]`.
This establishes one ordinary solid pen's exact-size output contract, without
claiming broader GDI object or selection lifetime conformance.
