# D3D9 TextureOpCaps software contract, 2026-12-04

Windows 98 emulator compatibility implementation. The software executor already
renders these fixed-function operations, but `d3d9_fill_caps` zeroed their caps.
Only its software-profile offset-144 store changes. The alpha worker acknowledged
disjoint ownership of its offset-52 insertion; no shared wrapper was changed.

The [documented D3DCAPS9 declaration](https://learn.microsoft.com/en-us/windows/win32/api/d3d9caps/ns-d3d9caps-d3dcaps9)
places 36 four-byte members before TextureOpCaps: byte offset 144. The adjacent
MaxTextureBlendStages and MaxSimultaneousTextures fields are offsets 148 and 152.
The [SDK header](https://github.com/apitrace/dxsdk/blob/master/Include/d3d9caps.h)
defines DISABLE=0x1, SELECTARG1=0x2, SELECTARG2=0x4, MODULATE=0x8; together 0x0f.
These are capability bits, distinct from operation enum values 1, 2, 3, 4.
The [operation contract](https://learn.microsoft.com/en-us/windows/win32/direct3d9/d3dtextureop)
defines DISABLE as terminating this stage and all later stages. Alpha DISABLE
is used only alongside color DISABLE.

`node test/test-d3d9-textureop-capability-contract-1422.js` creates its own tiny
PE loader context and resolves real DLL exports and published COM vtables.
It uses a managed asymmetric 2x2 ARGB texture (aac03366, 559966cc, cc663399,
3399cc33), nonwhite diffuse 9966aa33, a 4x4 lockable target, point sampling,
and literal whole-image RGBA expectations. Ten draws prove both selectors,
component modulation including alpha, argument swaps, stage-0 disable with an
active blue later stage, restoration, and stage-1 disable. A blue clear control
checks all sixteen pixels. No guest game code or Wine reference runs.

Every COM call checks bounded x86 return, HRESULT where applicable, stdcall ESP,
EBX/ESI/EDI/EBP, complete caller stack guards outside call/argument storage,
unchanged argument words, code and its guards, and span release. Output pointer
and LOCKED_RECT allocations have complete perimeter guards. Both public caps
methods compare all 304 bytes against explicit expected fields/zeroes and each
other. TextureOpCaps must equal exactly 15 after pixel proof. The separate alpha
worker's offset 52 may be 0 or 255; no other capability delta is accepted.
Null output and invalid adapter controls check error behavior. Vertex and matrix
inputs/perimeters are unchanged. Finally blocks unlock resources, end a pending
scene, unbind/release the texture, restore/release targets, release device/parent,
destroy the window, unload DLLs, and free guest allocations.

Evidence: `scratch/runs/20261204-refill-1422-d3d9-textureop-capability-contract/`.
Baseline module f09e084381fabd13fc7f8c6a3357821ec3fe23f5842888306991317331b4c88c:
ten pixel draws and cleanup passed, then caps assertion failed (0 versus 15).
Candidate 930077c909895a7021c29cb7f887b39e019ff6d2bb5062471159546c71ed06d4:
locked `flock /tmp/wine-build.lock bash tools/build.sh` passed; new test passed
170 calls, ten draws, eleven clears, zero declines. Existing shared-devicecaps
control passed 29 calls, and selective texture-transform stateblock passed 92.
All three supervised scopes report `leaked:false`; emulator scopes take one
nonblocking global emulator slot, and the build holds no emulator slot.

Limits: software profile only; no WebGL/gameplay/performance or additional
operation claims. Existing `test-d3d9-gps-caps.js` compares an old byte oracle
that already omits the pre-existing PrimitiveMiscCaps 0x900 delta; it was not run
or edited under this task's restricted ownership. It also lacks this intentional
TextureOpCaps delta. Full shared-checkout provenance is not atomic; binary source
diffs and module hashes are retained, without module or source-tree copies.
The separately owned alpha edit was added after this candidate build and is
excluded from this worker's source commit. Disk supervision enforces sampled
6000000000-byte free-space checks; no continuous whole-task floor claim.
No Boat box was created: ID/state/expiry/create/stop receipt are null.
