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

## Chained packets (measured, not landed)

This variant was built and measured on main `b82fdb43b`, and it is not in the
tree. Its patch is in run `20261210T0725Z-shader-tier-chain`.

The variant carries one packet's result into the next packet without going
back to the loop head. It does this when the next packet meets all of these:

- It is a MOV..MAX (not DP3/DP4).
- Its operand a is the result just computed: same register, identity
  swizzle, no modifier.
- It uses the same write mask.
- Neither packet has result flags.
- Its other operands are plain and do not name the carried register.
- It has no coissue partner.
- There is budget left for it.

If the next packet writes the same register with the same masks, the first
result is never stored. Otherwise each packet stores exactly what it stored
before.

**Why it is exact.** Every operation is lane-wise. So the lanes a masked
commit would have kept from the old register are lanes whose results the next
masked commit throws away again. The retired count, budget, status and PC are
the same as when unchained.

**Census.** Adjacent op pairs and triples, weighted by shaded samples
(`tools/census.js` in the run):

| Window | MAX,MIN | MIN,MOV | MAX,MIN,MOV | Dispatches removed |
|---|---|---|---|---|
| Quake II | 25.0% of pairs | 20.0% | 20.0% of triples | 45.0% |
| Quake III | 24.2% | 20.7% | 20.7% | 44.7% |

The 20-packet program becomes 11 loop iterations, and the 38-packet program
becomes 21.

**Tests.** These landed, because they test the tier as it is. `test/test-d3d-shader-vm-tier.js` adds:

- 1500 chain-biased random programs, with near misses mixed in: wrong
  swizzle, a modifier on a, a different write mask, flags on either side,
  aliasing of the other operand, coissue partners, and 1–3 packet budgets.
- 200 MAX,MIN,MOV clamp programs.
- The seven real Quake II/III pixel programs on random inputs and textures.

With the variant built, three hand mutants of its conditions each fail the
test: dropping the alias check, the swizzle check, or the flags check.

**Result: no gain.** Measured on box `bx_k7k3p4yv` against main
`b82fdb43b` (A), with A2 a copy of A as the noise arm. The metric is USER CPU
over the fixed window, median per arm, in both tiering modes:

| Window | Tiering | A median | B vs A | A2 vs A |
|---|---|---|---|---|
| Quake II, 5 reps | normal | 39.7 s | +0.6% | +5.4% |
| Quake II, 5 reps | eager | 43.8 s | +4.8% | +4.4% |
| Quake III, 3 reps | normal | 52.5 s | -1.7% | -8.4% |
| Quake III, 3 reps | eager | 48.8 s | -0.1% | -2.4% |

The render-target hashes were identical in every run (Q2 `952bf400`, Q3
`af3f498c`).

**Native code.** Modules A `57ff9c84` and B `1f71b54c`. The second inlined
copy of the operand-apply code costs more than the loop head it skips:

- **V8 TurboFan:** `$d3d_shader_vm_run` grows from 23.4 KB to 26.6 KB, and
  frame-slot references from 591 to 672.
- **SpiderMonkey Ion:** the function grows from 10.7 KB to 14.0 KB, frame-slot
  references from 768 to 939, and calls from 81 to 93.

So cutting 45% of dispatches is worth nothing here. The loop head is about ten
instructions per packet. What remains per packet is operand fetch, the
arithmetic and the store, and the chain keeps every one of those. The next
step that could pay is a different execution shape, not fewer loop
iterations: a whole recognised program as one hand-written loop over many
quads (see below).

## Saturate fold (measured, not landed)

The fixed-function cascade saturates each stage result `r` as two packets:
`MAX r,r,k0` then `MIN r,r,k1`, where `k0` and `k1` are DEF'd constant
components holding exactly +0.0 and 1.0.

The variant (`scratch/runs/20261210T0725Z-shader-tier-chain/fold-variant.patch`)
added `$d3d_shader_vm_fold_saturate` at the end of
`$d3d_shader_vm_compile_profile`. When the packet before such a pair is a
plain MOV..MAX writing `r` with no flags, it sets that packet's saturate flag
and deletes the pair.

`$d3d_shader_vm_write` saturates as `min(max(v, +0), 1)` with the same
operand order, so the result is identical, NaN and -0 included. The tier
inlines the saturate-only commit for full lanes.

The fold leaves a pair alone when any of these holds:

- The program has a flow or typed-uniform packet (60..72, which carry packet
  indices).
