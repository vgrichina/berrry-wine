# D3D9 allocated shared GetDeviceCaps output

Run: `20261204-refill-1006-d3d9-devicecaps-shared`.

Emulator guest graphics initialization compatibility. Production stayed read-only;
foreign creation-parameters, display-mode and device-state changes are preserved.
Search of existing D3D9 caps/blend and sparse/shared tests found handler-level
linear Device9 caps coverage. `test-com-straddled-out-structs.js` also covers
private sparse pages through direct IDirect3D9 handler calls. Neither establishes
public compiled-x86 Device9 output into an allocated shared heap.

`test/test-d3d9-shared-devicecaps.js` loads an authored deterministic PE and resolves
Win32 exports publicly. It creates one 16×16 windowed HAL device using the software
executor, programmable profile and hardware vertex-processing flag `0x40`.
Each COM call executes x86 instructions through the object's published vtable.

The [documented D3DCAPS9 layout](https://learn.microsoft.com/en-us/windows/win32/api/d3d9caps/ns-d3d9caps-d3dcaps9)
is 304 bytes on x86: 62 four-byte scalar slots, a 16-byte vertex shader caps
structure, a 20-byte pixel shader caps structure, and five final DWORDs.
An independent linear allocation and a public `HeapCreate(HEAP_SHARED)` /
`HeapAlloc` allocation each surround that complete output with 16-byte guards.
Distinct poison patterns make the full comparison detect unwritten fields.

Sixteen literal configured core assertions include HAL/adapter zero, presentation
intervals `0x80000001`, 2048×2048 texture limits, anisotropy 1, six blend stages,
four simultaneous textures, four blend matrices/index 21, sixteen streams,
VS 1.1/96 constants, PS 1.4, one adapter in group and one simultaneous RT.
All 304 bytes agree across authorities, including both shader substructures and
the final field. These are emulator configuration expectations, not Windows
reference measurements. The shared query also preserves the entire linear buffer.

All public returns check stdcall stack balance, stack guards, argument words,
EBX/ESI/EDI/EBP and zero outstanding guest spans. Both queries require D3D_OK.
Cleanup checks final device/parent Release, window destruction, shared allocation
free, heap destruction and DLL unload; every authored guest allocation is freed.
The fixture uses no game binary, browser route or external test box.

The initial fixture selected software processing (`0x20`) while expecting index
21; its correct answer was 255. That failed run and successful cleanup are retained.
The fixture was corrected to hardware processing (`0x40`); no production defect
was demonstrated. The first successful fixture run's outer launch wrapper also
misread the supervisor return type; the receipt records the actual child exit 0.
The retained runner uses the supervisor's exported `exitStatus` helper.

Validation: the corrected fixture passed 29 public x86 calls on both retained
modules `70cb7c04` and `25ebe2c2`. The mandatory locked full build passed; its
post-build fixture also passed. All finite native scopes report no leaked tracked
processes and sampled free disk above 6 GB. The tested caps helper, Device9 caps
handler and device creation handler match committed HEAD; no foreign repair is
needed for this contract. Logs, receipts, module hashes and exact relevant/new-file
patches are retained in the run folder.
