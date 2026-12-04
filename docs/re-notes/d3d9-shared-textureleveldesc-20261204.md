# Texture9 GetLevelDesc allocated shared output — 2026-12-04

Run: `20261204-refill-1025-d3d9-textureleveldesc-shared`.

This is Windows guest compatibility work on the emulator. The equivalence
search found private-helper GetLevelDesc coverage in `test-d3d9-textures.js`,
`test-d3d9-texture-argb4444.js`, `test-d3d9-rendertarget-widen.js`, and cube
texture tests. None covers public compiled-x86 Texture9 GetLevelDesc with a
live allocated HEAP_SHARED destination. No game route or reference Wine run
was used.

The focused fixture is `test/test-d3d9-shared-textureleveldesc.js`. It loads
the existing calc PE to initialize the emulator, creates a device and one
ordinary 4×2 A8R8G8B8 texture with one level, usage 0 and MANAGED pool, then
calls level 0 through the published COM vtable. Device slot 23 and texture
slot 17 are checked against their public API IDs. The independent literal
D3DSURFACE_DESC oracle is `[21, 1, 0, 1, 0, 0, 4, 2]`: format, SURFACE
resource type, usage, pool, multisample type, quality, width and height.
A separate literal byte array checks all 32 output bytes.

Each destination is a 64-byte allocation: sixteen prefix guards, 32 descriptor
bytes, and sixteen suffix guards. One is linear; the other comes from public
HeapCreate(HEAP_SHARED)/HeapAlloc, confirmed by HeapSize and HeapValidate.
Each call must preserve every guard and the other allocation. All sixteen
public x86 calls check bounded return, stdcall stack restoration, EBX/EBP/
ESI/EDI preservation and a zero guest-span cursor. HRESULT and BOOL results
are checked. Finally cleanup frees the shared allocation and heap, releases
the sole texture reference, device and parent, destroys the window, and frees
all fixture guest allocations.

The retained baseline module
`d8903d11bcaf420a84b0aaab11f2040f9b06bf06567f8229a43366c047272ff1`
passes the complete linear check, then throws `ESHAREDHEAP_LINEAR_ACCESS`
on the shared output. Cleanup passes; the supervised scope exits 1 with
`leaked:false`. The baseline `d3d9_texture_desc` function matches committed
main. Its raw output `g2w` attempts to translate authority-owned shared memory.

After retaining that defect and claiming only `d3d9_texture_desc`, a narrow
repair gathers a 32-byte shared output span, fills the existing descriptor,
and writes it back through the allocation authority, releasing the span.
The ordinary linear path, validation, descriptor values and HRESULT policy
are unchanged. Other owners' resource-file changes are preserved.

The custom compiler-only module
`ec8fa057067a1b75a8579d242f611f3cab707c36b79a3d9d22b197317f5529e7`
passes both complete focused outputs and cleanup. The existing
`node test/test-d3d9-textures.js` regression also passes mip allocation,
lock bounds, surface identity/aliasing and parent lifetime checks.

The first mandatory `flock /tmp/wine-build.lock bash tools/build.sh` failed
at callback-census: the foreign-owned `lib/host-imports.js:host-file` producer
hash changed. Compilation was cancelled and the failure receipt is retained.
After the relevant owners reconciled their gates, the mandatory locked retry
passed. Its module is byte-identical to the tested `ec8fa057` candidate and
all compiler input hashes match; no repeated runtime test is needed.
Reversing only the owned repair restores every byte of the resource file to
its pre-task state, proving foreign resource edits were preserved.
The source repair and its dependent test remain uncommitted WIP because the
resource file contains foreign edits. Only this independent finding note is
published.

The ignored run directory retains baseline and candidate modules, compiler
facts, focused and original regression logs, finite supervision/disk receipts,
the exact relevant Git diff, the two-hunk owned repair patch, owned new-file
patches, publication evidence and final metadata. This establishes only the
authored level-0 descriptor contract, not gameplay or broader D3D9 coverage.
