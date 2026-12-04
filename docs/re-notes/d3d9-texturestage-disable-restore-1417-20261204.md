# D3D9 stage-zero DISABLE / restore prerequisite inspection

2026-12-04; run `20261204-refill-1417-d3d9-texturestage-disable-restore`.
Outcome: **STOP_PREREQUISITE_ABSENT**, static inspection only. Production stayed
read-only. No rendering defect was reproduced, no new test was created, and no
emulator, build, browser, Windows reference, or benchmark was run.

## Documented contract

[D3DTEXTUREOP](https://learn.microsoft.com/en-us/windows/win32/direct3d9/d3dtextureop)
defines COLOROP DISABLE as terminating this stage and every later stage. At
stage zero it disables texture mapping. Disabling COLOROP also disables that
stage's alpha operation; disabling ALPHAOP alone with COLOROP enabled is undefined.
MODULATE multiplies its two arguments component by component.

[D3DTA](https://learn.microsoft.com/en-us/windows/win32/direct3d9/d3dta)
defines initial CURRENT as DIFFUSE. Thus, with lighting/specular/fog/blending
disabled and constant vertex diffuse, stopping the cascade at stage zero should
leave the diffuse result, including its alpha. This last result is an inference
from the documented cascade and CURRENT rules, not a Windows measurement.
[Texture blending](https://learn.microsoft.com/en-us/windows/win32/direct3d9/texture-blending)
also explicitly documents stage-zero DISABLE as disabling texture mapping.

[D3DCAPS9](https://learn.microsoft.com/en-us/windows/win32/api/d3d9caps/ns-d3d9caps-d3dcaps9)
identifies TextureOpCaps as the supported operation bitmask, including
D3DTEXOPCAPS_DISABLE and D3DTEXOPCAPS_MODULATE. TextureCaps describes texture
properties and does not substitute for operation capabilities.

## Stopping prerequisite

Inspected source HEAD `3e156a434b638be74063df91ad7747c9f4c61de9`.
`src/09ad-handlers-d3d9.wat` was clean in the shared worktree.
`d3d9_fill_caps` zeroes all 304 D3DCAPS9 bytes and then fills selected fields.
It never writes TextureOpCaps (DWORD offset 144) in any profile. Therefore the
source advertises neither requested operation. The programmable profile does
fill MaxTextureBlendStages=6 (offset 148), MaxSimultaneousTextures=4 (offset 152),
TextureCaps=0x4147 and point/linear filtering; these do not supply the missing
operation flags. Both IDirect3D9::GetDeviceCaps and Device9::GetDeviceCaps use
this helper. This is a source-derived conclusion, not a compiled-module result.

The assigned instruction says to stop when prerequisites are absent. No attempt
was made to bypass advertisement, expand capabilities, or infer a pixel defect.

## Existing coverage inspected

- `test/test-d3d9-fixed-cascade.js`: native software Device test, stage-one
  DISABLE terminates before an invalid later stage, nonwhite diffuse, one pixel
  checked with tolerance. It does not cover this public same-binding transition.
- `test/test-d3d9-shared-texturestage.js`: public compiled-x86 COM stage-three
  MODULATE setter/getter, literal DWORD and entire output allocation guards,
  stdcall/nonvolatile/span checks and cleanup; no draw transition.
- `test/test-d3d9-point-textured-quad-pixels.js`: public asymmetric 2x2 texture,
  SELECTARG1 with a literal whole 8x8 target; no nonwhite modulation transition.
- `test/test-d3d9-texture-transform-stateblock-1349.js`: public asymmetric
  texture matrix capture/change/apply, whole targets, stack/code/input/output
  guards and cleanup; a different state transition.
- `test/test-d3d9-shared-devicecaps.js`: public Device9 slot 7, full 304-byte
  output comparison between linear/shared allocations and full perimeter guards,
  ABI and cleanup checks. Its literal core list does not assert TextureOpCaps.
- `test/test-d3d9-gps-caps.js` and `test/test-d3d9-validate-device.js`: profile
  capability and validation coverage; not the requested pixel transition.

No equivalent complete transition was found. None of these tests was executed
for this task. Whole literal pixel buffers, public ABI guards, and runtime
resource cleanup for the requested sequence remain untested. A future task must
resolve the capability prerequisite before adding that bounded test.

Evidence contains the inspected Git identity, relevant source diff (empty),
owned note patch, static findings and limitations. No game candidate applies.
No Boat box was created: box ID/state/expiry/create/stop receipt are all null.
