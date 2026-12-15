# Public software GL packed16 contract audit (6152)

No production discrepancy was established, and no production code was changed.
The current public frontend reports `1.1 Wine-Assembly` and advertises only
`GL_ARB_multitexture GL_EXT_compiled_vertex_array`. It does **not** advertise
`GL_EXT_packed_pixels`. Its public texture validator accepts scalar component
types and rejects `UNSIGNED_SHORT_5_6_5`, `UNSIGNED_SHORT_4_4_4_4` and
`UNSIGNED_SHORT_5_5_5_1` with `GL_INVALID_ENUM`. There are consequently no
accepted public packed16 texture uploads qualified by this task. This is not a
claim that packed16 decoding works, nor a request to add an extension.

This is Windows 98 emulator graphics compatibility engineering. The fixture is
an authored PE, with no original game assets, Windows/Wine reference execution,
browser, Chrome, GPU, remote box, deployment or performance work.

## Primary specification and existing contract

Pinned official sources, retrieved before finishing the test:

| Source | SHA-256 of downloaded content |
| --- | --- |
| [OpenGL 1.1, 4 March 1997](https://registry.khronos.org/OpenGL/specs/gl/glspec11.pdf) | `85721255509652213e34a90b50e3557424f1f151f45892b78ef9485ec1330aa3` |
| [OpenGL 1.2.1, 1 April 1999](https://registry.khronos.org/OpenGL/specs/gl/glspec121.pdf) | `5e71467cbd9aa08ec3030b32888b5829f8f1339bdf4e105cd251ecaa1490a37d` |
| [EXT_packed_pixels, revision 1.21](https://registry.khronos.org/OpenGL/extensions/EXT/EXT_packed_pixels.txt) | `55f44910ef770170422f45bd57d089d4e42c83d3980700d79edc8a99a37e29a1` |

GL1.1 sections 2.5 and 3.8 supply error atomicity and the scalar texture
contract. GL1.2.1 section 3.6.4, tables 3.5–3.10 (printed pp91–96), supplies
the later packed contract; sections 3.8.1–3.8.2 apply pixel unpacking to
TexImage/TexSubImage and distinguish client format/type from stored internal
format and image level. EXT_packed_pixels adds 4444/5551, but does not add
565. Supporting packed formats in GLU scaling is a separate API contract.

For an implementation accepting those later types:

| Type | External format | R, G, B, A bit positions |
| --- | --- | --- |
| `0x8363` 565 | RGB | 15–11, 10–5, 4–0, implicit 1 |
| `0x8033` 4444 | RGBA (also BGRA in core1.2) | 15–12, 11–8, 7–4, 3–0 |
| `0x8034` 5551 | RGBA (also BGRA in core1.2) | 15–11, 10–6, 5–1, 0 |

Unsigned components normalize by their own maximum, e.g. R/31, G/63 for
565, and A/1 for 5551. Packed storage is one native ushort per pixel, with
first component in the most significant bits. On this emulated little-endian
x86, the low byte is first in guest memory; UNPACK_SWAP_BYTES reverses the two
bytes of each word, rather than reversing component fields. With packed
ushort input the row uses one two-byte element per pixel, the row length is
in pixels, alignment rounds the row pitch, and skips select rows and pixels.
The mismatch error in an implementation accepting the type is
INVALID_OPERATION. Here the type itself is outside the advertised contract,
so the established INVALID_ENUM takes precedence, including for mismatched
formats. Tests do not impose the later contract on a GL1.1-only frontend.

Internal RGB removes supplied alpha; RGBA retains it. TexSubImage keeps the
existing level's dimensions/internal format and changes only its rectangle.
Levels are separate image arrays. GL1.1 table 3.10 defines REPLACE and
MODULATE; RGB REPLACE preserves fragment alpha. These rules also supply the
literal expected values for the supported scalar controls below.

## Actual call chain and bounded tests

`src/09a8c-gl-encoder.wat:gl_wat_encode_call_locked` intercepts public image
commands 45/47 when a context is current. They enter
`src/09a8b-handlers-opengl.wat:gl_2d_upload` and `gl_2d_validate`.
`gl_1d_type_bytes` accepts scalar types 0x1400–0x1406; packed tokens return
zero and are rejected before source span validation, staging, image creation
or storage retirement. This explains the runtime result. The old
`gl_pixel_bytes` helper recognizing packed token sizes does not admit those
public uploads.

Accepted scalar uploads become canonical RGBA8 or floating RGBA before
`gl_2d_store`, `gl_g2_canonical`/`gl_g2_texel`, internal component selection
and the ARGB software texture surface. `gl_2d_store` fences preceding software
Worker draws before mutation; texture retirement likewise fences before free.
There is no `lib/software-render-worker.js` in this checkout. The real Node
route is `RenderWorker.Manager` → `lib/d3d-render-worker.js` → legacy/software
endpoint → `lib/d3dim-render-worker.js` → `gl_sw_worker_draw`. The GPU stream
executor and historical private upload branch are outside this scene.

The independently authored PE32 imports the public GL/WGL, USER32 and
VirtualAlloc/VirtualFree entrypoints directly. `checkLoadPeEntry` checks its
load. Actual x86 callers invoke the resolved IAT thunks; identities, stdcall
stack, callee-saved registers, full code/client buffers, canaries and span
balance are checked. The loader uses its normal main TID1; no invalid TID or
extra guest thread is introduced.

For each packed type, both byte orders, TexImage and TexSubImage, and matching
and mismatching external formats are checked at levels 0 and 1: 48 calls per
route. Asymmetric words include channel rails and mixed alpha bits. Mismatch
arms use an invalid guest pointer to prove rejection precedes source access.
After each rejection, the original texture must remain bound/live with the
same dimensions, internal format and complete literal RGBA readback. The
Worker route additionally requires no new packet publication by the rejected
call. Previously submitted and subsequent draws show the unchanged image;
a repeated framebuffer read checks the retained frame.

Supported controls use scalar UNSIGNED_SHORT RGBA components. Repeated-byte
words (`0x1111`, etc.) normalize exactly to their literal byte values. A
nonrepeated big-endian word fixture (`0x0800,0x1000,0x2000,0x4000`) produces
literal bytes `(8,16,32,64)` under byte swapping. Row length3, alignment8,
skip row1 and skip pixel1 give a 24-byte pitch and 32-byte starting offset.
A 1×2 right-column subimage retains the old left draw and supplies the updated
right draw. A separate public mapping crosses a ushort at guest offset4093
between verified nonaffine backing pages; all three mapped pages are released.
Two contexts check unshared texture state and a shared drawable. Delete and
reuse of the same name checks distinct contents under MODULATE; RGB internal
format checks preserved incoming alpha under REPLACE.

Every framebuffer comparison covers all 128 RGBA bytes and both 16-byte
canaries before computing pixel counts and SHA. Every non-clear frame has
24 opaque-black guard pixels and eight tile pixels. Six readbacks (768 bytes)
are compared between direct software and the actual production Node Worker.
The positive Worker scene queues eight draws with zero fallbacks, observes
real ordered ACKs and public mutation fences, and checks its produced surface.
No assumed scheduling race, pending-at-delete claim, held consumer or
synthetic ACK is used.

Nine public input controls change colour, alpha, row stride, swapping,
subrect location, replacement contents, internal alpha, normalization and
component order. Each must fail the intended complete stored/frame RGBA
comparison on both routes. These are scalar/control sensitivities, **not**
packed decoder mutants or evidence of a stale-object bug. A packed bit-order
mutant cannot demonstrate decoding sensitivity when every packed upload is
rejected. There is no production RED, changed hunk or causal source reversion.

## Execution, retirement and limits

Run with Node24 and the built module:

```
node test/test-gl-software-packed-texture-6152.cjs build/wine-assembly.wasm
GL6152_DIRECT=1 node test/test-gl-software-packed-texture-6152.cjs build/wine-assembly.wasm
```

`GL6152_CONTROL` selects a sensitivity control. Optional `GL6152_PIXELS` and
`GL6152_PE` write the produced readbacks and authored PE. Tracked tests never
read `scratch/runs`. The production module imports at least8192 shared Wasm
pages, so a 128MiB fixture cannot instantiate it; this test uses512MiB and
acquires a free weighted pair together before guest admission.

The test deletes public textures/contexts, releases DC/window/guest mappings
and allocations, drains Manager Stop, adopts the renderer heap and awaits its
actual terminate promise, Worker exit and both Worker output EOFs. All
accepted transport IDs must have ordered render-done replies. Endpoint maps
must be empty and retired admission must fail. Consumed packet lease references
remain attached to the test Encoder until process exit; they are not claimed
to be separately released. Native supervision then requires actual process
close, both outer EOFs, exact PID/start-token absence and slot release. Memory
and imported DLL state retire with this fresh native process. This does not
qualify full WineAssembly host Stop or browser/audio memory release.

Evidence is `scratch/runs/gl-software-packed-texture-20261214T6152/`.
The first build wrapper failed before admission because its source-pin list
named the not-yet-authored test. The first direct scene omitted a glReadPixels
IAT import; the second left a sparse-input guard registered after freeing its
pages and produced cleanup assertions. Those first failures remain retained.
The harness was corrected; neither failure was a production pixel discrepancy.
Later failures preserve the primary error before reporting any cleanup error.

The exact module is SHA-256
`03c8064e52a49fa96a939825ea9cbfafcf31c344cc96c06c1bf0639314babf8a`.
Compiler input pins and the shared-checkout binary diff record inherited WIP;
this is not a clean committed-module claim. Unique modules, run logs and
primary sources are retained with SHA/length manifests and bounded gzip
roundtrips. Recover each compressed artifact using Node `zlib.gunzipSync` and
verify the original SHA and length before use; Git plus the recorded binary
diff supplies source recovery. Validation and publication outcomes are sealed
in result.json last. The 23 existing Win98 oracle files remain unchanged.

No CI, Windows parity, original-game, GPU, full packed support, full host
release or performance result is claimed. No box was created: box ID, state,
expiry, create/delete times, stop receipt and watchdog are all null. All parks
and rejected continuations remain untouched, including the unknown6136 sender.

Final validation completed 53 scopes: direct/actual-Worker positives, eighteen
expected pixel failures, both 5788 routes, both 5744 modes, twelve focused
checks, eight prepared/executed graphics fixtures, and the final locked build.
These include checked load_pe callers, scalar readpixels, independent GLU
scaling, texture allocation/state/copy, raster, mipmap and multitexture tests.
All completed as expected. The final module equals the scene module byte for
byte and all 160 compiler-input pins still match. Real-Worker observation on
these final scopes records15 creates,15 exits and15 terminate joins, with zero
live Workers or pending termination promises at native process exit. The
earlier positive Worker scene separately records its actual join.
