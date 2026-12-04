# TabbedTextOutA TA_UPDATECP tab position

Verified and minimally fixed on 2026-12-04 for Windows 98 emulator guest
text rendering compatibility. No game binary or native Windows run was used.

## Contract and existing coverage

Microsoft's [TabbedTextOutA documentation](https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-tabbedtextouta)
states that TA_UPDATECP uses and updates the current position, ignoring X/Y.
Multiple supplied stops are positions relative to nTabOrigin; the return packs
height in the high word and width in the low word. The page separately notes
that Vista and later ignore text alignment when drawing. This test targets the
project's Windows 98 behavior, not that later behavior. [SetTextAlign](https://learn.microsoft.com/en-us/windows/win32/api/wingdi/nf-wingdi-settextalign)
also defines the current position as the reference point under TA_UPDATECP.
Both primary pages were checked on 2026-12-04.

`test/test-wat-gdi-text.js` covers explicit, default, repeating, ANSI/Wide tab
layout, packed extent, drawing changes and public pointer mapping. It does not
check UPDATECP tab pixels. `test/test-gdi-updatecp-sequence-pixels.js` checks
successive ordinary TextOutA calls; it supplied fixture guidance only.
DrawText and bitmap/ExtTextOut spacing tests provide nearby UPDATECP coverage.

## Reproduction and correction

`test/test-gdi-tabbed-updatecp-position.js` compiles the full canonical source
without extra WAT exports. A deterministic generated PE supplies public
LoadLibraryA/GetProcAddress imports. Every API call executes guest x86
PUSH-immediate / MOV EAX / CALL EAX / RET instructions through `run` and
checks return, stdcall ESP, argument bytes, stack guards and EBX/ESI/EDI/EBP.
Host text imports throw if called.

One top-down 32x18 32-bit DIB selects bundled OEM_FIXED_FONT (Terminal 8x12),
transparent background, text COLORREF 0x00563412 and alignment 1
(TA_LEFT | TA_TOP | TA_UPDATECP). MoveToEx sets (3,3).
TabbedTextOutA receives `A\tB`, explicit (14,1), fixed stops [20,40], origin 0.
The independent expected cells are A=(3,3), B=(20,3), final CP=(28,3), and
packed return 0x000c0019 (12 high, 25 low). Guarded public
GetCurrentPositionEx checks initial/final CP; GetTextAlign checks alignment.
The stop array and guards remain unchanged; public object/DC cleanup passes.

The literal whole-image mask was transcribed from bundled
`fonts/anakron/ANAKRON-v0.3.3.bdf` U+0041/42 (lines 482/496): A rows
10 28 4C FC CC CC CC, B rows F8 CC CC D8 CC CC D8, both DWIDTH 8,
BBX 6 7 1 0, ascent 10. Ink begins at y=6. No measurement, parsed font table,
prior test output or reference rendering produces the expectations.
See [bitmap font review](../bitmap-font-review.md) for provenance and limits.
All 576 pixels are checked: 53 exact BGR ink pixels and 523 pixels retaining
all four initialized bytes [73,51,39,7b] hex. Ink's unused BI_RGB high byte is
unconstrained. This includes glyph holes, tab gap and surrounding pixels.

Before: public return, CP and ABI checks passed, but the first unexpected ink
was at (12,6), the first pixel of B drawn adjacent to A (cell X=11), in the
required tab gap. Both preliminary direct-thunk and final guest-x86 baseline
processes exited with that assertion failure; neither scope was reused.
`gdi_tabbed_text` advanced its local cursor at the tab, while the subsequent
native text call read the stale DC current position under TA_UPDATECP.

Fix: after computing the tab cursor, synchronize DC current X when drawing
with TA_UPDATECP. The next native run then uses the tab position. This is five
added lines in `src/10f-gdi-dc.wat`; no alignment mutation or handler change.
That file and the bitmap text implementation were clean before the repair;
foreign edits in the handler file concern unrelated APIs and are preserved.
After: the same retained-module test passes all 576 pixels, return, CP, ABI,
alignment and cleanup checks (33 public calls).

## Validation and evidence

Run: `scratch/runs/20261204-gdi-tabbed-updatecp-position/` (ignored).
Canonical test: `node test/test-gdi-tabbed-updatecp-position.js`.
`GDI_TABBED_UPDATECP_MODULE` optionally selects an exact retained module.
The locked full build and focused tabbed/text/UPDATECP checks passed; exact
commands, logs, module hashes, source identity/diffs and owned patches are
retained there. Tests cover this one sequence; no alignment/encoding matrix,
performance claim, game proof or native Windows pixel equivalence is implied.
All runtimes use one weighted slot with finite outer guards and exit; free
disk stays above 6 GiB. No browser, download, host keyboard capture, Wine,
Boat box, performance run or worker was used. Box ID/state/expiry/stop receipt
are null. No automatic rejection occurred.
