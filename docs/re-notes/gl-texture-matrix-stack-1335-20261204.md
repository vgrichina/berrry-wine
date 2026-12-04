# Public GL texture matrix stack restoration — 2026-12-04

This Windows 98 emulator compatibility investigation adds one sequence in
`test/test-gl-texture-matrix-stack-1335.js`: select the texture matrix, push
identity, translate S by 0.5, draw, pop, then draw again. No stale transform
defect was reproduced; production remains read-only.

Existing coverage inspected first:

- `test-gl-matrix-stacks.js` checks internal stack values and independent
  texture units; its scripted push/pop occurs on modelview.
- `test-gl-matrix-observer.js` checks observer dispatch and stack depth.
- `test-opengl-double-matrix-transforms.js` checks public stack values on
  both texture units, but its literal pixel draws use untextured geometry.
- `test-gl-projective-vertex.js` and `test-gl-texcoord4.js` exercise texture
  matrix sampling and identity replacement, without this stack draw sequence.
- The other tests containing public PushMatrix calls (copy-context,
  interleaved arrays, rotated transforms, raster position, and native state
  queries) do not test this two-draw texture sampling restoration.

The supported public exports are IDs 2924 (`glPushMatrix`, zero arguments),
2927 (`glTranslatef`, three GLfloat words), and 2923 (`glPopMatrix`, zero
arguments), all stdcall. The generated availability gate admits them.
`gl_mtx_observe` routes opcodes 38/41/37 to push/translate/pop;
`gl_mtx_push` copies the selected 64-byte top and increments depth, and pop
decrements depth. These calls act on the currently selected texture stack.
The test obtains exports through guest LoadLibraryA/GetProcAddress and runs
authored x86 calls through the emulator, without calling internal transforms.

The texture is 2×2 RGBA8, with four different colors: R=(211,31,53,255),
G=(47,193,79,255), B=(61,83,229,255), Y=(239,173,23,255).
NEAREST minification/magnification, REPEAT wrapping, and REPLACE texture
environment remove filtering/color ambiguity. An identity projection and
modelview cover a 4×4 framebuffer. Pixel-center S coordinates are
.125/.375/.625/.875, away from texel boundaries. Rows below are in public
ReadPixels bottom-to-top order:

| Checkpoint | Literal rows |
|---|---|
| Pushed frame translated by (.5,0,0) | GGRR / GGRR / YYBB / YYBB |
| Pop restores saved identity | RRGG / RRGG / BBYY / BBYY |

There are exactly two textured draws. No LoadIdentity or replacement transform
occurs between them. Public texture-stack depth queries assert 1→2→1.
Every pixel byte and both 16-byte ReadPixels guards are checked. Name/depth
outputs have full allocation guards. Every call checks the full 4096-byte
caller stack including actual argument/return words, EBX/ESI/EDI/EBP,
immutable code and input allocations with their guards, and zero active guest
spans. Cleanup deletes the texture, verifies IsTexture false, unbinds/deletes
the context, releases the DC, destroys the window, unloads DLLs, and frees all
fixture allocations. Unexpected host GL batches fail rather than replaying
through a JavaScript renderer.

Evidence: `scratch/runs/20261204-refill-1335-gl-texture-matrix-stack/`.
Initial focused test: PASS, 105 public calls, both literal images, cleanup.
Existing public texture-unpack-alignment-1308 control: PASS on the same module.
Module SHA-256: `23af183798377320dd476597d208cf6ff9da134929b54df8ec4ad20b757b97de`.
The mandatory locked build initially failed the callback-census gate for a
concurrently modified foreign `lib/host-audio.js:host-file`; compile was
cancelled. That failure is retained. After its owner added the reviewed census
companion, the required `flock /tmp/wine-build.lock bash tools/build.sh` passed.
The build left the module byte-identical to both tested runs; no runtime repeat
was needed. Final publication disposition is recorded in result.json.

Limits: synthetic software GL only, default texture unit only; no browser/GPU,
game route, snapshot, performance, real Windows reference, or Wine reference.
No production fix and no claim that the dirty current source tree generated
the initially tested module. No Boat box was created (ID/state/expiry/stop
receipt all null).
