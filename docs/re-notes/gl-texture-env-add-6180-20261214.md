# Original EXT_texture_env_add (6180, 2026-12-14)

Implemented the original GL_EXT_texture_env_add texture environment on the
existing OpenGL 1.1 direct software and actual production Node render Worker
paths. This is emulator graphics compatibility work. No original game,
browser, Chrome, remote box, Windows reference, GPU or performance run is used.

## Primary specification and equations

Pinned before state policy or implementation edits:
[Khronos original EXT_texture_env_add, extension 185, revision 1.7](https://registry.khronos.org/OpenGL/extensions/EXT/EXT_texture_env_add.txt),
3757 bytes, SHA-256
`e29b6c1ad980a49c712270ebadf5c6250c77b21445949bcbb6f8e6382320da6b`.
The original bytes and URL/time/hash receipt live in the run directory.
The later revision explicitly supplies saturation in table 3.11. With incoming
fragment color C and alpha A, texture channels T, and S(x)=min(1,x):

| Base format | Result RGB | Result alpha |
| --- | --- | --- |
| ALPHA | C | A × texture alpha |
| LUMINANCE | S(C + luminance) | A |
| LUMINANCE_ALPHA | S(C + luminance) | A × texture alpha |
| INTENSITY | S(C + intensity) | S(A + intensity) |
| RGB | S(C + texture RGB) | A |
| RGBA | S(C + texture RGB) | A × texture alpha |

ADD (0x104) is accepted by all four public TexEnv forms. It introduces no
procedure, combine state, framebuffer blend equation or version change.
GL_VERSION stays 1.1 Wine-Assembly; no GL_COMBINE or GL1.2 token is admitted.

## Implementation and transport

The actual authoritative public state lives in
`09a8b-handlers-opengl.wat`, rather than the older raster observer mode flags.
`gl_texture_enum_valid` adds exactly ADD. Existing validation still rejects
invalid target/pname/mode and Begin/End atomically. The existing per-context,
per-active-unit environment words feed queries, server texture attributes,
display-list capture/playback and draw snapshots without a new state field.

`gl_texture_combine` implements ADD for every base format. Sampling and
internal-format selection happen first; RGB saturates independently at the
texture stage, and alpha follows the table above. Existing eight-bit raster
quantization rounds the alpha product by (a*b+127)/255. INTENSITY uses its
stored intensity for alpha. Other modes retain their existing code and exact
byte behavior. Disabled/untextured stages pass their incoming fragment.
Lighting-derived primary reaches ADD through the same vertex-color path.

`gl_texture_capture` already owns two full mode/color records and two base
formats. The raster requests its semantic combine opcode instead of collapsing
these into old REPLACE/MODULATE flags. `gl_sw_worker_try` copies all 48 bytes
into the draw packet at +1480; `gl_sw_worker_draw` binds that immutable copy.
No packet word or capability bit is added and no encoder/raster/Worker
production change is necessary. Unit 1 combines after the saturated unit 0.
The real Worker entry is `lib/d3d-render-worker.js`, through RenderWorker.Manager
and a production legacy/software endpoint, not an assumed filename.

The complete extension string exceeds the old 96-byte fixed storage tail.
Its one public selector in `handle_gpu_api` now uses a compiler-interned
literal; the obsolete fixed extension payload is removed from `01-header.wat`.
Other version/vendor/renderer pointers retain their existing storage.

## Independent public validation

`test/test-gl-texture-env-add-6180.cjs` authors a checked PE32 with real imports
and executes bounded stdcall calls on main guest TID 1. It checks load_pe,
import identities, complete stack/callee-saved registers, code/input guards,
query/readback guards and guest span balance. No original executable is used.
The supported guest identity range remains 1..16; this fixture does not claim
execution on all sixteen guest threads.

Independent normalized equations use literal asymmetric RGBA arrays and
separately asserted literal ALPHA/RGBA/INTENSITY rails. Whole RGBA buffers,
pixel counts and guards are compared before hashes. Coverage includes all
six base formats and every accepted core internal format; zero/full/gray and
asymmetric primary colors; exact/below/above saturation; mixed and zero/full
alpha; 1D/2D and subimages; selected mip level; nearest/linear midpoint;
BGRA and original packed input; supported sphere-map texgen; lighting emission;
unit 0/unit 1 with different modes and disabled stages; active-unit/context
isolation; texture-bit restoration; COMPILE and COMPILE_AND_EXECUTE including
vector value capture; invalid enums/targets/pnames and Begin errors; retained
frames; deletion/name reuse; and ADD followed by REPLACE before readback.
Legacy MODULATE/BLEND/REPLACE cover all six base formats; DECAL covers its
defined RGB/RGBA pairs, for twenty independently checked legacy scenes.

Direct and actual production Node render Worker frames must be byte identical.
Worker observations require real ordered ACKs, mutation/readback fences, no
fallback, all packet slots consumed, public resource cleanup, Manager Stop,
actual Worker exit, both output EOFs and terminate-promise joins. Memory stays
referenced until those joins and native process close. No held-consumer race,
pending-at-delete claim, full-host Stop or browser qualification follows.

The first authored run omitted its black-background constant and failed before
the first framebuffer comparison; its complete failure scope is retained.
An expanded OBJECT_LINEAR texgen probe then exposed a preexisting rendering
gap: the software raster implements sphere mapping, while object/eye plane
state is queryable. That failed probe is retained and object-linear rendering
is not qualified by this task. Existing sphere-map interaction passes. This
does not block ADD's six base-format environment equations.

Nine compiled semantic mutants and six input controls fail their intended
checks. Whole-owned-hunk reversion makes the same saved PE report ADD
INVALID_ENUM, omit the extension, and fail the literal framebuffer expectation
on both paths. Restoring the exact source SHA restores the complete passing
frames. All twenty legacy scenes are byte identical before and after on both
paths. Forty-five focused regression commands, checked-load-PE caller checks
and the final flocked build pass. All 106 native scopes close with both EOFs;
all thirty actual Workers exit and join termination. Publication outcomes
are recorded in result.json, written last. Runtime code and the Node
binary are hashed before execution; actual compiler inputs, inherited shared
WIP and unique modules are retained. Git plus owned binary diffs/new-file
patches provide source recovery. Evidence modules/logs use bounded gzip with
SHA/length roundtrip verification. There is no clean-module or CI claim.

Run with Node24 and a built module:

```
node test/test-gl-texture-env-add-6180.cjs build/wine-assembly.wasm
GL6180_DIRECT=1 node test/test-gl-texture-env-add-6180.cjs build/wine-assembly.wasm
```

Evidence: `scratch/runs/gl-texture-env-add-20261214T6180/`.
All frozen/parked tasks, rejected continuations and exact cleanup paths remain
untouched. The 23 Win98 oracles are unchanged. No box is created: box ID,
state, expiry, creation/deletion times, stop receipt and watchdog are null.
