# Core software EYE_LINEAR texgen (6196, 2026-12-14)

This repairs ordinary textured geometry in the Windows 98 emulator's software
OpenGL renderer. No original game, browser, Chrome, remote box, GPU, Windows
reference, Wine or performance run is used. Completed OBJECT_LINEAR6192 is the
preserved baseline, local commit `054c22463901f009b287a982f9d64b3c4131d122`.

## Primary contract pinned before production edits

| Khronos source | Bytes | SHA-256 |
| --- | --- | --- |
| [OpenGL 1.1 specification, §2.10.4](https://registry.khronos.org/OpenGL/specs/gl/glspec11.pdf) | 1008818 | `85721255509652213e34a90b50e3557424f1f151f45892b78ef9485ec1330aa3` |
| [TexGen reference](https://registry.khronos.org/OpenGL-Refpages/gl2.1/xhtml/glTexGen.xml) | 41344 | `2ba68e113c2c785433202df310555afd4d5d73ede181d7f1a1385bc776714ad3` |

The GL1.1 specification is authoritative. In its row-plane notation,
`p' = p * inverse(M_set)` and `g = p' dot vertex_eye`. With column vectors,
this is `p' = inverse(transpose(M_set)) * p`, followed independently by
`vertex_eye = M_draw * vertex_object`. These are homogeneous four-component
operations; neither operand is divided by w. Disabled components keep their
explicit coordinates. The texture matrix follows generation, and the resulting
Q is divided per fragment during sampling. The setter's modelview can differ
from the draw's modelview.

The current matrix layout stores column-major f32 values. Existing
`gl_raster_eye_plane` constructs rows from contiguous matrix columns and solves
`transpose(M_set) * p' = p` with pivoted f64 elimination. This is already the
specified capture, including translation and non-affine fourth rows. Typed
adapters lower numeric values into the same owned vector command, and list
execution performs capture at execution time. No setter, inverse, matrix,
query, encoder or state production change is needed. Singular or poorly
conditioned matrices have undefined/inaccurate generated results under the
specification. The test checks error and guard discipline for singular capture,
then overwrites it; it does not invent a stable coefficient or pixel oracle.

## Proven gap and repair

The first authored checked PE failed the literal default-eye-plane frame on
both direct software and the actual production Node renderWorker before edits.
Queried coefficients were already correct. The ordinary geometry path had an
OBJECT_LINEAR evaluator and the older sphere evaluator, but no EYE_LINEAR
evaluation.

`gl_sw_eye_linear` evaluates each enabled EYE_LINEAR S/T/R/Q component against
the homogeneous draw-time eye vertex and its already captured EYE_PLANE.
`gl_sw_xform_vertex` calls it on each unit before the existing texture-matrix
and projective pipeline. It consumes 6192's authoritative draw-owned records:
live context records for direct software and the immutable packet copy for
the renderWorker. There is no second state store, private renderer fork,
packet extension, capability advertisement, version change or GPU fallback.

OBJECT_LINEAR's function body, sphere evaluators and 6192's context binding,
packet capture and Worker draw bodies are byte-identical to the baseline.
The 6192 test companion defines a formerly unqualified eye-mode control with
an explicit constant EYE_PLANE; all original expected OBJECT buffers remain
unchanged. Its full original 172 frames / 22016 bytes match on both routes.

## Independent public validation

The new test authors a PE32 with real public GL/WGL imports, checks load_pe,
and executes bounded stdcall calls on guest TID1 within supported1..16.
It checks imported identities, full caller stack and callee-saved registers,
immutable code/input buffers, query/readback guards and guest span balance.
The imported PE is retained and checked byte for byte for causal reruns.

Sixty whole RGBA frames / 7680 bytes match between direct software and the
actual production Node renderWorker. Whole buffers, guards and pixel counts
are checked before hashes. Coordinates, inverse examples and texel selections
are independent literals; no renderer matrix helper or returned coordinates
produce the oracle. Coverage includes default/captured identity planes,
nonidentity capture followed by changed draw modelview, translated/rotated/
nonuniform scaled matrices, a non-affine fourth row, perspective projection,
object w2 and distinct eye w, all four generated components, disabled explicit
axes, mixed OBJECT/EYE modes, generated variable Q, noncommuting texture
matrices, both units and contexts, matrix stacks, texture attributes, lists
in both compilation modes and client-value capture, typed setters/queries,
and atomic enum/pname/mode/Begin errors.

Generation feeds1D/2D, mip selection, nearest/linear centers and midpoint,
all six base formats under ADD/MODULATE/REPLACE, BGRA and original packed input.
Queued draws change captured planes, modelview and generation mode without
an intervening Finish. Actual ordered ACKs, public fences, zero fallback,
resource destruction, Manager Stop, Worker exit, both EOFs and terminate joins
are checked; no pending-consumer race is assumed.

Ten compiled semantic mutants fail literal rendering: missing generation,
implicit eye w1, ignored enables, aliased units, object/eye confusion,
missing setter capture, transposed capture, stale context binding, frozen
queued plane snapshots and generation after the texture matrix. The two
capture mutants run with the query-value oracle disabled so their failures
must come from independent framebuffer comparisons.

The focused sweep passes59 GL commands, including prepared-module commands,
plus the checked-load-PE caller gate. It covers matrix/texgen/state/raster/
pixel/GLU/multitexture/list/attrib/encoder/lifecycle, and5744/5788/6152/6160/
6168/6180/6192 through both applicable routes. Actual whole-owned-hunk
reversion, exact restoration, final build, final shared-module identities,
closure and the single normal publication attempt are recorded in result.json.
The author performs all validation and publication in this task.

Actual whole-owned-hunk reversion restores raster SHA
`facdb79378d3ca30b7731f234d8015366ccc1a692b2f41a77363325991450e14`.
The same saved PE fails its default-eye literal on both routes. Exact restoration
to `f7260acb85a2bb5af81ce61292d3505c150ef4695ef62cad14917e9b652b7a58`
restores all60 frames on both routes; complete6192 and6180 control buffers are
byte-identical across old and restored modules on each route.

The final standard flocked build passes, with module SHA
`0aec72ddb42358d24396336abb225b69e9bec55e244cfe8064c62b80dcb4fd82`
(2843743 bytes) and160 compiler inputs. Both routes pass the60-frame fixture
on that module. The only compiler-input difference from the earlier tested
shared module is the peer-owned audio handler; the GL source hashes are unchanged.
Final compiler/own-source/module pins precede final execution. Earlier compiler
facts were retained after early executions; their effective JS/Node and actual
module identities were pinned before those executions. This distinction is
retained in the evidence rather than claiming stronger initial provenance.

Run with Node24 and a built module:

```
node test/test-gl-eye-linear-texgen-6196.cjs build/wine-assembly.wasm
GL6196_DIRECT=1 node test/test-gl-eye-linear-texgen-6196.cjs build/wine-assembly.wasm
```

Evidence: `scratch/runs/gl-eye-linear-texgen-20261214T6196/`.
Native scopes use exclusive maintained supervision and fixed deadlines;
actual close/both EOF, exact PID/start absence, Worker joins, memory retirement
and released weighted slots are required. Effective JS/JSON/native inputs and
the Node executable are pinned before execution. Compiler input hashes and
shared WIP are recorded, with final compiler/module pins before final execution.
Git plus relevant binary diffs/new-file patches provide source recovery;
unique modules use bounded gzip with SHA/length verification. One75 admission
WAIT occurred before a guest or native scope was created; it is not a runtime
attempt. Read-only function-audit fixture mistakes are retained separately.

There is no CI, Windows, GPU, browser, original-game, remote, performance,
clean-module, held-consumer race or full host-retirement claim. All rejected
continuations, parked originals, exact cleanup paths, foreign WIP, physical
zzz files and23 Win98 oracles are untouched. No box is created: box ID/state/
expiry/create/delete/stop receipt/watchdog are all null.