- A packet has a coissue partner.
- Either operand has a modifier.
- The write masks differ.
- The swizzle on `r` is not the identity.
- The constant is written by anything other than its single flag-free DEF.
- The bit pattern is not exactly +0.0 or 1.0.

Fewer packets retire, and nothing else observable changes. `$d3d_vm_fold`
set to 0 skips the pass.

**Effect on the Quake programs.** The pairs after a TEXLD and after the input
clamp (±1 rather than 0/1) stay. The pairs after MOV/MUL/ADD fold: the
20-packet Quake II program becomes 14 packets.

**Tests (in the variant).** The tier test, extended, ran:

- 2000 random fold candidates with near misses: -0, 1±ulp, flagged DEF, a
  second writer of the constant, other masks, swizzles and modifiers, flags
  on the op, coissue.
- The seven real Quake programs, each folded and unfolded, run to completion
  on the same inputs and compared register for register.

Each of four hand mutants fails the test: no constant-bits check, no modifier
check, no op-flags check, no single-writer check.

**Results (box, x86-64, Node V8, fixed windows).** Module A 4b360b9e, B f2998fa4. Frames were identical
(Quake II 952bf400, Quake III af3f498c). All 11 shader-VM, pipeline and
fixed-function suites passed, and 14 more compiler-dependent tests passed on
the laptop. But the fold does not pay in the games.

| Measure | B (fold) vs A | A2 (noise) vs A |
|---|---|---|
| VM alone, 200k quads, 7 Quake programs (ns/quad) | -16.6% .. -22.4% | — |
| Quake II user CPU, normal tiering, 5 reps | +2.81% | +3.54% |
| Quake II user CPU, eager TurboFan, 5 reps | -6.40% | -7.28% |
| Quake III user CPU, normal, 3 reps | +6.46% | +2.29% |
| Quake III user CPU, eager, 3 reps | +3.78% | -3.06% |
| Quake II `instructions:u`, normal, 3 reps (mean) | +1.92% | +0.25% |
| Quake II `instructions:u`, eager, 3 reps (mean) | +0.57% | +0.52% |

Instruction counts are the low-noise measure here, and they say neutral
(eager) to worse (normal). The VM's ALU packets are no longer where the
frame goes once the tier runs them inline: MAX/MIN are a load, one SIMD op
and a store each. Sampling, setup and the rasterizer dominate. Natively the
inlined saturate commit grows `$d3d_shader_vm_run` (SpiderMonkey listing 2517
-> 2883 lines, V8 5689 -> 5991). So the fold stays a patch, and the tier test
keeps only the parts that do not need it: dependent runs, clamp programs and
the real Quake programs.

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
  now that the tier has removed the calls. The chain variant above measured
  exactly that and found nothing. DEF re-runs per quad because the
  caller reuses the context. Skipping it would need proof that nothing else
  writes c8/c9, and that is not worth the risk for 2 packets in 20.
- **Relative gather.** Only vertex shaders use relative operands (bit 8).
  They do not appear in either Quake window, so the four-call per-lane gather
  stays on the generic path.

## Next: execution shape, not dispatch count

The owner's directions of 2026-12-10, and what the measurements above say
about each.

**Tiles of quads (8x8 px = 16 quads, 16x4, 4 quads).** This amortises the
whole per-packet decode over N quads. That is more than the loop head the
chain removed: the swizzle/modifier/mask resolution, the source address
arithmetic and the op `br_table` are paid once per tile row. It needs a new
context contract:

- registers stored as N-quad SoA runs, only for the registers the program
  touches (the temp-span code already computes the reachable prefix);
- 09ah's `$d3d_software_step` filling N quads of inputs and running early-Z
  per quad first;
- per-quad lane masks for coverage, texkill and helpers;
- per-quad fallback for flow-control programs.

TEXLD has to become a tile sampler too, or the tile serialises on
`$d3d_shader_vm_component` (24.6% of the window by q2-profile).

**State-keyed fixed-function kernels.** The Quake programs are the
fixed-function cascade from `src/09aj-d3d-fixed.wat`
(`d3d_fixed_compile_cascade*`). Each stage is lowered to op, `MAX`, `MIN`,
which is the clamp-pair shape. Recognition by state therefore belongs where
the cascade is compiled. 09aj would emit a kernel id next to the packets
(e.g. MODULATE(tex, diffuse) + saturate, + fog, + alpha test), and the run
loop would call a hand-written loop over the quad's lanes for that id.

The saturate itself must stay `min(max(x, 0), 1)` with wasm NaN propagation
to remain exact. The VM's saturate flag is exactly that, in the same operand
order, which is why the fold above is exact.

