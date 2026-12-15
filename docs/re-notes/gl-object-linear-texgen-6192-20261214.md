# Core OBJECT_LINEAR software texgen (6192, 2026-12-14)

This fixes the retained6180 software rendering gap in the Windows98 emulator.
No capability advertisement or GL version changes. No original game, browser,
GPU, Windows reference, remote execution or performance measurement is used.

## Primary contract

Pinned before production edits:

| Official Khronos source | Bytes | SHA-256 |
| --- | --- | --- |
| [OpenGL1.1 specification, §§2.10.2–2.10.4](https://registry.khronos.org/OpenGL/specs/gl/glspec11.pdf) | 1008818 | `85721255509652213e34a90b50e3557424f1f151f45892b78ef9485ec1330aa3` |
| [TexGen reference page](https://registry.khronos.org/OpenGL-Refpages/gl2.1/xhtml/glTexGen.xml) | 41344 | `2ba68e113c2c785433202df310555afd4d5d73ede181d7f1a1385bc776714ad3` |

The GL1.1 specification is authoritative for this core operation; the later
reference page is supporting documentation. For each enabled OBJECT_LINEAR
coordinate, g=px*x+py*y+pz*z+pw*w using the homogeneous object vertex. Each
axis owns its four OBJECT_PLANE coefficients. Those coefficients are stored
unchanged when set. Modelview does not transform either operand of this dot
product. EYE_PLANE instead uses the inverse modelview at setter execution;
that existing state policy is separate and unchanged here. Disabled axes
retain their current explicit coordinates. The texture matrix follows
coordinate generation; projective sampling uses its resulting Q.

## Existing state and targeted repair

Public TexGen validation/adapters already work. The authoritative state is
in the context's two 148-byte records at its named texgen offsets, shared by
queries, typed setters, display lists and server texture attributes. A vector
list captures its input coefficients, rather than a mutable client pointer.
No parser, handler, state or encoder production change is needed.

The software vertex path previously only generated the existing paired sphere
map. `gl_sw_object_linear` now applies enabled OBJECT_LINEAR components on
both units before the existing texture matrix/Q pipeline. It reads object w
from the packed vertex's homogeneous position field, rather than the adjacent
color field or an implicit1. Other-mode and disabled components remain as
previously supplied. Sphere mapping and existing eye-linear rendering policy
are preserved; this is not a broad EYE_LINEAR repair.

`gl_sw_consume_selected` binds the current context's authoritative records.
The real software Worker previously lacked those records. `gl_sw_worker_try`
now appends their296 bytes to its snapshot (3028 bytes total), and
`gl_sw_worker_draw` binds the immutable packet copy. Existing generic transport
already copies the declared descriptor length. No JS transport, GPU fallback,
private legacy renderer branch or new capability bit is introduced.

## Public rendering evidence

Before production editing, the retained6180 constant-plane scene reproduced
its exact literal RGBA discrepancy on direct software and the actual production
Node render Worker. The authored PE matches retained `fixture-expanded.exe`:
SHA-256 `a55c79ef144acea628c2e07b5f685510c8698f05bc13d73bba17ab0dfbb6b79a`.
The two constant planes (.25,.75) must select the asymmetric bottom-left texel;
the old path instead samples explicit varying coordinates.

The new checked PE imports real public GL/WGL entrypoints and executes bounded
x86 stdcall calls on guest TID1, within supported1..16. It checks load_pe,
import identities, complete stack/callee-saved registers, immutable code/input
buffers, output guards and guest span balance. Expected coordinates and texel
selections are authored independently from literal geometry and GL equations.
Public queries accompany pixel checks and are not treated as rendering proof.

Whole RGBA buffers and guards, then pixel counts, precede frame hashes.
Coverage includes constant/x/y/z/w/negative/scaled-bias object planes,
translated/rotated/scaled modelview, homogeneous w2, generated R/Q and a
noncommuting texture matrix, disabled explicit axes, typed float/int/double
planes and scalar modes, texture attributes, both list modes/value capture,
Begin/End/enum negatives and atomic state, per-context and per-unit planes,
disabled units, retained frames and texture deletion/name reuse. Generation
also feeds1D/2D, minified mip1, nearest/linear centers and midpoint, all six
base formats under ADD/MODULATE/REPLACE, RGB/BGR/BGRA and original packed input.

The final fixture produces172 complete frames (22016 RGBA bytes), identical
on direct software and the actual production Node Worker. Eight source
mutants fail literal pixels: ignored plane, implicit homogeneous1, ignored
enable, eye-space operands, generation after texture matrix, aliased units,
stale context binding and stale queued plane. The focused sweep has55 GL
commands plus the checked-load-PE caller gate; preparation commands are
included in that count.

Actual whole-owned-production-patch reversion restored the initial raster
SHA `51cbe6896cc3c35c3742e4d724f9f2195361598221a1c5d08493893d4d6c314b`.
The same saved PE failed its constant-plane literal on both routes. Restoring
the exact final raster SHA
`facdb79378d3ca30b7731f234d8015366ccc1a692b2f41a77363325991450e14`
made that PE pass both routes. All existing6180 non-OBJECT_LINEAR frames,
including sphere and explicit-coordinate controls, are byte-identical between
the old and restored modules on each route.

The final standard flocked build passes, matching tested module SHA-256
`425bfcc65bdbeeded7a6402344edf4478d47fcd349e96002f97a576d6af5ef07`
(2843433 bytes) and all recorded compiler-input hashes. Closure audit passes
for93 native/outer scopes,17 actual Workers and398 PID observations: actual
close/both EOF, Worker exit/terminate joins, no surviving owned PID identity,
and released weighted slots. These counts include retained failures and
expected mutant/reversion failures.

Queued plane/mode changes occur between actual draws without an intervening
Finish. The fixture checks actual ordered ACKs, public mutation/readback
fences, zero fallback, resource destruction, Manager Stop, actual Worker exit,
both Worker EOFs and terminate-promise join. It assumes no pending race.
Memory remains referenced through those joins and native process close.
This does not qualify full host/browser/audio retirement.

Run with Node24 and a built module:

```
node test/test-gl-object-linear-texgen-6192.cjs build/wine-assembly.wasm
GL6192_DIRECT=1 node test/test-gl-object-linear-texgen-6192.cjs build/wine-assembly.wasm
```

`GL6192_RETAINED_ONLY=1` retains the exact earlier PE/import contract and
constant-plane RED witness. `GL6192_OBJECT_ONLY=1` selects the independent new
object scenes. Optional PE/readback destinations never read retained runs
from tracked tests. Source mutant, whole-owned-hunk reversion, focused gate,
final build and publication outcomes are sealed in result.json last.

Evidence: `scratch/runs/gl-object-linear-texgen-20261214T6192/`.
First failures remain retained, including the fresh-peer default-mode fixture
mistake. Native scopes use exclusive maintained supervision, fixed deadlines,
resource admission and weighted slots; actual close/both EOF and exact PID/start
absence are required. Runtime JS/JSON/native inputs and Node are pinned before
execution. Compiler inputs and inherited shared WIP are recorded. Recovery
uses Git plus owned patches and bounded gzip with SHA/length verification.
No clean-module, CI, Windows parity, GPU, performance or pending-race claim.
All parks/rejected continuations/exact cleanup paths and23 Win98 oracles are
untouched. No box is created: ID/state/expiry/create/delete/stop receipt and
watchdog are null. Publication and final closure details are in result.json.
