# Public OpenGL stencil write mask and clear — 2026-12-04

One bounded Windows 98 emulator compatibility task. No stencil defect reproduced;
production files remained read only, including the separately owned
`gl_sw_observe`. Evidence is in
`scratch/runs/20261204-refill-1408-gl-stencil-write-mask-clear/`.

Existing suites were inspected first. `test/test-opengl-stencil.js` already
checks `0xaa -> 0xa5` masked clears, scissor preservation, write masks during
drawing, full-mask restoration, stencil comparisons and context/attribute/list
state. It uses the private encoder and direct stencil-plane observations.
`test/test-opengl-raster-pixels.js` tests stencil DrawPixels write masks and
subsequent color draws, but does not combine a masked stencil clear with these
public ABI and whole-target guards. Drawable-color and GPS stencil suites cover
other routes; the D3D9 stencil fixture exercises another API. No equivalent
public combined clear/preserve/restore test was found. All prerequisite public
exports and the eight-bit software attachment are present.

The contract comes from Khronos: [glStencilMask](https://wikis.khronos.org/opengl/GLAPI/glStencilMask)
protects bits whose write-mask bits are zero;
[glClear](https://wikis.khronos.org/opengl/GLAPI/glClear) respects buffer write
masks and ignores stencil testing. Thus `old=0xaa`, `mask=0x0f`, `clear=5`
must produce `0xa5`; a zero mask preserves it, and restoring mask `255` lets
a clear replace all eight bits. No Wine or Windows reference run was used.

`test/test-gl-stencil-write-mask-clear-1408.js` loads the canonical prebuilt
module without extra WAT or private GL dispatch. It resolves exports through
guest LoadLibraryA/GetProcAddress, verifies API identity and argument counts,
and executes authored x86 calls. It creates a real 4×3 window, DC and WGL
context, uses the back buffer and identity matrices, and selects eight-bit
stencil via the public query. Rendering is native software with GPS disabled.

The single route initializes opaque blue, seeds stencil `0xaa`, clears its low
nibble to 5, then attempts a zero-mask clear to 0. With stencil enabled and
KEEP operations, an EQUAL draw using reference 5 must be rejected; reference
`0xa5` must pass. It restores mask `255`, clears to `0x3c` while stencil testing
is enabled, and proves rejection of `0xa5` and acceptance of `0x3c`. Finally it
restores the initial all-ones API mask `0xffffffff` and checks the query.

| Observation | Complete bottom-to-top RGBA rows |
| --- | --- |
| Reference 5 rejected after masked clears | BBBB / BBBB / BBBB |
| Reference 0xa5 accepted | GGGG / GGGG / GGGG |
| Reference 0xa5 rejected after full-mask clear | GGGG / GGGG / GGGG |
| Reference 0x3c accepted | RRRR / RRRR / RRRR |

B/G/R are literal `(0,0,255,255)`, `(0,255,0,255)`, `(255,0,0,255)`.
Each observation compares all 48 RGBA bytes and 16 bytes of guards on each
side. Integer queries compare the complete scalar and both guards. Every
public invocation checks bounded return, stdcall ESP, the complete caller
stack, EBX/ESI/EDI/EBP, immutable input/code buffers with guards, and the sparse
span cursor. Error queries stay zero. Cleanup runs in `finally`: unbind and
delete context, release DC, destroy window, unload DLLs, check span cursor and
overflow, and free guest allocations.

The initial and post-build runs each passed 133 guest invocations and all four
literal images, with public cleanup passing. Both loaded module SHA-256
`a704709e36d1b782940d7dec3e84f4892f2870d771bd220e1dfc70fa54d50329`.
`flock /tmp/wine-build.lock bash tools/build.sh` passed; its wall-time budget
warning was non-fatal. The build held no emulator slot. Each runtime acquired
one of the three global emulator locks without waiting. Native supervisor
receipts for both runtimes and the build record exit 0 and `leaked:false`.

The evidence records Git identities, relevant foreign production diffs, input
hashes and the actual loaded module hash. This shared checkout is not an atomic
source snapshot; the initial module's complete source provenance is unknown.
No module, media or source-tree copy was made. Recovery uses Git, the recorded
diffs and the normal build recipe; a byte-identical rebuild is not asserted.

Limits: one finite software route, no browser/GPU/queued-worker execution,
Windows parity, game progression or performance claim. The existing native
stencil suite was inspected but not rerun. No production repair was needed.
Task evidence stays under 8 MiB; runtime/build disk monitors use the decimal
6,000,000,000-byte floor. Fleet reservation is 80 MiB. No Boat box was created;
box ID, state, expiry, creation and stop receipt are all null. All own runtime
resources are closed; no agents or workers were spawned.
