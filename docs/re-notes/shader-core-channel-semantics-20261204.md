# Supported core shader channel semantics, 2026-12-04

No concrete reachable compatibility defect established. This was a bounded
source review for original Windows game rendering in Wine Assembly, with two
existing CPU-light Node suites. Production source and maintained tests were
read only. No new authored core programs or maintained tests were needed after
mapping existing coverage and the statement-level semantics.

Evidence: `scratch/runs/20261204-shader-core-channel-semantics/` (ignored).
Recovery uses its exact Git pins, relevant binary diff, source hashes and this
note's new-file patch. No WASM, emulator, browser, game, download, benchmark,
Boat box or worker was used. GPU output and native lowering execution remain
UNKNOWN; generated GLSL text assertions are not GPU pixel execution.

## Actual producer and caller support

- `src/09akg-d3d9-gps.wat` `$d9g_shader_emit` canonicalizes retained IR before
  copying it into a SHADER record. `src/09abg-d3dim-gps.wat` likewise publishes
  canonicalized fixed-stage IR. These are native producers, not arbitrary JS
  instruction objects.
- `src/09af1-d3d-shader-canon.wat` `$d3d_shader_ir_canonicalize` sends vertex
  input to `$d3d_vs_canonicalize`; pixel ps1.x uses the pixel lowering, while
  private sampler-naming core pixel version `0xffff0200` uses
  `$d3d_ps_core_copy`. The latter is not public guest ps_2_0 support.
- `lib/gpu-stream-webgl.js` `_shader` accepts core vertex stage 0/version
  `0xfffe0200`/flags 8 plus optional bit 1. Pixel `_compile` calls
  `compileNativeIR` with the serialized SHADER bytes and cube sampler state.
  `compileNativeIR` rereads its own byte copy and dispatches to `compileCoreVS`
  or `compileCoreIR`; redundant JS projection fields cannot select the code.
- Pixel arithmetic sources use byte swizzles and modifier 0/1 (negate).
  Destinations have nonzero four-bit masks and no modifier. Pixel `_sat` is
  already lowered by `$cn_result_mods`: masked max with zero, then masked min
  with one on scratch, followed by the masked commit. Rejecting a pixel core
  destination saturation flag is therefore consistent with its producer.
- Vertex arithmetic sources likewise support swizzle/negate (and the separate
  relative-constant metadata). `$vc_copy` retains destination mask and optional
  saturation. `compileCoreVS` applies `clamp(expression, 0.0, 1.0)` before the
  masked write. Scalar guest sources are explicitly replicated by the producer.
  Unsupported legacy modifiers were outside this review.

## Component reasoning

For source register A, selector s and negate bit n, lane k is
`(-1)^n * A[(s >> (2*k)) & 3]`. Both core emitters use exactly those selector
bits to print the four-letter GLSL swizzle and apply unary negate to the whole
swizzled vector. Arithmetic forms then consume these four-lane expressions.

For destination R and mask M, both printers first declare a fresh full-vector
`resultI`, then emit `R.selected = resultI.selected`. Thus lane k becomes the
computed lane k if M contains k, and retains the old R[k] otherwise. A mask
such as xz selects result x and z; it does not pack result x and y into xz.
All sources, including aliases of R, are evaluated before any lane is written.
The next instruction appears after that assignment and therefore observes the
updated selected lanes together with the preserved unselected lanes.

For finite values, destination saturation composes as
`R'[k] = min(1,max(0,F[k]))` on written lanes only. Vertex clamp implements
this directly. Pixel lowering applies the two extrema only to the same scratch
mask, then copies only that mask to the original destination. Stale scratch
lanes outside the mask are never committed. No emitter correction is indicated
by these channel rules. This reasoning does not establish special-value,
precision, native validation, GPU compiler or rasterization behavior.

## Existing coverage and checks

| Existing suite | Relevant coverage | This task |
| --- | --- | --- |
| `test/test-d3d9-shader.js` | Swizzle, negate-bearing masked source, destination saturation/shift, matching result-mask lanes, pre-write source ordering for a legacy coissue pair | Node PASS; text/structure assertions, legacy path rather than a core execution oracle |
| `test/test-d3d-shader-ir-view.js` | Serialized native bytes are authoritative; immutable projection and legacy GLSL parity | Node PASS; no GPU or WAT execution |
| `test/test-d3d9-shader-canon.js` | Native pixel canonicalization/core subset, actual software constant clamp and texkill | Read only; requires WASM |
| `test/test-d3d-shader-ir.js` | Accepted arithmetic shapes, masks/modifiers, source component initialization, ps1.4 CMP alias admission, core compilation and native VM admission | Read relevant sections only; requires WASM; admission/text parity is not channel pixel execution |
| `test/test-d3d-shader-source-direct.cjs` | Raw-bit direct/row VM source equivalence over selectors and modifiers | Read only; requires WASM; VM source addressing does not prove GLSL execution |
| `test/test-gpu-stream-vs.js` | Existing native/core producer and executor integration: arithmetic with permuted/negated sources, split masks, vs20 aliased partial add and saturation | Read relevant definitions and integration sections only; requires WASM/GL and was not run |

Commands actually run: `node test/test-d3d9-shader.js` and
`node test/test-d3d-shader-ir-view.js`, both exit 0. No broad matrix or added
fixtures. The combined core mask/alias/saturation property is supported here by
source-level component reasoning, not a newly measured numerical GPU oracle.
The existing tests plus that small inspection yielded no reachable defect to
fix; no speculative regression was added. Full build was not run because no
code was changed and this assignment excludes WASM work.

Foreign WIP, including the dirty `lib/gpu-stream-webgl.js`, was preserved.
Only this note is committed. No boxes were created: box ID/state/create time/
expiry/stop receipt are all null. No owned fixtures, timers or test processes
remain; the owned board watcher is retired before final evidence publication.
