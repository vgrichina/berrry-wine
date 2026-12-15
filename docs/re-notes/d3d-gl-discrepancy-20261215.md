# D3D vs OpenGL renderer discrepancies (UT99 348, Deus Ex demo, Half-Life Uplink), 2026-12-15

Owner question: the D3D and GL renderers of the same game differ in brightness
and in guest time per frame. Is either difference ours (an emulator bug or an
architectural inconsistency), or is it the game's own driver choice?

Evidence: `scratch/runs/20261215T0420Z-d3d-gl-diff/` (box `bx_hz6g6pbs`,
origin/main 2af9abb26, wasm sha prefix 1a6b2267). Scripts are in `scripts/`
(`ut.sh` covers UT and Deus Ex, `hl.sh` covers Half-Life, `rampcmp.js` checks
brightness). Every run uses null GPU executors unless it says otherwise, so
host GPU work is excluded. Counts are `perf record -e instructions:u` over a
fixed batch window.

## 1. Brightness: D3DDrv is right, and so is OpenGLDrv

- UT 348's `D3DDrv.dll` sets a DirectDraw gamma ramp from the `Brightness`
  setting. The strings `InitGammaControl`, `UseGammaCorrection` and "Gamma
  control not available. Brightness adjustment won't work." are in the DLL.
  At the shipped `Brightness=0.5`, the ramp we capture
  (`ramp-preload.cjs`, `box/u/sw/sw-d3d.ramp.json`) is exactly
  `65535 * (i/255)^0.8`. Entry 1 is 778, which equals the formula. Mid-grey
  128 maps to 147.
- UT 348's `OpenGlDrv.dll` contains no gamma code: no `SetDeviceGammaRamp`
  import and no gamma or brightness strings, in ASCII or UTF-16. The GL run
  never sets a ramp (`sw-gl.ramp.json`: `set:false`). Deus Ex's `opengldrv.dll`
  is the same. On real hardware, the 348 OpenGL renderer ignored the
  brightness slider.
- Check (software executors, same spawn frame, batch 560): passing the GL
  frame through D3D's ramp reproduces the D3D frame. Channel means are
  60.7/59.6/62.3 against D3D's 61.5/60.5/63.2. Raw GL is 45.0/44.1/46.9. The
  mean |diff| per channel falls from 17.4 to 4.3, and to 6.9 at batch 1000;
  what remains is animation and filtering. The ramp is applied once, not
  twice.

Verdict: authentic. There is no fix to make. A brightness option for GL
would be a feature request, not a bug fix.

## 2. Per-frame cost: mostly the game's choice

| | UT348 GL | UT348 D3D | Deus Ex GL | Deus Ex D3D | HL GL | HL D3D |
|---|---|---|---|---|---|---|
| window (batches) | 600..1200 | 600..1200 | 1600..1990 | 1600..1990 | 140000..146000 | same |
| frames in window | 1080 | 1116 | 623 | 540 (EndScene; 704 Flip) | 10 | 10 |
| API calls / frame | 6069 | 1357 | 3487 | 749 / Flip | 20109 | 1461 |
| GPS draws / frame (whole run) | ~95 | ~452 | ~57 | ~559 | ~48 | ~82 |
| instructions / frame | 133.1M | 137.0M (+2.9%) | 132.9M | 97.2M (−27%) | 277M | 311M (+12%) |
| our front end, share | 7.0% | 2.5% | 5.3% | 1.1% | 7.3% | 0.6% |
| our front end / frame | ~9.3M | ~3.4M | ~7.0M | ~1.1M | ~20M | ~2M |
| JS host (stream parse, null) | 2.0% | 2.9% | 1.2% | 1.3% | 8.3% | 11.2% |

Notes on the table:
- In UT, the headless difference is within ±5%. This window, run from boot
  with `--branch-clock`, gives +2.9% for D3D; the 12-14 snapshot window gave
  −5.4%. Both say the two drivers cost about the same per frame. D3DDrv's own
  x86 code does more per frame (about 110M against 102M guest instructions:
  394 VB Lock/Unlock pairs and vertex writes). Our cheaper D3D front end
  offsets that.
- In Deus Ex, the GL arm hits the block cap for the whole window (312.0M
  blocks, CPU bound). The D3D arm stays under it (241.6M blocks, so it idles).
  Guest blocks per frame are 501K for GL and 447K for D3D. That gap is the
  game's: OpenGLDrv uses immediate mode, at 3487 calls per frame.
- The HL window is short (10 frames) and includes PNG encoding in both arms,
  so treat its row as indicative only. HL GL is immediate mode (14k
  `glBegin` in the window). HL D3D uses Lock, ProcessVertices and
  DrawIndexedPrimitiveVB, and its page-watch bumps (0.87%) come from VB
  writes.

