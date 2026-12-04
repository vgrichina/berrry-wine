# OpenGL scissor coordinate transition — 2026-12-04

One bounded Windows 98 emulator compatibility investigation. Production files
were read only. No defect was reproduced in the initial public software route.
Evidence: `scratch/runs/20261204-refill-1404-gl-scissor-coordinate-transition/`.

Existing suites were inspected first. `test-gl-software-raster.js` checks one
bottom-left quadrant using private observers and sampled pixels;
`test-gl-gps-front-1d.js` checks one front-buffer box against another backend.
The OpenGL color-mask, stencil, accumulation, bitmap, readpixels, raster-pixel,
texture-copy, boolean/double query, raster-position and drawable-color suites
cover scissor effects or state, and `test-wgl-copy-context.js` covers copied
scissor state. Texture-copy moves boxes for texture setup/draws, but does not
check this combined clear/draw transition and disable using whole literal images.
No equivalent route was found. No clear-mask or viewport matrix was added.

The [Windows glScissor contract](https://learn.microsoft.com/en-us/windows/win32/opengl/glscissor)
defines a lower-left window-coordinate box and permits the entire window after
disabling the test. The [glClear contract](https://learn.microsoft.com/en-us/windows/win32/opengl/glclear)
requires scissor clipping for clears. The oracle uses those contracts, not Wine
or a second renderer. All colors are exact zero/one RGBA components.

`test/test-gl-scissor-coordinate-transition-1404.js` resolves exports from public
DLLs and executes guest x86 calls through the shipped module. It creates a real
5×4 window/DC/WGL context, selects the back buffer, sets one fixed viewport and
identity matrices, and initializes blue. With scissor continuously enabled it
clears red and draws green in A `(1,0,3,1)`, then clears yellow and draws cyan in
B `(0,1,1,2)`. The shapes differ in both origin and size. It disables scissor,
clears the whole image red and draws green. Every phase checks all 80 RGBA bytes
plus 16 guard bytes on each side. Literal rows are bottom to top:

| Phase | Rows |
|---|---|
| A clear | BRRRB / BBBBB / BBBBB / BBBBB |
| A draw | BGGGB / BBBBB / BBBBB / BBBBB |
| B clear | BGGGB / YBBBB / YBBBB / BBBBB |
| B draw | BGGGB / CBBBB / CBBBB / BBBBB |
| Disabled clear | RRRRR / RRRRR / RRRRR / RRRRR |
| Disabled draw | GGGGG / GGGGG / GGGGG / GGGGG |

B/R/G/Y/C mean blue/red/green/yellow/cyan, each alpha 255. Public box queries
check all four signed integers and guards; enable queries and GL errors are
checked. Every guest call checks bounded return, stdcall stack cleanup, the
entire caller stack, nonvolatile registers, immutable code/inputs and guards,
and the sparse-span cursor. Cleanup unbinds/deletes the context, releases the DC,
destroys the window, unloads DLLs and frees owned guest allocations, including
on assertion failure.

The initial focused test passed 113 guest calls and all six images on module
`e70847b01b8a30a9a52bdb3d0441e1a694db71bf9bed59d98f9757576b7808ef`.
`flock /tmp/wine-build.lock bash tools/build.sh` passed (with a finite lock wait).
The final focused test passed the same 113 calls and images on module
`c4cbfa15da29dfeea5332d15646d0ecb71c4f3b1a4f0566450db14a36a415559`.
Both native supervisor receipts record exit 0 and `leaked:false`; the run's
`result.json` records exact commands, hashes and limits. Shared builds can
change between commands; the test logs identify the modules actually loaded.

Limits: software WAT rendering with GPS disabled; no browser, WebGL/GPS,
threaded renderer, Windows reference, game progression or performance claim.
Shared source WIP belongs to other workers and was preserved. No production
source ownership was taken. Modules and media were not copied. No Boat box
was created: box ID/state/expiry/create/stop receipt are all null.
