# D3D9 GetTextureStageState allocated shared output, 2026-12-04

Emulator guest rendering compatibility only. Coverage search found the
private-WAT, linear-output queries in `test/test-d3d9-stateblocks.js` and
public rendering setters, but no equivalent public compiled-x86 Device9
getter writing an allocated HEAP_SHARED DWORD. Shared sampler/render-state
tests exercise different methods.

`node test/test-d3d9-shared-texturestage.js [module.wasm]` creates an ordinary
8x8 Device9 and makes one successful `SetTextureStageState(3, 1, 4)`:
stage 3, D3DTSS_COLOROP, D3DTOP_MODULATE. Two getters use published vtable
slot 66 (setter 67), first a linear control, then an output allocated by
public HeapCreate(HEAP_SHARED)/HeapAlloc. HeapSize and HeapValidate verify
the allocation. The independent oracle is the literal little-endian bytes
`04 00 00 00`. Every getter checks all eight prefix and twenty suffix guard
bytes, and preserves the entire other allocation.

All 15 public calls execute authored x86 instructions against the ordinary
compiled module. Each verifies HRESULT/BOOL/reference-count return as
applicable, stdcall ESP cleanup, preserved EBX/EBP/ESI/EDI, bounded return and
zero outstanding guest-span bytes. Finally the shared block, heap, device,
parent, window and all guest allocations are released; cleanup failures fail
the test. The standard calc.exe is only the PE loader fixture.

Both output paths pass without a production change. A second module compiled
with the two D3D9 fragments replaced in memory by their committed versions
also passes; no shared source is rewritten. Other source and host imports
retain the current tree state in that additional check. All foreign D3D9
resource edits remain intact. This is an API output contract, with no
gameplay or pixel-rendering claim and no Wine reference.

Focused tests and the mandatory locked full build pass. Evidence, exact
relevant source diff, owned file patches and retained tested modules live in
`scratch/runs/20261204-refill-1016-d3d9-texturestage-shared/`.