What is ours, and what is not:
- **Game's choice (the majority):** the API call count. The GL drivers call
  4.5–14x more often than the D3D ones, all through immediate-mode
  `glBegin`/`glTexCoord`/`glVertex`. The guest x86 work per frame differs by
  driver too.
- **Ours, GL front end, about 1550 instructions per GL call.** It runs CPU
  transform, clipping and screen-space emit for every triangle before
  encoding. That is `$gl_sw_triangle`/`_emit`/`_draw`/`_raster_state`/
  `_eye_linear`, about 1.5% of UT GL. D3D sends untransformed VBs plus
  matrices, and the executor transforms them. The GL path also takes the
  object lock twice per call (`$gl_object_enter`/`_leave`, 0.8%), and fills
  the CPU depth buffer on each `glClear` even when the executor owns depth
  (`$gl_sw_fill_depth`, 0.38% UT).
- **Ours, D3D front end, about 5300 instructions per draw (1.66% UT).** Every
  `DrawPrimitiveVB` re-validates the bound texture. It rebuilds up to 12
  level records, FNV-hashes 11 words per level, and calls `$dx_surf_fmt_get`
  and `$d3g_find` per level. Then it sums page-watch generations over every
  page of the texture (`$d3g_tex_gen` → `$d3g_gensum`).
- **Ours, D3D texture upload granularity.** In UT, D3D re-decodes and
  re-uploads whole textures on any write: 2588 uploads and 152.7 MB over the
  run. The GL driver sends the same dynamic lightmaps with
  `glTexSubImage2D`: 12144 mip-level uploads, 63 MB.
- **No readbacks and no sync RPCs** on either path in any of the three games
  (`readbacks=0`, `syncs=1` at exit). The 59 `dx_trace` crossings per frame
  in UT D3D are the documented Lock/Unlock/Blt tracing hook.

## 3. What was tried and not landed

An exact lookup hint for `$d3g_texture`. The idea was to try the slot that hit
last before running the 512-slot cache scan; a root entry owns at most one
slot, so the result is unchanged. On UT D3D, the output was identical: the six
software-executor PNG md5s, every `[d3dim-gps]` counter and the window block
count (477,231,279) all matched. Window instructions went from 152.93G to
152.98G, which is noise. The scan was never the cost, because UT's texture
slots match early. The change was reverted. SpiderMonkey and V8 code sizes
were captured; disassembly failed because `objdump` was not found under the
name the tool looks for. Since the variant was not landed, nothing more was
pursued.

## 4. Proposals, largest first

1. **D3D texture validation memo.** Give each DxObject a descriptor generation,
   bumped by the surface handlers that change what `$d3g_texture` reads: Lock,
   Unlock, SetPalette, SetColorKey, mip attach and restore. Skip the level
   rebuild and the signature hash when both the generation and the root are
   unchanged, and keep the gensum check. Upper bound: about 1.4% of UT D3D.
2. **Partial D3D texture re-upload.** Upload only the level, or the dirty band
   of page-watch pages, that changed, instead of decoding the whole chain.
   This is the D3D side of the 152.7 MB against 63 MB above, and it matters
   most in the browser, where uploads are real.
3. **GPU transform for the GL front end.** Send object-space vertices and the
   MVP, the way D3D does, and stop running CPU clip and emit per triangle. This
   is about 1.5% (UT GL) of CPU T&L work. It is the inconsistency the owner
   suspected: D3D moves T&L to the executor and GL does not.
4. **Lazy GL CPU depth clear.** When the executor fully owns depth (the
   `$glg_z_gpu`/`$glg_zlost` model), mark the CPU copy stale instead of
   filling it, and read it back only when a CPU path needs depth (0.38% UT
   GL). Prove it with an exactness gate on a game that falls back to the CPU.
5. **GL object lock per call.** `$gl_object_enter`/`_leave` take an atomic
   claim around every GL call (0.8% UT GL). With a single producer, the
   immediate-mode fast path already skips it for vertices. Extending the skip
   to current-attribute setters needs a review of the concurrency contract.
6. **Frame pacing parity to check.** In Deus Ex, GL presents 623 frames where
   D3D presents 540 in the same guest time, and GL never idles. Confirm that
   the present cap paces SwapBuffers the same way it paces Flip.

Renderer recommendation (UT99; not changed here): D3DDrv in the browser. It
makes 4.5x fewer API calls (although it sends 4.7x more GPS draws, because
the GL front end merges about 5 `glBegin`/`glEnd` pairs into each draw), its
headless cost per frame is equal within ±5%, and its brightness is the
authentic 348 behaviour. Keep OpenGLDrv as the default until a browser A/B on
a quiet machine decides.
