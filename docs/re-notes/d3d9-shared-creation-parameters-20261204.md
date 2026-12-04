# D3D9 GetCreationParameters allocated shared output, 2026-12-04

Run: `20261204-refill-1000-d3d9-creationparams-shared`.

This is guest graphics initialization compatibility on one authored 8x8
windowed HAL device, with no game, browser or physical GPU route. Inspection
found no existing GetCreationParameters test; neighboring shared viewport,
render-state, stream and index-buffer tests exercise different contracts.

`test/test-d3d9-shared-creation-parameters.js` makes real compiled-x86 CALLs
through the published Device9 vtable slot 9 and verifies its API identity.
Known CreateDevice inputs are adapter 0, device type HAL (1), the authored
STATIC focus HWND, and SOFTWARE_VERTEXPROCESSING (0x20). The expected output
is those four little-endian DWORDs, exactly 16 bytes. Both a linear control
and public HeapCreate(HEAP_SHARED)/HeapAlloc destination have eight prefix
and eight suffix guard bytes. HeapSize/HeapValidate establish live allocation
ownership. Each public call checks HRESULT/return value, stdcall ESP cleanup,
EBX/EBP/ESI/EDI preservation, bounded return, and zero guest-span cursor bytes.
The other allocation must remain unchanged. Finally blocks free the shared
allocation/heap, release device and parent, destroy the window, and free all
guest allocations, including generated x86 snippets.

The retained baseline module SHA-256 is
`1fa3f6f662a7b6e8eb39efd6f349dbbac92159ab40045667630edfdc86c48cd1`.
The linear output passed with `[0,1,65537,32]`; allocated shared output threw
`ESHAREDHEAP_LINEAR_ACCESS` in the handler's destination `g2w` translation.
Cleanup passed; the finite native scope exited 1 with `leaked:false`.

The repair changes only `handle_IDirect3DDevice9_GetCreationParameters`:
four existing `gl32`/`gs32` field copies replace the raw 16-byte `memory.copy`.
This uses shared-heap authority for the caller's destination while retaining
the existing stored creation inputs, HRESULT and stack cleanup. No resource,
transform, material, light, clipplane, BORDER, renderer or other state changes
are needed. The handler also serves the existing D3D8 alias; this focused test
makes no broader D3D8 claim.

Reproduce with `node test/test-d3d9-shared-creation-parameters.js [MODULE]`
under a free weighted emulator slot and finite native supervision. The loader
is existing `test/binaries/calc.exe`, SHA-256
`cb71fcc9726f756421519a215c39cf89efd930c9ae0fa5bbb59b64050faef52b`;
its application code is not run. Evidence retains the modules, exact relevant
Git diff, owned new-file patches, logs and process receipts. No Boat box,
Wine reference, worker, source-tree copy or media copy is used.

Mandatory `flock /tmp/wine-build.lock bash tools/build.sh` passed. The rebuilt
module SHA-256 is
`70cb7c042cdf1cfb0944635576d06be2731d1ffa4676e995628ef65530969d31`.
The focused fixture passed all 14 public calls, including both exact output
checks and complete cleanup. The neighboring original public shared
GetRenderState fixture also passed (15 calls). Both fresh native scopes exited
0 with `leaked:false`; the build scope also exited 0 with `leaked:false`.
The smallest sampled free disk space in those scopes exceeded 6 GiB. Emulator
slots were released before publication. Only the single handler and new test
and note are included in this change; foreign resource/state work is preserved.
