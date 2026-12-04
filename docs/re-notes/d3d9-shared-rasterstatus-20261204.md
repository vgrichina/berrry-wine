# Device9 GetRasterStatus allocated shared destination — 2026-12-04

Run: `20261204-refill-1025-d3d9-rasterstatus-shared`.

This is emulator guest Windows compatibility work. Searching `test/` and
`docs/` for GetRasterStatus and D3DRASTER_STATUS found no equivalent coverage.
The focused test executes authored x86 through published Device9 COM slots,
with one implicit swap chain (index zero), a linear destination and a live
HeapCreate(HEAP_SHARED)/HeapAlloc destination verified by HeapSize/HeapValidate.

The public GetDeviceCaps result lacks D3DCAPS_READ_SCANLINE. Microsoft's
[GetRasterStatus contract](https://learn.microsoft.com/en-us/windows/win32/api/d3d9/nf-d3d9-idirect3ddevice9-getrasterstatus)
specifies D3DERR_INVALIDCALL when scan-line reads are unsupported. The retained
baseline `d8903d11bcaf420a84b0aaab11f2040f9b06bf06567f8229a43366c047272ff1`
instead traps in the unimplemented Device9 handler for both destinations.
Both allocations remain unchanged, and fixture cleanup completes after the
failures. An earlier fixture slot assertion failure is retained separately;
GetDeviceCaps is slot 7, GetNumberOfSwapChains slot 15, GetRasterStatus slot 19.

The repair changes only handle_IDirect3DDevice9_GetRasterStatus: return
D3DERR_INVALIDCALL (0x8876086c), retaining its 16-byte stdcall epilogue and
leaving output untouched. It does not claim successful raster sampling.
The [documented structure](https://learn.microsoft.com/en-us/windows/win32/direct3d9/d3draster-status)
contains BOOL InVBlank and UINT ScanLine. On success a blank-period sample
has ScanLine zero; an active sample has a scan line within the display height.
Those timing-dependent values are not an oracle here. There is no comparison
of sequential successful samples and no fabricated refresh clock. The existing
SwapChain9 handler is outside this claim and remains unchanged.

The test checks the documented unsupported HRESULT independently for each
destination, all eight destination bytes, all sixteen prefix and sixteen
suffix guard bytes, and the complete other allocation. Every one of its
sixteen public x86 calls verifies stdcall stack restoration, EBX/EBP/ESI/EDI
preservation, bounded return and zero outstanding guest spans. Cleanup frees
the shared allocation and heap, releases the sole device and parent references,
destroys the window and frees all fixture guest allocations.

The retained compiler-only candidate
`ec8fa057067a1b75a8579d242f611f3cab707c36b79a3d9d22b197317f5529e7`
passes the focused test and the existing public shared DeviceCaps test (29
calls). All compiler input hashes match the recorded working tree at capture.
The first mandatory locked build failed on a foreign host-file callback census
hash after another owner's volume-label change; its failed receipt is retained.
After that owner repaired the census, the second build reached the silent
handler inventory gate. The new explicit failure is straight-line, requiring
the matching inventory pin in the same commit. The classifier is unchanged;
removing this one entry reproduces the preceding 229-entry digest exactly.
The pin and its rationale in the existing inventory history accompany this
repair. The final mandatory `flock /tmp/wine-build.lock bash tools/build.sh`
passes, emits the same candidate SHA-256, and the focused test passes again
against that retained final module. Publication is recorded in the run metadata.

Evidence in the ignored run directory includes the failing baseline, candidate,
compiler facts, focused logs, supervision/disk receipts, relevant Git binary
diff, exact owned patches and final metadata. This fixture uses the existing
`test/binaries/calc.exe` only to initialize the PE loader; its SHA-256 is
`cb71fcc9726f756421519a215c39cf89efd930c9ae0fa5bbb59b64050faef52b`.
No Wine reference, game route, browser, worker or remote box was used.
