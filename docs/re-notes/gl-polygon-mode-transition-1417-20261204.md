# Public OpenGL polygon mode transition, 2026-12-04

Windows 98 emulator rendering compatibility investigation. Production remained
read-only; no defect was reproduced. Evidence:
`scratch/runs/20261204-refill-1417-gl-polygon-mode-transition/`.

Inspected `test-gl-period-server-state.js`, `test-gl-edge-flag.js`,
`test-gl-fan-edge-raster-contract.js`, selection/feedback, user-clip, and
WGL-copy-context coverage. Existing suites cover polygon modes and visible
rasterization through encoder/internal-dispatch interfaces. None supplies the
requested same-triangle public x86 FILL → LINE → FILL whole-buffer regression.

The new `test/test-gl-polygon-mode-transition-1417.js` uses the normal prebuilt
module and a generated tiny PE. Guest x86 PUSH/CALL instructions resolve actual
exports with LoadLibraryA/GetProcAddress. The API table declares glPolygonMode
as two-argument stdcall and glReadPixels as seven-argument stdcall. The test
checks resolved export IDs and argument counts, complete 4096-byte caller
stack images, ESP cleanup, EBX/ESI/EDI/EBP, immutable input/code spans and guards,
and guest-span cursor/overflow accounting. It creates a real STATIC window,
HDC and WGL context. The existing owned-host helper selects synchronous WAT
software rendering (`gps:0`) and rejects unexpected host GL command batches.

The fixed 8×8 viewport maps exactly representable clip vertices to window
(1,1), (7,1), (2,5): one scalene triangle, constant opaque red on opaque blue.
Each draw clears, draws the same vertices, finishes, and reads all 256 RGBA
bytes through public glReadPixels, checking both 16-byte guards. Fixed literal
rows expand through an explicit RGBA palette; every channel including alpha is
compared. Polygon queries check both faces, and viewport queries check all four
integers with complete guarded output comparisons. The later FILL must equal
the initial literal filled frame and differ from the literal wireframe frame.

The first two fresh processes failed the LINE literal because its expected
rows were initially one row too high. Initial FILL and public resource cleanup
passed. The second process retained complete diagnostic RGBA. Inspection of
the integer endpoint/lower-row convention corrected the literal; this is an
oracle correction, not an emulator defect or independent Windows reference.
The subsequent fresh process passed all three frames and 88 public calls on
module SHA-256
`f09e084381fabd13fc7f8c6a3357821ec3fe23f5842888306991317331b4c88c`.
The final filled frame restores interior pixels absent in LINE, and clearing
between draws prevents an old filled frame from concealing stale wireframe.

Cleanup passed: unbind, query null current context/DC, delete context, release
DC, destroy window and verify IsWindow false, unload both DLLs, free all owned
guest allocations, and verify zero span cursor/overflow. Each process used one
nonblocking global emulator-slot lock and finite native supervision. Receipts
report `leaked:false` for all three runtime scopes.

The mandatory `flock /tmp/wine-build.lock bash tools/build.sh` did **not** pass.
Its disk guard sent SIGTERM at 5,991,378,944 available bytes, below the owner
floor of 6,000,000,000 bytes. Its receipt reports `terminated: disk low space`
and `leaked:false`. No build retry, postbuild test, or code commit was made.
The test remains persistent uncommitted WIP, with its exact new-file patch in
the evidence directory. This note alone is ready for publication. Foreign WIP
was preserved. The disk floor was breached by shared-box activity despite
sampling; no claim of continuous compliance is made.

Limits: software public API transition coverage only. No Windows VM reference,
browser/GPU, game, screenshot, performance, or independently witnessed exact
line-raster conformance claim. Prebuilt module identity is known; its complete
source provenance is not established by current HEAD. No Boat box was created
(ID/state/expiry/create/stop receipt all null). No workers were spawned.
