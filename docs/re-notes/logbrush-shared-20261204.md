# GetObjectA/W solid LOGBRUSH in an allocated shared heap

Run: `20261204-refill-1139-logbrush-shared`.

This is Windows 98 emulator game rendering/API compatibility work. Any input
is emulated guest input, never real-user capture. Production files are read-only
for this task. The only authored repository files are this note and
`test/test-logbrush-shared-output.js`.

Existing tests were inspected before authoring the fixture. The public
compiled-x86 allocated-shared-heap GetObject tests cover LOGPEN, LOGFONT, and
BITMAP. The GDI state tests inspect brushes through test exports; the static
control fixtures inspect system brushes through public calls with ordinary
buffers. None supplies the requested combination of an unselected
CreateSolidBrush, GetObjectA/W, and actual HeapCreate/HeapAlloc HEAP_SHARED
destination. Search evidence is retained in the run.

The new fixture creates exactly one brush with literal COLORREF `0x00563412`
(red `0x12`, green `0x34`, blue `0x56`) and never selects it into a DC. It loads
GDI publicly and resolves API exports through GetProcAddress. Authored x86
PUSH/MOV/CALL/RET sequences execute through the production PE/thunk/dispatch
path; no private GDI records or test-only handler exports supply the oracle.

Each of GetObjectA and GetObjectW receives a 12-byte destination once in an
ordinary guest allocation and once inside an actual allocation from
HeapCreate(HEAP_SHARED). HeapSize and HeapValidate check both shared
allocations. The second shared allocation is a 73-byte unrelated decoy.

The independent literal oracle is `00 00 00 00 12 34 56 00` for UINT
`lbStyle = BS_SOLID` and COLORREF `lbColor`. The return must be exactly 12.
The 32-bit structure's last four bytes hold ULONG `lbHatch`, which is ignored
for BS_SOLID according to the
[LOGBRUSH contract](https://learn.microsoft.com/en-us/windows/win32/api/wingdi/ns-wingdi-logbrush).
Those bytes are logged, with no assertion of a specific value, a write, or
cross-call equality. No Windows VM reference was available or requested;
Wine was not used as a reference.

Each readback checks the complete 64-byte destination allocation with only
the four ignored hatch bytes masked, all 52 bytes outside the structure,
the complete inactive output allocation, and the complete unrelated decoy.
Every public call checks the full 4096-byte stack allocation, exact stdcall
cleanup, EBX/ESI/EDI/EBP preservation, span cursor zero, and no span overflow.
Finally cleanup deletes and verifies retirement of the unselected brush,
frees both shared allocations, destroys the heap, releases the acquired GDI
DLL reference, frees all ordinary guest allocations, and stops harness audio.
The borrowed kernel32 module handle acquires no DLL reference.

Validation: the mandatory `flock /tmp/wine-build.lock bash tools/build.sh`
passed. The retained production module SHA-256 is
`5213f20195b3f8f0caa955d405f53d2286785d4262947a22d6b72ed7733a2b91`;
all 152 compiler-input hashes matched the working tree at capture. The focused
fixture passed four readbacks and 34 public compiled-x86 calls, including
cleanup. Each readback observed `000000001234560000000000`; the final four
zero bytes are an observation only. No defect was reproduced and no production
repair was made. This adds coverage, not new brush behavior.

GetObjectA/W, CreateSolidBrush, the brush serializer, heap handlers, shared
heap authority, and span helpers match committed HEAD in the inspected
functions. The foreign changes in the general deletion helper concern bitmap
and font branches; its unselected brush branch is unchanged. The retained
module contains other agents' unrelated uncommitted changes, recorded as a
Git patch and compiler facts. This was not a clean-tree build or a Windows VM
comparison. No browser/game route, performance claim, or unused-hatch value
contract is established.

The initial module-capture attempt timed out waiting for the build lock. Its
subsequent supervised fixture exited with ENOENT before creating a harness or
executing any query. That failed scope is retained separately from the fresh
successful build and focused fixture; it is not counted as a compatibility
failure or a pass. All three native scopes closed with no tracked leaks.

Evidence, exact Git differences, owned-file patches, logs, module, and compiler
facts live in the ignored run directory. `result.json` is written last. No
remote box was created (box ID/state/expiry/create/stop receipt are null).
