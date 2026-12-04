# MDK2 current GL startup gaps, 2026-12-04

**No originally rejected name remains rejected by the inspected current source.**
All 212 historical misses, including the later 95-name subset, have exact API
hash-table identities, pass the ordinary DLL fallback availability predicate,
and are advertised by the WGL predicate. Their generated dispatch branches
call concrete handlers rather than `handle_gl_unimplemented`. Current original
startup is **UNKNOWN**: this task executed no original, emulator, WASM, browser,
engine, build or authored GL runtime test. There is no remaining loader-name
family to assign an implementation on the strength of this evidence.

This is original Windows game compatibility engineering. Read-only guest
symbol evidence identifies the emulated APIs required by MDK2; no new
disassembly, guest patch, binary write or security investigation occurred.

Evidence: `scratch/runs/20261204-mdk2-current-gl-startup-gaps/`. Inspection
anchor: `fca5064e33a5dc882ac704cee29d86e7d8d97cb0`, with exact working-file
SHA-256s and relevant foreign diffs in `source-pins.json` and
`relevant-source.patch`. Shared dirty source is evidence, not adopted work.

## Historical observation and inventory provenance

The [canonical historical diagnosis](mdk2-demo.md#2026-11-01-pre-window-cause-gl-export-rejection-no-repair)
reports 212 distinct NULL results, first `glAccum` (API 4209) at call 49112,
returning to `0x457cd4`. The guest accumulates a failure latch, returns error2
at `0x45a6c4`, and requests an error string through its suspended worker.
This explains the historical no-window wait; it does not observe today's source.

The linked `scratch/runs/20261101-mdk2-prewindow-cause/` and
`scratch/runs/20261102-mdk2-layer-plane-lookup/` are absent locally, as are
their corresponding `ops/runs/` directories. Raw lookup logs and their exact
order/arguments were therefore **not revalidated**. No recursive run search,
checkpoint opening or decompression was used to replace them.

Git retains an independent authored copy of the exact spellings:
`dd93bf341:test/test-wgl-proc-availability.js`, `unsupportedMdk2`, has 208
unique names explicitly attributed to the original November1 misses, excluding
the four repaired layer-plane APIs. Adding exactly `wglDescribeLayerPlane`,
`wglGetLayerPaletteEntries`, `wglSetLayerPaletteEntries`, and
`wglRealizeLayerPalette` reconstructs 212. The same test at `bb2cef8fe`
retains the exact 95 unique remaining names cited by the stale status. All95
are members of the 212 set. The scratch text lists and inventory preserve both
sets separately. This establishes a Git-preserved observed-name inventory,
not recovery or independent acceptance of the missing raw runtime logs.

These are the **historically rejected names**, not a census of every successful
lookup or every future extension the game might request. Their presence does
not establish that MDK2 actually calls all212 procedures after loading.

## Current resolution and dispatch evidence

| Source check | Static result |
| --- | --- |
| Exact spellings in `src/api_table.json` and generated `src/01b-api-hashes.generated.wat` | 212/212 have matching array index, explicit ID and FNV-1a hash; first matching hash record resolves to that exact ID |
| `src/09a0-handlers-base.wat:271`, `handle_GetProcAddress_pinned` | Mapped exports are handled first; ordinary name fallback calls `lookup_api_id`, rejects unknown IDs, then calls the dynamic GL predicate at line460 before thunk reservation |
| `src/09b2-dispatch-table.generated.wat:4192`, `gl_dynamic_api_unsupported` | 0/212 rejected, 0/95 rejected; rejection returns NULL/error127 before reserving a thunk |
| `src/09a8b-handlers-opengl.wat:275`, WGL opcode50 | Exact name lookup followed by `wgl_api_available`; all212 IDs advertised |
| `tools/gen_dispatch.js:209..501`, implementation maps | Generated allow/reject lists exactly match the actual map declarations; historical inventory splits into 35 GPU-map, 169 native-GL-map and 8 native-WGL-map entries |
| Generated per-ID dispatch branches and included handler definitions | 212/212 have concrete call targets and definitions included by `src/main.watx`; no direct fail-fast GL/crash branch |

`inventory.json` retains each exact branch, line number, handler definition,
argument count, map/opcode and membership in the95 set; `inventory.tsv` is the
compact index. The appendix below includes all212 spellings and IDs.
The scratch script evaluates only the generator's bounded map declarations
in an isolated Node VM, with no filesystem/process bindings, and compares
them with the checked-in generated predicates. It does not execute the
generator or claim full generated-dispatch freshness/build validation.

The current global rejection set still has12 names, **none in this historical
inventory**: `glColorSubTableEXT`, `glColorTableEXT`, `glGetColorTableEXT`,
`glGetColorTableParameterfvEXT`, `glGetColorTableParameterivEXT`,
`glLockArraysEXT`, `glMultiTexCoord1fARB`, `glMultiTexCoord1fvARB`,
`glMultiTexCoord3fARB`, `glMultiTexCoord3fvARB`, `glUnlockArraysEXT`,
`wglSwapIntervalEXT`. This is not a request to implement them for MDK2.

### Availability is narrower than semantic compatibility

Ninety of these API-table rows still carry the historical
`handler: gl_unimplemented` alias. Counting those aliases would give the wrong
answer: the generator's earlier family-specific branches override them, and
the actual generated branches call real handlers. Conversely, a non-NULL
thunk or a function bearing the right name is not proof of correct semantics.
The inspection checks the direct dispatch path; it does not prove every
transitive handler, enum, resource failure, pixel format or GL consumer path.

Concrete source examples separate implementation from mere names:

- `glAccum`4209 / `glClearAccum`4214 dispatch through GPU opcodes143/144;
  `handle_gpu_api` feeds `gl_wat_encode_call`, and
  `src/09a8g-gl-raster.wat:4528` handles signed accumulation/clear state.
- `glColor3b`4219 goes through `handle_glColor_integer`, not its stale table
  alias. The typed normal/texcoord/vertex/raster adapters likewise use explicit
  family arguments in their generated branches.
- `wglCreateLayerContext`4470 and font APIs4539/4540 now call native layer/font
  implementations. The four layer-palette procedures4535..4538 can truthfully
  return failure for nonexistent planes; successful name resolution does not
  promise an overlay plane exists.
- Color-index state is implemented independently of RGBA drawables
  (`src/09a8e-gl-state.wat:41`); availability does not promise a color-index
  framebuffer. Outlines, selection and evaluators have real native handlers,
  with their own valid-input restrictions.

Authored tests were inspected, **not run**. `test/test-wgl-proc-availability.js`
now has `unsupportedMdk2 = []`, explicit supported-family identity checks on
both routes, negative extension controls, stdcall/GPR/stack/thunk checks and
resolved layer-plane failure calls. Its final50-count assertion describes
selected families, not the complete212 inventory. The independent historical
set above avoids treating that empty array as the whole proof.

Relevant semantic test sources include `test/test-opengl-accumulation.js`,
the typed normal/texcoord/vertex/raster and lighting/query suites,
`test/test-opengl-texgen-numeric-query.js`, texture state/copy/readback/
residency/1D suites, pixel-map/raster-pixel/boolean-pointer suites, and
`test/test-gl-{color-index,selection-feedback,evaluators,edge-flag,stipple}.js`.
The later `test/test-wgl-layer-font.js` contains independently decoded glyph
geometry/pixel assertions and resource/error checks; color-index tests check
typed state/arrays/lists/context copying while preserving RGBA rendering.
`authored-test-inspection.json` pins all28 selected test sources and selected
assertions. Existing historical test PASS descriptions are author claims at
their historical revisions, not fresh results here.

Inspection-scope exception: the repository's global evidence checker was also
invoked once and traversed898 run metadata records, exceeding this task's
scoped-inspection instruction. Its unrelated failures are retained separately
and were not used to derive this inventory. It was not repeated; no unrelated
run payload or checkpoint search was performed.

The [December2 clean recording](mdk2-clean-record-20261202.md) also reports
original New Game/Medium, tutorial movement and reversible sniper mode with
its separately pinned module/host pairing. Its retained `result.json` and
`RECOVERY.md` were read selectively; named startup/ordinary-menu command files
are now missing locally. Neither that report nor its historical module is
relabeled as current runtime evidence. No screenshot was newly reviewed here.

## One next task: observe only current startup

**Goal:** test whether the original's mandatory export scan now completes and
video initialization resumes its suspended file worker. No implementation
assignment is justified before this bounded observation identifies an actual
current failed API or semantic consequence.

Prerequisites: explicitly authorize one fresh original scope; establish a
current, recoverable module/source/host pairing despite shared WIP, and pin the
actual module and host files consumed. This task did not build, qualify or
execute such a pairing. Do not substitute any retired rejected signature or
hash-range action, historical module or checkpoint. Use the actual registered
`mdk2_demo` direct `mdk2Main.exe` route, `c:\mdk2demo` working directory and
its local manifest, not the hardware launcher.

Read-only media checks here found all27 manifest paths present with matching
registered sizes. The original executable761856 bytes retains SHA256
`b3e0226e411abff17ddabb723e493e95579490cb49bfe3787b1eade1144e27c1`;
scripts.zip retains `cfdae6e7d02b1823a59d0b85aa8eaca2f057dbb27e7b86d9a7199fc069f642d8`.
The existing launcher-origin config is88 bytes, SHA256
`87261f003683d21f366e28e3c37c89d85804e69daaa2348b17da15bfe8e902ba`.
No synthesis/download/media write is needed. This is not authentication of
every companion byte or reconstruction of the lost historical runtime pins.

Use the November1 pre-window recipe's cooperative/software,100000-block,
200ms batch-tick setup. The smallest previously observed rejection window was
startup through batch10. Proposed **observation cap**, not a proved current
completion time: one boot, max10 batches /90 seconds; independent supervisor
runtime100s /cleanup110s, disk floor6GB, one weighted slot if the admitted
memory remains512MiB. No snapshot load, menu input, tutorial route or retry.
The intended CLI arguments, to recheck against the admitted runner, are:

```text
--app=mdk2_demo --wasm=<qualified-current-module>
--no-threads --gl-renderer=software --batch-size=100000
--tick-ms-per-batch=200 --max-batches=10 --max-seconds=90
--trace-api=LoadLibraryA,GetProcAddress,SuspendThread,ResumeThread,wglCreateContext,wglMakeCurrent
--trace-api-mem=GetProcAddress:1:64,LoadLibraryA:0:128
--trace-from=0 --trace-to=10 --png=<new-run>/startup.png
```

This is a proposal, **not an executed command or runtime-ready admission**.
Use `tools/native-supervise.cjs` and the current runner's supported termination
path; retain actual child exit, both EOFs and tracked-process cleanup. Never
contact the retired December2 endpoints. Exact lookup names/returns are the
primary evidence; window creation, successful context bind and worker resume
are separate observations. Capture the first actual NULL/trap and its API/
arguments if any. If no complete loader scan occurs within the cap, stop and
report UNKNOWN at the actual last boundary; do not extend/retry or call it a
GL defect. A window alone does not establish a complete scan or working GL.

Done: one closed scope with the actual qualified identity, bounded named
lookup/return record and explicit loader-completion/context/worker outcomes.
If the scan completes with no misses, retire the historical lookup blocker
as a current runtime finding while leaving rendering/input/gameplay unclaimed.
If it fails, assign only the first observed current semantic family to its
actual handler and focused authored tests. This is shorter and more valuable
than replaying the long tutorial or implementing a speculative GL family.

## Exact source inventory

Every entry below is statically available through both predicates. Numbers
are current API IDs. Shared targets still receive per-name typed parameters
or opcodes; exact dispatch branches are retained in `inventory.json`.

| Exact observed names (current API IDs) | Current dispatch target; definition |
| --- | --- |
| `glAccum` (4209), `glClearAccum` (4214), `glEdgeFlag` (4254), `glEdgeFlagPointer` (4255), `glGetBooleanv` (4273), `glGetDoublev` (4278), `glGetPointerv` (4289), `glGetPolygonStipple` (4290), `glInterleavedArrays` (4314), `glLineStipple` (4321), `glLogicOp` (4326), `glPolygonStipple` (4362), `wglShareLists` (4468) | `handle_gpu_api`; `src/09a8b-handlers-opengl.wat:217` |
| `glAreTexturesResident` (4210) | `handle_gl_textures_resident`; `src/09a8b-handlers-opengl.wat:2003` |
| `glClearIndex` (4216), `glIndexMask` (4307), `glIndexPointer` (4308), `glIndexd` (4301), `glIndexdv` (4302), `glIndexf` (4303), `glIndexfv` (4304), `glIndexi` (4305), `glIndexiv` (4306), `glIndexs` (4309), `glIndexsv` (4310), `glIndexub` (4311), `glIndexubv` (4312) | `handle_gl_index`; `src/09a8e-gl-state.wat:103` |
| `glClipPlane` (4218), `glGetClipPlane` (4274) | `handle_gl_clip`; `src/09a8b-handlers-opengl.wat:2030` |
| `glColor3b` (4219), `glColor3bv` (4220), `glColor3i` (4223), `glColor3iv` (4224), `glColor3s` (4225), `glColor3sv` (4226), `glColor3ui` (4228), `glColor3uiv` (4229), `glColor3us` (4230), `glColor3usv` (4231), `glColor4b` (4232), `glColor4bv` (4233), `glColor4i` (4236), `glColor4iv` (4237), `glColor4s` (4238), `glColor4sv` (4239), `glColor4ui` (4240), `glColor4uiv` (4241), `glColor4us` (4242), `glColor4usv` (4243) | `handle_glColor_integer`; `src/09a8b-handlers-opengl.wat:714` |
| `glColor4d` (4234) | `handle_glColor4d`; `src/09a8b-handlers-opengl.wat:773` |
| `glCopyPixels` (4247), `glCopyTexImage1D` (4248), `glCopyTexImage2D` (4249), `glCopyTexSubImage1D` (4250), `glCopyTexSubImage2D` (4251), `glGetPixelMapfv` (4286), `glGetPixelMapuiv` (4287), `glGetPixelMapusv` (4288), `glGetTexImage` (4296), `glPixelMapfv` (4355), `glPixelMapuiv` (4356), `glPixelMapusv` (4357), `glPixelTransferf` (4359), `glPixelTransferi` (4360), `glPixelZoom` (4361) | `handle_gl_texture_command`; `src/09a8b-handlers-opengl.wat:2740` |
| `glDrawPixels` (4253) | `handle_gl_draw_pixels`; `src/09a8b-handlers-opengl.wat:3842` |
| `glEdgeFlagv` (4256) | `handle_gl_edge_vector`; `src/09a8e-gl-state.wat:147` |
| `glEvalCoord1d` (4258) | `handle_glEvalCoord1d_eval`; `src/09a8cd-gl-evaluators.wat:39` |
| `glEvalCoord1dv` (4259) | `handle_glEvalCoord1dv_eval`; `src/09a8cd-gl-evaluators.wat:53` |
| `glEvalCoord1f` (4260) | `handle_glEvalCoord1f_eval`; `src/09a8cd-gl-evaluators.wat:107` |
| `glEvalCoord1fv` (4261) | `handle_glEvalCoord1fv_eval`; `src/09a8cd-gl-evaluators.wat:121` |
| `glEvalCoord2d` (4262) | `handle_glEvalCoord2d_eval`; `src/09a8cd-gl-evaluators.wat:178` |
| `glEvalCoord2dv` (4263) | `handle_glEvalCoord2dv_eval`; `src/09a8cd-gl-evaluators.wat:193` |
| `glEvalCoord2f` (4264) | `handle_glEvalCoord2f_eval`; `src/09a8cd-gl-evaluators.wat:251` |
| `glEvalCoord2fv` (4265) | `handle_glEvalCoord2fv_eval`; `src/09a8cd-gl-evaluators.wat:266` |
| `glEvalMesh1` (4266) | `handle_glEvalMesh1_eval`; `src/09a8cd-gl-evaluators.wat:297` |
| `glEvalMesh2` (4267) | `handle_glEvalMesh2_eval`; `src/09a8cd-gl-evaluators.wat:328` |
| `glEvalPoint1` (4268) | `handle_glEvalPoint1_eval`; `src/09a8cd-gl-evaluators.wat:283` |
| `glEvalPoint2` (4269) | `handle_glEvalPoint2_eval`; `src/09a8cd-gl-evaluators.wat:313` |
| `glFeedbackBuffer` (4270) | `handle_glFeedbackBuffer_sf`; `src/09a8ce-gl-selection.wat:322` |
| `glFogiv` (4271), `glLightModelf` (4319), `glLightModeliv` (4320), `glLighti` (4317), `glLightiv` (4318), `glMaterialiv` (4335) | `handle_gl_lmf_integer`; `src/09a8b-handlers-opengl.wat:1096` |
| `glGetLightfv` (4279), `glGetLightiv` (4280), `glGetMaterialfv` (4284), `glGetMaterialiv` (4285) | `handle_gl_lighting_query`; `src/09a8b-handlers-opengl.wat:1161` |
| `glGetMapdv` (4281) | `handle_glGetMapdv_eval`; `src/09a8cd-gl-evaluators.wat:346` |
| `glGetMapfv` (4282) | `handle_glGetMapfv_eval`; `src/09a8cd-gl-evaluators.wat:361` |
| `glGetMapiv` (4283) | `handle_glGetMapiv_eval`; `src/09a8cd-gl-evaluators.wat:376` |
| `glGetTexEnvfv` (4291), `glGetTexEnviv` (4292), `glGetTexParameteriv` (4300) | `handle_gl_texture_query`; `src/09a8b-handlers-opengl.wat:1693` |
| `glGetTexGendv` (4293), `glGetTexGenfv` (4294), `glGetTexGeniv` (4295) | `handle_glGetTexGen_typed`; `src/09a8b-handlers-opengl.wat:1309` |
| `glInitNames` (4313) | `handle_glInitNames_sf`; `src/09a8ce-gl-selection.wat:374` |
| `glLoadMatrixd` (4323) | `handle_glLoadMatrixd`; `src/09a8b-handlers-opengl.wat:550` |
| `glLoadName` (4324) | `handle_glLoadName_sf`; `src/09a8ce-gl-selection.wat:387` |
| `glMap1d` (4327) | `handle_glMap1d_eval`; `src/09a8cd-gl-evaluators.wat:1` |
| `glMap1f` (4328) | `handle_glMap1f_eval`; `src/09a8cd-gl-evaluators.wat:69` |
| `glMap2d` (4329) | `handle_glMap2d_eval`; `src/09a8cd-gl-evaluators.wat:137` |
| `glMap2f` (4330) | `handle_glMap2f_eval`; `src/09a8cd-gl-evaluators.wat:210` |
| `glMapGrid1d` (4331) | `handle_glMapGrid1d_eval`; `src/09a8cd-gl-evaluators.wat:22` |
| `glMapGrid1f` (4332) | `handle_glMapGrid1f_eval`; `src/09a8cd-gl-evaluators.wat:90` |
| `glMapGrid2d` (4333) | `handle_glMapGrid2d_eval`; `src/09a8cd-gl-evaluators.wat:159` |
| `glMapGrid2f` (4334) | `handle_glMapGrid2f_eval`; `src/09a8cd-gl-evaluators.wat:232` |
| `glNormal3b` (4346), `glNormal3bv` (4347), `glNormal3d` (4348), `glNormal3dv` (4349), `glNormal3i` (4350), `glNormal3iv` (4351), `glNormal3s` (4352), `glNormal3sv` (4353) | `handle_glNormal_typed`; `src/09a8e-gl-state.wat:1357` |
| `glPassThrough` (4354) | `handle_glPassThrough_sf`; `src/09a8ce-gl-selection.wat:361` |
| `glPixelStoref` (4358) | `handle_gl_pixel_storef`; `src/09a8b-handlers-opengl.wat:3861` |
| `glPopName` (4364) | `handle_glPopName_sf`; `src/09a8ce-gl-selection.wat:413` |
| `glPrioritizeTextures` (4365) | `handle_gl_prioritize_textures`; `src/09a8b-handlers-opengl.wat:1924` |
| `glPushName` (4367) | `handle_glPushName_sf`; `src/09a8ce-gl-selection.wat:400` |
| `glRasterPos2d` (4368), `glRasterPos2dv` (4369), `glRasterPos2fv` (4371), `glRasterPos2i` (4372), `glRasterPos2iv` (4373), `glRasterPos2s` (4374), `glRasterPos2sv` (4375), `glRasterPos3d` (4376), `glRasterPos3dv` (4377), `glRasterPos3f` (4378), `glRasterPos3fv` (4379), `glRasterPos3i` (4380), `glRasterPos3iv` (4381), `glRasterPos3s` (4382), `glRasterPos3sv` (4383), `glRasterPos4d` (4384), `glRasterPos4dv` (4385), `glRasterPos4f` (4386), `glRasterPos4fv` (4387), `glRasterPos4i` (4388), `glRasterPos4iv` (4389), `glRasterPos4s` (4390), `glRasterPos4sv` (4391) | `handle_glRasterPos_typed`; `src/09a8b-handlers-opengl.wat:1029` |
| `glRectd` (4392) | `handle_glRectd`; `src/09a8b-handlers-opengl.wat:505` |
| `glRectdv` (4393) | `handle_glRectdv`; `src/09a8b-handlers-opengl.wat:513` |
| `glRectfv` (4395) | `handle_glRectfv`; `src/09a8b-handlers-opengl.wat:518` |
| `glRecti` (4396) | `handle_glRecti`; `src/09a8b-handlers-opengl.wat:523` |
| `glRectiv` (4397) | `handle_glRectiv`; `src/09a8b-handlers-opengl.wat:531` |
| `glRects` (4398) | `handle_glRects`; `src/09a8b-handlers-opengl.wat:536` |
| `glRectsv` (4399) | `handle_glRectsv`; `src/09a8b-handlers-opengl.wat:544` |
| `glRenderMode` (4400) | `handle_glRenderMode_sf`; `src/09a8ce-gl-selection.wat:348` |
| `glScaled` (4401) | `handle_glScaled`; `src/09a8b-handlers-opengl.wat:602` |
| `glSelectBuffer` (4402) | `handle_glSelectBuffer_sf`; `src/09a8ce-gl-selection.wat:335` |
| `glTexCoord1d` (4406), `glTexCoord1dv` (4407), `glTexCoord1f` (4408), `glTexCoord1fv` (4409), `glTexCoord1i` (4410), `glTexCoord1iv` (4411), `glTexCoord1s` (4412), `glTexCoord1sv` (4413), `glTexCoord2iv` (4417), `glTexCoord2s` (4418), `glTexCoord2sv` (4419), `glTexCoord3d` (4420), `glTexCoord3dv` (4421), `glTexCoord3f` (4422), `glTexCoord3fv` (4423), `glTexCoord3i` (4424), `glTexCoord3iv` (4425), `glTexCoord3s` (4426), `glTexCoord3sv` (4427), `glTexCoord4d` (4428), `glTexCoord4dv` (4429), `glTexCoord4i` (4432), `glTexCoord4iv` (4433), `glTexCoord4s` (4434), `glTexCoord4sv` (4435) | `handle_glTexCoord_typed`; `src/09a8b-handlers-opengl.wat:945` |
| `glTexEnvfv` (4436), `glTexEnviv` (4437), `glTexParameteriv` (4443) | `handle_gl_texture_set`; `src/09a8b-handlers-opengl.wat:1645` |
| `glTexGend` (4438), `glTexGendv` (4439), `glTexGeniv` (4440) | `handle_glTexGen_typed`; `src/09a8b-handlers-opengl.wat:1254` |
| `glTexImage1D` (4441), `glTexSubImage1D` (4444) | `handle_gl_tex1d_upload`; `src/09a8b-handlers-opengl.wat:2071` |
| `glTranslated` (4445) | `handle_glTranslated`; `src/09a8b-handlers-opengl.wat:594` |
| `glVertex2iv` (4449), `glVertex2s` (4450), `glVertex2sv` (4451), `glVertex3dv` (4453), `glVertex3i` (4454), `glVertex3iv` (4455), `glVertex3s` (4456), `glVertex3sv` (4457), `glVertex4d` (4458), `glVertex4dv` (4459), `glVertex4i` (4462), `glVertex4iv` (4463), `glVertex4s` (4464), `glVertex4sv` (4465) | `handle_glVertex_typed`; `src/09a8b-handlers-opengl.wat:988` |
| `wglCopyContext` (4469) | `handle_wglCopyContext`; `src/09a8b-handlers-opengl.wat:886` |
| `wglCreateLayerContext` (4470) | `handle_wglCreateLayerContext`; `src/09a8b-handlers-opengl.wat:2` |
| `wglUseFontBitmapsA` (4539) | `handle_wglUseFontBitmapsA`; `src/09a8b-handlers-opengl.wat:140` |
| `wglUseFontOutlinesA` (4540) | `handle_wglUseFontOutlinesA`; `src/09a8bf-wgl-font.wat:296` |
| `wglDescribeLayerPlane` (4535) | `handle_wglDescribeLayerPlane`; `src/09a8b-handlers-opengl.wat:424` |
| `wglGetLayerPaletteEntries` (4536), `wglSetLayerPaletteEntries` (4537) | `handle_wgl_layer_palette_entries`; `src/09a8b-handlers-opengl.wat:431` |
| `wglRealizeLayerPalette` (4538) | `handle_wglRealizeLayerPalette`; `src/09a8b-handlers-opengl.wat:437` |