**Fast mode (FMA, plain min/max, approximate RCP/RSQ, 8-bit colour).** This
needs relaxed-simd ops the vendored WATX compiler would have to learn, which
needs the owner's sign-off. Headless determinism and recorded hashes need the
exact mode to stay the default.

**Texture sampling.** q2-profile measured 178 ns per quad for sampling. A
per-quad RGBA8 bilinear path that decides format, wrap and mip once per quad
and gathers 16 texels with SIMD is the largest single item left in 09ag.

None of these were built in this pass. The tier landed. The chain variant was
measured and found neutral, and that result is what moved the next step from
"fewer packets" to "different execution shape".

## Step 1: setup specialisation, the exact part (landed 2026-12-10)

The first item of the execution-shape plan was to classify each triangle at
setup (constant W, constant attributes, depth off) and skip the perspective
divide and the constant attributes. Neither shortcut is exact. With constant
W the interpolated `iw = u*k + v*k + w*k` is not exactly `k` in f32, so
`a*riw` differs from the plain attribute in the last bit, and the frame
hashes move. They were not built.

The exact part is skipping varyings the program never reads.
`$d3d_shader_vm_input_mask` (09ag) scans the packets once per step and
returns a bit per varying component: v0 is bits 0..3, t_k is bits 4+4k..7+4k,
v1 is bits 28..31. Every source slot counts as a read, and a TEXLD adds the
coordinates of its stage. A relative source, an unknown op or an invalid
program returns -1 (all bits). `$d3d_software_quad_varyings` then iterates
only the set bits with `ctz`. The values it does store are the same, stored
in the same order. Quake II's fade program reads only v0, and the console
background reads v0 and t0, so 32 interpolated varyings per quad become 4
and 8.

Box (bx_7bnrnv2c, `perf stat`, `tools/perf-quake2-active.cjs` windows, two
runs per arm): menu 1388.1G/1385.4G -> 1294.3G/1295.1G instructions (-6.6%),
ms/present 158.3/151.2 -> 143.6/143.4. Gameplay 646.0G/644.2G ->
619.3G/625.1G (-3.6%). Render-target hashes are unchanged on both windows
(menu 698e81e6956093b6, gameplay 952bf400d270c0b0).

## Op-major batches (step 2, landed 2026-12-10)

`$d3d_software_step` no longer runs the pixel program once per quad when the
program is admitted. It collects up to Q covered quads of one triangle
(default 16, `d3d_software_set_batch_quads`; below 2 turns batching off).
`$d3d_shader_vm_run_batch` then decodes each packet once and runs it over all
of them before the next packet. Each quad still executes the same packets in
the same order with the same arithmetic, because only the loop nest is
swapped, so output is bit-identical. The layout is described at
`$d3d_shader_vm_batch_plan` in 09ag:

- **Admission.** Straight-line DEF into the constant bank, tier ALU ops 0..8
  with absolute operands, and core TEXLD on a bound, unprojected, non-cube 2D
  sampler. No coissue.
- **Registers.** A register is per-quad if it is an input, a TEXLD result, or
  written from a per-quad source. Those live as Q-quad runs in the unused
  register banks 4..6 (K*Q <= 309). Every other register is uniform: it stays
  in the context's own bank, and an op that writes it runs once per batch.
  In Quake II's fade program, the DEF/MAX/MIN constant chain is uniform, so 5
  of its 8 packets run once per 16 quads.
- **ALU kernel.** MOV..MAX with no source or result modifier goes to
  `$d3d_shader_vm_batch_alu`, a small function per op with the swizzle rows
  decoded once. It has to be a separate function: inside `run_batch`, Ion
  kept every local in a stack slot, and TurboFan spilled the four results
  around the `$d3d_shader_vm_write` call arm. In the separate function, both
  engines keep the quad loop in registers (V8 13.6 and SM Ion, arm64,
  checked: loads, `fmax`, stores, pointer bumps, one interrupt check).
- **Flushes.** A batch is flushed when it is full, at triangle end, before
  the budget return, and before any quad that takes the per-quad path
  (sprites, a quad that is not on the SIMD path). Each quad's coverage,
  depth and fog lanes are kept with it. The output and depth/stencil/blend
  code is the same `$d3d_software_write_quad` the per-quad path calls.
- **Early depth.** Early depth reject is armed from the first quad, because
  the plan has already shown that the program writes no depth. The per-quad
  path waits for one shader run to learn that. Pixels, depth and sample
  counts are the same either way. The VM's retired-step counter can be lower.

TEXLD still samples one quad at a time inside the batch (step 3 is the tile
sampler).

