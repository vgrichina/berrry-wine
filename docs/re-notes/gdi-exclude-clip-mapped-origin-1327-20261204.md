# ExcludeClipRect with translated origins, 2026-12-04

This is Windows 98 emulator GDI compatibility coverage for guest programs.
Production remained read-only; the test uses public DLL resolution and x86
stdcall calls against the ordinary built module.

Existing controls inspected before adding this case:

- `test-gdi-complex-clip-box.js` excludes under a nonzero viewport origin,
  with zero window origin, and restores an already excluded clip.
- `test-rect-visible-input-mapping.cjs` covers region visibility with both
  origins and scaling, but its exclusion/restore runs before mapping changes.
- `test-wat-gdi-region.js` checks exact internal subtraction bands.
- `test-gdi-path-clip-save-restore-1325.js` exercises path intersection and
  restore with zero origins.

The new test adds one sequence, without a scale/sign/origin matrix. Under
MM_TEXT, window origin (10,20) and viewport origin (2,3) map logical
(9,18)-(15,23) to device (1,1)-(7,6). SaveDC precedes ExcludeClipRect of
logical (11,19)-(13,21), whose device hole is (3,2)-(5,4). WHITENESS paints
through the excluded clip. Both origins then change; RestoreDC(-1) must restore
the simple clip and the original origins. BLACKNESS then fills the former hole.
All drawing lies strictly within an 8x7 top-down 32-bit BI_RGB DIB.

The oracle consists of literal device pixel rows, with all 56 pixels checked
after each draw and again immediately after restore. Unchanged pixels retain
all four sentinel bytes. Painted pixels check RGB because BI_RGB's high byte
is unspecified. GetClipBox, origin queries and the DIB pointer output check
their full allocated buffers, including guards. The BITMAPINFO input remains
unchanged. Each public call checks bounded return, ESP, arguments, nonvolatile
registers, stack guards outside call writes, and caller instruction bytes.
Cleanup restores the selected bitmap, deletes the bitmap and DC, releases the
loaded DLL, frees test guest allocations, and checks span counters.

Contract sources:

- [ExcludeClipRect](https://learn.microsoft.com/en-us/windows/win32/api/wingdi/nf-wingdi-excludecliprect): logical rectangle, right/bottom edges retained, region complexity result.
- [SetWindowOrgEx](https://learn.microsoft.com/en-us/windows/win32/api/wingdi/nf-wingdi-setwindoworgex): logical origin translation and relation to viewport origin.
- [RestoreDC](https://learn.microsoft.com/en-us/windows/win32/api/wingdi/nf-wingdi-restoredc): restore and discard the saved DC state.

Evidence: `scratch/runs/20261204-refill-1327-gdi-exclude-clip-mapped-origin/`.
The focused test passed with 39 public calls, two draws, 56 literal pixels per
checkpoint, and 60 guest allocations freed. The native supervisor reported
exit 0, no tracked resource leaks, and sampled free disk above 6,000,000,000
bytes. The required `flock /tmp/wine-build.lock bash tools/build.sh` passed.
The loaded module SHA-256 was
`cd05f63d3207f7acdad67fba08e4569dc59fff53ab6252014ddfd68bf647d578`,
unchanged across execution. No coordinate defect reproduced, so no production
fix was made. Shared foreign WIP remains outside this change. The retained
dirty diff records inspection-time source state; concurrent writers prevent
claiming that it is an atomic snapshot of all compiler inputs. No module copy
was retained under the task's storage restriction.

No Wine or Windows VM reference was used. This bounded synthetic case makes no gameplay, browser,
performance, scaling, reflection, or general GDI correctness claim.
