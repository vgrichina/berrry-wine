# Public OpenGL blend-equation transition prerequisite (2026-12-04)

Outcome: **STOP_PREREQUISITE_ABSENT**. This bounded Windows 98 emulator
rendering compatibility investigation stopped at source inspection. Production
files remained read-only; no test fixture or API registration was added.

The requested same-buffer ADD → REVERSE_SUBTRACT → ADD transition cannot be
exercised through the currently advertised guest OpenGL interface:

- `src/api_table.json` registers `glBlendFunc`, but no `glBlendEquation`,
  `glBlendEquationEXT`, or separate-equation variant.
- `src/01-header.wat` initializes the public version string to
  `1.1 Wine-Assembly` and the extension string to `GL_ARB_multitexture `.
  Neither `GL_EXT_blend_subtract` nor `GL_EXT_blend_minmax` is advertised.
- `src/09a8b-handlers-opengl.wat`, `handle_gpu_api` opcodes 14 and 50,
  returns those strings and resolves WGL names through `lookup_api_id` and
  `wgl_api_available`. An unknown API id exits with a null result. The
  generated availability predicate in `tools/gen_dispatch.js` is based on
  registered implemented GL/WGL names. There is no independent equation alias.
- The system `GetProcAddress` fallback in `src/09a0-handlers-base.wat` also
  looks up the registered API names. No callable equation contract was found.

Existing coverage was inspected first: `test/test-wgl-proc-availability.js`,
`test/test-opengl-fragment-composition.js`,
`test/test-opengl-queued-fragment-composition.js`, and
`test/test-gl-software-raster.js`. The fragment suites cover additive blending,
alpha composition and nonconstant factor changes, including destination-alpha
factors. They do not establish an equivalent equation-transition test. Host
`lib/gpu-stream-webgl.js` uses `blendEquationSeparate` for its neutral GPU
executor; that host capability does not register or advertise a guest GL API.

No emulator, build, browser, Windows reference, benchmark, or Boat box was run.
Literal channel outputs, full tiny RGBA guards, stdcall/GPR/stack assertions,
and context/DC/heap cleanup were **not tested** because their prerequisite was
absent. No defect or runtime pass is claimed. `gl_sw_observe` was not edited.
Foreign work in the shared main checkout was preserved.

Evidence: `scratch/runs/20261204-refill-1410-gl-blend-equation-transition/`.
The run records source hashes and relevant dirty diffs, the static assertions,
publication receipt and explicit limitations. No module, media or source-tree
copy was made. Only this note is intended for commit; the authorized test path
remains absent.
