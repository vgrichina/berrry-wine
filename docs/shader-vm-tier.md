# Shader VM inline tier

The WAT software shader VM (`src/09ag-d3d-shader-vm.wat`) runs D3D vertex and
pixel shaders on the headless/Node path and in the browser's no-WebGL
fallback. Browsers with WebGL compile shaders to GLSL and never reach it.
Programs are decoded once into 64-byte packets (format in the file's header
comment). A context holds a 2x2 pixel quad (or four vertices) as SoA rows:
every register component is one `f32x4` of four lanes.

This note covers the inline tier in `$d3d_shader_vm_run`: what was measured,
what was built, and what was measured and not built.

## What the time was (Quake II, before)

Measured on the Quake II fixed window (`tools/perf-quake2-active.cjs`, batches
1006-1507, 225 presents) on an x86-64 box (Node 24, V8 13.6, normal tiering),
main `6e679a841`. Run `20261210T0430Z-shader-tier`.

- **Program mix.** These programs come from the D3D9 fixed-function path.
  One 20-packet program shape carries 94% of all shaded samples in the window,
  and the other three variants are the same shape with MUL for MOV. The shape
  is:
  - DEF ×2
  - TEXLD ×1
  - MOV/ADD/MUL ×7
  - MAX/MIN ×10, a saturate written as a pair after every step
- **Per pixel.** The window ran 1242M packets over 62.1M covered quads, about
  20 packets per quad.
- **Quake III.** The `+spmap q3dm1` window has the same shape: 20- and
  38-packet programs, with one TEXLD per stage.
- **The generic path per packet.**
  - `$d3d_shader_vm_component` is called once per written component.
  - That call goes through `$d3d_shader_vm_alu_fast`, then one
    `$d3d_shader_vm_source` per operand.
  - `$d3d_shader_vm_commit` then calls `$d3d_shader_vm_write` once per
    component.
  - For a full-mask binary op that is 4 + 4 + 8 + 1 + 4 = 21 calls, against
    about 8 vector loads, 4 vector ALU ops and 4 stores of actual work.
- **Self time by function**, from a V8 CPU profile of the window:

  | Function | Share |
  |---|---|
  | `$d3d_shader_vm_component` | 23.2% |
  | `$d3d_shader_vm_run` | 18.3% |
  | sampling (`sample_lod4`, `quad_plane_lod`, `texel4`) | 13.4% |
  | rasterizer step (`$d3d_software_step`) | 22.2% |

  The VM side therefore came to 55% of the window.
- **Swizzle, modifier and mask.** These are cheap here. Every swizzle is an
  identity or a broadcast, which is a shift-and-mask. One operand per program
  carries a modifier (a negate). Lanes and write masks are almost always full.
  The cost was the call structure around them, not the selects.

## What the tier is

It is a block at the top of the loop body of `$d3d_shader_vm_run`, ahead of
the generic `$special`/component path. The tier's code is gated by
`$d3d_vm_tier`, which the build sets to 1; setting it to 0 sends every packet
through the generic path. The test flips that switch, and an A/B can flip it
without a second build.

**ALU packets.** The tier takes MOV, ADD, SUB, MAD, MUL, MIN, MAX, DP3, DP4
and DEF, under two conditions:
- no coissue partner;
- no relative or VS2-remapped operand (modifier bits 8 and up clear).

Everything else goes to the generic path. For each taken packet it:
- decodes the operand slots, swizzles and modifiers into locals once;
- computes every written component in `v128` locals, using the same
  arithmetic in the same order;
- commits with a plain `v128.store` when the result flags are 0 and every
  lane is live. That is the same bits that `v128.bitselect` with an all-ones
  mask gives;
- otherwise calls the same `$d3d_shader_vm_write` the generic commit uses.

There is no function call per component or per operand. Modifier 1 (negate)
is inlined as `f32x4.neg`. Other modifiers call `$d3d_shader_vm_modify`,
which is now the single definition shared with `$d3d_shader_vm_source_row`.
All components are computed before any store, so destination-source aliasing
behaves exactly as before.

**TEXLD.** Component x still goes through `$d3d_shader_vm_component`, which
samples all four channels into the per-packet texld cache. When that call
filled the cache, the tier reads y, z and w straight from the cache rows,
under two conditions:
- core TEXLD (op 51);
- not projected. Projection applies only to a raw `t#` source on a stage with
  `bind_projection` set.

This skips three component calls that would only recompute the coordinates
before reading those same rows. A projected sample still takes the generic
calls, because it has to apply its validity mask.

The packet format, the op numbering and the context layout are unchanged. The
rasterizer (09ah) and the GPS path (09akg) read packet ops 60-72 and the depth
publish, and neither moved.

**Bit-exactness.** `test/test-d3d-shader-vm-tier.js` runs random programs on
two identical contexts, one with the tier and one without, and compares the
whole context byte for byte after every budget slice. The programs cover:
- swizzles, modifiers including relative and VS2 bits, write masks and
  result flags (saturate, floor, abs, shift);
- partial and helper lane masks, aliasing and coissue pairs;
- DEF;
- TEXLD over five formats, four address modes, two filters, projection 0/3/4
  and dependent reads, with q values of zero, infinity and NaN.

Two deliberate mutations were each caught: ignoring the result flags in the
fast store, and dropping the projection guard. The existing suites also pass
unchanged:

| Suite | Cases |
|---|---|
| `test-d3d-shader-vm` | 899 |
| `test-d3d-software-pipeline` | 375 |
| `-loop`, `-call`, `-address`, `-record-budget` | (all pass) |

Render targets of the Quake II and Quake III windows are byte-identical
between A and B.

