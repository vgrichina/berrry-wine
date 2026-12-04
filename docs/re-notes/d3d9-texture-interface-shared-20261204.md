# Device9 GetTexture allocated shared interface output

Run: `20261204-refill-1200-d3d9-texture-interface-shared`.

No defect reproduced. Production remained read-only; no handler ownership was
claimed. `SetTexture` and other active getter work were preserved.

`test/test-d3d9-texture-interface-shared-output.js` creates one managed,
one-level 4×2 A8R8G8B8 texture and binds stage 3 on a tiny software Device9.
It invokes published COM vtables through compiled guest x86, comparing a
linear destination with an actual `HeapCreate(HEAP_SHARED)` / `HeapAlloc`
allocation, checked with `HeapSize` and `HeapValidate`.

Both outputs return the runtime-created nonzero interface. There is no numeric
pointer oracle. Public `Texture9::GetLevelDesc(0)` independently checks all eight
authored DWORDs: `[21,1,0,1,0,0,4,2]`. Both getter references remain usable after
stage-3 unbind and creator release; the shared getter remains usable after the
linear getter releases its reference. The last release returns zero. A final
GetTexture confirms the unbound stage returns null. Invalid stage and null
destination return D3DERR_INVALIDCALL without changing guarded buffers.

Canonical and compatibility fixtures each passed 37 calls, including full
64-byte output allocations, inactive buffers, 73-byte unrelated allocation,
32-byte descriptor payload, complete 8192-byte stack allocation, stdcall stack
cleanup, EBX/EBP/ESI/EDI preservation, zero outstanding spans and no span
overflow. Cleanup releases texture/device/parent references, shared allocation
and heap, window, DLL, and all fixture guest allocations.

Validation: mandatory `flock /tmp/wine-build.lock bash tools/build.sh` passed
(wall-time warning only); original `test/test-d3d9-point-textured-quad-pixels.js`
passed 70 calls and its 64-pixel oracle. Native supervised scopes exited zero
with `leaked:false`. No browser/game boot, Windows reference, Wine, benchmark,
or remote box was used. Box ID/state/expiry/create/stop receipt are null.

Exact tested modules are retained in the ignored run: canonical SHA-256
`4009893de2601f01d6e36fcea021d0b77f1dbff2cd553314c9755fd1b88a2a55`,
compatibility `f195a048a92666fa0936b98c1e724ff9c062567c30c154347f1a865410f8e389`.
All 152 compiler input hashes matched at capture. Relevant source diff,
function hashes, compiler facts, logs, receipts and owned new-file patches
are retained there. GetTexture, SetTexture and the texture binding helper
match recorded HEAD. A pre-existing foreign descriptor helper change handles
shared descriptor output; this fixture describes textures into ordinary linear
storage using the unchanged descriptor fields. This is bounded interface-output
coverage, not a claim about all texture stages, formats, rendering backends or
native Windows behavior.
