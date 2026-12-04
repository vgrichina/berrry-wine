# D3D9 GetRenderTarget shared interface output — 2026-12-04

Run: `20261204-refill-1153-d3d9-target-interface-shared`.

This is Windows 98 emulator API compatibility work. The fixture executes an
authored x86 COM caller against one 8×6 software device; no game, real-user input,
renderer/capture change, or render-target setter is involved.

Existing D3D9 shared index/stream output and swap-chain/backbuffer lifetime tests
were inspected first. None covered Device9 GetRenderTarget(0) with an output
allocated through public HeapCreate(HEAP_SHARED)/HeapAlloc. D3D8 and older D3DIM
getter tests do not provide equivalent allocated shared Device9 coverage.

The baseline linear getter succeeded, returned a live Surface9, and passed the
independent literal D3DSURFACE_DESC oracle (format 22/X8R8G8B8, SURFACE,
RENDERTARGET, DEFAULT pool, no multisampling, width 8, height 6). The shared getter
threw `ESHAREDHEAP_LINEAR_ACCESS` before output, and fixture cleanup passed.
`d3d9_state_bytes` tries to translate authority storage into linear memory, even
though this getter already writes through `gs32`.

Only `handle_IDirect3DDevice9_GetRenderTarget` changed. Shared outputs now probe
one complete DWORD using `gl32` before acquiring a surface reference. Ordinary
outputs retain the existing linear validation. The validated result is reused;
reference acquisition, output stores, setters and rendering remain as before.

The new public compiled-x86 test checks successful HRESULT, nonzero published
Surface9 interface and literal GetDesc data without predicting interface pointer
values. Each getter gets a reference; public AddRef/Release must balance by one.
After releasing the first getter reference and the caller's device reference,
the shared getter-held surface must still answer GetDesc. Its final Release
retires the surface and retained device; parent Release then returns zero.

Both normal and compatibility modules passed 30 calls each. Full 64-byte active
and inactive output allocations, the 73-byte unrelated allocation, 4096-byte
inactive stack, stdcall ESP, nonvolatile registers, and zero span cursor are
checked. Null output and invalid index preserve guarded buffers. Finally cleanup
releases surface/device references, heap allocation/heap, D3D parent, window,
DLL (servicing unload), and all guest allocations.

Validation: mandatory locked full build passed (wall-time warning only); original
shared index-buffer output and depth/backbuffer Release regressions passed.
The tested normal module SHA-256 is
`4009893de2601f01d6e36fcea021d0b77f1dbff2cd553314c9755fd1b88a2a55`;
all 152 compiler-input hashes matched the captured facts and the successful full
build produced that same module. Earlier full-build attempts failed on the active
storage owner's callback census; their later correction restored the build.
Those failures are retained, not counted as passes.

Evidence remains in the ignored run folder: exact tested baseline/fixed modules,
compiler facts, input hashes, relevant working-tree diffs, reverse-checked repair
patch, own new-file patches, logs and finite supervisor receipts. No Windows/Wine
reference, performance, pixels, or other render-target configurations are claimed.
No Boat box was created (box ID/state/expiry/create/stop receipt are null).
