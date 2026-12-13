# SimGolf black terrain: authored bitmap/software path control (2026-12-13)

Run: `scratch/runs/simgolf-black-terrain-runtime-fix-20261213T4772/`.
**No production defect was reproduced, no repair was made, and no new original
was launched.** Three independent authored browser scopes presented literal
colored cells through public WGL, texture upload, DIB and GDI APIs. The original
black-terrain/first-tee blocker in [4764](simgolf-browser-first-tee-20261213.md)
remains unresolved. These controls narrow an investigation; they do not prove
that the original game's rendering is correct.

This is Win98 emulator compatibility work. Original-game evidence used here is
limited to the retained visible UI, public host presentation and numeric emulator
metrics. There was no original guest disassembly, arbitrary guest-buffer
inspection, patch, external network request, new EULA/installation, save import
or fixture write. Authored PE data and API outputs were inspected normally.
EA/local-only restrictions from [3884/3892](simgolf-demo.md) remain unchanged.

The controls served the exact 4764 baseline: source
`53e142c289abd914290130145e137d77084ace9b`, module SHA-256
`45697546eb5c3a8c914601a56f3599a5f8a9d728c8e0b27c8473763f20c932a1`
(2,804,616 bytes), with all 160 compiler-input pins verified. The 1,763 original
file pins and manifest were checked without modifying them. The original was
not loaded as the guest. The current shared build and other workers' source
were never changed; there is no new full-build or current-module qualification
claim. Run helpers and generated authored PEs stayed in the ignored run folder.

Each ordinary picker launch used `defaultViewport:null`, a fresh private
run-only VFS/profile, default Worker/deadline clock and 512 MiB memory. The
requested WebGL context failed and ordinary software fallback ran; no backend,
GPS, optimizer, clock, CPU, RAM or audio override was applied. The fixture did
not request audio, so its audio state was null, not an original-audio check.

The independently authored PE creates four memory DCs and DIB sections: 32-bit
and 16-bit RGB555, each top-down and bottom-up. Public ChoosePixelFormat,
SetPixelFormat, wglCreateContext and wglMakeCurrent establish each drawable.
A literal 2x2 RGBA texture contains red, green, blue and yellow; a textured quad
covers each 64x64 DIB. BitBlt copies each bitmap into a real visible window.
Sixteen interior samples of the presented renderer canvas must match literal
RGBA values, independently of WAT surface descriptors. Screenshots were also
inspected. Context creation/binding and glGetError passed in every case.

- `control`: glFlush/glFinish and public glReadPixels/GetPixel outputs, followed
  by GDI presentation. All 16 cell samples passed.
- `flush-only`: removes glFinish, glReadPixels and GetPixel, then rebinds all
  four existing context/drawable pairs in reverse order and blits again. All
  16 samples passed without a pixel-read synchronization step.
- `default-buffer`: additionally removes explicit glDrawBuffer/glReadBuffer,
  glClear and dither setup. All 16 samples still passed.

The latter controls observed real main Worker TID 1 with software GL=1,
GPS=1, bitmap decline=7 and zero GPS readbacks while colored pixels were
visible. Thus the original's same counter pattern cannot establish a missing
GPU submission or readback. Each fixture also passed a balanced trusted
<=150 ms browser click through the actual controller, real callback delivery,
released renderer mask/buttons and empty queue. Each authored load used
`checkLoadPeEntry(e.load_pe(n))`; no synthetic thread IDs were used.

The emulator source path is concrete:

1. `src/09a8b-handlers-opengl.wat`, `$handle_gpu_api`, resolves a memory HDC's
   selected GDI bitmap, creates its host presentation descriptor over canonical
   bits, and tags the bitmap handle as the WGL target. It does not substitute
   the main window when a valid bitmap surface is available.
2. `src/09a8cw-gl-wgl.wat`, `$gl_wgl_create` / `$gl_wgl_make_current`, validate
   that target. `src/09a8c-gl-encoder.wat`, `$gl_wat_encode_call`, installs the
   context and calls `$gl_sw_bind_drawable`; `src/09a8g-gl-raster.wat` binds a
   descriptor borrowing the selected bitmap's existing bits, with its native
   format, pitch and orientation.
3. Texture input passes `$gl_g2_emit_prepare` in `src/09a8t-gl-texture.wat`
   and the software texture upload/retention path. Packed primitives reach
   `$gl_sw_worker_try` / `$gl_sw_draw`. Bitmap draws fence before returning
   because the bitmap is immediately observable by GDI.
4. `src/09a8gt-gl-gps.wat`, `$glg_draw_begin`, declines bitmap drawables with
   reason 7; `$glg_clear` can report that reason too. This directs work to the
   software raster path. It is not a request for a later GPU bitmap present.
5. `$gl_wgl_present` deliberately does no window publication for a bitmap:
   its canonical DIB is already the drawable. `$handle_BitBlt` in
   `src/09a4-handlers-gdi.wat` resolves the selected source through
   `$gdi_surface_descriptor` (`src/10f-gdi-dc.wat`), raster-copies it and calls
   `$gdi_geometry_present`. Host `gdi_surface_upload` in `lib/host-imports.js`
   attaches/dirties the window's canonical presentation for composition.

The unresolved boundary is **original-specific raster output versus the
canonical bitmap selected as the later GDI source and its subsequent writes**.
The retained original metrics have no per-draw texture/state/result observation
and no matching source-DC/bitmap identity at BitBlt. They cannot distinguish
zero/black raster output, a different selected bitmap, or later overwriting.
No actual missing function/submission or stale surface has been identified.
The authored controls rule out a blanket missing bitmap-to-GDI publication
step in these exercised cases. A blanket bitmap GPU admission, synthetic
readback/present, or forced software/backend setting would have no causal
support. With no real RED, the prerequisite for the single new original was
not reached: zero new original launches, zero original downs and no tee attempt.

The LoadPE caller gate, existing GL/GDI canonical composition/ownership test,
and host terminal-stop test passed under Node 24.22.1. No source was patched,
so no causal GREEN/reversion pair, new tracked regression or new full build is
claimed. All three native/controller scopes and outer launchers exited 0 with
both streams ended, no signals and no tracked leak. All three Chrome processes
exited 0 with both streams ended. Normal Stop released memory without a pin;
server/profile closure and recorded PID absence were audited. Explicit
render/audio ACKs remain null. No Boat box was created (ID, state, expiry,
create/delete time and stop receipt all null).
