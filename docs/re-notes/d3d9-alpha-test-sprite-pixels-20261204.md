# D3D9 public alpha-tested sprite pixels — 2026-12-04

Run: `20261204-d3d9-alpha-test-sprite-pixels`.
Fixture: `test/test-d3d9-alpha-test-sprite-pixels.js`.

This verifies the emulated Windows/DirectX API used by original guest games.
No game disassembly, input observer or guest-memory patching was needed.
Production was read-only throughout; the fixture found no alpha-test defect.

## Contract and existing coverage

Microsoft's [Alpha Testing State](https://learn.microsoft.com/en-us/windows/win32/direct3d9/alpha-testing-state)
specifies that failing pixels are ignored. Its
[render-state documentation](https://learn.microsoft.com/en-us/windows/win32/direct3d9/d3drenderstatetype)
specifies the incoming-alpha/reference comparison, low-eight-bit reference,
and skipping all framebuffer processing on failure.
[D3DCMPFUNC](https://learn.microsoft.com/en-us/windows/win32/direct3d9/d3dcmpfunc)
assigns GREATER value 5 and strict greater-than semantics. Thus reference 128
rejects source alpha 127 and 128, and accepts 129 and 255.
These primary sources were consulted on 2026-12-04; no Wine reference was used.

The existing public POINT textured-quad test has four opaque texels and disables
alpha testing. The public valid-alpha-blend test checks blend equations and
write masks with alpha testing disabled. `test-d3d9-software-backend.js` checks
all eight comparisons through backend snapshots, including low-byte masking;
`test-d3d9-fixed-cascade.js` checks alpha discard with fog. GPU stream and WAT
pipeline controls exercise lower layers. None provides this public COM
textured sprite's below/equal/above threshold whole-target pixel case.

The reviewed path is `IDirect3DDevice9_SetRenderState` in
`src/09ad-handlers-d3d9.wat`, GPS raster-state transport in
`src/09akg-d3d9-gps.wat`, `_nativeState` in `lib/gpu-stream-software.js`, alpha
descriptor validation in `lib/d3d9-software-backend.js`, and
`$d3d_software_alpha_pass` before framebuffer output in
`src/09ah-d3d-software.wat`. State IDs 15/24/25 become the transported
comparison/reference; disabled alpha testing becomes ALWAYS. The oracle does
not use any of these implementations to calculate expected pixels.

## One sprite, two draws

The fixture uses the ordinary compiled-x86 public vtables for device/target
creation, managed texture creation/LockRect/upload/binding, state setters and
getters, transforms/FVF, BeginScene/DrawPrimitiveUP/EndScene, target LockRect,
and release. The existing `calc.exe` supplies loader context only; none of its
application code executes. Synthetic x86 wrappers and caller-owned vertex,
matrix and public LockRect-returned texture storage are the only test writes.

An offset 6-by-4 rectangle occupies integer samples x=1..6, y=1..4 on an 8-by-8
A8R8G8B8 target. Two triangles use XYZ/TEX1, identity matrices and half-integer
outer edges. Their shared diagonal contains no integer sample. POINT sampling
with CLAMP maps columns 000111 and rows 0011 into this nonsymmetric 2-by-2
texture:

| Position | Literal ARGB | Alpha | GREATER 128 |
| --- | --- | --- | --- |
| top left | `0x7fe13219` | 127 | reject |
| top right | `0x8027bd51` | 128 | reject |
| bottom left | `0x81315fd9` | 129 | pass |
| bottom right | `0xffe6c823` | 255 | pass |

Both color and alpha select TEXTURE directly; blending, lighting, fog, depth,
stencil and sRGB writes are disabled. The fixture checks public state readback
for enable/reference/function/blending and sampler/stage state. A clear first
proves every background pixel equals `0xff25496d`.

With alpha testing enabled, twelve samples copy complete source ARGB, twelve
covered samples retain background, and forty exterior samples retain background.
Disabling only ALPHATESTENABLE, with no intervening clear or texture rewrite,
makes all twenty-four covered samples copy their source texels, including the
previously rejected 127/128 texels. The same forty exterior pixels remain
unchanged. Both 64-word draw expectations are handwritten literal ARGB arrays;
no renderer output, helper oracle, tolerance or generated golden file is used.

All 86 calls check bounded guest return, exact EAX result, stdcall ESP cleanup
and EBX/EBP/ESI/EDI sentinels. HRESULT calls require S_OK; GetTexture's acquired
reference is released while retaining the caller's resource; texture/target
are unbound/restored and final texture/target/device/parent releases require
zero. The window is destroyed. Statistics require two draws, one clear, one
texture upload and zero declines; three readbacks were observed.

## Validation and evidence

The fixture passed before and after the mandatory locked full build. The tested
module SHA-256 is
`e75599743be98f2c16d2b48c24f4e74ce54c7e9e5e027614ae45531c739022a6`.
The exact tested HEAD, relevant foreign working-tree binary diff, owned new-file
patches, compiler facts and 152 input hashes, host/test file hashes, loader PE
hash, retained module, logs and process receipts are in the run directory.
The shared checkout had foreign WIP, including DirectDraw/DirectSound sources;
this test-only commit does not publish that WIP.

Passed:

- `node test/test-d3d9-alpha-test-sprite-pixels.js`
- `node test/test-d3d9-point-textured-quad-pixels.js`
- `node test/test-d3d9-valid-alpha-blend.js` — 1,152 cases, zero error.
- `node test/test-d3d9-fixed-cascade.js`
- `node test/test-d3d9-software-backend.js`
- `flock /tmp/wine-build.lock bash tools/build.sh`

The first attempt stopped before drawing because the new fixture assumed an
extra bound-texture reference in Release's numerical return. That assumption
was removed: it now requires a live caller reference and preserves the existing
final-zero lifetime checks. The failed log and closed supervision receipt are
retained separately; no alpha-test failure or production repair is claimed.

Every emulator process had a finite `tools/native-supervise.cjs` deadline and
one free global emulator-slot lock; checks ran sequentially. The disk guard
required at least 6 GiB free on /home. All process scopes exited without tracked
leaks. The build's wall-time warning was nonfatal and is not a performance
measurement. No game, native Windows, browser, Boat, performance or download
run occurred; no workers were launched. Box ID/state/expiry/stop receipt are
all null. This proves only the selected software A8R8G8B8 fixed-function public
COM path, not hardware precision parity, other formats/comparisons or gameplay.
