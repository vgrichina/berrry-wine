# OpenGL depth clear and write mask — 2026-12-04

Windows 98 emulator OpenGL compatibility work. A public-API probe reproduced
depth clears ignoring `glDepthMask(FALSE)` on the WAT software route. The
repair gates the depth fill in `$gl_sw_observe` on the current depth write
mask, using normalized boolean operands. No other function changed.

Coverage inspected first: `test-gl-software-lines.js` changes clear depth
under the default TRUE mask; `test-gl-software-raster.js` covers ordinary
occlusion and scissored color clears; `test-gl-depthmask-restoration-1338.js`
changes the mask around triangle draws; `test-wgl-copy-context.js` clears
with a copied FALSE mask and tests biased GREATER drawing. State-query,
pixel-transfer and accumulation suites were also inspected. None combines a
public FALSE depth clear with a later TRUE clear of the same value and
complete tiny literal color output. The new test is one sequence, not a
second backend matrix.

The contract: `void WINAPI glClearDepth(GLclampd)` sets a clamped [0,1]
double; `glClear(GL_DEPTH_BUFFER_BIT)` uses that value and honors buffer write
masks. `glDepthMask(GLboolean)` disables writes for zero and enables them
otherwise. The public Windows x86 call uses two stack words for the double,
even though `api_table.json` describes one logical parameter. All calls occur
outside Begin/End. Sources: [Microsoft glClear](https://learn.microsoft.com/en-us/windows/win32/opengl/glclear),
[glClearDepth](https://learn.microsoft.com/en-us/windows/win32/opengl/glcleardepth),
[glDepthMask](https://learn.microsoft.com/en-us/windows/win32/opengl/gldepthmask).

`test/test-gl-depth-clear-mask-1404.js` boots an authored PE against the
existing module, resolves exports through LoadLibraryA/GetProcAddress, and
calls their public x86 thunks. A STATIC window/DC/WGL context owns a 4×4 back
buffer; the host selects software rendering. Identity matrices and vertices
(-1,-1), (.875,-1), (-1,.875) avoid pixel-center edge ties. The six-pixel
footprint in lower-left readback order is `CCCK/CCKK/CKKK/KKKK`, K opaque
black. Five complete literal RGBA images establish:

1. Blue writes window depth .25 against initial clear depth 1.
2. FALSE mask, set clear depth .75, depth-only clear: red at .5 stays hidden;
   blue proves the previous .25 survived.
3. TRUE mask, identical depth-only clear: the entire color image stays blue.
4. Green at .5 now passes against cleared .75.
5. Yellow at .625 is rejected by the newly written .5, leaving green.

Each image checks all 64 RGBA bytes and 16-byte guards on both sides. Mask
queries check complete four-byte output with guards. Every invocation checks
public export identity, argument word count, bounded return, stdcall ESP,
EBX/ESI/EDI/EBP, the full 4096-byte caller stack and all authored input/code
buffers with guards. GL errors are checked after each image. Cleanup attempts
context unbind/current-context-and-DC-zero/delete, DC release, window destroy
and IsWindow, DLL unload and freeing every authored allocation, including on
assertion failure; span cursor/overflow counters are checked too.

Evidence: `scratch/runs/20261204-refill-1404-gl-depth-clear-mask/`.
Baseline module `e70847b01b8a30a9a52bdb3d0441e1a694db71bf9bed59d98f9757576b7808ef`
failed the FALSE-clear image: red replaced blue. Cleanup passed; the native
receipt records exit 1 and leaked false. This failed process scope closed
before the fresh repaired run.

The locked `flock /tmp/wine-build.lock bash tools/build.sh` passed with a
wall-time warning only. Repaired module
`7f0c0b45a821da0955780fae7d0d2670d3da64d028e2c564eac2530b8b415024`
passed all five images and 106 public calls, guards, ABI and cleanup.
The existing depth-mask restoration, software lines (including clear-depth
transitions), and software raster suites passed afterward. Syntax and owned
whitespace checks passed. All three native scopes report leaked false.

Limitations: one synchronous software context and GL_LESS sequence; no
WebGL/GPS/browser, native Windows, Wine reference, game, timing or performance
claim. Public cleanup and released authored allocations are not an exhaustive
internal allocation census. Supervision reports tracked process cleanup, not
an exhaustive process-discovery proof. No module/media/source copies were
made; Git plus the retained relevant binary diff is the source recovery path.
No Boat box was created: box ID/state/expiry/create/stop receipt are null.
