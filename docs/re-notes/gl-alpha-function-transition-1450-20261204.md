# Public alpha-function transition, 2026-12-04

Windows 98 emulator compatibility test:
`test/test-gl-alpha-function-transition-1450.js`.
Production remains read-only; no defect reproduced.

Microsoft's [glAlphaFunc contract](https://learn.microsoft.com/en-us/windows/win32/opengl/glalphafunc)
specifies strict LESS and inclusive GEQUAL comparison against the clamped
reference; failed fragments preserve the framebuffer and alpha testing does
not affect clears. The signature is void WINAPI `(GLenum, GLclampf)`.

Existing coverage inspected: `test-gl-alpha-attrib-restoration-1417.js`
checks GREATER/LESS through push/pop restoration plus reference and enable
restoration; `test-gl-software-raster.js` and
`test-gl-software-multitexture.js` check GREATER filtering. Public raster-pixel,
stencil, state-query and copy-context suites cover adjacent alpha behavior.
None supplies this direct LESS -> GEQUAL -> LESS textured temporal case.

The new test resolves public DLL exports and invokes x86 stdcall thunks.
A single 2x2 RGBA texture contains alphas 64,192,128,127, with reference
128/255 throughout. Constant texel-center coordinates and NEAREST filtering
produce a 4x2 image. Two independently literal complete RGBA arrays verify
below/above/equal behavior, including the 127/128 boundary and restored LESS.
There is exactly one upload and one binding; no attribute-stack restoration.
Each phase queries function, reference, enable and binding. All input/code
buffers and output/query guards are checked; retained images survive later
phases and resource retirement. Every call checks bounded return, ESP cleanup,
nonvolatile registers and full caller-stack bytes. Cleanup deletes the texture,
unbinds/deletes the context, releases DC/window/DLLs, and frees guest allocations.

Evidence: `scratch/runs/20261204-refill-1450-gl-alpha-function-transition/`.
The initial focused run passed 228 public calls on module SHA-256
`945c15bf374bb0d846d064b6fa4276eee88d77c87ace43790b45c68e3403bbdb`.
This covers the WAT software OpenGL path (`gps:0`), with a 512 MiB shared
memory harness; it does not establish browser/GPU or original-game behavior,
or a real Windows reference. No performance claim. No Boat box was created
(id/state/expiry/create/stop receipt all null). The required locked build passed. The new test passed again on the same
module after the build, and the adjacent alpha-attrib restoration test passed
216 public calls. Runtime and build scopes closed without tracked leaks.
Disk guards sampled above the 6,000,000,000-byte floor during these scopes;
continuous whole-task floor compliance is not established. Final publication
and resource details are recorded in the run's final result.