Bench (`tools/bench-raster.js`, box `perf stat` instructions per 640x480
covering draw, (reps5 - reps1)/4):

| arm | step 1 | batch, ALU inline | batch, ALU kernel |
|---|---|---|---|
| q2fade | 0.413G | 0.308G | 0.282G |
| q2conback | 0.80G | 0.554G | 0.49G |

The kernel column is from just before the kernel moved into its own
function. The native check above was taken on that function.

Game windows (box, `tools/perf-quake2-active.cjs`, own boot per arm,
render-target hash):

| window | step 1 | step 2 | rt hash |
|---|---|---|---|
| menu instructions | 1294.3G | 846.0G / 851.1G (-35%) | 698e81e6956093b6 (unchanged) |
| gameplay instructions | 619.3G / 625.1G | 431.3G (-31%) | 952bf400d270c0b0 (unchanged) |

Q sweep on the menu: Q=4 948.7G, Q=8 899.4G, Q=16 878.9G, Q=32 864.3G
instructions. Q=32 cost more cycles (266G vs 251G) and more L1 misses (2.92G
vs 2.62G), so 16 stays.

L1 data misses fell with the instruction count (menu 2.85G -> 2.77G). The
working set is about 20 KB of per-quad registers at Q=16 for the console
background program, which fits L1.

Quake III q3dm1 (`tools/perf-quake3-active.cjs`): the render target and PNG
are identical to main (rt 4258365c2e950430, png bdd78f9018e3ef4f).
`test/test-d3d-software-op-major.js` draws random scenes at Q=0, 3, 16 and 32
across budgets, depth functions and alpha test, and compares them.


## Quad sampler (step 3, landed 2026-12-10)

Inside an op-major batch, TEXLD no longer calls `$d3d_shader_vm_sample4` (or
`_sample_lod4`) once per lane. `$d3d_shader_vm_sample_quad` takes the quad's
four coordinates as one f32x4. It runs the address mode, scale, -0.5, floor,
integer texel and fraction on all four lanes at once, using
`$d3d_shader_vm_uv4` (the lane-wise twin of `$d3d_shader_vm_uv`), f32x4
floor and i32x4.trunc_sat. These are lane-wise identical to the scalar ops.
Then it tests the interior footprint per lane. An interior RGBA8 lane reads
its 2x2 taps through one row pointer and lerps in the scalar order. Any other
lane (point filter, non-RGBA8, non-finite, edge or border) calls
`$d3d_shader_vm_sample4` with its original coordinates. So every lane gets
the one-lane result.

`$d3d_shader_vm_sample_lod_quad` handles mipmapped samplers. It works out
each lane's level, filter and trilinear fraction with `_sample_lod4`'s own
arithmetic. When all four lanes land on the same level with the same filter,
it samples that level once with the quad sampler. If any lane blends, it also
samples the next level, and each blending lane takes a*(1-f)+b*f with its own
f. Lanes on different levels, non-finite LODs, cubes and refused state go per
lane, as before. The lane results pass through 128 bytes at ctx+57248, so the
batch capacity is now K*Q <= 307.

Box measurements (bench-raster, instructions per covering draw):

| arm | before | after | change |
|---|---|---|---|
| q2conback | 0.465G | 0.426G | -8.4% |
| trilinear | 0.353G | 0.313G | -11% |

The trilinear row was taken on a first version that only shared work when
all four LODs had identical bits. Pixel and depth hashes match main on every
arm.

In the game windows, menu instructions went from 846.0G to 813.0G (-3.9%).
Gameplay moved from 431.3G to 436.5G, which is within run-to-run spread; the
gameplay window samples mostly lightmapped walls through the generic path.
Render-target hashes are unchanged: menu 698e81e6956093b6, gameplay
952bf400d270c0b0, Quake III rt 4258365c2e950430.


## Quad output (step 4, landed 2026-12-10)

`$d3d_software_write_quad` used to call `$d3d_software_output` once per
covered lane. Each call:

- converted the destination with four scalar divides;
- converted the blend constant again, for every pixel;
- made two `blend_eval` calls with two `blend_factor` calls each.

`$d3d_software_output4` now runs the same operations channel-major for the
whole quad. The batch's r0 rows are already laid out as {r0..r3},
{g0..g3}, {b0..b3}, {a0..a3}, and processing goes like this:

- The four destination words are converted with one f32x4 divide per
  channel.
- Factors come from `$d3d_software_factor4`, which is `blend_factor` per
  channel, with unknown kinds giving 1-K, the same as `blend_factor`.
