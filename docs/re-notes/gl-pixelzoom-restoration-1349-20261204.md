# Public pixel zoom restoration — 2026-12-04

Windows 98 emulator compatibility task; production remained read-only. No defect
reproduced. Evidence: `scratch/runs/20261204-refill-1349-gl-pixelzoom-restoration/`.

Inspected `test-opengl-raster-position-family.js`, `test-opengl-raster-pixels.js`
and `test-opengl-bitmap.js` first. The raster-pixels suite covers positive,
negative, zero and fractional zoom, attribute/context restoration and later unit
draws; it does not retain one signed magnified image while proving unit row and
column draws at separate asymmetric positions against a complete tiny image.
The other suites cover raster capture and bitmap movement, not this sequence.

The [Microsoft glPixelZoom contract](https://learn.microsoft.com/en-us/windows/win32/opengl/glpixelzoom)
specifies two GLfloat parameters and reflection around the raster position for
negative factors. [glDrawPixels](https://learn.microsoft.com/en-us/windows/win32/opengl/gldrawpixels)
uses current raster position and pixel zoom; RGBA input supplies color with
default transfer state. Integer origins and factors avoid pixel-center boundary
ambiguity. `$gl_pixels_execute` writes both zoom factors and `$gl_pixels_emit`
reads them on each draw; neither function required changes.

`test/test-gl-pixelzoom-restoration-1349.js` loads an authored PE fixture into
the normal build module. Guest x86 CALLs resolve exports through public
LoadLibraryA/GetProcAddress. A real STATIC window, DC and WGL context establish
an 8×8 native software drawable. The sequence is:

- `glPixelZoom(-2,2)`, 2×2 RGBA at raster (5,1).
- Restore `(1,1)`, 2×1 blue/yellow at (2,6).
- Without another zoom setter, 1×2 cyan/magenta at (6,3).

No clear or context switch separates the draws. Three literal bottom-up 64-pixel
RGBA images include every untouched black pixel and all retained earlier colors.
Each readback checks its entire 288-byte allocation including 16-byte guards;
zoom query allocations, immutable inputs/code, full caller stack and guards,
stdcall ESP and EBX/ESI/EDI/EBP are checked. Public cleanup unbinds/deletes the
context, releases the DC, destroys the window and unloads both DLLs; all tracked
guest allocations are freed and span cursor/overflow are checked.

The focused normal-module test passed (75 public calls). A separate in-memory
fixture control retained `(-2,2)` for the unit row; it failed the complete unit
row image assertion, with cleanup passing. This is an oracle sensitivity check,
not a production mutation or a Windows reference run. No source/module/media
copies, browser/worker routes, real Windows comparison, fractional zoom matrix
or performance claims are included. Module hashes, build outcome and publication
identity are recorded in the run evidence. No Boat box was created (ID, state,
expiry and stop receipt are null).
