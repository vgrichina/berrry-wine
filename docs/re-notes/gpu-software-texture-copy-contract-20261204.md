# Software GPU stream RT-to-texture COPY contract, 2026-12-04

No concrete reachable defect established. Bounded emulator rendering compatibility
investigation; original rendering **UNKNOWN**. No production or tracked-test edits.
Evidence: `scratch/runs/20261204-gpu-software-texture-copy-contract/`.

`GpsCopy` in `src/09a8gs-gpu-stream.wat` declares an RT source and a
same-size point copy into a TEX2D/CUBE level/face. The filter word packs the
filter in bits 0–7, destination mip in 8–15, face in 16–23, and opaque alpha
in bit 24. Texture bytes are RGBA, rows top-down; native color bytes are BGRA.

Actual producer inspected: `src/09akg-d3d9-gps.wat` `$d9g_texture` loops
faces and levels, indexes guest entries as `face * levels + level`, and calls
`$d9r_rt_level` for render-target-backed textures. That helper emits distinct
RT-to-texture ids, zero origins, equal source/destination dimensions, point
filter 1 and the selected level/face; content generations suppress redundant
copies. Nonzero mip/face copies therefore have a production path. The other
two COPY publication sites are presentation stretching and `$d9r_stretch`,
both RT destinations. The authored partial-rectangle/opaque texture cases
below exercise the broader declared executor contract; they are not claimed
as records observed from the current texture producer.

The run-local `check.cjs` uses the real fixture encoder, ring decoder/drain,
software `Executor`, `_texture`, `_copy`, `_dropTextureKeys`, and native JS
`Device.residentLevel`/`releaseTextures`. The native adapter supplies only
authored color bytes, allocation/free storage and the create descriptor check;
no native rasterizer executes. Its source is 5×4 BGRA with pitch 24 (four
poison padding bytes per row). Source (2,1), size 2×2 copies to destination
(1,1) of mip 1 (4×4) in an 8×8 texture:

- TEX2D: filter 0, preserved alpha. Independently authored expected RGBA
  tuples: (31,30,29,32), (35,34,33,36), (51,50,49,52), (55,54,53,56).
- CUBE: face 4 (+Z), mip 1, filter 1, opaque bit; the same RGB tuples with
  alpha 255. Every other face, mip and texel outside the destination survives.
- Both populate keyed native RGBA/BGRA resident blocks before COPY. COPY
  frees all old destination variants, retains an unrelated resident block,
  clears keys and increments generation once; a subsequent native JS resident
  fill uses the new key and exact updated bytes.
- Texture stretch and linear filtering fail as unsupported; RT self-copy
  fails. Ring error code/sequence are checked; destinations/generations remain
  unchanged and the native read adapter is not called.

Validation: 48 bounded adapter/production-JS assertions PASS;
`node test/test-gpu-stream-decoder.js` PASS;
`node test/test-gpu-stream-webgl-geterror.js` 78/78 PASS (stub GL, no raster
claim). Existing software raster and WebGL copy-stretch tests were inspected
but not run because they execute WASM/GL. The ten pinned relevant files were
unchanged across the authored check. Two fixture-only setup mistakes (layout
name and error-property name) and their logs are retained; final checks pass.

No full build was needed for this note-only result. No WASM execution,
emulator, browser, game, download, timed run, benchmark, box or workers.
Drawable retirement e4f45e27f and shader/context lifecycle audits were not
reopened. Evidence contains exact Git identity/relevant binary diff, authored
fixture and check output; Git is the source recovery archive. Adapter fixtures
are retired after use, and no persistent timers/endpoints were created.
