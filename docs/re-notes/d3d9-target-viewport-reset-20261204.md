# D3D9 target-switch viewport reset — 2026-12-04

The suspected compatibility gap is disproved for successful slot-0 changes between two standalone color targets. No production repair was necessary.

Microsoft's [IDirect3DDevice9::SetRenderTarget documentation](https://learn.microsoft.com/en-us/windows/win32/api/d3d9/nf-d3d9-idirect3ddevice9-setrendertarget), checked 2026-12-04, says a new render target resets the viewport to the new target's full extent. This is an emulator compatibility test, not a native Windows or Wine reference run.

## Existing implementation and coverage

`handle_IDirect3DDevice9_SetRenderTarget` in `src/09ad-handlers-d3d9.wat` calls `d3d9_color_binding`. The helper actually lives in `src/09am-d3d-color.wat`, not the resources fragment. After validating and changing the binding, it clears all 24 viewport bytes. Width zero denotes the full current target. `d3d9_viewport` in `src/09ae-d3d9-resources.wat` returns current color extent and depth range 0..1 for this sentinel; the ring's `d9g_vp_rect` likewise expands it to the full target.

Existing `test-d3d9-gps-rt.js` switches different-sized targets but uses an old-path oracle and never installs an inset viewport. The state-block test checks viewport persistence without a target switch. The viewport-triangle and point-textured-quad tests independently check literal pixels, but do not switch targets after installing an inset. Thus the new narrow test fills a coverage gap without changing implementation.

## Public compiled-x86 COM sequence

`test/test-d3d9-target-viewport-reset.js` loads the existing calc PE for loader context only; none of its application code runs. It executes generated x86 through published COM vtables with ordinary HRESULT checks and stack cleanup checks on all 54 calls.

It creates lockable A8R8G8B8 targets A=6x5 and B=8x8, ColorFills each with a distinct literal color, binds A and installs `(2,1,3,3,0.25,0.75)`. GetViewport confirms that inset. After successfully binding B, GetViewport must return literal DWORDs `[0,0,8,8,0,0x3f800000]`, with caller guards preserved. GetRenderTarget confirms B.

One XYZ+DIFFUSE identity-transform triangle maps to screen corners `(0.5,0.5)`, `(6.5,0.5)`, `(0.5,4.5)` under the full 8x8 viewport. Integer sample centers satisfy `x>0.5`, `y>0.5`, `2*x+3*y<14.5`: twelve interior pixels. No integer sample touches any edge. A literal 64-word array checks twelve drawn pixels and fifty-two preserved background pixels; all thirty A pixels remain unchanged before and after the draw. There is one ring draw and zero declines. Targets, device, parent and window are released.

## Evidence and validation

Run: `scratch/runs/20261204-d3d9-target-viewport-reset/`.

Exploratory baseline and the mandatory fresh locked build both yielded module SHA-256 `2b880c7e4a63b119476007d1ffc70c0e7a089150faa50e04052d6d6022c15144`. The baseline passed, so there is no before/after repair claim. The fresh module, compiler facts, build HEAD/diff, owned new-file patches and logs are retained; the shared tree contains foreign WIP that was preserved.

- PASS: `flock /tmp/wine-build.lock bash tools/build.sh` (under a finite 300-second outer guard).
- PASS: new target-viewport-reset test, viewport-triangle-pixels (including D16 occlusion/write toggle), point-textured-quad-pixels, gps-rt and depth-release.
- FAIL: existing viewport-stateblock at line 42 (`Apply`) throws `ESHAREDHEAP_LINEAR_ACCESS: use authority memory operations` from `lib/host-imports.js:2534`. No production files were changed by this task; the failure is outside the target-switch sequence. Its process exited and was not retried. No shared-heap/state-block repair is included.

Tests ran sequentially under one weighted emulator lock with finite subprocess guards. No game, browser, download, Boat box, performance run, worker or native reference was used. Box ID/state/expiry/stop receipt are all null. Scope is software rendering, standalone color targets and one successful slot-0 change; other render states and backends are untested by the new sequence.
