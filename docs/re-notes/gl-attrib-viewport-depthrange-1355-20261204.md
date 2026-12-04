# Public GL_VIEWPORT_BIT restoration investigation — 2026-12-04

Reproduced a Windows 98 emulator OpenGL compatibility defect. Production was read-only. No equivalent public combined pixel proof was found in the existing attrib, viewport and depth-range suites.

Contract: [Microsoft glPushAttrib](https://learn.microsoft.com/en-us/windows/win32/opengl/glpushattrib) lists depth range and viewport origin/extent under GL_VIEWPORT_BIT (0x800); glPopAttrib restores the saved group. The guest x86 ABI uses one word for PushAttrib and four words for DepthRange's two GLclampd values, at offsets +4 and +12. ClearDepth uses two words. API-table nargs counts logical arguments here.

The uncommitted probe `test/test-gl-attrib-viewport-depthrange-1355.js` uses a real PE loader and public DLL/GetProcAddress thunks, a public 4x4 STATIC window/DC/WGL context, and native software rendering. Identity matrices, LESS, clear depth .5, viewport [1,1,2,2], depth range [.125,.375], and a flat z=0 triangle produce these literal bottom-up rows:

```
KKKK
KGKK
KKKK
KKKK
```

K is opaque black; G is opaque green. The pre-push control passes all 16 RGBA pixels and surrounding output guards. After PushAttrib(0x800), viewport changes to [0,0,4,4] and range to [.75,1]; guarded queries confirm both mutations. PopAttrib reports no GL error, but guarded public queries still return [0,0,4,4] and [.75,1]. Drawing the same triangle produces sixteen opaque black pixels: changed depth .875 fails against .5, whereas restored .25 would pass. No setter repairs state after PopAttrib. This is a failure, not a restored-image pass.

Source inspection agrees: `$gl_mtx_push_attrib` and `$gl_mtx_pop_attrib` in `src/09a8f-gl-matrix.wat` save/restore a limited material/lighting/texture frame, omitting viewport/depth-range fields. Software attrib frames also do not carry that state. No production edit or function ownership was taken: this task permits ownership only of the test and this note. A repair needs exact disjoint ownership and a focused rerun/build before a code commit.

Existing coverage inspected: `test-gl-attrib-stack.js` tests mirror material/lighting/nesting/overflow; `test-gl-dfx1-transform.js` checks descriptor viewport/depth-range layout without attrib restoration; public get-double/boolean/raster-position suites cover range queries/mapping separately. Software raster/point suites cover viewport/depth mapping without this public attrib sequence.

Evidence: `scratch/runs/20261204-refill-1355-gl-attrib-viewport-depthrange/`. Module SHA-256: `23af183798377320dd476597d208cf6ff9da134929b54df8ec4ad20b757b97de`. Initial run failed on a fixture's logical nargs check before executing DepthRange; corrected ABI run failed the expected image; a separate fresh control run proved the oracle and recorded the leaked post-pop queries. All three native scopes exited 1 with tracked leaks false and public cleanup passed. Each used one global emulator slot with a 45s execution deadline, 55s cleanup deadline and 6000000000-byte disk guard. Full caller stack, code/input guards, stdcall ESP, nonvolatile registers and guest-span checks passed through cleanup; the requested image assertion failed, so no complete test pass is claimed.

The failing probe stays uncommitted as shared persistent WIP, with its exact new-file patch retained in evidence. Only this ready investigation note is committed. No code commit, build, source repair, Windows reference, browser/WebGL/GPS route, game, performance measurement or deployment was performed. No Boat box was created: box ID/state/expiry/create/stop receipt are null. No workers were spawned. Foreign WIP was preserved.
