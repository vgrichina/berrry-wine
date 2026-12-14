# Original EXT packed pixels (6160, 2026-12-14)

Implemented the original GL_EXT_packed_pixels contract in the GL1.1 public
frontend. This is a new emulator graphics feature, not a relabeling of 6152:
that historical test correctly found an unadvertised capability and atomic
INVALID_ENUM rejections. Its historical receipt is unchanged. Current 6152
expectations retain unsupported 565 and migrate advertisement only.

## Primary specification pinned before implementation

[Khronos EXT_packed_pixels revision 1.21, 22 September 1997](https://registry.khronos.org/OpenGL/extensions/EXT/EXT_packed_pixels.txt),
SHA-256 `55f44910ef770170422f45bd57d089d4e42c83d3980700d79edc8a99a37e29a1`.
The retained original bytes, URL, length and digest precede production edits
in initial-pins.json. [OpenGL 1.1 specification](https://registry.khronos.org/OpenGL/specs/gl/glspec11.pdf)
is retained with SHA-256
`85721255509652213e34a90b50e3557424f1f151f45892b78ef9485ec1330aa3`.

| Original type | Value | External format | Scalar size |
|---|---|---|---|
| UNSIGNED_BYTE_3_3_2_EXT | 0x8032 | RGB | 1 |
| UNSIGNED_SHORT_4_4_4_4_EXT | 0x8033 | RGBA | 2 |
| UNSIGNED_SHORT_5_5_5_1_EXT | 0x8034 | RGBA | 2 |
| UNSIGNED_INT_8_8_8_8_EXT | 0x8035 | RGBA | 4 |
| UNSIGNED_INT_10_10_10_2_EXT | 0x8036 | RGBA | 4 |

Section 3.6.3 assigns the first component to the most significant field.
Each field is unsigned and normalized by its own maximum. The scalar is
little endian in this emulated x86 environment. UNPACK_SWAP_BYTES reverses
the entire scalar before extraction; PACK_SWAP_BYTES reverses after packing.
Row length, skips and alignment count one scalar per packed pixel. The
extension's table 4.7 scales each output component by its field maximum.
Readback reflects the implementation's existing eight-bit component storage;
10-bit roundtrips allow that specified storage quantization and compare every
byte against an independently computed expectation.

RGB/RGBA mismatches generate INVALID_OPERATION before guest spans, texture
replacement, list capture or drawing. Non-EXT 565 and REV tokens remain
INVALID_ENUM. GL_VERSION remains 1.1 Wine-Assembly. No GL1.2 capability is
claimed. ABGR and CMYK references are conditional on their separate absent
extensions; SGI color-table, 3D/4D texture, histogram and convolution APIs are
also conditional dependencies, not APIs introduced by this extension.
The unrelated unimplemented ColorTableEXT symbol belongs to another
extension and is not ColorTableSGI. No new API stub was added.

## Implementation and public route

09a8t-gl-texture.wat owns reusable bounded packed scalar load/expand, type,
pair, pixel-size and pack helpers. Scalar conversion remains in its existing
helper. 09a8b-handlers-opengl.wat integrates these into the public 1D adapter,
2D upload, DrawPixels capture and GetTexImage. 09a8e-gl-state.wat validates
ReadPixels before any output; the existing tight RGBA8 execution-time transfer
and PACK route uses the shared writer. The exact extension string producer is
01-header.wat. The legacy private gl_sw_tex_image path is unchanged.

TexImage1D/2D, TexSubImage1D/2D, DrawPixels, ReadPixels and GetTexImage use real
existing public implementations. Uploads normalize before transfer and internal
component selection. Bytewise guest loads/stores translate every byte across
nonaffine mappings. Existing prevalidation checks every row before mutation.
The production encoder and software Worker already consume canonical data;
no transport or Worker production change was needed.

## Validation

The new test authors a checked PE32 with real public imports, validates stdcall
stack/callee-saved registers, input guards, span balance, public extension and
version queries, and literal nonuniform vectors before any framebuffer hashes.
The main guest uses the production default thread identity 1, within 1..16.
No original executable or host input is involved.

Both direct and actual production Node softwareRenderWorker routes compare
whole RGBA frames, pixel counts and guards. Tests cover all five types, both
byte orders, PACK/UNPACK alignment/row length/skip, 1D/2D, mip levels, partial
subrects, non-square images, all 256 byte and both 65536 short words, 32-bit
field boundaries, unsized/sized internal component formats, alpha rails,
nonaffine guest-page crossings in both directions, retained prior frames,
packed subimage ordering and MODULATE deletion/name reuse. Scalar controls
retain context isolation and REPLACE/MODULATE behavior.

Independent readback packing expectations use integer division/remainder and
literal vectors rather than production conversion or returned candidate pixels.
Every smaller input word is also packed back under both byte orders, allowing
only the known eight-bit storage quantization. Invalid types/pairs are checked
through every applicable public API with an invalid pointer and unchanged
texture contents after each rejection.

Production Worker tests require ordered actual render-done ACKs, completed
fences, no fallback, real surface readback equality, public context retirement,
Manager Stop, actual Worker exit, both Worker output EOFs and terminate joins.
Fresh native-owned-command/native-supervise scopes require actual outer close,
both EOFs, exact PID/start identity disappearance and weighted slot release.
Memory retires after Worker joins and native process close. This does not claim
full browser/host Stop qualification or a particular pending-delete race.

Eight in-memory compiler source mutants exercise wrong fields, native endian,
UNPACK swap, PACK swap, pixel stride, alpha, pair errors and quantization.
Separate stale-generation input controls exercise the actual packed object
lifetime framebuffer on both routes. No foreign source is edited by mutants.
Their module/source/compiler identities and expected pixel/error failures are
retained. Whole owned production hunk reversion, same saved PE old-public
INVALID_ENUM plus literal RED, exact SHA restoration and restored-frame proof
are recorded separately in whole-own-restore.json.

Focused regression commands cover 5744 both arms, 5788 both arms, adapted6152
both arms, GL pixel/texture allocation/state/copy/raster/scalar readback,
multitexture/mips, GLU, Worker lifecycle, checked load_pe callers and full flocked
builds. Exact outcomes, first failures and publication receipt are in result.json.
One early edit script used the wrong function name and changed no production
file. The first build found a new helper-name collision. A new test initially
misidentified R3_G3_B2 as INTENSITY; production correctly returned RGB. A negative
runner initially accepted only a GetTexImage failure string while the PACK swap
mutant correctly failed earlier at ReadPixels. An initial nonzero pair-error
mutant was neutral because callers test a boolean; disabling the validator with
a valid-pointer probe produces the required public error-query failure. A first
closure audit ran before the final build closed and read its unfinished receipt;
the audit is repeated only after that scope closes. All first failures are retained.

Run with Node24:

```
node test/test-gl-packed-pixels-extension-6160.cjs build/wine-assembly.wasm
GL6160_DIRECT=1 node test/test-gl-packed-pixels-extension-6160.cjs build/wine-assembly.wasm
```

Evidence is scratch/runs/gl-packed-pixels-extension-20261214T6160/. Source
recovery uses Git plus the recorded binary diff and owned new-file patches.
Unique modules, original primary sources, PE input and selected readbacks are
retained with SHA/length manifests; gzip artifacts must roundtrip within their
recorded size bound and match the original hash before use. Runtime CommonJS,
JSON and native inputs are hashed before consumption, including actual Workers.
Shared inherited WIP is recorded; no clean-module claim is made.

No CI, Windows parity, GPU, browser, original-game, remote or performance result
is claimed. No box was created: box ID/state/expiry/create/delete/stop receipt
and watchdog are all null. All frozen/parked tasks, rejected continuations,
exact cleanup paths and 23 Win98 oracles are untouched.
