# D3D9 stateblock texture lifetime, 2026-12-04

One Windows 98 emulator compatibility test exercises public x86 COM calls,
without production edits. Inspection found no equivalent combined sequence:
`test-d3d9-stateblocks.js` covers retained references and Capture/Apply through
helper dispatch; `test-d3d9-resource-aliases.js` covers stateblock shared Release
and parent balancing; shader-object and bound-shader-render suites cover a
separate retained object family; texture and point-textured-quad suites cover
surface aliases, decode, sampling and pixels without block-only ownership.

The authored loader PE comes from `makeFixture`, not a game binary. A managed
one-level 2x2 A8R8G8B8 texture contains four distinct literal colors. Public
LockRect provides the only texture storage address. One 4x4 software target
first verifies every blue clear pixel and every creator-bound control pixel.
`CreateStateBlock(D3DSBT_ALL)` captures the bound texture. The fixture unbinds,
checks public GetTexture returns NULL, and releases the creator reference.
The emulator reports zero external references; this return value is an
implementation-specific diagnostic, not a native COM count oracle. Without
GetTexture/AddRef or any intervening texture call, public Apply restores the
binding and DrawPrimitiveUP produces all sixteen literal expected ARGB pixels.

The block is then released while the applied texture remains bound. A public
GetTexture checks object identity and its returned reference is released.
Final unbind retires the last internal texture ownership. Target/backbuffer,
device, parent, window, DLLs and every guest allocation are cleaned up. Device
and parent final Release return zero. Failure paths also unlock/end-scene and
release known references. Each invocation checks stdcall ESP, four nonvolatile
registers, all stack bytes outside the argument/return slots, unchanged x86
code and its perimeter, preserved argument words and zero live guest spans.
Every pointer/LOCKED_RECT output checks its complete allocation perimeter;
vertex and transform inputs check complete bytes and guards. Returned pitches
are bounded before reading or writing tiny pixel payloads.

The initial fixture mistakenly used D3DSBT_PIXELSTATE and yielded white pixels
after Apply, including with a passing creator-bound XYZ control. That is not
reported as a production lifetime defect: the public ALL membership explicitly
includes assigned textures beyond the pixel and vertex pipeline states. The
final test uses ALL and passes. An initial supervisor invocation also rejected
relative deadlines before starting a child; the corrected scopes use absolute
epoch deadlines. These failures remain in the evidence logs.

Contract sources:

- [ALL membership](https://learn.microsoft.com/en-us/windows/win32/direct3d9/saving-all-device-states-with-a-stateblock)
- [CreateStateBlock](https://learn.microsoft.com/en-us/windows/win32/api/d3d9/nf-d3d9-idirect3ddevice9-createstateblock)
- [Apply](https://learn.microsoft.com/en-us/windows/win32/api/d3d9/nf-d3d9-idirect3dstateblock9-apply)
- [Texture binding ownership](https://learn.microsoft.com/en-us/windows/win32/direct3d9/texture-resources)

Evidence: `scratch/runs/20261204-refill-1346-d3d9-stateblock-texture-lifetime/`.
The final supervised focused run and mandatory locked build results are recorded
there. This is a synthetic Node/software raster result, not a native Windows,
browser/WebGL, game, snapshot, allocation-reuse or performance qualification.
Foreign source WIP is preserved; no production defect or source fix is claimed.
No Boat box was created (ID, state, expiry and stop receipt are null).
