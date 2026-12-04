# DrawText dialog measurement review — 2026-12-04

Maintained production-path coverage is sufficient for the selected boundary:
ordinary space-separated `DT_WORDBREAK | DT_CALCRECT` measurement and publication
of its rectangle. No new control, test matrix, helper, or source change is needed.
No concrete reachable defect was established. This is compatibility engineering
for original games' guest Windows dialog rendering.

Evidence: `scratch/runs/20261204-drawtext-layout-measurement-review/`.
Reviewed base: `9f847d34871f1b0b162f83fa38dd76bc4faf182d`, with existing foreign
changes recorded in `relevant-foreign.patch`; `source-pins.json` identifies the
exact reviewed bytes. Production and maintained tests were read only.

## Maintained coverage (read, not executed here)

- [test-wat-gdi-bitmap-text-layout.js](../../test/test-wat-gdi-bitmap-text-layout.js#L123)
  calls the actual DrawTextA handler with `AA AA`, count 5, flags `0x410`, and
  RECT `[3,4,27,40]`. It asserts return 16, right 19 and bottom 20: two 8-pixel
  lines, maximum line width 16, with the original origin included in writeback.
  Its later A/W alignment cases also assert CALCRECT does not paint and returns
  cell height independently of vertical alignment (lines 168–189).
- [test-wat-gdi-draw-text-ex.js](../../test/test-wat-gdi-draw-text-ex.js#L128)
  asserts unchanged non-CALCRECT rectangles, Ex margins in returned bounds,
  tab overrides, wide counts and undersized parameters (lines 128–165).
  Lines 175–274 resolve all four public APIs through GetProcAddress and invoke
  production win32_dispatch with real stdcall frames. The 672-call matrix
  checks direct, adjacent and split text/RECT/parameter backing, exact writes,
  preserved registers/stack, balanced spans, literal pixels and no CALCRECT ink.
  **That matrix does not use WORDBREAK**; it complements the wrapped case above,
  rather than proving every combination of wrapping, Ex margins and sparse pages.
- [test-wat-gdi-calcrect-memory-dc.js](../../test/test-wat-gdi-calcrect-memory-dc.js#L31)
  asserts font-only compatible-DC measurement publishes nonempty bounds before
  a destination bitmap exists. Ordinary drawing still requires a bitmap.

The three initially suggested tests are relevant supporting coverage, but do
not assert wrapped DrawText rectangles: `test-wat-text-draw-extent.js` compares
TextOutA ink against GetTextExtentPoint32A (3-pixel tolerance);
`test-wat-font-metrics-reference.js` compares metrics/advances/extents against a
retained Win98 capture, with explicit ungated vertical/hinting limitations;
`test-wide-text-extent.js` checks legacy and canonical A/W extent delegation.
None is a substitute for the wrapped measurement test cited above.

## Actual production route and layout consumers

DrawTextA and DrawTextExA in `src/09a-handlers1-user.wat:2557–2703`, and their
W variants in `src/09a-handlers4-late.wat:850–866`, all call `$draw_text_ex`
(the current name of the common Ex adapter). It resolves guest text counts,
leases packed RECT/parameters, adjusts Ex margins, and calls
`$gdi_native_draw_text`. CALCRECT then writes the RECT back through
`$guest_span_writeback`; Ex restores original left/top and includes right margin.

`src/10f-gdi-dc.wat:2254` decodes ANSI where required, then directly calls
`$gdi_bitmap_draw_text` in `src/10b-gdi-font.wat:3396`. That backend prepares
text and maps rectangle width to device units. `$gdi_bitmap_draw_line` (2643)
chooses line boundaries, using spaces for ordinary word wrapping;
`$gdi_bitmap_text_layout_measure` measures each resulting line. The backend
accumulates maximum width and line count, converts dimensions to logical units,
stores right as left plus width and bottom as top plus total height, and returns
before drawing on CALCRECT (`3587–3594`). The ordinary draw pass reuses the same
line-boundary function. This is the production route, not a new helper model.

The native groupbox (`src/09c3-controls0-basic-wndprocs.wat:1277–1296`) reads
measured right minus 12 to clear its caption notch, using **SINGLELINE** `0x420`.
Menu `$measure_text` (`src/09c5-menu.wat:1632–1641`) returns measured right with
`0xC20`; popup sizing consumes it at 1666–1683. These are actual returned-RECT
layout consumers, but neither establishes wrapped dialog resizing. Static
SS_LEFT/CENTER/RIGHT painting uses WORDBREAK (basic wndprocs:2125 onward), without
CALCRECT. Public guest callers can request the combined wrapped measurement
directly, as the maintained handler test does.

## Checks and limits

This task performed source/adapter review only: zero new Node controls, tests,
builds, WASM instances, guest CPU runs, games, browser sessions, disassembly,
downloads, benchmarks, Boat boxes or workers. The cited assertions are maintained
coverage, not a claim that they passed during this task. Combined wrapped Ex/W
runtime behavior, original-game dialog layout/pixels and Windows equivalence
remain unexecuted here. The bounded finding does not claim exhaustive flag,
locale, long-word or mapping-mode correctness. No Windows reference was requested
or synthesized. No code change means no full build was required.
