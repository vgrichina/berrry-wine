# Original EXT_bgra (6168, 2026-12-14)

This implements and advertises the original GL_EXT_bgra on the existing
OpenGL 1.1 software pipeline. Emulator graphics compatibility only; no game,
browser, Chrome, remote, GPU, Windows reference or performance run is involved.

## Primary specification and interaction

Pinned before enum/pair-policy edits:

| Official Khronos source | SHA-256 |
| --- | --- |
| [EXT_bgra revision 1.4](https://registry.khronos.org/OpenGL/extensions/EXT/EXT_bgra.txt) | `bb232ff93274d46dcb1b2a2074448c86acb5c75430629d61e9ca2f55ac3514a3` |
| [Original EXT_packed_pixels revision 1.21](https://registry.khronos.org/OpenGL/extensions/EXT/EXT_packed_pixels.txt) | `55f44910ef770170422f45bd57d089d4e42c83d3980700d79edc8a99a37e29a1` |

EXT_bgra adds BGR_EXT (0x80e0) and BGRA_EXT (0x80e1) external component
formats, with B,G,R and B,G,R,A element order. It does not add packed types,
REV types, 565, new procedures, internal formats or a GL version upgrade.
TexSubImage1D/2D use the texture image's external-format rules.

The original packed extension's Errors section defines GenericPixelFunction
and INVALID_OPERATION in terms of **three/four components**. Its subsequent
list describes formats available when that text was written. Applying that
normative component-count rule to EXT_bgra admits BGR with 3_3_2_EXT and BGRA
with 4_4_4_4_EXT, 5_5_5_1_EXT, 8_8_8_8_EXT and 10_10_10_2_EXT. This is the
interaction of the two original specifications, without importing GL1.2.
The original text, retrieval identity and interaction lines are retained in
scratch/runs/gl-bgra-extension-20261214T6168/.

## Audit and implementation

Existing scalar BGR/BGRA already works. The public 1D/2D and DrawPixels
adapters use gl_texture_expand or the RGBA8 row converter; the existing
readback component selector already emits B,G,R[,A]. Their scalar conversions
remain unchanged. The production encoder and actual softwareRenderWorker
consume canonical texels, so neither needs a production change.

There was an actual missing packed capability: gl_packed_pair_error admitted
only RGB/RGBA, and packed expansion returned before the scalar BGR permutation.
The validator now compares component counts. gl_texture_expand exchanges the
normalized first/third packed fields for BGR/BGRA, before execution-time pixel
transfer and internal component selection. Alpha stays in its fourth field.
PACK uses the existing BGR/BGRA output selector before field quantization.
SWAP_BYTES reverses each scalar word, independently of component order.

All seven existing public pixel APIs are covered: TexImage1D/2D,
TexSubImage1D/2D, DrawPixels, ReadPixels and GetTexImage. Component mismatches
remain INVALID_OPERATION. Unknown types, 565, REV, invalid bitmap/color pairs
and unknown formats remain atomic errors before guest-span access or storage
replacement. The 6160 companion removes only newly valid BGR/BGRA negatives;
its wrong-component negatives remain. The current 6152 companion already
checks only unsupported 565 and needs no change. Historical notes/receipts
are preserved. GL_VERSION remains 1.1 Wine-Assembly; the exact extension
string adds only GL_EXT_bgra. The private legacy upload path is unchanged.

## Validation and limits

The new test reuses the checked public-PE import/ABI/Worker scaffold from 6160,
with new BGR/BGRA scalar witnesses and independent packed component-order
oracles. It checks load_pe, real imported public calls, main TID1, stdcall
cleanup/callee-saved registers, complete input/code guards and span balance.
Scalar input/output oracles are separate; signed normalization follows
(2c+1)/(2^b-1), with literal signed-byte quantization witnesses. Packed input
uses integer division/remainder and output assembly uses independently selected
B,G,R,A components. Expected bytes are never derived from candidate readback.

Coverage includes BYTE/UNSIGNED_BYTE/SHORT/UNSIGNED_SHORT/INT/UNSIGNED_INT/FLOAT,
BGR and BGRA, both byte orders, all five original packed types, every byte and
short word in both input byte orders, 32-bit field boundaries, complete RGBA
and packed output buffers, guards and pixel counts before hashes. It exercises
1D/2D, levels, non-square images, partial subrects, row alignment/length/skips,
internal RGB/RGBA/ALPHA/L/LA semantics, nonaffine mappings in both directions,
retained frames, contexts and packed delete/name reuse under REPLACE/MODULATE.

Direct software and the actual production Node softwareRenderWorker require
whole-frame equality, ordered real ACKs, completed mutation/readback fences,
zero fallback, actual Worker exits, both output EOFs and terminate joins.
The Manager Stop and process-close checks establish this fixture's retirement;
no full-host/browser Stop or pending-delete race is claimed.

Eleven compiled source mutants produce the intended error/whole-buffer RED:
packed input R/B, scalar input R/B, output R/B, packed UNPACK and PACK word
swap, stride, packed alpha, pair admission, quantization, scalar normalization
and internal alpha. Packed stale-generation controls fail the intended
MODULATE whole-frame comparison in direct and actual Worker arms. The main
41-command focused sweep passes; additional 1D/pixel-map and ordinary texture
residency checks pass. No production transport/lifetime defect is inferred.

The actual whole owned production hunks were reverted to their exact initial
hashes. The same saved PE sees no BGRA advertisement and the specific packed
BGRA call returns INVALID_OPERATION, then fails the independent literal
readback on both routes. Scalar BGR/BGRA and legacy RGB/RGBA packed scenes
pass on the old state. Restoring exact candidate hashes restores the complete
frames; baseline/candidate scalar and legacy packed output files are byte
identical. The final full flocked build passes and reproduces the tested
module byte for byte. Checked load_pe caller gates pass.

Exact test, mutation, whole-owned-hunk reversion/restoration, build, first
failure and one publication-attempt outcomes are recorded in result.json last.
Sources/compiler inputs, effective runtime modules, authored PE and unique
Wasm modules are pinned. Recovery uses Git plus owned binary diffs/new-file
patches and bounded gzip with original SHA/length checks. Shared inherited WIP
is recorded; there is no clean-module or CI claim. Early audits pinned
JS/JSON/native module inputs but omitted the Node executable digest; explicit
Node SHA/version/argv pins were added before the whole-hunk proof and final
restored direct/Worker scenes. The earlier audit bytes are retained. The first launcher test
referenced an incorrect new filename and failed before guest load; its closed
scope is retained. An extra residency prepare failed before guest admission
because that test constructs its own prebuilt module and does not support
render-artifact mode; its fresh ordinary native run passes.

Run with Node24:

```
node test/test-gl-bgra-extension-6168.cjs build/wine-assembly.wasm
GL6168_DIRECT=1 node test/test-gl-bgra-extension-6168.cjs build/wine-assembly.wasm
```

All parked originals, rejected continuations and exact cleanup paths remain
untouched. No box is created: box ID/state/expiry/create/delete/stop receipt
and watchdog are null. The 23 Win98 oracles are unchanged.
