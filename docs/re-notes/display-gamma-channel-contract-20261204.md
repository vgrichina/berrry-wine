# Display gamma channel contract — 2026-12-04

Found a reachable display-content defect in the current OpenGL caller: its
GPU-stream Presenter labels the frame layer `gl-gps`, but
`Win98Renderer._openGLDisplayGamma()` recognized only `opengl` in both its
candidate scan and top-window check. A valid installed ramp was therefore
skipped, including by the direct-canvas decision. The two checks now also
recognize `gl-gps`; DirectDraw/Direct3D keep their own gamma paths.

The repair, focused test and census review remain **uncommitted** because
`lib/renderer.js` and its predecessor census review contain foreign unpublished
work. This note alone is published. Recovery is in
`scratch/runs/20261204-display-gamma-channel-contract/own-recovery.patch`;
the recorded main commit plus `relevant-foreign.patch` reconstruct the relevant
tracked preimage. The repair adds no callbacks or asynchronous work.

Checked production path:

- `src/09a4-handlers-gdi.wat:$handle_SetDeviceGammaRamp` translates the guest
  pointer and calls `src/10f-gdi-dc.wat:$gdi_gamma_ramp_set` /
  `$gamma_ramp_store`. The latter copies 1536 bytes, three contiguous
  256-WORD channels R/G/B, and increments the shared process generation.
  Unset reads synthesize `i * 257`. These declarations were read only.
- `lib/dib.js:gammaLut` reads `gamma_ramp_wa/gen`, converts each unsigned
  WORD with `>>> 8`, and returns null for byte-identity ramps. It caches on
  memory buffer and generation. `applyGamma` preserves packed-pixel alpha.
- `src/09a8gt-gl-gps.wat:$glg_present` explicitly supplies `GpsPresent.gamma=0`.
  `lib/host-imports.js:_glGpsBridge` creates `Host.Bridge({api:'gl-gps'})`;
  `lib/gpu-stream-host.js:Bridge` passes that API to `Presenter`, whose `_show`
  installs the same tag on `win._dxFrameLayer`. There is no GL producer gamma
  correction to compensate for the renderer's former tag mismatch.
- `lib/renderer.js:_openGLDisplayGamma` selects the visible foreground
  top-level GL window's process memory, then `_presentDisplayCanvas` forwards
  its LUT with the final composite to `PresentationFilter.present` and
  disables the direct-canvas shortcut when gamma is active.
- `lib/presentation-filter.js:_gammaTable` uploads interleaved RGBA bytes
  `[r[i],g[i],b[i],255]`. `_makeTexture` uses NEAREST and CLAMP_TO_EDGE.
  `GAMMA_FRAGMENT_SHADER` rounds the normalized source sample to a byte,
  addresses its texel center `(index+0.5)/256` independently for R/G/B,
  selects the matching LUT component, and carries source alpha `c.a`.
- GPU scaler/CRT callers use `_uploadPresentationSource`, which produces
  a source-sized gamma framebuffer before Scale2x/3x, EASU or CRT processing.
  Canvas routes generate sRGB `feFuncR/G/B` tables without an alpha function,
  accept them only after `_verifyCanvasGamma` checks all 256 opaque samples,
  and set the filter on the scaling draw. Otherwise `_prepareGammaSource`
  makes a source-resolution WebGL copy before the Canvas scaler. No promise
  about interpolation of fractional samples is inferred from this contract.

Coverage and validation:

- Read `test/test-directdraw-gamma-ramp.js`: already checks unset/identity,
  distinct non-monotone channels, high-byte conversion, generation caching,
  alpha preservation, shared GDI/DirectDraw state, and API validation. It
  executes WASM, so was **not run**. Those cases were not duplicated.
- Three run-local authored controls pass: literal conversion boundaries
  `0,255,256,257,32767,32768,65534,65535` and channel positions; actual FSR
  caller through source-sized gamma stage before EASU plus literal upload
  packing; SVG channel serialization and filtered Canvas draw arguments.
  Graphics dependencies are recording stubs, including the SVG verification
  result; these controls do not certify its browser readback.
- `test/test-display-gamma-channel-contract.cjs` uses the real Presenter and
  renderer methods with a distinct process ramp. Baseline fails at
  `direct=true` versus expected false; repaired test passes, checks literal
  R/G/B samples forwarded to presentation, and excludes a D3D layer. This
  adds two route cases, for five authored cases total in this investigation.
- Existing `node test/test-presentation-filter.js` and
  `node test/test-presentation-crt.js` pass. The focused regression and
  run-local controls pass again after the full build.
- `flock /tmp/wine-build.lock bash tools/build.sh` passes. Its first attempt
  stopped at the expected renderer census hash change; the owned additive
  review records the exact foreign preimage and the two synchronous checks.

Evidence: `scratch/runs/20261204-display-gamma-channel-contract/`, including
baseline/fixed logs, initial/final build logs, source pins, foreign binary
diffs, owned recovery patch and scoped validation. No game binaries, WASM
execution, browser, real GL context, download, benchmark, Boat box or workers
were used. **JS calls and GLSL/SVG strings are not actual GPU pixels or
original-game proof.** Alpha in actual GPU/Canvas output, fractional-sample
filter behavior and a game's rendered result remain unverified. Box ID,
state, expiry and stop receipt are null.
