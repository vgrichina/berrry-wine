# DirectDraw live palette colors, 2026-12-04

This implements and tests the emulated DirectDraw API used by original games
for rendering. No production defect was demonstrated; production files were
read only and foreign work was preserved.

Maintained assertions were inspected before execution. `test-directdraw-palette-format.js`
already checks a single-entry change with literal colors, but calls handlers
directly through added WAT exports. `test-directdraw-palette-rebind.js` checks
literal colors, untouched palette bytes and index storage, but uses direct
handler wrappers and changes two entries within its broader rebind sequence.
Those assertions do not establish this task's exact public COM boundary.

Added `test/helpers/directdraw-live-palette-colors.js`, invoked by the maintained
rebind test (also independently selectable with `--live-public-only`). It loads
the shipped compiled module without WAT transforms and uses x86 indirect calls
through published DirectDraw7/surface/palette vtables. Each call checks HRESULT,
bounded return and stdcall stack cleanup. `DirectDrawCreateEx` enters through
the production API thunk. The calc PE is only the existing loader/bootstrap
input; it is not run as an application.

One allocated 4x1 primary 8bpp surface has indices `[17,18,17,18]` and pitch 4.
Public CreatePalette/SetPalette attach one ordinary palette. Public Lock exposes
the allocation for the initial index write; Unlock uploads it. Palette entries
17 and 18 initially carry RGB `(17,34,51)` and `(68,85,102)`. Public SetEntries
at start 17/count 1 changes entry 17 to `(23,57,202)` with flags 12. Public
GetEntries before/after proves exactly those four palette bytes change, with
all other 1020 bytes unchanged. All four surface index bytes remain unchanged.

Executed production path: `IDirectDrawPalette_SetEntries` -> `dx_present` ->
`gdi_dx_dc_bind` -> `gdi_surface_attach`/`gdi_surface_upload` -> deferred canonical
flush in `lib/host-imports.js` -> palette refresh -> `GdiSurface.rgbaRect` ->
real Canvas `putImageData`. The fixture checks one additional upload and one
additional conversion. The copied bytes of the actual putImageData argument
equal the literal RGBA sequence
`[23,57,202,255,68,85,102,255,23,57,202,255,68,85,102,255]`.
Canvas readback agrees. No copied renderer or test-side color conversion exists.

Limits: the harness seeds a window and exclusive presentation state using
existing exports; this is not public window creation/cooperative-level coverage.
The host upload tap proves canonical conversion and Canvas upload bytes, not
native displayed pixels, GPU scanout, a browser compositor, or original-game
execution. Format, lost-surface, owner and colorkey matrices were not executed.
The old rebind/format runtime assertions were source-reviewed only in this task.

Evidence: `scratch/runs/20261204-directdraw-live-palette-colors/`.
The bounded selector passed with 13 public calls, 3 total uploads (including
setup), and 2 conversion flushes (baseline/update). The retained module SHA-256
is `356b5c1cee17c3ad04a77a12168729462209d26d760bb208dea67abf04dd1287`.
`flock /tmp/wine-build.lock bash tools/build.sh` passed. Exact commit/diffs,
input/module hashes, retained module and build facts/logs are in the evidence;
`result.json` is written last. No game/browser/download/performance/Boat run or
worker was created. Box ID/state/expiry/stop receipt are all null.
