# D3D9 MIRROR texture addressing: public COM pixels, 2026-12-04

This verifies the emulated Windows/DirectX API used by original guest games. No game disassembly, input observer, or guest patch is involved.

`test/test-d3d9-mirrored-texture-pixels.js` starts from the point-textured-quad fixture and sends ordinary compiled-x86 indirect CALLs through published COM vtables. It uses one managed, one-level 4x1 A8R8G8B8 texture, four distinct nonsymmetric colors, POINT min/mag and no mip filtering. ADDRESSU=2 (MIRROR) is explicitly set and read back with public sampler-state calls; ADDRESSV=CLAMP and V=.5 remain fixed. A second draw changes only ADDRESSU to CLAMP after clearing the same target.

Microsoft's [MIRROR documentation](https://learn.microsoft.com/en-us/windows/win32/direct3d9/mirror-texture-address-mode) specifies a reversal at every integer boundary. The [D3DTEXTUREADDRESS enumeration](https://learn.microsoft.com/en-us/windows/win32/direct3d9/d3dtextureaddress) assigns MIRROR=2 and CLAMP=3. [Texture addressing modes](https://learn.microsoft.com/en-us/windows/win32/direct3d9/texture-addressing-modes) documents SetSamplerState/GetSamplerState and distinguishes sampler addressing from render-state texture wrapping. Consulted 2026-12-04; no Windows/Wine reference execution.

## Independent oracle

The 18x4 target has quad corners (.5,.5), (16.5,.5), (16.5,2.5), (.5,2.5). Integer sample centers cover x=1..16 and y=1..2, leaving 40 exterior pixels unchanged. The shared diagonal y=(x+3.5)/8 misses integer sample centers. Identity transforms and XYZ+TEX1 generate U=-2..2 with V=.5. The 16 U samples are -15/8,-13/8,...,15/8: texel centers, never a texel or tile boundary. Float32 endpoint error is far smaller than these margins.

For source texels A=ffe13219, B=ff27bd51, C=ff315fd9, D=ffe6c823, each MIRROR row is `ABCDDCBAABCDDCBA`. CLAMP is nine A, B, C, five D. Both expected targets are fixed literal ARGB arrays; no sampler, rasterizer, renderer comparison, or tolerance generates them. The 16 original source bytes are checked literally after both draws.

All 80 calls check bounded return, exact EAX, stdcall ESP cleanup and EBX/EBP/ESI/EDI preservation. HRESULT-returning methods require D3D_OK. GetTexture's added reference is released, texture is unbound and released to zero, the target is replaced and released to zero, and backbuffer/device/parent references and the window are closed. Two draws/two clears/one texture upload/no declines are asserted.

## Existing coverage and production path

Repository searches found no equivalent public literal MIRROR case. `test-d3d9-point-textured-quad-pixels.js` covers public CLAMP with a 2x2 texture. `test-d3d9-gps-projected.js` uses WRAP and compares equivalent projected renderer paths, not independent literal target pixels. `test-d3d-shader-vm.js` checks integer address modes with an independent formula and scalar/vector sampling; stream WebGL tests include MIRROR comparisons and separate MIRRORONCE cases. `test-d3d9-software-mips.js` exercises software mip selection.

The public sampler handlers and storage are in `src/09ad-handlers-d3d9.wat`; `src/09akg-d3d9-gps.wat` `$d9g_sampler` transports the address values into SAMPLER records. `lib/gpu-stream-software.js` decodes these into addressU/addressV. `lib/d3d9-software-backend.js` binds mip descriptors carrying those values. The actual programmable software sampler is `src/09ag-d3d-shader-vm.wat`: `$d3d_shader_vm_uv`, `$d3d_shader_vm_address`, and scalar/vector sampling functions. `src/09ab-handlers-d3dim-core.wat` also has a legacy `$d3dim_address_texel`; that is not the sampler core for this D3D9 fixture.

## Validation and limits

Run: `20261204-d3d9-mirrored-texture-pixels`. The new fixture passed on the existing production implementation, so production remained read-only. Focused point-quad, projected and software-mips regressions and mandatory `flock /tmp/wine-build.lock bash tools/build.sh` passed. The projected regression intentionally traps its unsupported COUNT1 case, closes that session, and reports PASS; no failed session was reused. The build reported a wall-time warning only. Every check used module SHA-256 `e75599743be98f2c16d2b48c24f4e74ce54c7e9e5e027614ae45531c739022a6`. Each runtime was finitely supervised while holding one emulator slot; disk guard required at least 6 GiB free. Evidence contains exact revisions, diffs, hashes, process receipts and literal pixel results. The tracked test never reads run artifacts.

Proof is limited to software execution, POINT, this single 4x1 A8R8G8B8 texture and U range with fixed V. No WebGL, browser, original-game, native Windows, other address/filter/format combination or performance claim. The existing projected regression starts its normal calc CLI host; the new fixture only loads calc.exe for loader context and never runs its application code. No game/browser/download/Boat/perf runs or workers were launched. Box ID/state/expiry/stop receipt: null.
