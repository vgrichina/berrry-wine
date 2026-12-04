# D3D9 supplied texture-coordinate selection, 2026-12-04

Bounded Windows 98 emulator compatibility task. Production remained read-only;
no defect reproduced. Added only
`test/test-d3d9-texture-coordinate-index-transition-1430.js`.

## Contract and existing coverage

[D3DTEXTURESTAGESTATETYPE](https://learn.microsoft.com/en-us/windows/win32/direct3d9/d3dtexturestagestatetype)
defines TEXCOORDINDEX (11) as the zero-based supplied coordinate-set selector.
[D3DFVF](https://learn.microsoft.com/en-us/windows/win32/direct3d9/d3dfvf)
defines TEX2 as two sets in a fixed-function vertex. No programmable vertex
shader, generated coordinates, missing coordinate fallback, or texture transform
is used here. Public GetDeviceCaps verifies SELECTARG1 and at least one texture
stage/texture before drawing; its full 304-byte output is retained in the log.

Inspected the D3D9 suites before editing. `test-d3d9-gps-texgen.js` covers
generated coordinates and matrix changes using a retired-renderer oracle;
`test-d3d9-gps-projected.js` covers projection; `test-d3d9-gps-cpu.js` covers a
missing supplied set. Shared-FVF tests cover copying layout state. The texture
transform/stateblock tests exercise matrices and recording. None is the public
COM, two-present-set, literal-pixel temporal sequence added here.

## Test

Loads d3d9.dll/user32.dll through fixture IAT calls and resolves entry points
through GetProcAddress. Device/resource operations execute x86 indirect calls
through published COM vtables. Uses the normal prebuilt module, software GPS,
512 MB harness, no extra WAT, game binaries or media.

One managed 2×2 A8R8G8B8 texture contains four asymmetric colors. Six unchanged
XYZ|TEX2 vertices contain two explicitly supplied FLOAT2 sets, stride 28. With
identity world/view/projection and disabled texture transforms, set 0 maps the
quad conventionally and set 1 rotates the texture. Point sampling yields four
2×2 color blocks; all sample locations are away from texel boundaries. The same
texture stays bound across 0→1→0. Each GetTextureStageState DWORD and every pixel
of each 4×4 image is checked against independent literals. A full blue clear
control precedes the three draws. No pixel oracle is derived from renderer
output, captured fixtures, production code or a native Wine run.

Each public call checks bounded return, stdcall ESP, EBX/ESI/EDI/EBP, arguments,
the entire unused stack perimeter, x86 code/perimeter and released guest spans.
Pointer and LOCKED_RECT allocations have full prefix/suffix guards; complete
vertex/matrix inputs and their guards remain unchanged. Pitch/pointer outputs
are checked before reading all pixels. Cleanup runs in finally, unlocks and
unbinds, restores the backbuffer, releases texture/target/backbuffer/device/
parent references, destroys the window, unloads DLLs and frees owned guest
allocations. Final reference counts are asserted where zero is required.

## Evidence and limits

Run: `scratch/runs/20261204-refill-1430-d3d9-texture-coordinate-index-transition/`.
Initial focused test: PASS, 82 public calls, three draws, four clears, zero
declines, complete pixels/guards/ABI/cleanup. Module SHA-256:
`945c15bf374bb0d846d064b6fa4276eee88d77c87ace43790b45c68e3403bbdb`.
Native supervisor receipt records exit 0 and `leaked:false`.

Required `flock /tmp/wine-build.lock bash tools/build.sh` did **not** pass.
The supervised build was terminated with SIGTERM by its disk guard at
5,971,148,800 free bytes, below the owner floor. Its receipt records
`terminated: "disk low space"` and `leaked:false`; only the manifest gate
printed success. No post-build or adjacent runtime was attempted. The whole
task therefore did not maintain the requested disk floor. The test stays
uncommitted as shared persistent WIP, with its exact new-file patch retained
in the run. Only this findings note is committed. A successful focused run
does not substitute for the missing required build.

This proves only the selected software executor, supplied FLOAT2 sets 0 and 1,
fixed-function XYZ UP triangles and point sampling. It does not establish
WebGL/browser behavior, other stages/FVFs/filtering, performance or any game
route. No Boat box was created: id/state/expiry/create/stop receipt are null.
Runtime uses one nonblocking global emulator-slot lock; build runs without an
emulator lock. Disk guard floor is 6,000,000,000 bytes, sampled rather than a
continuous free-space guarantee. No source/module/media copies were made.
