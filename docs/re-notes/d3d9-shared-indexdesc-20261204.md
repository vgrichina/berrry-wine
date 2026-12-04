# IndexBuffer9 GetDesc allocated shared output — 2026-12-04

Run: `20261204-refill-1016-d3d9-indexdesc-shared`.

This is emulator guest compatibility coverage. The equivalence search found
`test-d3d9-buffers.js` checks descriptors through private helper dispatch with
linear destinations; `test-d3d9-shared-index-buffer-output.js` exercises public
GetIndices pointer ownership, not GetDesc. Neither covers this contract.

`test/test-d3d9-shared-indexdesc.js` loads the existing calc PE only to initialize
the emulator, then executes authored x86 calls through published COM vtables.
It creates one 12-byte INDEX16, WRITEONLY, MANAGED index buffer. Device slot 27
and buffer slot 13 are checked against the public API IDs before invocation.
The descriptor oracle is the five literal DWORDs `[101, 7, 8, 1, 12]` (format,
resource type, usage, pool, size), with an independent literal 20-byte oracle.
No private resource fields or linear-result agreement determine the oracle.

One linear control and one live public HeapCreate(HEAP_SHARED)/HeapAlloc
destination each occupy 52 bytes, with sixteen prefix and sixteen suffix guard
bytes. HeapSize and HeapValidate confirm the shared allocation. Each GetDesc
must write exactly twenty bytes, preserve every guard (including the position
where a vertex descriptor's FVF would appear), and leave the other allocation
unchanged. All sixteen public x86 calls check stdcall stack restoration,
EBX/EBP/ESI/EDI preservation, bounded return, and zero remaining guest spans.
HRESULT and BOOL results are checked where applicable. Finally cleanup frees
the shared allocation and heap, releases the sole buffer reference, device and
parent, destroys the window, and frees every fixture guest allocation.

Both destinations pass with module SHA-256
`25ebe2c2ccc2f658c013a240263a6a381c5623703edcd607d6b27de6ebae95df`.
The mandatory `flock /tmp/wine-build.lock bash tools/build.sh` passes, and the
same focused test passes on the retained final module
`d8903d11bcaf420a84b0aaab11f2040f9b06bf06567f8229a43366c047272ff1`.
Production remains read-only: no defect was found, and the GetDesc handler and
buffer constructor match committed main. This establishes only the authored
INDEX16 descriptor contract; it makes no gameplay or broader API claim.

Evidence is in the named ignored run directory: focused logs, supervision and
disk-monitor receipts, tested module, relevant source diff, production pins,
owned new-file patches, locked build log, publication receipt and final metadata.
