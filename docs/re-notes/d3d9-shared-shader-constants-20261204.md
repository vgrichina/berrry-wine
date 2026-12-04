# D3D9 allocated shared float shader constants — 2026-12-04

Scope: guest D3D9 compatibility, using public x86 COM calls for
Set/GetVertexShaderConstantF and Set/GetPixelShaderConstantF. No game binary,
shader translator, renderer, or other D3D9 state helper changes.

Read `test/test-d3d9-constants.js`, public shader-constant consumers,
`test/test-shared-heap.cjs`, and the allocated shared viewport/scissor tests
first. The existing constant test calls the internal helper with linear guest
buffers; existing public consumers also use linear buffers. None provides the
requested public allocated HEAP_SHARED constant-vector regression. Followed
viewport commit `051548ea1` and scissor commit `fd6cd8be3`.

The single new fixture creates a device through public calls, obtains two
32-byte allocations through HeapCreate(HEAP_SHARED)/HeapAlloc, and verifies
HeapSize/HeapValidate. It transfers one register (3), four exact asymmetric
float values `[1.25, -2.5, 7.75, -0.125]`, with linear controls in both banks.
Each transfer resets register 3 to distinct data before setting it, ensuring a
no-op setter cannot pass. Registers 2 and 4 have nonzero guards in both banks;
every transfer checks those through public getters. Both allocations have
8-byte prefix/suffix guards, and the complete setter input stays immutable.
Published thunk IDs, HRESULTs, stdcall ESP, EBX/EBP/ESI/EDI, bounded return and
zero outstanding guest-span bytes are asserted. Allocations, COM objects and
the window are released on success; native supervision closes a failed scope.
Reserved, unallocated shared addresses are never used as valid storage.

Baseline module SHA-256
`3d55df5fe4f3d84a659fb69ccd5d773c1e30d74a4e9986ea89e3f8f83fd9d500`:
linear vertex control passes, then the genuinely allocated shared vertex
setter throws `ESHAREDHEAP_LINEAR_ACCESS` in the constants helper. The failed
scope closes with exit 1 and no tracked process leak. Baseline fixture predates
the explicit target-register reseeding assertion added to the final fixture.

The repair is confined to `d3d9_float_constants` in
`src/09ad-handlers-d3d9.wat`: shared buffers use `guest_span_in`; the original
span pointer is retained while the register loop advances its cursor; getters
write back and release, and setters release. Linear validation and all bank,
bounds, state-block recording and HRESULT logic remain in place. No changes to
`d3d9_state_bytes` or typed constants are needed.

Evidence: `scratch/runs/20261204-d3d9-shared-shader-constants/`.
Candidate module `7118b4dbc2a5414e52d8f38bb90ef3f749e15919e2e87e75b25e871579de8750`
passes the new 48-call fixture. The existing float-constants and state-block
regressions pass, as do the public shared viewport (32 calls) and scissor
(24 calls) regressions on that same candidate. The first locked full build
compiled successfully but failed the foreign GDI union attribution gate;
its owning worker repaired the shifted line pins. That failure is retained.
The final mandatory locked full build passes (source reads x47.932); its
module SHA-256 exactly matches the tested candidate above.
Final validation and publication are recorded in its `result.json` (written
last), along with exact relevant Git diffs, owned new-file patches, logs and
finite native-scope receipts. No Boat box is used; box ID/state/expiry/stop
receipt are null.
