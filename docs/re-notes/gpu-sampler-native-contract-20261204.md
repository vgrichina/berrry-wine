# Software GPU sampler → native descriptor contract, 2026-12-04

Bounded **no demonstrated defect** result for Windows-game emulator rendering
compatibility. Source and maintained tests were read only. No game, emulator,
WASM, browser, native rasterizer, download, worker or benchmark box was run.
Evidence: `scratch/runs/20261204-gpu-sampler-native-contract/`.

## Production path and ABI

`lib/gpu-stream-host.js` selects the local software Executor; the shared render
worker's software factory and the Node render-owner entry select the same
`lib/gpu-stream-software.js` Executor. These callers were inspected, not started.
The documented GPU-stream route serves Glide, D3DIM, GL and D3D8/9; D3D8/9 have
no retired neutral-queue fallback (`docs/js-libraries.md`). The D3D9 producer's
`$d9g_sampler` in `src/09akg-d3d9-gps.wat` independently emits min, mag, mip,
max_level, bias and an RGBA border word from guest sampler state. Its max level
also accounts for base LOD. That producer was inspected only; guest API emission
was not executed or proved by this task.

The stream decoder dispatches SAMPLER to `_sampler`; `_texture` attaches that
state to each bound texture; draw preparation passes the resulting textures to
actual `Device.bindTexture` in `lib/d3d9-software-backend.js`. The latter calls
`d3d_software_bind_texture_mips(context, stage, descriptor)` through its binding
closure. No alternate texture packer was substituted in the Node control.

Read-only native declarations establish the meaning of the 64-byte descriptor
(`src/09ag-d3d-shader-vm.wat`, header and binder; software forwarder in
`src/09ah-d3d-software.wat`):

| Byte offset | Meaning |
|---|---|
| 0, 4, 8, 12 | ABI=1, level count, level-table address, format |
| 16, 20, 24 | U address, V address, ARGB border |
| 28, 32, 36 | Independent min, mag, mip |
| 40, 44, 48 | f32 bias, absolute MAXMIPLEVEL, first resident level |
| 52, 56, 60 | Original width, height, flags (bit 0 = cube) |

Level entries are 16 bytes: pixels, width, height, pitch. Cube entries are
face-major (+X, -X, +Y, -Y, +Z, -Z). The native declaration requires square,
clamped cubes and each dimension halved independently, floored and bounded at
one. It documents bias then resident/MAXMIPLEVEL clamping, min/mag selection and
point-mip rounding. This is ABI/source interpretation, not native execution.

## Existing coverage used instead of duplicating its matrix

- `test/test-gpu-stream-software.js` runs the common `runD1` scenario with the
  actual software executor. Its `test/gpu-stream-webgl-scenario.js`
  `perspectiveMipCases` covers distinct/aliased images, nontrivial border
  channels, reversed min/mag, none/point/linear mip, bias and max_level. Shapes
  include 16×8, 15×7 and 9×5, full and truncated chains, with an independent
  per-sample LOD/color oracle. `runD1` invokes this generator around line 1093.
- The same scenario's cube generators cover six faces, independent samplers,
  mixed min/mag/mip, bias and max levels; the cube sampler fixtures use CLAMP
  already. They do not establish preservation of a non-clamp shared sampler
  when it is subsequently used for 2D.
- `test/test-d3d9-software-mips.js` directly covers square native implicit LOD,
  bias, maxMipLevel, trilinear blending and SetLOD residency. The broader
  `test/test-d3d9-software-backend.js` uses actual Device draws. D3D8/9 cube
  tests exercise guest texture/resource paths. These were inspected only.
- `test/test-gpu-stream-webgl-border-linear.js` already compares software and
  GL cases for border filtering, independent min/mag and mip/bias behavior.

These maintained suites require WASM and/or GL execution, forbidden here; none
was run. Their existence is coverage evidence, not a fresh passing result.

## Two tiny Node boundary controls

Run `node scratch/runs/20261204-gpu-sampler-native-contract/control.cjs` from
this checkout. The real producer fixture and decoder deliver SAMPLER, CREATE
and BIND to the real Executor. The control explicitly calls `_texture`, then
the actual Device constructor/allocator/bindTexture methods with a finite JS
memory/export stub. It bypasses shader/geometry preparation and dispatches the
native export name using the production binding convention. The stub returns
success to capture the call; it does not implement native validation or pixels.

1. A two-level 2×2 cube using a WRAP/BORDER shared sampler produces a cube
   descriptor with CLAMP/CLAMP and six face-major 2×2/1×1 level pairs.
2. Binding a two-level 3×1 2D image to that same sampler next produces
   WRAP/BORDER, 3×1 and 1×1 entries with pitches 12 and 4, and cube flag zero.

Both independently expect stream border `0x7b563412` to become native ARGB
`0x7b123456`, min=2, mag=1, mip=2, bias=-0.75 (`0xbf400000`), max=1,
firstResident=0. Both verify the original shared sampler object remains intact;
cube gets a separate object, 2D retains the shared one. All descriptor words
except the allocation-dependent table pointer are matched to literal expected
values. Raw descriptor hex and level entries are retained in
`observations.json`. Level selection itself is not executed by this control.

Final two controls PASS; allocations returned to zero, no timers or child
processes created. Initial fixture attempt had a CommonJS `exports` name
collision, corrected to `nativeExports`; its syntax-error log is retained.
There was no production failure, source fix, maintained regression churn or
build. Unsupported filters/anisotropy and intentional cube/RT restrictions were
not treated as compatibility defects. Prior COPY, retirement, shader lifetime
and parser-bounds work was not repeated.

## Recovery and limits

`pins-before.json` records exact Git HEAD, Node version and read-input SHA-256s;
the relevant binary Git diff preserves pre-existing foreign scenario WIP.
`audit.json` verifies all pinned bytes stayed unchanged and that reverse-checking
the retained relevant patch succeeds. Recover tracked inputs from recorded HEAD
plus `relevant-before.patch`, not from a source snapshot. The own note and
run-local control have new-file patches; final publication details and artifact
hashes are in the run's `result.json`, written last.

No concrete reachable compatibility defect was established. Native acceptance,
rasterized pixels, original-game behavior and performance are **UNKNOWN** here.
No box existed: ID, state, expiry, creation time and stop receipt are all null.
