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

## Initial evidence and limits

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
uncommitted as shared persistent WIP at that point, with its exact new-file patch retained
in the run. Only this findings note was committed in that attempt. A successful focused run
does not substitute for the missing required build.

This proves only the selected software executor, supplied FLOAT2 sets 0 and 1,
fixed-function XYZ UP triangles and point sampling. It does not establish
WebGL/browser behavior, other stages/FVFs/filtering, performance or any game
route. No Boat box was created: id/state/expiry/create/stop receipt are null.
Runtime uses one nonblocking global emulator-slot lock; build runs without an
emulator lock. Disk guard floor is 6,000,000,000 bytes, sampled rather than a
continuous free-space guarantee. No source/module/media copies were made.

## Completion, 17:14 refill

Run: `scratch/runs/20261204-refill-1714-d3d9-texture-coordinate-index-transition/`.
Adopted the released fixture byte-for-byte; reverse-checking the initial
new-file patch passed. The independent literal whole-image oracle and test
matrix are unchanged. Production remained read-only; no defect reproduced.

Fresh mandatory `flock /tmp/wine-build.lock bash tools/build.sh`: PASS.
Fresh focused test: PASS, 82 public calls, three draws, four clears, zero
declines, complete literal pixels, guards, ABI and cleanup. Existing adjacent
tests also passed: texture-transform selective stateblock (92 calls), allocated
shared FVF (15 calls), and public COM point-textured quad pixels (70 calls).
All four logs identify module SHA-256
`29bb6f7440bebd14fe88c474bb9957f5e76d0f129da7a45b1b12cb751f93d5b8`.

All five native supervisor receipts record exit 0 and `leaked:false`.
The minimum free space sampled within those scopes was 6,563,815,424 bytes;
this is not a continuous whole-task guarantee. Runtime scopes took one global
emulator-slot lock each; the build held no emulator slot. The completed fixture
and this updated note are the only intended commit paths. Foreign changes are
preserved. Git identities, relevant binary diffs, owned patches and receipts
are retained in the completion run; no source/module/media copies were made.
No Boat box was created (id/state/expiry/stop receipt null). The software-only
scope and other limits above still apply; the earlier disk-stopped build is
retained as historical evidence.
