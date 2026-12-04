# Public vertex-buffer descriptor into allocated shared storage

Run: `20261204-refill-1016-d3d9-vertexdesc-shared`.

This is emulator guest compatibility coverage for a Windows game's vertex-buffer
metadata query. No production change or API availability change is needed.

The initial search found no equivalent public allocated-HEAP_SHARED GetDesc
test. `test/test-d3d9-buffers.js` checks descriptors through private extra-WAT
helpers into linear storage. The public shared stream/index-buffer tests query
device binding outputs, rather than a buffer descriptor.

`node test/test-d3d9-shared-vertexdesc.js [module.wasm]` uses the normal compiled
x86 interpreter and published COM vtables. It creates one 96-byte vertex buffer
with WRITEONLY usage (8), MANAGED pool (1), and XYZ|DIFFUSE FVF (0x42). Slot 13
GetDesc must return S_OK and the literal six-DWORD D3DVERTEXBUFFER_DESC
`[100, 6, 8, 1, 96, 0x42]` into both a linear control and a live allocation from
HeapCreate(HEAP_SHARED). Both 56-byte allocations have sixteen prefix and sixteen
suffix guard bytes; every byte and the unselected allocation are checked.

Every public call checks bounded guest return, stdcall stack restoration,
EBX/EBP/ESI/EDI preservation, and an empty guest-span cursor. HeapSize and
HeapValidate establish the live shared allocation. Finally, even after an
assertion fails, cleanup attempts HeapFree, HeapDestroy, buffer/device/parent
Release, DestroyWindow, and every fixture guest allocation. Release counts and
BOOL cleanup results are checked. The loader PE supplies interpreter setup only;
no game route, rendering, Wine reference, or Windows reference is claimed.

The baseline and rebuilt retained modules each passed all 16 public calls,
literal fields, guards, ABI checks, and cleanup. The mandatory
`flock /tmp/wine-build.lock bash tools/build.sh` passed. Twelve relevant
production handler/helper pins matched committed main. The focused test and build receipts,
module hashes, relevant working-tree diff, owned new-file patches, and final
publication/closure details are retained in the run folder; `result.json` is
published last. Production remains read-only.
