# GetTabbedTextExtent deleted HDC

Confirmed and minimally repaired on 2026-12-04. This is guest Windows API
compatibility inside the Windows 98 WebAssembly emulator.

Microsoft's [GetTabbedTextExtentA contract](https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-gettabbedtextextenta),
checked on 2026-12-04, explicitly requires zero on failure for an invalid HDC.
It also specifies height in the high word and width in the low word.

The existing `test/test-wat-gdi-text.js` covers valid ANSI/Wide tab layout,
mapping and guarded public calls. The published `87ae64a7d`
`test/test-gdi-tabbed-updatecp-position.js` covers valid TA_UPDATECP drawing.
Neither covered a deleted memory DC's tabbed extent.

## Public reproduction

`test/test-gdi-tabbed-invalid-dc.js` uses the generated PE fixture and public
LoadLibraryA/GetProcAddress thunks. Calls execute compiled guest x86
PUSH/MOV/CALL/RET instructions with fresh code addresses. Every call checks
stdcall ESP, return EIP, argument bytes, stack guards and EBX/ESI/EDI/EBP.
There are no private DC mutations or additional WAT test exports. Host text
measurement/raster imports throw if invoked.

One sequence creates two distinct memory DCs and selects bundled
OEM_FIXED_FONT (Terminal 8x12). `A\tB` with fixed stops [20,40] has literal
extent `0x000c001c`: height 12, width 20+8. The A/W baseline returns that exact
value. After successful DeleteDC, querying the same stale HDC returned
`0x000d0014` in both encodings, instead of zero. The test records both results
and completes neighbor/cleanup checks before asserting the invalid returns.
The baseline process exits with the expected assertion failure.

The untouched valid neighbor has current position (17,23), the same selected
font, and an 8x12 top-down 32-bit DIB containing A at (0,0). Its literal bitmap
mask is independently transcribed from bundled ANAKRON U+0041 (DWIDTH 8,
ascent 10, BBX 6x7 at (1,0)). All 96 pixels are checked before and after the
stale calls: exact visible BGR ink and four-byte background sentinels. Ink's
unused BI_RGB high byte is unconstrained. Public GetCurrentObject and guarded
GetCurrentPositionEx verify font/position; all pixel bytes also remain identical.
The neighbor still returns the literal valid extent. Text, tab stops, their
guards, DIB pointer output guards, object restoration and deletion are checked.
This focused A/W pair exercises the shared implementation, without a handle or
pointer matrix. The sequence makes 41 public calls including resolution.

## Repair and validation

Four added lines in `src/10f-gdi-dc.wat` reject an HDC when existing canonical
`gdi_dc_state_entry(hdc, 0)` lookup fails, before tabbed parsing/metrics.
Previously missing metrics fell back to defaults and produced a success-shaped
packed extent. Canonical lookup preserves existing memory/screen DC records
and legitimate lazy window DC adoption. No numeric handle-range rule, layout
change or new API is introduced. The shared helper also serves TabbedTextOut;
its valid UPDATECP behavior is unchanged.

The same retained-module test now returns [0,0] after deletion, retaining the
valid [0x000c001c,0x000c001c] baseline and all neighbor checks.

All validation commands passed (finite timeouts, one weighted emulator slot,
sequential):

- `flock /tmp/wine-build.lock bash tools/build.sh`
- `node test/test-gdi-tabbed-invalid-dc.js`
- `node test/test-gdi-tabbed-updatecp-position.js`
- `node test/test-wat-gdi-text.js`
- `node test/test-gdi-position-validation.cjs`
- `node test/test-gdi-extent-validation.cjs`
- `node test/test-wat-gdi-state.js`
- `node test/test-wat-gdi-screen-surface.js`
- `node test/test-wat-gdi-window-surface.js`

Evidence: `scratch/runs/20261204-gdi-tabbed-invalid-dc/` (ignored), including
baseline/candidate modules, logs, exact Git identities and relevant binary
diffs, owned new-file patches and final `result.json`. Optional environment
variable `GDI_TABBED_INVALID_DC_MODULE` selects a retained module; default
execution compiles the canonical full source. No native Windows reference or
gameplay equivalence is claimed. Foreign WIP is preserved. No game, browser,
download, Wine reference, Boat, performance run or worker was used. Box ID,
state, expiry and stop receipt are null.
