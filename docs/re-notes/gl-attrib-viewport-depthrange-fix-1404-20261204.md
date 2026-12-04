# GL_VIEWPORT_BIT PopAttrib repair — 2026-12-04

Fixed the reproduced Windows 98 emulator rendering defect from
`20261204-refill-1355-gl-attrib-viewport-depthrange`. The retained public x86
probe still failed on module `e70847b0`: PopAttrib left viewport [0,0,4,4] and
depth range [.75,1] instead of [1,1,2,2] and [.125,.375], yielding black pixels.
Its pre-push single-green-pixel control and public cleanup passed.

[Microsoft's glPushAttrib contract](https://learn.microsoft.com/en-us/windows/win32/opengl/glpushattrib)
assigns viewport origin/extent and near/far depth range to GL_VIEWPORT_BIT
(0x800). GL_DEPTH_BUFFER_BIT owns depth testing and clear state, not the range.
Pop restores only the groups selected by the corresponding push.

Only two unowned subspans in `src/09a8e-gl-state.wat` changed: the opcode-76
push arm of `gl_state_intercept`, and `gl_g1_pop_attrib`. The existing linked
frame grows from 160 to 196 bytes, appending the matrix mirror's 24-byte
viewport/range and the context's 12-byte raster range/viewport-valid block.
Pop restores both blocks only under 0x800. This also covers raster positions
and a default viewport that has never been explicitly set. Frame links,
depth/error validation, context selection and existing pop/context-deletion
free paths remain in use; no additional allocation or callback is introduced.
The separate matrix/raster observer stacks do not overwrite these fields on pop.

`test/test-gl-attrib-viewport-depthrange-fix-1404.js` promotes the retained
1355 probe into the authorized maintained path, reusing its complete harness
and literal oracle. The released original is preserved unchanged as foreign
untracked WIP and is also rerun. No second matrix/harness was introduced.
The maintained probe adds default viewport restoration, distinct nested frames,
empty/depth mask controls, mixed nesting, depth-enable preservation, raster
position z=.25, and public context deletion with an outstanding frame.
All three complete 4x4 RGBA images have bottom-up rows KKKK/KGKK/KKKK/KKKK
(K opaque black, G opaque green), with complete buffer guards.

Public ABI review: DepthRange consumes four x86 words for two doubles;
ClearDepth consumes two, PushAttrib one, PopAttrib none. The test checks
resolved export identity, all caller stack bytes, stdcall ESP, nonvolatile
registers, immutable input/code guards, complete query/output bytes, span
cursor/overflow and public WGL/DC/window/DLL teardown. The changed production
helpers add no guest-output pointers and do not alter thunks or arguments.

Validation: mandatory `flock /tmp/wine-build.lock bash tools/build.sh` passed
in the fresh build scope. Focused literal-pixel/mask/nesting/raster regression,
the unchanged retained probe, server attrib stack, client attrib stack and
public fog attrib tests passed. The fog suite reports 239 checks and 19 pixels.
Evidence: `scratch/runs/20261204-refill-1404-gl-attrib-viewport-depthrange-fix/`.
Exact loaded module hashes and native receipts are in the logs and result.

Limitations: the first build scope was terminated by its disk guard at
5,990,842,368 free bytes during shared activity; it is not a build pass. Its
tracked processes were closed before the fresh successful scope. The initial
runner import typo failed before any child was started and was corrected.
Runtime checks use native software rendering only; no Windows reference,
browser/WebGL/GPS route, game progress or performance result is claimed.
Disk guard samples cannot prove space between samples. No module/media/source
copies, workers, Boat boxes or deployment were used. All Boat identity/state/
expiry/create/stop-receipt fields are null. Foreign WIP was preserved.
