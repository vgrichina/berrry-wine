# Public path intersection inside saved nonrectangular clip

2026-12-04, bounded Windows 98 emulator GDI compatibility investigation.
Production was read-only throughout; no defect reproduced and no repair made.

Coverage inspection preceded the new test. `test-gdi-complex-clip-box.js`
already saves a clip with an excluded interior, intersects it with a rectangle,
and restores it with pixel checks. `test-wat-gdi-select-clip-path.js` covers
all path combination modes using private region setup and rectangular AND
inputs, without SaveDC or literal bitmap draws. `test-wat-gdi-path.js` records
a rectangle and selects it with RGN_COPY; `test-wat-gdi-state.js` saves/restores
rectangular regions and other DC state. The public GetPath shared-output test
and nested-hole FillPath test cover different consumers. A search of `test/`
found SelectClipPath only in those two existing WAT tests, so the combined
public transition was uncovered.

[SelectClipPath](https://learn.microsoft.com/en-us/windows/win32/api/wingdi/nf-wingdi-selectclippath)
requires a closed path and defines RGN_AND as intersection with the current
clip, returning a BOOL rather than region complexity.
[SaveDC](https://learn.microsoft.com/en-us/windows/win32/api/wingdi/nf-wingdi-savedc)
saves DC state including its region;
[RestoreDC](https://learn.microsoft.com/en-us/windows/win32/api/wingdi/nf-wingdi-restoredc)
with -1 restores and removes the latest saved state. Current documentation's
minimum-client table is not evidence of historical Windows 98 behavior; no
Windows VM or Wine oracle was used.

`test/test-gdi-path-clip-save-restore-1325.js` creates one top-down 8×7 BI_RGB
32-bit DIB in a memory DC. In default MM_TEXT it intersects [1,7)×[1,6),
excludes [3,5)×[2,4), and saves the resulting complex clip. Public BeginPath,
MoveToEx, LineTo, CloseFigure, EndPath record [2,6)×[1,5), then SelectClipPath
RGN_AND narrows the clip. WHITENESS draws the intersection; RestoreDC must
leave those pixels intact; BLACKNESS then draws the original clip, including
pixels outside the path. Both draw results check all 56 literal RGB pixels;
all untouched border/hole pixels retain their complete original DWORDs.
Painted BI_RGB alpha is unspecified and is deliberately excluded from checks.

The three GetClipBox calls require COMPLEXREGION and exact bounds, checking
their full 64-byte guarded allocation. CreateDIBSection's complete 68-byte
pointer-output allocation and 96-byte BITMAPINFO input allocation are checked.
Each public call executes guest x86 push/call/ret instructions through a
resolved public thunk, verifies stdcall ESP, arguments, four nonvolatile
registers, all caller instruction bytes, stack bytes outside the active call
frame, and zero outstanding guest spans. Cleanup aborts any retained path,
restores any outstanding saved state, reselects the original bitmap, deletes
the DIB/DC, unloads GDI32 and frees every harness guest allocation, including
on assertion failure after resource creation. No caller-created region, pen,
or brush is needed.

Evidence: `scratch/runs/20261204-refill-1325-gdi-path-clip-save-restore/`.
Initial focused run passed 46 public calls against module
`421e4a5660a927ca34c60d5e26c7daf4f50258a3f04792d9bba1267ae1e2c4ae`.
The mandatory `flock /tmp/wine-build.lock bash tools/build.sh` passed; the
final guarded test passed 46 calls on the same module. The unchanged original
complex-clip test passed 37 calls, six queries and five complete bitmap draws.
The final build/test/publication receipts and exact Git provenance are in the
run metadata. No module, media, or source-tree copy was retained. This proves
only this one in-process public API sequence, not a game/browser route,
performance result, arbitrary path rasterization, or native Windows behavior.
No Boat box was created (ID, state, expiry, and stop receipt are null).
