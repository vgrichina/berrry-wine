# OpenGL draw-time stencil write-mask transitions — 2026-12-04

This Windows 98 emulator compatibility case checks stored stencil values across
actual draws. No production defect reproduced; production remains read-only.

Contract: Microsoft documents that [glStencilMask](https://learn.microsoft.com/en-us/windows/win32/opengl/glstencilmask)
protects bits whose write-mask bit is zero, [glStencilOp](https://learn.microsoft.com/en-us/windows/win32/opengl/glstencilop)
REPLACE uses the reference, and [glStencilFunc](https://learn.microsoft.com/en-us/windows/win32/opengl/glstencilfunc)
EQUAL compares the masked reference and stored value. Depth testing is disabled,
so the passing stencil action applies without a depth test.

Existing coverage inspected before editing:

- `test/test-opengl-stencil.js` checks an internal encoder one-point masked
  REPLACE and reads the private stencil attachment, plus a broad operation suite.
- `test/test-gl-stencil-write-mask-clear-1408.js` checks public masked clears;
  its observation draws use KEEP throughout.
- `test/test-d3d9-stencil-reference-transition-1417.js` checks a different public
  COM API and reference transitions.
- Public raster-pixel/color-mask suites and GPS stencil suites do not supply
  this public x86 temporal primitive-write-mask sequence with literal full images.

The only new executable case is
`node test/test-gl-stencil-write-mask-transition-1433.js` (optional existing module
path as the first argument). It uses the existing public PE fixture and resolves
exports with LoadLibraryA/GetProcAddress. It has no test-only WAT or internal GL
state setters. The existing owned-host mode query selects WAT software rendering;
any unexpected GL host batch fails.

One 4×2 window/context receives one initial full-mask stencil clear to `aa`.
Each row then has these exact stored values:

| Primitive draw | Write mask / reference | Columns after draw |
| --- | --- | --- |
| Middle two columns | `0f / 05` | `aa a5 a5 aa` |
| Right two columns | `f0 / 30` | `aa a5 35 3a` |
| Middle two columns, original mask restored | `0f / 09` | `aa a9 39 3a` |
| Left column, all bits restored | `ff / c7` | `c7 a9 39 3a` |

Writes disable color output. Independent full-window EQUAL/KEEP color draws
reveal stored values, including rejection of raw `05` after masked REPLACE and
rejection of overwritten `aa` after full-mask restoration. Intermediate clears
affect color only. Six fixed literal 32-byte RGBA expectations compare every
pixel and channel; no expected image derives from renderer output or private
stencil memory. Different colors distinguish all four final column values.

Every public call checks bounded x86 return, stdcall ESP cleanup, preserved
EBX/ESI/EDI/EBP, the full 4096-byte caller stack, all immutable input/code
allocations and guards, and released guest spans. Integer outputs and RGBA
readbacks compare the complete allocation including both perimeter guards.
Finally cleanup unbinds and verifies current context/DC, deletes the context,
releases the DC, destroys and checks the window, unloads DLLs, and frees every
guest allocation. Span overflow must remain zero.

Evidence: `scratch/runs/20261204-refill-1433-gl-stencil-write-mask-transition/`.
The first run passed 199 public calls, all six images, guards, ABI and cleanup
using module SHA-256
`945c15bf374bb0d846d064b6fa4276eee88d77c87ace43790b45c68e3403bbdb`.
The existing clear-mask control passed 133 calls and four full images on that
module. `flock /tmp/wine-build.lock bash tools/build.sh` passed all gates. The
post-build repeat passed the same 199 calls and six images on the same module.
All four supervised scopes exited zero with `leaked:false`; final receipts are
recorded in `result.json`. Disk monitoring is sampled and does not establish a
continuous whole-fleet free-space guarantee.

Limits: synthetic tiny software-rendered public guest case; no game,
browser/WebGL/GPS executor, threaded rendering, other stencil operations, or
real Windows reference run is claimed. No Wine reference, media/module/source
copies, performance measurement, or benchmark box. Boat ID, state, expiry,
create time and stop receipt are all null. Foreign shared-tree WIP is preserved.