## Results

**Setup.**
- Box: x86-64, 4 cores, Node 24.22.1 (V8 13.6).
- Measure: fixed windows, USER CPU seconds over the whole window.
- Arms: A is the base, `6e679a841`, module `bd223f3e…`. B is the tier,
  module `0d0a8e8a…`. A2 is a byte-identical copy of A, run as a third arm
  for the noise band.
- Order: alternating A, B, A2 per rep, in both normal tiering and eager
  TurboFan (`--optimized-wasm`).
- Each arm starts from its own build's boot snapshot at batch 1006 (Q2) or
  4801 (Q3).
- Run `20261210T0430Z-shader-tier`.

| Window | Tiering | A median | B median | B vs A | B paired per rep | A2 vs A (noise) |
|---|---|---|---|---|---|---|
| Quake II, 5 reps | normal | 96.5 s | 71.2 s | **-26.3%** | -23.5 … -29.9% | -4.3% (-5.9 … +6.2) |
| Quake II, 5 reps | eager | 99.0 s | 75.8 s | **-23.4%** | -11.7 … -28.8% | +3.2% (-7.7 … +8.8) |
| Quake III, 3 reps | normal | 106.2 s | 84.3 s | **-20.6%** | -18.4 … -29.5% | +1.6% (+0.5 … +3.2) |
| Quake III, 3 reps | eager | 102.5 s | 78.2 s | **-23.7%** | -23.3 … -30.3% | +2.5% (-8.3 … +2.5) |

Every run of a window produced the same render-target hash, across all arms
and both tiering modes: Quake II `952bf400…`, Quake III `af3f498c…`.

**Profile after (Quake II, normal tiering, B).**
- `$d3d_shader_vm_component` fell from 20.1 s to 4.7 s of self time. It now
  runs only the TEXLD x call and the rare generic packets.
- `$d3d_shader_vm_run` stayed at 15.6 s, and now holds the inlined ALU work.
- `$d3d_software_step`, the rasterizer, is the largest single function at
  28%.
- Sampling (`sample4`/`sample_lod4`, `texel4`, LOD `log2`) is about 8 s.

**Variant C, measured and not landed.** C dispatches on the op once per
packet instead of once per component, using a `br_table` to seven arms that
each run the four guarded components. It was compared against B, with a
byte-identical copy of B as the noise arm, over 5 reps on Quake II. The patch
is in the run folder.

| Tiering | B vs C | Noise arm (B copy vs B) |
|---|---|---|
| normal | -5.0% (per rep -8.0 … +7.4) | +1.5% (-10.1 … +19.1) |
| eager | +2.3% | -1.2% |

C is inside the noise in both modes, so B stays as it is. In V8 the
per-component `br_table` is a predictable jump on the same op four times
running, which explains why removing it buys nothing.

## Native code (x86-64, box)

Captured with `tools/wasm-native.js` (`OBJDUMP=/usr/bin/objdump`):
- SpiderMonkey 163.0b2 (Ion);
- V8 16.1.127 (d8, TurboFan).

The modules were A `bd223f3e…` and the final B `9a558a2a…`. The final B
differs from the measured `0d0a8e8a…` only by one unused `v128` local and a
comment. Node's V8 13.6 cannot print code, so the TurboFan listing comes
from a newer d8. The listings are in the run folder under
`box/native/*.txt.gz`.

`$d3d_shader_vm_run`, A → B:

| Engine | Code size | Call sites | Notes |
|---|---|---|---|
| V8 | 23.4 KB in B | 122 → 51 | |
| Ion | 10.7 KB in B | 51 → 81 | the new calls are the `$d3d_shader_vm_write` and `$d3d_shader_vm_modify` slow paths |

In both engines the full-mask path of a MAX packet is two loads, the
NaN-correct `maxps` pair plus its fixup (8 instructions), and a store. There
is no call on that path. TurboFan also inlines `$d3d_shader_vm_modify`.

What is still left in the code:
- **Ion** keeps the tier's `v128` temporaries in stack slots (`-0xa0(%rbp)`).
  Each component result is stored to the stack and reloaded once, so the
  values make an L1 round trip.
- **TurboFan** keeps the vectors in registers, but reloads the swizzle words
  from spill slots.
- **Both** spend about 8 instructions on each `f32x4.min`/`max`, the price of
  wasm NaN semantics.

These are the next levers if the VM is attacked again. A smaller dedicated
straight-line function would relieve the register pressure.

## Candidates not built

- **Wider batches (N quads per dispatch).** A context holds one quad, and
  three callers depend on that layout: 09ah `$d3d_software_step` (one
  context per covered quad, `memory.fill` of the temp span, helper mask), its
  vertex path, and 09akg. A 16-lane context changes every register offset
  those callers and the tests use. It also changes where texkill, early depth
  and helper lanes are decided, and that belongs to the rasterizer
  (raster-perf). After the tier, the per-packet loop head (cancellation load,
  budget, partner probe, PC/retired stores) is the part such batching would
  amortize. It is worth revisiting jointly with the rasterizer's quad loop.
- **Fused clamp pairs and DEF hoisting.** 10 of the 20 Quake packets are
  MAX/MIN saturate pairs. Fusing a pair saves one loop iteration, not a call,
  now that the tier has removed the calls. DEF re-runs per quad because the
  caller reuses the context. Skipping it would need proof that nothing else
  writes c8/c9, and that is not worth the risk for 2 packets in 20.
- **Relative gather.** Only vertex shaders use relative operands (bit 8).
  They do not appear in either Quake window, so the four-call per-lane gather
  stays on the generic path.
