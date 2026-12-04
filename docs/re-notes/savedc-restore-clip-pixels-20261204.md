# SaveDC/RestoreDC clipping in literal DIB pixels (2026-12-04)

Maintained assertions already cover this bounded drawing-compatibility task.
This assignment inspected source only: no test, build, guest, game, browser,
download, performance run, worker or Boat box was started. No defect was
demonstrated and no production or test change was needed.

## Exact maintained witness

`test/test-font-indirect-mapping.cjs:121-137` creates two 32x32 top-down,
32-bpp DIBs through public `CreateCompatibleDC`, `CreateDIBSection` and
`SelectObject`. The `call` helper at lines 61-67 resolves GDI32 exports using
the production GetProcAddress handler and calls real `$win32_dispatch` thunks;
it also checks argument counts, stdcall ESP, registers and stack canaries.
The small added WAT wrappers expose dispatch, initialization and allocator
access, not an alternative saved-state implementation. `bootRenderHarness`
uses production source and host imports.

The relevant middle save/restore sequence is:

1. Establish outer clip `[5,6,10,14)` and text COLORREF `0x00336699`.
2. `SaveDC(a.dc)` returns 2, retaining that outer state.
3. Narrow to `[6,8,9,12)` and change text COLORREF to `0x00663399`.
4. Draw the inner case using public `TextOutA(dc,3,4,"\xb3",1)`.
5. Assert `RestoreDC(a.dc,-1) == 1`.
6. Draw the outer case with the restored clip and distinct restored color.

The two cases are consecutive iterations of the loop at line 135; the outer
draw occurs after the inner iteration's restore. Both use a bundled Terminal
CP437 vertical bar, whose literal ink is column x=7 at y=4..15. Each draw first
resets canonical DIB bytes to `0xff`; expected bytes are built independently
from the literal glyph column, specified clip coordinates and literal color.
Every byte of the 4,096-byte DIB is compared, including background and the
fourth byte. The independent DIB must remain entirely `0xff`.

| Draw | Ink positions (inclusive) | Literal B,G,R,fourth bytes |
| --- | --- | --- |
| Inner, before relative restore | x=7, y=8..11 | `66 33 99 00` |
| Outer, after relative restore | x=7, y=6..13 | `33 66 99 00` |
| Final, after another relative restore | x=7, y=4..15 | `00 00 00 00` |

All other pixels are `ff ff ff ff`. Thus y=6,7,12,13 visibly distinguish
the restored outer clip from the narrowed clip. A failed restoration cannot
pass solely through matching private DC fields. The final draw restores the
initial unrestricted state. Public clip/state queries are additional checks.
`compare` accumulates mismatches, and the standalone entry point at line 160
asserts both `controlFailures` and `mappingFailures` equal zero.

## Production and coverage boundaries

`src/09a4-handlers-gdi.wat:2924` and `:2930` call `$gdi_dc_save` and
`$gdi_dc_restore` in `src/10f-gdi-dc.wat:491` and `:545`. Save copies the
explicit region with production region allocation/combine; restore selects
that retained clip through `$gdi_dc_clip_select` before purging snapshots.
Public TextOut reaches `$gdi_bitmap_text_out` in `src/10b-gdi-font.wat:2920`
and the canonical surface/clip raster path. No JS saved-fields model drives
these expectations.

This is a whole-DIB literal comparison of a sparse glyph, not a solid fill of
the entire clip rectangle. It demonstrates vertical rectangular clip recovery
and restored drawing color; x=7 lies inside both clips, so their differing
horizontal edges are not independently exercised. It resets bytes between
draws rather than retaining two colors in one final grid. These are explicit
limits of the sufficient maintained witness, not fresh execution results.
Selected-object lifetime, counter wrap, mapping matrices, display composition
and original-game execution are outside this assignment. The private-helper
clip/state assertions in `test/test-wat-gdi-state.js:261-307` alone would not
have met the public drawing requirement.

## Evidence and recovery

Run directory: `scratch/runs/20261204-savedc-restore-clip-pixels/`.
`review.json` pins inspected files and the Git base; `relevant-foreign.patch`
preserves relevant pre-existing binary Git diffs without adopting them.
`owned-note.patch` preserves this new note. `publication.json` records the
note-only commit and strict-SSH immediate pull/push verification. `result.json`
is written last and explicitly records zero runtime executions. Tests and
locked full build were intentionally not run on this source-only stop path.
No emulator slot or owned emulator process was acquired; box ID, state, expiry
and stop receipt are all null.
