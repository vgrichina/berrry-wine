# D3D9 SetFVF/GetFVF allocated shared DWORD contract

Run: `20261204-refill-1036-d3d9-fvf-shared`.

This is emulator game rendering compatibility coverage. Equivalent coverage was
searched first: existing GPS tests set FVFs and `test-d3d9-stateblocks.js` checks
FVF state through extra WAT exports, but neither establishes a public compiled-x86
GetFVF output into an allocated HEAP_SHARED DWORD.

`node test/test-d3d9-shared-fvf.js` uses the normal production module, loads
`test/binaries/calc.exe` as a loader fixture, creates a window and D3D9 device,
and calls published Device9 vtable slots 89/90 through authored x86 instructions.
It sets one valid nontrivial FVF, `0x152`: XYZ | NORMAL | DIFFUSE | TEX1, with
the default two-component texture coordinates. Expected output bytes are the
literal `[0x52, 0x01, 0x00, 0x00]`, independent of emulator state.

Both a linear control and a public HeapCreate(HEAP_SHARED)/HeapAlloc allocation
pass. Each DWORD has sixteen prefix and sixteen suffix guard bytes; the other
allocation remains unchanged. Every public call checks stdcall ESP, EBX/EBP/ESI/EDI
and zero outstanding guest spans; setters/getters check D3D_OK. Finally blocks
free the shared allocation, destroy its heap, release the device and parent to
zero references, destroy the window, and free all fixture guest allocations.

Result: PASS, 15 public compiled-x86 calls. Module SHA-256:
`ec8fa057067a1b75a8579d242f611f3cab707c36b79a3d9d22b197317f5529e7`.
The mandatory locked build and test-tier membership check pass. The final build
is byte-identical to the tested module. The relevant D3D9 and guest-DWORD source
inputs match its compiler facts; five unrelated concurrent source changes differ
from those facts (147/152 current inputs match). The six relevant
FVF/state/binding/guest-DWORD functions equal HEAD.
No production defect was found; production files remained read-only and foreign
D3D9 edits were preserved. This bounded fixture makes no gameplay or performance
claim. Logs, supervised closure receipts, exact relevant diff, owned-file patches,
compiler facts and module are retained in the ignored run directory.
