# Core software SPHERE_MAP components (6208, 2026-12-14)

This repairs texture-coordinate generation for guest programs in the Windows 98
emulator. It uses an authored public-API PE and software rendering; no original
game, Windows reference, Wine, browser, GPU, remote box or performance run.

## Primary contract pinned before editing

| Khronos source | Bytes | SHA-256 |
| --- | --- | --- |
| [OpenGL 1.1 specification, §§2.10.3–2.10.4](https://registry.khronos.org/OpenGL/specs/gl/glspec11.pdf) | 1008818 | `85721255509652213e34a90b50e3557424f1f151f45892b78ef9485ec1330aa3` |
| [TexGen reference](https://registry.khronos.org/OpenGL-Refpages/gl2.1/xhtml/glTexGen.xml) | 41344 | `2ba68e113c2c785433202df310555afd4d5d73ede181d7f1a1385bc776714ad3` |

The GL1.1 specification controls this core operation. Each enabled component
uses its own generation mode; disabled components keep their explicit values.
For sphere mapping, normalize the eye-space position to u, transform the normal
to eye space n, and form r=u−2n(n·u). With
m=2√(rx²+ry²+(rz+1)²), S=rx/m+.5 and T=ry/m+.5. R/Q cannot use SPHERE_MAP.
Generation precedes the texture matrix and sampling's projective Q division.
Both existing multitexture units apply these same component rules; this adds
no extension, version, advertisement, packet field or encoder ABI.

## Repair and preserved behavior

The old ordinary geometry path selected sphere mapping only when both unit-0
enables and both modes matched. Its evaluator wrote both components. The
first authored S-only scene failed literal whole-frame RGBA on direct software
and the actual production RenderWorker before editing.

`gl_sw_sphere_components` reads each unit's authoritative draw-owned records.
`gl_sw_sphere_map` calls the unchanged reflection evaluator into private scratch,
then copies only the selected components into that unit's generated coordinates.
Both calls precede the respective texture matrix. Normal setup runs if either
unit needs any sphere component, including when lighting is disabled. The
context-free observer keeps its existing unit-0 state-word fallback, with the
same independent selection. Its obsolete S-only no-generation assertion is
updated in the existing test.

The reflection evaluator's entire function body is byte-identical, as are 173
other raster function bodies, including object/eye plane evaluation, lighting,
normal transformation, capture, context binding, snapshot and Worker packet
functions. Only the selector/wrapper, ordinary vertex call ordering and sphere
normal-setup selection change. No physical presenter or audio files change.

## Independent rendering coverage

The checked authored PE uses real GL/WGL imports, validated load_pe, bounded
stdcall calls on actual guest TID1 within supported1..16, import identity,
complete caller-stack/callee-saved registers, immutable code/input buffers,
span balance and readback guards. This does not claim all sixteen TIDs ran.

Sixty complete RGBA frames (7680 bytes) compare against literal expected buffers
before pixel counts and hashes. They match exactly between direct software and
the actual production Node `lib/d3d-render-worker.js` through Manager/Encoder.
Ordered ACKs, public mutation/readback fences, zero fallbacks, packet consumption,
resource destruction, Manager Stop, actual Worker exit, both EOFs and terminate
promise joins are required. No same-instance Worker simulation or pending-race
claim is used.

The examples independently pin reflection signs and nontrivial unit normals:
u=(.6,0,.8), n=(0,.6,.8) gives r=(.6,−.768,−.224) and m²=6.208. Rendered
tilts (.6,0,.8) and (0,.6,.8), negative eye Z, and a translated/rotated/nonuniform
modelview distinguish eye vectors and inverse-transpose normals. The literal
matrix T(.25,−.25,0)·Rz(90)·S(.5,2,.5) takes object normal (.3,1.6,0) to
unit eye normal (−.8,.6,0); geometry uses its separately authored inverse.
No zero reflection denominator is used as a pixel oracle.

Coverage includes S-only, T-only, paired, disabled and mixed OBJECT/EYE/explicit
components, generated R/Q, noncommuting projective texture matrices, both units
individually and together, disabled stages, unit1-only normal setup, contexts,
texture attributes, both list compilation modes, actual client normal/coordinate
arrays followed by source mutation, queued mode/enable/normal changes, retained
frames and texture-name reuse. All six base formats under ADD/MODULATE/REPLACE,
lighting emission, BGRA, original packed pixels, 1D/2D, linear filtering and
minified mip1 pass through the same component path.

The full original 6196 eye (60 frames), 6192 object (172 frames) and 6180
environment controls (123 frames) are retained for byte comparisons on both
routes. Ten compiled semantic mutants fail literal rendering: no generation,
paired-only selection, ignored enables, overwriting both components, aliased
unit records, missing unit1 generation, missing normal setup, wrong reflection
sign, wrong normal-matrix stride and generation after the texture matrix.
Compiler/parser authoring failures are retained and are not counted as pixel
mutants. A separate six-scene paired-only selector runs the same saved PE on
the actual reverted old module and final module, both direct and actual Worker.
All four 768-byte buffers match exactly after literal validation, including
tilts, negative eye Z, normalization and the nonuniform inverse-transpose case.
The selector is retained as a small run-local source hook; the tracked fixture
and PE are unchanged.

Actual whole-owned-hunk reversion restores raster SHA
`f7260acb85a2bb5af81ce61292d3505c150ef4695ef62cad14917e9b652b7a58`.
The same saved authored PE fails its S-only literal on both routes. Exact
restoration to
`bc556bef6c9397ab2602a93eb429369e316830f0e77062b5444af2eaa48091a5`
restores all 60 frames on both routes, byte-identical to their pre-reversion
buffers. The run records focused GL gates, the standard flocked build,
separately retained compiler facts and publication outcome. The first standard
build stops at the peer-owned host-audio lifetime-review census and cancels
compilation; that failure is preserved without editing foreign review files.
After the peer supplies a separate producer-review companion, the exact
standard build passes (compiler peak 336.3 MB, no gate or flag changes).
After peer 6212 closes its separate audio descriptor-copy fix, the complete GL
sweep and standard build run again at the replacement CLOSED hashes; this
last build reports compiler peak 329.9 MB. Earlier input pins and outputs are
retained separately. No audio code changes in this task.
The retained module is 2844087 bytes, SHA-256
`1c74b3da3809e43911e3efbf6e0e8d76e8b848b72b9475dc81c97a083bac1e70`;
all 160 compiler inputs match the recorded final files. Compiler, own-source,
closed peer-production and module pins precede final execution.
All 77 final GL gate commands pass, including the ten artifact preparation
commands, together with the separate load_pe caller check. The full baseline
controls match on both routes. The final sweep covers packed/BGRA, 1D/2D,
mip/filter state, normal/light parameters, snapshots, attrib/list/array state
and Worker lifecycle.

## Separate existing limitations

An initial constant-T mip scene failed its spec-derived mip1 expectation.
`gl_sw_mip_select` estimates minification from texture-coordinate triangle area;
a rank-one map has zero determinant even when its S derivative is large. This
independent LOD approximation gap remains unchanged. The passing mip scene uses
mixed sphere S and object-linear T with two varying coordinates. Its first
failure is retained, not relabeled a successful mip test.

The existing sphere evaluator always normalizes the transformed normal, even
when GL_NORMALIZE is disabled. GL1.1 describes normal normalization as state
controlled. This source-proven policy is unchanged by the component repair;
nonunit and nonuniform examples requiring normalization enable GL_NORMALIZE.
Unit normals and already-unit transformed normals avoid asserting that policy
as a new spec oracle. The evaluator's existing small-denominator fallback also
remains unchanged; no undefined-zero-denominator expectation is introduced.

Run with Node24 and a built module:

```
node test/test-gl-sphere-component-6208.cjs build/wine-assembly.wasm
GL6208_DIRECT=1 node test/test-gl-sphere-component-6208.cjs build/wine-assembly.wasm
```

Evidence: `scratch/runs/gl-sphere-component-texgen-20261214T6208/`.
Exclusive native-owned-command/native-supervise scopes have fixed deadlines,
resource admission, actual outer close/both EOF and exact PID/start cleanup.
Runtime Node/JS/WASM identities and compiler inputs are retained; final pins
precede final execution. Git plus owned patches provide source recovery, and
unique modules use bounded gzip with length/hash roundtrip verification.
First authoring/compilation/audit failures remain documented. The shared
checkout includes foreign WIP; no clean-module, CI, Windows, GPU, full-host Stop,
proprietary-player, original-game or performance claim follows. All frozen and
parked work, exact cleanup paths, and 23 Windows oracle files remain untouched.
No box is created: ID/state/expiry/create/delete/stop receipt/watchdog are null.
The sealed result.json records final gates and the one strict publication attempt.
