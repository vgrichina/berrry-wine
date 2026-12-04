# Public RoundRect with NULL_BRUSH — 2026-12-04

Bounded Windows 98 emulator GDI compatibility check on an authored 12×10,
top-down 32-bit BI_RGB DIB. Production remained read-only; no defect reproduced.

Existing coverage was inspected first: `test-wat-gdi-geometry-handlers.js`
checks a filled RoundRect through the handler; `test-wat-gdi-shapes.js`
checks the raster helper with solid brushes and null pens; path and metafile
tests cover recording/replay. None combines a public RoundRect call with a
NULL_BRUSH, authored initial pixels, and public current-position observation.
Existing shapes (29 checks) and geometry handlers (9 checks) both passed before
the new focused test ran. Their ellipse model was neither copied nor extended.

Contract: [RoundRect](https://learn.microsoft.com/en-us/windows/win32/api/wingdi/nf-wingdi-roundrect)
uses the selected pen and brush and neither uses nor changes current position.
[GetStockObject](https://learn.microsoft.com/en-us/windows/win32/api/wingdi/nf-wingdi-getstockobject)
identifies NULL_BRUSH as HOLLOW_BRUSH. These are contract sources, not a native
Windows 98 pixel capture. No Wine reference was used.

`test/test-gdi-roundrect-nullbrush-1246.js` loads an in-memory authored PE and
resolves GDI32 exports publicly. Guest x86 PUSH/CALL/RET sequences exercise the
normal API dispatcher. Each call checks API-table arity/convention where
resolved, bounded completion, ESP, preserved EBX/ESI/EDI/EBP and the entire
256-byte authored stack frame (including arguments and return addresses).

The initial DIB color is authored COLORREF `0x006a4521`; the solid width-one
pen is `0x003357d9`. RoundRect `(1,1,11,9,6,6)` leaves interior `(6,4)` at the
authored original color and changes straight top perimeter `(6,1)` to the pen
color. GetCurrentPositionEx returns independently authored `(3,7)` before and
after. Its full POINT buffer and surrounding guards are checked. The complete
BITMAPINFO input and ppvBits output guards are checked as well.

Every DIB pixel is inspected: all exterior pixels and a safe central 4×4 block
remain byte-identical; all RGB values belong to the initial/pen color pair.
Exact curved-boundary coverage and the number of changed pixels are not an
oracle. The reserved fourth BI_RGB byte is unconstrained on painted pixels.
No malformed-handle, transform, clipping, ROP, wide-pen, brush-style, native
raster equivalence or gameplay claim is made.

Successful cleanup reselects the original brush, pen and bitmap; deletes the
authored pen and bitmap; deletes the DC; and services FreeLibrary's public
unload yield. The first run omitted that unload service and failed after the
pixel/state checks and GDI cleanup. That process exited; its failure log is
retained. A fresh process with the established DLL-unload harness service
completed 34 public calls. Guest fixture allocations die with the process.

Validation passed: `node test/test-wat-gdi-shapes.js` (29 checks),
`node test/test-wat-gdi-geometry-handlers.js` (9 checks),
`node test/test-gdi-roundrect-nullbrush-1246.js` (34 public calls), and
`flock /tmp/wine-build.lock bash tools/build.sh`. Emulator tests ran sequentially
under one available weighted slot lock, released before waiting for the build.

Evidence: `scratch/runs/20261204-refill-1246-gdi-roundrect-nullbrush/` contains
the existing-test logs, original failure, corrected and final focused logs,
mandatory locked-build log, source diff and owned-file patches, and final
`result.json`. The focused module SHA-256 is recorded in its log; no module,
media or source-tree copy was made. Shared foreign WIP remains outside this
task's commit; the source diff records relevant tracked WIP, and concurrent
changes limit reconstruction to the identities explicitly recorded in evidence.
No remote box was created (box ID/state/expiry/stop receipt are all null).
