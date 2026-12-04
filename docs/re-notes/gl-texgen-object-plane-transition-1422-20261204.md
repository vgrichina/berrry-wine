# Object-linear texgen plane transition — 2026-12-04

Disposition: **STOP_PREREQUISITE_ABSENT**, static investigation only.
Run: `20261204-refill-1422-gl-texgen-object-plane-transition`.
This task concerns OpenGL rendering compatibility for guest programs in the
Wine Assembly Windows 98 emulator.

The requested case holds one asymmetric texture and geometry fixed, draws
with object plane A, changes to distinct plane B, then restores A between
draws. No test was added: ordinary geometry rendering lacks the prerequisite
object-linear coordinate evaluation. Production remained read-only. This is
a source finding, not a runtime reproduction of a temporal defect.

The independent contract is OpenGL 1.1 section 2.10.4 in the
[Khronos specification](https://registry.khronos.org/OpenGL/specs/gl/glspec11.pdf#page=44).
For OBJECT_LINEAR, the generated coordinate is the dot product of the four
OBJECT_PLANE coefficients and homogeneous object vertex coordinates. Each
coordinate has its own coefficient group. This requires evaluating changed
coefficients for subsequent vertices. The public vector setters accept four
coefficients; scalar setters accept the generation mode. No Wine reference
was used. The specification search excerpt was available; the attempted
Khronos glTexGen XML reference-page open was inaccessible.

## Existing coverage inspected first

- `test/test-gl-software-texgen.js` exercises internal observer/draw exports
  for sphere-map S/T, mode/enable restoration and unit isolation. Its
  OBJECT_LINEAR changes switch sphere mapping off and expect the supplied
  vertex coordinate. It checks a center packed color, not whole RGBA, and
  does not specify object planes. It is not the proposed public x86 test.
- `test/test-opengl-texgen-numeric-query.js` resolves public thunks and checks
  stdcall ESP, preserved registers and a whole 256-byte stack frame. It
  guards query output spans, sparse vectors and canary pages. It already
  changes and restores object planes through GL_TEXTURE_BIT, verifying
  coefficients, mode and enables. RasterPos/bitmap cases check generated
  coordinates and selected pixels, not the requested fixed-geometry
  three-draw whole-buffer sequence. Its finally block stops optional
  encoder/manager resources; complete public GL/context/DC/library/guest
  allocation cleanup is not established by that block.
- `test/test-opengl-raster-position-family.js` covers homogeneous object
  coordinates, eye-plane capture, lists, units and attribute restoration
  for raster coordinates. This is a different consumer from normal
  textured geometry.

These are related coverage, not an equivalent complete temporal pixel test.
No duplicate numeric or raster-position matrix was added. None of these
existing suites was executed in this task.

## Missing consumer

In `src/09a8g-gl-raster.wat`, `$gl_sw_draw` sets `$gl_sw_sphere` only when
both S/T generation enables are set and both modes are SPHERE_MAP.
`$gl_sw_xform_vertex` copies S/T from the packed vertex, conditionally calls
`$gl_sw_sphere_map`, then applies the texture matrix. It does not evaluate
object or eye planes. Unit-one coordinates are also copied directly.
The observer's opcodes 83–85 retain S/T generation modes for that sphere
gate; they do not consume OBJECT_PLANE coefficients in this geometry path.

`$gl_raster_texgen` in `src/09a8cb-gl-bitmap.wat` does implement the linear
dot product, including homogeneous object w. Its production call sites are
the two raster-position units in that file and `$gl_sf_attributes` in
`src/09a8ce-gl-selection.wat`. The latter runs under feedback and returns
unless the mode is GL_FEEDBACK. `$gl_source_clip` copies color provenance,
not generated coordinates. These paths do not supply linear texgen to
ordinary GL_RENDER geometry.

Per the explicit prerequisite stop rule, no runtime, emulator slot, build,
source fix or expanded function ownership was attempted. Whole tiny RGBA,
fresh ABI/guard checks and public resource cleanup have **not** passed a
new test. A future implementation task must first authorize the missing
normal-render consumer; this task leaves no test WIP. No Boat box was
created: box ID, state, expiry, creation and stop receipt are all null.
