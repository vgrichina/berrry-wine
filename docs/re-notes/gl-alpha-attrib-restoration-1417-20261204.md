# GL alpha attrib restoration, 2026-12-04

No defect reproduced; production remained read-only. The new focused test is
`test/test-gl-alpha-attrib-restoration-1417.js`.

Contract: [Microsoft glPushAttrib](https://learn.microsoft.com/en-us/windows/win32/opengl/glpushattrib)
assigns alpha-test enable, function and reference to `GL_COLOR_BUFFER_BIT`.
Inspection of the alpha sections in software-raster, software-multitexture,
stencil, raster-pixels, getdoublev-native-state and boolean-pointer-query,
and the attrib-stack, client-attrib, color-mask and viewport/depthrange suites
found component coverage but no equivalent same-texture alpha restoration case.
The software rasterizer already restores these fields in `gl_sw_pop_attrib`;
the G1 context block separately restores the floating reference.

One generated 2x1 RGBA texture contains transparent red and opaque green.
Seven literal complete 4x2 RGBA images distinguish initial GREATER .5,
LESS .5 mutation/restoration, GREATER 1 reference mutation/restoration, and
disabled alpha test/restoration. There is one upload and one binding throughout.
Queries independently verify function, float reference, enable and binding.
The blue clear destination makes rejected fragments visible, including the
all-rejected reference mutation. No renderer-derived expected pixels are used.

The synthetic PE resolves public exports and invokes x86 PUSH/CALL/RET.
Every call checks bounded return, exact stdcall stack movement, the entire
caller stack, EBX/ESI/EDI/EBP, immutable inputs/code with guards and span cursor.
All readbacks and pointer queries check complete outputs plus surrounding bytes.
Finally cleanup deletes/verifies the texture, detaches/deletes the context,
releases DC, destroys/verifies window, unloads DLLs and frees guest allocations.

Evidence: `scratch/runs/20261204-refill-1417-gl-alpha-attrib-restoration/`.
Initial focused test: PASS, 216 public calls, seven images, cleanup PASS.
Required locked full build: PASS. Post-build focused test: PASS.
Module SHA-256: `f09e084381fabd13fc7f8c6a3357821ec3fe23f5842888306991317331b4c88c`.
Shared source/host WIP was preserved; recorded diffs are a non-atomic observation,
not proof that every dirty byte contributed to the prebuilt module.

This establishes synchronous native software behavior only, not Windows reference,
browser/WebGL, queued worker, game, performance, nesting, unrelated masks or
stack-error behavior. No Wine reference, media/module copy or remote box was used.
Boat box ID/state/expiry/create/stop receipt: null. No production fix was justified.
