# Public x86 two-sided lighting transition (2026-12-04)

Bounded Windows 98 emulator OpenGL compatibility investigation. Production
remained read-only. No lighting defect reproduced. The new test remains
uncommitted WIP because the required locked build did not complete.

Existing coverage inspected: `test-gl-software-raster.js` exercises normal
reversal and disabling through internal raster calls; `test-gl-edge-flag.js`
has a two-sided boundary/cyclic matrix; `test-opengl-integer-light-material-fog.js`
checks nonzero two-sided back emission; `test-opengl-light-material-query.js`
and `test-gl-dlt1-lighting.js` cover query/list behavior. None supplies this
public x86 false → true → false temporal whole-image oracle. No matrix was added.

The contract is [glLightModeli](https://learn.microsoft.com/en-us/windows/win32/opengl/gllightmodeli):
zero selects front materials for every polygon; nonzero selects back materials
and reverses normals for back-facing polygons. Material selection follows
[glMaterialfv](https://learn.microsoft.com/en-us/windows/win32/opengl/glmaterialfv).

`test/test-gl-two-sided-lighting-transition-1440.js` loads `opengl32.dll` and
`user32.dll`, resolves exports via guest GetProcAddress, and calls their actual
x86 stdcall thunks. One clockwise quad on one 4×2 drawable retains N=-Z and
directional light +Z. Front emission is red, front diffuse blue; back emission
is blue, back diffuse green. Global/light ambient and specular are zero.
Thus false gives literal red, true gives literal cyan (back material plus
normal reversal), and false restores literal red. Missing reversal gives blue;
using front material with reversal gives magenta. Yellow clear exposes gaps.
The three complete eight-pixel RGBA readbacks include 16-byte guards on both
sides, with no tolerance or raster-edge oracle. Pixel centers are strictly
inside the quad; neither triangulation diagonal intersects a center.

Each stage checks the guarded TWO_SIDE/front-face query and all four guarded
front/back emission/diffuse outputs. Every public call checks argument count,
bounded return, ESP cleanup, EBX/ESI/EDI/EBP, the full caller stack, and all
input/code buffers with guards. Cleanup checks unbinding/deleting the context,
releasing DC, destroying window, unloading DLLs, and freeing guest allocations;
span cursor and overflow are checked. Host mode forces WAT software rendering
and rejects unexpected GL command batches.

Validation: syntax passed. Focused run passed 132 public calls and all three
literal images, query guards, ABI and cleanup on module SHA-256
`945c15bf374bb0d846d064b6fa4276eee88d77c87ace43790b45c68e3403bbdb`.
Required `flock /tmp/wine-build.lock bash tools/build.sh` scope was terminated
by its disk guard at 5,999,214,592 free bytes, below 6,000,000,000. Its receipt
records SIGTERM and `leaked:false`; this is not a build pass. No retry or
post-build runtime was run. The whole-task disk floor was not maintained.
Production changes and foreign WIP were preserved. Only this note is published.

Evidence: `scratch/runs/20261204-refill-1440-gl-two-sided-lighting-transition/`;
logs, native receipts, initial Git identity, relevant binary diff, and owned
new-file patches; `result.json` published last. No module/media/source-tree
copies, screenshots, Windows/Wine reference, browser/GPU/Worker claims, or
performance claims. Shared working-tree provenance is not atomic. This is a
synthetic API test, not gameplay evidence. No Boat box was created: box ID,
state, expiry, creation and stop receipt are null.
