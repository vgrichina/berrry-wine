# D3D9 matrix-only stateblock preserves live COLOROP (2026-12-04)

Windows 98 emulator compatibility, production read-only. The new public draw
case is `test/test-d3d9-texture-transform-selective-stateblock-1417.js`.

Coverage inspected first: `test-d3d9-texture-transform-stateblock-1349.js`
already renders texture-matrix Capture/change/Apply, but never changes COLOROP.
`test-d3d9-stateblocks.js` covers texture matrices and selective state masks
through internal wrappers/getters. GPS texgen/projected tests cover coordinate
lowering; viewport and texture-lifetime stateblock suites cover other states.
None supplies the combined public draw oracle added here. The original 1349
fixture is reused as the public ABI/cleanup scaffold, with one new sequence.

Public contracts consulted:
- [BeginStateBlock](https://learn.microsoft.com/en-us/windows/win32/api/d3d9/nf-d3d9-idirect3ddevice9-beginstateblock) records setters including SetTransform.
- [EndStateBlock](https://learn.microsoft.com/en-us/windows/win32/api/d3d9/nf-d3d9-idirect3ddevice9-endstateblock) returns the recorded interface.
- [Apply](https://learn.microsoft.com/en-us/windows/win32/api/d3d9/nf-d3d9-idirect3dstateblock9-apply) applies that block to device state.
- [Texture coordinate transformations](https://learn.microsoft.com/en-us/windows/win32/direct3d9/texture-coordinate-transformations) specifies TEXTURE0 and COUNT2; XYZ vertices permit transformation.
- [D3DTEXTUREOP](https://learn.microsoft.com/en-us/windows/win32/direct3d9/d3dtextureop) defines SELECTARG1 and component-wise MODULATE.

Set identity B live, Begin, record only asymmetric TEXTURE0 matrix A, End.
GetTransform verifies B during recording and after End. Without Capture,
draw B using SELECTARG1; change only COLOROP to MODULATE and draw blue-tinted
B; Apply restores A while GetTextureStageState still reports MODULATE, then
draw blue-tinted A. COLORARG1 is TEXTURE, COLORARG2 is TFACTOR, and TFACTOR is
opaque blue. Thus the channel products are exact: R/G zero, B unchanged;
alpha independently selects texture alpha. A maps `(u,v)` to `(v,.75*u)`.
POINT sampling, CLAMP, mip NONE, stage zero/COUNT2, and disabled stage one
are explicit. Every pixel in all three 4x4 A8R8G8B8 images and a blue-clear
control is independently literal. There is no tolerance or executor-derived
expected frame. The final image distinguishes both stale identity and accidental
COLOROP restoration.

DLL loading/export resolution and published Device9/StateBlock9 slots execute
through bounded guest x86 calls. Every call checks stdcall ESP, preserved
EBX/ESI/EDI/EBP, arguments, full stack/code guards and released guest spans.
All pointer/LOCKED_RECT output allocations have full guards; matrix getters
check every word. Matrix and vertex inputs have allocation checks. Public
cleanup covers texture/target locks, scenes, stateblock, binding, texture,
target/backbuffer, device/parent, window, DLLs and guest allocations, including
failure paths after a successful texture lock.

Evidence: `scratch/runs/20261204-refill-1417-d3d9-texture-transform-selective-stateblock/`.
Initial and final-fixture focused runs passed 92 public calls, three draws,
four clears and zero software GPS declines, including guards/ABI/cleanup.
Loaded module SHA-256 was
`f09e084381fabd13fc7f8c6a3357821ec3fe23f5842888306991317331b4c88c`.
This shared prebuilt module does not establish that all foreign WIP was compiled.
No defect reproduced; no production function claimed or edited.

Native Windows reference, WebGL/browser/GPU, games, other matrices/stages and
performance are untested. No Boat box created: ID/state/expiry/create/stop
receipt are all null. Runtime receipts record sampled disk headroom and
process cleanup; they do not prove space between samples or undiscovered
short-lived descendants.

Required `flock /tmp/wine-build.lock bash tools/build.sh` passed (exit 0;
sampled free minimum 6,023,761,920 bytes). It reported unchanged compiled
output; the module hash remained the focused-tested hash above. A subsequent
post-build verification scope was terminated by the disk guard at its first
sample, 5,908,406,272 bytes, before producing test output. Receipt: SIGTERM,
`terminated: disk low space`, `leaked: false`. No post-build pass is claimed;
the planned adjacent original-fixture run did not start. No retry was made.
Shared free space then measured 5,762,998,272 bytes, so publication was deferred.
It recovered to 6,147,174,400 bytes before finalization. The focused test and
locked build already passed on identical module bytes, so both files are ready
for publication without another runtime. Recovery patches and receipts are
retained in the run directory. No foreign files were cleaned or modified.

Capability limitation: `d3d9_fill_caps` does not advertise TextureOpCaps
(zero in the zero-filled caps structure). These results establish execution
on the explicitly selected software backend, not advertised hardware support
or conformance of the complete caps contract. The task did not change caps.
