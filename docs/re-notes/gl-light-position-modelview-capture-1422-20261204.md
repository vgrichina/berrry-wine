# GL light position capture under MODELVIEW (2026-12-04)

This is Windows 98 emulator OpenGL compatibility work. Production source remained
read-only; no defect reproduced in the focused public x86 draw.

The [public glLightfv contract](https://learn.microsoft.com/en-us/windows/win32/opengl/gllightfv)
specifies that GL_POSITION is transformed by MODELVIEW at invocation and retained
in eye coordinates. A zero homogeneous w selects a directional source.

Existing coverage inspected first: test-gl-matrix-stacks.js and
test-gl-matrix-observer.js check setter transformation; test-gl-dlt1-lighting.js
checks a rotated directional descriptor; test-opengl-light-material-query.js and
test-opengl-integer-light-material-fog.js check transformed state and separate
lighting pixels. test-gl-software-raster.js, test-opengl-typed-normal-family.js,
test-gl-period-server-state.js and test-opengl-raster-position-family.js cover
lighting output or normal/raster capture, without this setter/restore draw.
Those checks were inspected, not freshly executed for this task.

The added test/test-gl-light-position-modelview-capture-1422.js uses public DLL
exports resolved by GetProcAddress and invoked by interpreted x86 call frames.
It draws the same full 4x2 rectangle with geometry MODELVIEW identity in both
cases. First, GL_POSITION=(1,0,0,0) under identity yields black. Then an exact
column-major rotation maps +X to +Z during glLightfv; glPopMatrix restores the
geometry transform before drawing. The captured direction yields magenta.
Stale object coordinates, deferred transformation at draw time, or retransformation
on pop would yield black. Exact axis entries avoid trigonometric tolerances.

The analytical oracle isolates diffuse light: N=+Z, white light, magenta material,
zero ambient/specular/emission. The dot products are exactly zero and one.
Both whole RGBA images are literal; green clear color also witnesses coverage.
glGetLightfv independently checks all 16 output bytes plus surrounding guards.
Every call checks the complete caller stack, callee-saved registers, return and
stdcall cleanup, complete guarded input/code bytes, and span cursor. Pixel
readback checks the entire guarded output. Cleanup unbinds/deletes the context,
releases the DC, destroys the window, unloads DLLs and frees guest allocations;
current-context/DC, IsWindow and span overflow checks verify retirement.

Evidence: scratch/runs/20261204-refill-1422-gl-light-position-modelview-capture/.
See result.json for final build, publication, disk and execution status. Initial
focused run: 84 public calls passed, module SHA-256
f09e084381fabd13fc7f8c6a3357821ec3fe23f5842888306991317331b4c88c.
This is a directional-light case only; no positional attenuation, browser/GPU,
display-list or original-game equivalence is claimed. No reference Wine run,
game binary, media/module copy, external box or worker was used.
