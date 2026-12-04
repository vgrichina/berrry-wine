# Separate-specular drawing contract: capability gate absent

Inspected on 2026-12-04 for Windows 98 emulator rendering compatibility.
Stopped before authoring `test/test-gl-separate-specular-contract-1506.js`:
the requested separate-specular color-control feature is neither advertised
nor implemented by the inspected frontend. Production remained read-only.

`src/01-header.wat` supplies `glGetString` with version
`1.1 Wine-Assembly` and extensions `GL_ARB_multitexture ` only.
`src/09a8b-handlers-opengl.wat` routes those stable strings to the public
API. It does not advertise `GL_EXT_separate_specular_color`.

The same file's `$gl_lmf_count` accepts only light-model ambient (`0xb53`),
local viewer (`0xb51`) and two side (`0xb52`). Its integer/float adapter
rejects an unsupported pname with `GL_INVALID_ENUM`. There is no accepted
color-control pname (`0x81f8`) or single/separate color mode (`0x81f9`/`0x81fa`).
`src/09a8f-gl-matrix.wat::$gl_lmf_set_model` stores ambient and the two
boolean parameters; no separate-specular selector exists there.
The light-model query cases in `src/09a8e-gl-state.wat` likewise cover
ambient and those booleans. Public `glLightModel*` entry-point availability
does not establish support for this additional pname.

Coverage inspection included `test/test-wgl-proc-availability.js`,
`test/test-opengl-integer-light-material-fog.js`,
`test/test-gl-software-raster.js`, `test/test-gl-period-server-state.js`,
and the two-sided, ambient and color-material transition fixtures. Existing
specular lighting and material coverage does not supply a separate color-control
contract. Repository searches found no implementation or test naming the
separate-specular extension, color-control enum or its two modes.

No defect was reproduced, no production function was claimed, and no drawing
test or asymmetric-texture RGBA oracle was authored. No emulator, browser,
Windows reference, Wine, build, performance measurement or remote box ran.
Public x86 ABI, output guards and runtime cleanup are therefore **unverified**
for the requested contract. This is a static capability stop, not a rendering
pass. The findings-only documentation change needs no code build.

Evidence: `scratch/runs/20261204-refill-1506-gl-separate-specular-contract/`.
The final `result.json` records the inspected Git identity, relevant source
hashes and dirty patch, static checks, sampled disk headroom and resource limits.
No module, media or source-tree copy is retained. No Boat box was created;
its ID, state, expiry and stop receipt are null.