- Then s*fs, d*fd, the op, the clamp, *255+0.5 and the truncation run
  lane-wise, in the per-pixel order.

The per-lane loop keeps the rest: scissor, alpha, depth/stencil, the sample
count, the masked store and the depth write. It takes each lane's word from
the packed vector. A quad's lanes are distinct pixels, so reading all four
destinations first reads exactly what the per-lane loop read.

Admitted state: no fog, no RGB565 expansion, no logic op, no separate alpha
blend. Any other combination goes through the quad path, with blend on or
off and any factors and op.

Box measurements (instructions per covering draw):

| arm | before | after | change |
|---|---|---|---|
| q2fade (blended) | 0.276G | 0.253G | -8.3% |
| flat | 0.195G | 0.184G | -5.4% |
| q2conback | 0.426G | 0.421G | -1.2% |

In the game windows, menu instructions went from 813.0G to 789.0G (-3.0%),
and gameplay from 436.5G to 431.5G. All render-target hashes match main.
Quake III rt and png also match (4258365c2e950430 / bdd78f9018e3ef4f).

Native code:

- SpiderMonkey keeps `output4` as one function with no calls except
  `factor4`.
- V8 inlines `factor4`.


## Interior bilinear fast path (landed 2026-12-10)

The "Texture sampling" item above, in its smallest exact form. When the 2x2
footprint lies inside the level and the format is RGBA8-family,
`$d3d_shader_vm_sample4` loads the four texels directly. It converts them
with texel4's own sequence (the `vm-texel-word` macro, including the divide
by 255) and lerps in the same order. `sample_lod4` drops the per-lane context
re-validation.

The result is bit-exact, at -3.1% instructions on the Quake II menu window
and -4.5% on the gameplay window. The opt-in quality flags (POINT filter,
POINT mip, LOD bias) in [software-quality.md](software-quality.md) add at
most ~2.4% on top.

After this, the sampler is no longer what the menu waits on. The two
full-screen quads (conback, fade) cost VM dispatch, step and output, so the
state-keyed fixed-function kernels and tiles of quads above are the next
lever. Details:
[re-notes/quake2-menu-software-20261210.md](re-notes/quake2-menu-software-20261210.md).

## Point quad sampler and step-2 trims (landed 2026-12-10)

Two more exact changes, after the quad output.

**Point quad sampler (505b8f315).** `$d3d_shader_vm_sample_quad` sent every
POINT-filtered lane through `$d3d_shader_vm_sample4`. It now computes the four
texel indices at once and reads in-range RGBA8 lanes inline; other lanes keep
the per-lane call. bench-raster point arm 0.295G -> 0.274G instructions per
draw (-7%); q2conback under `sw-quality=fast` 0.408G -> 0.386G. Exact mode
samples bilinear, so the q0 game windows do not move.
`test/test-d3d-software-quad-sampler.js` covers every filter, mip filter and
address mode with the batch off and on.

**Trims in `src/09ah-d3d-software.wat` (6c0c4b69e):**

- `$d3d_software_quantize_depth4` quantizes the quad's four depth lanes with
  the scalar function's own f32 clamp and f64 multiply/floor/divide.
- Depth lanes are interpolated only when a depth test or depth write is on,
  and vertex-fog lanes only when fog blending is on.
- `$d3d_software_write_quad` stores the packed `output4` word whole when no
  scissor, alpha test, stencil or depth test is armed and the colour mask is
  full (then every covered lane passes); depth write and sample count stay.

Box, fixed windows, q0, kn = before (two runs = noise arm):

| window | before | after | change | rt hash |
|---|---|---|---|---|
| Q2 menu | 800.8G, 777.2G | 754.1G, 758.5G, 764.9G | -3.8% | 698e81e6956093b6 |
| Q2 gameplay | 405.7G, 406.2G | 396.5G, 394.3G, 395.2G | -2.6% | 952bf400d270c0b0 |
| Q3 q3dm1 (whole process) | 473.8G, 466.5G | 465.5G, 457.6G | -1.8% (noise 1.6%) | 4258365c2e950430 |

Native x86-64: TurboFan `write_quad` 5184 -> 6400 bytes with calls 11 -> 6
and frame stores 41 -> 22; Ion 841 -> 1353 bytes, calls unchanged.
`quantize_depth4` has no calls or frame stores in either engine. Per-step
totals for the whole phase are in
[re-notes/quake2-menu-software-20261210.md](re-notes/quake2-menu-software-20261210.md#phase-2-execution-shape-summary-2026-12-10).
