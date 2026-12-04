# GetRgnBox allocated shared output: contract gate

Run: `20261204-refill-1115-regionbox-shared` (2026-12-04).

This is Windows 98 game compatibility engineering for Wine Assembly. The
requested fixture would call public compiled-x86 exports with an actual
`HeapCreate(HEAP_SHARED)` / `HeapAlloc` destination and an independent linear
control, preserving the region, allocation guards, inactive buffers, stack,
stdcall ABI, nonvolatile registers, and resource lifetime.

Existing tests were inspected first. Searching all `test/` files mentioning
`GetRgnBox` found region/update/DC tests, but none also used `HeapCreate`,
`HeapAlloc`, or `HEAP_SHARED`. `test/test-gdi-clipbox-shared.js` covers
`GetClipBox`, a different public API. No equivalent allocated-shared
`GetRgnBox` coverage was found.

The independent contract is incomplete for the requested exact empty bounds:

- [Microsoft GetRgnBox documentation](https://learn.microsoft.com/en-us/windows/win32/api/wingdi/nf-wingdi-getrgnbox)
  specifies a bounding RECT in logical units and the `SIMPLEREGION` and
  `NULLREGION` return categories. It does not specify the four coordinates
  written for an empty region.
- [Microsoft CreateRectRgn documentation](https://learn.microsoft.com/en-us/windows/win32/api/wingdi/nf-wingdi-createrectrgn)
  defines the authored rectangle and requires `DeleteObject` when finished.
  It does not establish exact empty-region query coordinates.
- [Microsoft IsRectEmpty documentation](https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-isrectempty)
  permits many empty rectangles. Emptiness alone therefore does not imply
  four zero coordinates. `SetRectEmpty` describes that separate function's
  output and does not settle `GetRgnBox` output.

Per the task's stop condition, no fixture was authored or executed and no
handler was claimed or changed. The handler's current implementation is not
an independent oracle. No runtime defect, output-guard result, ABI result, or
cleanup result is claimed. A real Windows VM reference is needed to establish
the exact empty RECT before continuing this combined simple/empty fixture;
Wine must not be used as reference behavior.

Mandatory locked build outcome and process receipts are retained in the run
directory's final `result.json`. No emulator, browser, game, or Boat box was
started for this stopped investigation.
