# D3D9 UpdateTexture after AddDirtyRect

Run: `20261204-refill-0933-d3d9-texture-update-dirty-rect`.

No production defect demonstrated. Added only
`test/test-d3d9-texture-update-dirty-rect.js`, using the existing public x86 COM
point-textured-quad harness and its independent pixel oracle.

## Contract and existing coverage

Microsoft's [UpdateTexture contract](https://learn.microsoft.com/en-us/windows/win32/api/d3d9/nf-d3d9-idirect3ddevice9-updatetexture)
specifies SYSTEMMEM source and DEFAULT destination textures. The
[dirty-region documentation](https://learn.microsoft.com/en-us/windows/win32/direct3d9/texture-dirty-regions)
states that newly created textures are wholly dirty and an UpdateTexture source
has its dirty regions cleared. LockRect can suppress automatic dirty recording
with NO_DIRTY_UPDATE. [AddDirtyRect](https://learn.microsoft.com/en-us/windows/win32/api/d3d9/nf-d3d9-idirect3dtexture9-adddirtyrect)
allows region expansion for alignment. Therefore this test keeps the source
exterior unchanged; it does not invent an exact-clipping requirement using
different exterior contents in the source and destination.

The existing implementation deliberately copies complete matching mip levels
and updates destination content identity. This is recorded in
`src/09ae-d3d9-resources.wat` (`d3d9_texture_update`),
`src/09ad-handlers-d3d9.wat` (`IDirect3DTexture9_AddDirtyRect`), and the
2026-10-10 section of `beyond-good-evil-demo.md`. This ordinary non-render-target
texture path is implemented; the GPU-owned render-target destination path still
fails fast and is outside this task.

Repository searches found no existing combined public AddDirtyRect/UpdateTexture
sampling/render/readback test. Existing point-textured-quad coverage uses a
managed texture without UpdateTexture; cube coverage only tests invalid-face
AddDirtyRect. The historical BGE note records copy/validation coverage, but does
not replace this combined pixel test.

## Bounded fixture

Create matching 2x2 single-level A8R8G8B8 SYSTEMMEM and DEFAULT textures. Populate
four distinct source texels, UpdateTexture, bind the destination, and render a
POINT/CLAMP quad into an 8x8 target. Check all 64 literal baseline pixels.
Lock only source rectangle `[1,0,2,2)` with NO_DIRTY_UPDATE, change its two
texels to distinct colors, unlock, AddDirtyRect, UpdateTexture, and draw again.
Check all 64 output pixels: exactly 12 sampled pixels change, 12 sampled source
exterior pixels and 40 target background pixels remain identical. The rectangle
has nonzero left and unequal width/height. Readback follows returned pitch.

All calls use published x86 COM thunks, with HRESULT and stdcall checks. Two
draws, two texture uploads, three readbacks, and zero GPS declines are required.
Unbind/release both textures and target, restore/release the backbuffer, release
device/parent and destroy the fixture window. Process supervision closes the
remaining fixture allocations. The existing calc PE supplies loader context;
its application code never runs.

Validation: new public fixture and mandatory locked full build pass. Evidence
contains exact output arrays, receipts, module identity, relevant tracked Git
diff, and owned new-file patches. Only software rendering is tested; no original
game, browser, WebGL, native Windows, timing or performance claim is made.
