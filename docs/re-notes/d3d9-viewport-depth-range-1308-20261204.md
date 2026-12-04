# D3D9 viewport depth range transport, 2026-12-04

Fixed one producer defect in `$d9g_viewport` in `src/09akg-d3d9-gps.wat`:
VIEWPORT records always carried 0..1, and its cache compared only XY bounds.
The function now sends the stored MinZ/MaxZ and compares their exact float
bits using the two remaining words of the existing 24-byte viewport cache.
An unset viewport still selects 0..1. No signature, allocation, record ABI,
executor, shared-output handler, or other production function changed.

## Contract and trace

This is Windows 98 emulator rendering compatibility work. No game binary,
native Wine reference, or inferred Windows observation was used.
[Microsoft's viewport documentation](https://learn.microsoft.com/en-us/windows/win32/direct3d9/viewports-and-clipping)
specifies that MinZ/MaxZ scale post-projection depth and do not clip it.
[D3DVIEWPORT9](https://learn.microsoft.com/en-us/windows/win32/direct3d9/d3dviewport9)
contains four DWORD coordinates/extents and two float depth endpoints.

Public COM slot 47 calls `$handle_IDirect3DDevice9_SetViewport`, then
`$d3d9_viewport`. That helper validates target bounds and legal depth range,
handles shared guest spans, and retains all six fields in device program
state at +21728 (MinZ +21744, MaxZ +21748). GetViewport and state blocks
already preserve the endpoint bits. The handler advances the guest ESP by
12 bytes (return address plus two stdcall arguments).

`$d9g_draw_try` calls `$d9g_viewport` before publishing a draw. The producer
previously discarded both endpoint fields here. GPS VIEWPORT already has
two f32 fields; its ABI needs no extension. Target changes invalidate the
cache through its X sentinel, so the existing target reset remains effective.
Scratch rectangle +728..743 is separate from cached depth +720..727.

Software `_viewport` stores the endpoint values. `_drawVS` passes them to
`d3d9-software-backend.js` Device, which writes descriptor +92/+96;
`$d3d_software_project` maps z/w to `min + (z/w)*(max-min)` in the native
rasterizer. The fixed XYZ lowering supplies a clip-space VS. In WebGL,
`_viewport` retains the same fields and the programmed draw applies them
through `setDepthRange`; POSITIONT uses its established bypass. Both
executor consumers were inspected and remain unchanged.

## Bounded reproduction

`test/test-d3d9-viewport-depth-range-1308.js` uses public compiled x86 COM,
one 7x6 A8R8G8B8 target and D16 depth, identity transforms, XYZ+DIFFUSE,
LESS with writes, and two overlapping triangles. No game media is needed;
the existing `test/binaries/calc.exe` is only the PE loader bootstrap.

Both triangles have screen corners (2.5,1.5), (5.5,1.5), (2.5,4.25).
Only integer samples (3,2), (4,2), (3,3) are inside, with no edge ties.
Red z=.25 in [.5,1] writes .625; blue z=.75 in [.125,.625] writes .5,
so blue must replace red. XY dimensions stay identical across the change.
The fixture checks every one of the 42 ARGB pixels after each draw and
the initial clear. It fails if either endpoint is ignored or the depth-only
change is suppressed. It adds no depth test matrix.

All 40 viewport input bytes remain unchanged; GetViewport checks its full
40-byte guarded allocation around the 24-byte result. LockRect checks all
32 allocation bytes outside its eight-byte output, and COM output checks
all 64 allocation bytes outside its four-byte result. Draw checks all 64
guarded vertex bytes. Every public call checks bounded return, ESP cleanup,
EBX/EBP/ESI/EDI preservation and zero outstanding guest-span bytes. A finally
block unlocks readbacks and detaches/releases resources; device and parent
Release return zero and DestroyWindow succeeds before pixel assertions.
Guest fixture allocations die with the finite Node process.

Existing `test-d3d9-shared-viewport.js` and viewport-stateblock tests cover
transport into stored state; positiont coverage/shared-positiont IR tests
cover already transformed depth; fixed-native/software-pipeline tests
cover lower-level depth scaling. The existing public viewport triangle
test uses 0..1. None covers this public producer loss/depth-only cache
sequence; their matrices were not duplicated.

## Results and limitations

Evidence: `scratch/runs/20261204-refill-1308-d3d9-viewport-depth-range/`.
Both mandatory `flock /tmp/wine-build.lock bash tools/build.sh` runs passed.
The baseline module SHA-256 was
`687e671f72ba66b822e40570d1146457ec0787bc96510153cd5b41486b76cfd7`:
the new test failed on the three red-versus-blue pixels after 53 public
calls, two draws, zero declines and completed cleanup. That process exited;
the candidate was tested in fresh processes.

Candidate module SHA-256:
`4e70f7c32f4f965424459c5315891578e31b0ae2c6267a41a21fe3ebfb1ca4ca`.
The new test passed all 53 calls and exact pixels. The affected original
`test/test-d3d9-viewport-triangle-pixels.js` also passed (66 public calls,
six total draws including its depth/write controls). Runtime tests used
one nonblocking global emulator slot at a time, never during the build.

Node v20.20.2, software executor only. WebGL rendering, real Windows,
games, browser presentation, performance and other vertex modes were not
run. Their behavior is not claimed from this result. Production ownership
is exactly `$d9g_viewport`; all other shared-tree WIP is excluded from the
commit. No worker, browser, server, benchmark box or deployment was created.
