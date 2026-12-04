# D3D9 bound pixel shader rendering lifetime — 2026-12-04

Bounded Windows 98 emulator game compatibility investigation. Production was
read-only throughout; no defect was reproduced in the requested transition.

Coverage inspection preceded the new test. Commit `24e5b0ef5` and
`test/test-d3d9-shared-pixelshader.js` prove public pointer output, getter
resurrection and retained bytecode, but never draw. `test-d3d9-shader-objects.js`
covers vertex shader internal binding lifetime and retained IR without drawing.
`test-d3d9-gps-vs.js` draws with a vertex shader before releasing it;
`test-d3d9-gps-projected.js` unbinds its pixel shader after drawing without an
earlier caller Release. `test-d3d9-gps-texgen.js` replaces authored pixel shaders
and draws, but does not release their caller references before drawing.
`test-d3d9-software-backend.js` uses executor snapshots, not public COM shader
binding ownership. The native shader creation/retention-OOM tests do not draw.
No exact bind → caller Release → draw → unbind sequence was found.

The public contract was checked against Microsoft's
[SetPixelShader](https://learn.microsoft.com/en-us/windows/win32/api/d3d9/nf-d3d9-idirect3ddevice9-setpixelshader)
and [DrawPrimitiveUP](https://learn.microsoft.com/en-us/windows/win32/api/d3d9/nf-d3d9-idirect3ddevice9-drawprimitiveup)
documentation. The latter requires a vertex format/declaration and nonzero
stride, and finishes access to caller vertex storage before returning.
Microsoft's [reference counting comparison](https://learn.microsoft.com/en-us/windows/win32/direct3d10/d3d10-graphics-programming-guide-api-features-reference-counting)
explicitly states that D3D9 set functions retain device object references.
This supports the bound object remaining usable after the caller releases its
reference. Exact Release return counts in this test assert this emulator's
separate external/internal bookkeeping, not a universal Windows count guarantee.

`test/test-d3d9-bound-shader-render-lifetime-1325.js` loads an authored synthetic
PE for loader context and invokes DLL exports and published COM vtable slots
through compiled x86. Its single draw uses the software executor and a 4×4
lockable A8R8G8B8 target. A supported authored `ps_1_1` (`mov r0,c0`) receives
opaque red in c0, while all three XYZRHW vertices carry opaque green. The
oversized triangle strictly contains all sixteen integer sample centers, so
the literal whole-target oracle is independent of edge ownership conventions.
The blue Clear control is checked first. After binding, the only external
shader reference is released; no getter or AddRef runs before the draw.
All sixteen readback pixels must be `0xffff0000`, distinguishable from green
fixed-function diffuse and blue clear. Only then does the test unbind and check
a null GetPixelShader output.

Checks include each HRESULT, published shader/draw method IDs, exact stdcall
ESP and argument preservation, EBX/ESI/EDI/EBP, span retirement on every return,
whole generated x86 buffers and their perimeters, adjacent return-address
guards, 3072 lower and 4092 upper stack guard bytes (a 1024-byte lower area is
reserved for ordinary call scratch), whole pointer/LOCKED_RECT output
allocations, presentation-parameter perimeters, and full shader/constant/vertex
input allocations and perimeters. LockRect readback uses the returned pitch.
One draw, one clear and zero declines are required. Finally cleanup unlocks or
ends an active scene on failure, unbinds before destruction, restores the
backbuffer, releases surfaces/device/parent, destroys the window, unloads DLLs
and frees all guest allocations. Final device and parent Release must be zero.

Evidence: `scratch/runs/20261204-refill-1325-d3d9-bound-shader-render-lifetime/`.
The initial focused run passed 45 public calls on module
`421e4a5660a927ca34c60d5e26c7daf4f50258a3f04792d9bba1267ae1e2c4ae`.
The mandatory `flock /tmp/wine-build.lock bash tools/build.sh` passed. The final
guard-expanded focused run passed 45 public calls, all literal pixels and
cleanup; the existing shared GetPixelShader test passed 51 public calls and
nine guarded pointer readbacks on the same module:
`cd05f63d3207f7acdad67fba08e4569dc59fff53ab6252014ddfd68bf647d578`.
The supervised final process scope exited zero with `leaked:false`; its disk
monitor sampled actual free space above 6,000,000,000 bytes. Logs, recovery
diffs, build input identities and exact limitations are retained in the run.
The post-run source-manifest comparison found a concurrent change in
`09a5-handlers-window.wat`; the captured module hash remains exact, but the
post-run shared-tree patch is not asserted to reconstruct that one compiled
file. All other 150 compiler input hashes matched at capture. No full-tree
rebuild reproducibility claim is made from the post-run diff.

Scope is one shader, one release/bind transition and one software draw; no
WebGL, browser, original game, threaded/peer-instance lifetime, asynchronous
queued draw across unbind, device reset, Windows VM comparison or performance
claim. No Wine reference run, downloaded fixture, module/media/source copy,
worker, benchmark box or deployment was used. Box ID/state/expiry/stop receipt
are all null. Foreign shared-tree WIP was preserved.
