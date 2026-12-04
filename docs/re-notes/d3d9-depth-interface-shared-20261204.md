# Device9 depth interface output, 2026-12-04

No defect reproduced. Production remained read-only; no function ownership claim
was needed. GetRenderTarget and GetTexture work was preserved.

`test/test-d3d9-depth-interface-shared-output.js` exercises published COM vtables
from compiled x86 in the Windows 98 emulator. One 8×6 software device explicitly
creates and binds a 10×7 D24S8 depth surface (format 75, no multisampling), then
releases the creator reference. Device9 slot 40 returns the surface through both
a linear output and an actual HeapCreate(HEAP_SHARED)/HeapAlloc allocation.
HeapSize and HeapValidate verify the 64-byte shared allocation.

Both getters return S_OK. Live Surface9 GetDesc reports the independent authored
DWORDs `[75,1,2,0,0,0,10,7]`. Each AddRef/Release pair balances. After unbinding,
both getter references still support GetDesc; their final Releases return exactly
1 and 0. Null output returns D3DERR_INVALIDCALL without modifying guarded buffers.
The test checks complete active/inactive 64-byte allocations, a separate 73-byte
decoy, the complete 8192-byte stack allocation, stdcall cleanup, EBX/EBP/ESI/EDI,
zero outstanding span bytes and overflow count, and surface/device/heap/window/
parent/DLL/guest-allocation cleanup. Each module completes 34 public x86 calls.

Evidence: `scratch/runs/20261204-refill-1200-d3d9-depth-interface-shared/`.
Mandatory `flock /tmp/wine-build.lock bash tools/build.sh` passed, with only the
build wall-time warning. Canonical and compatibility fixtures passed, as did
`test/test-d3d9-depth-release.js`. Canonical SHA-256:
`4009893de2601f01d6e36fcea021d0b77f1dbff2cd553314c9755fd1b88a2a55`;
compatibility SHA-256:
`f195a048a92666fa0936b98c1e724ff9c062567c30c154347f1a865410f8e389`.
All 152 compiler input hashes matched the captured facts. The entire Device9
handler and depth implementation files were HEAD-identical. Unrelated shared-tree
WIP is recorded as source diffs, not included in this commit.

This is one finite compatibility regression, not a broader API matrix or a native
Windows reference comparison. No game/browser route, input capture, Wine,
performance benchmark, remote box or deployment was used. Box ID/state/expiry/
create/stop receipt are null.
