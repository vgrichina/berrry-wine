# Public OpenGL front-face restoration, 2026-12-04

No production defect reproduced. Production remained read-only; foreign WIP was preserved.

This is Windows 98 emulator compatibility engineering for guest game rendering.
The public contract accepts CW/CCW, defaults to CCW, and classifies window-space
winding; BACK culling uses that classification while CULL_FACE is enabled:
[Microsoft glFrontFace](https://learn.microsoft.com/en-us/windows/win32/opengl/glfrontface),
[Microsoft glCullFace](https://learn.microsoft.com/en-us/windows/win32/opengl/glcullface).
No Wine or native Windows reference was used. Khronos refpage retrieval failed;
the Microsoft pages were available.

Inspected first: test/test-gl-fan-edge-raster-contract.js (12 full-frame cases,
including four tiny winding/cull combinations), test/test-gl-software-raster.js
(default culling and polygon attrib enable restoration), test/test-gl-attrib-stack.js
(mirror attribute stack), and test/test-gl-period-server-state.js (winding switch
with face-specific polygon modes and attribute isolation). These do not hold culling
enabled through a public CCW -> CW -> CCW whole-frame sequence. No duplicate
matrix was added. The existing fan-edge suite also passed unchanged.

The new test resolves opengl32/user32 exports with public LoadLibrary/GetProcAddress,
checks API identity and argument counts, and calls through compiled x86 guest code.
One context and BACK culling remain bound through three phases. Each draws the same
opposite-winding pair in a 4x4 framebuffer. Only glFrontFace changes raster state;
clears isolate each phase. Query FRONT_FACE/CULL_FACE_MODE with complete guarded
outputs and check IsEnabled. A CCW triangle at window vertices (.1,.25), (.2,.1),
(.9,.85) has signed double area .18; its sole fragment is (.5,.5). The reversed
triangle translated by (2,1) covers (2.5,1.5). Every covered center lies strictly
inside its triangle; neither integer rounding nor edge tie-breaking defines the oracle.
Literal bottom-up RGBA frames are red at (0,0), green at (2,1), then red at (0,0),
with all other pixels opaque black. All 16 pixels and both 16-byte output guards
are compared on each phase.

116 public calls passed, including complete 4096-byte caller-stack expectations,
stdcall ESP, EBX/ESI/EDI/EBP, retained input and guest-code guards, and zero active
guest spans. Public cleanup unbinds/deletes the context, releases DC, destroys window,
unloads DLLs, checks span overflow, and frees every owned guest allocation, also
on assertion failure. Void GL setters have no return-value assertions.

Evidence: scratch/runs/20261204-refill-1355-gl-frontface-cull-restoration/.
Initial and post-build focused tests passed on module SHA-256
23af183798377320dd476597d208cf6ff9da134929b54df8ec4ad20b757b97de.
Required flock /tmp/wine-build.lock bash tools/build.sh passed (exit 0).
A separate in-memory negative control omitted only the final setter and adjusted
its state query to the retained CW value: the final literal-frame assertion failed
as expected, cleanup passed, and the failed process scope closed without leaks.
No tracked source or module was changed for that control.

All four runtime scopes used one global emulator flock each, finite 60s runtime /
70s cleanup deadlines, native-supervise.cjs, and a sampled 6000000000-byte disk floor.
Each receipt reported leaked:false. The task created no workers, browser, server,
Boat box, snapshots, media/module/source copies, or deployment. Boat ID/state/expiry/
create/stop receipt are null. Evidence includes exact Git identity, relevant binary
WIP patch, compiler input metadata, owned new-file patches, logs and receipts.
The global evidence checker exited 1 against existing records, with output discarded
to respect the task disk cap; no global archive-validation pass is claimed.

Limits: synthetic native WAT software rendering only, not Windows reference behavior,
browser/WebGL/GPS, actual game progress, performance, invalid enums or attrib-stack
restoration. This test extends direct setter restoration only. Evidence stays below
8 MiB; fleet reservation is 80 MiB. No source repair or mixed-WIP commit was needed.
