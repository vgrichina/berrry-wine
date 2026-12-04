# Selected pen deletion and restored LineTo — 2026-12-04

Run: `scratch/runs/20261204-refill-gdi-selected-pen-lifetime/`.
This is emulated Windows GDI compatibility for guest applications.

Read first: the published selected-brush fix `3f8c8657c`, its note and
`test-gdi-selected-brush-lifetime.js`, `test-wat-gdi-state.js`,
`test-gdi-object-record-cache.js`, and existing pen/path deletion cleanup.
The state test saves/restores stock pen selections and deletes an already
deselected dynamic pen. The cache test checks record allocation and invalidation.
Neither tests deletion of a selected pen. Existing path tests deselect their
pens before deletion. No equivalent selected-pen lifetime test was found.

[DeleteObject](https://learn.microsoft.com/en-us/windows/win32/api/wingdi/nf-wingdi-deleteobject)
documents zero for an object currently selected into a DC and explicitly
includes pens. [LineTo](https://learn.microsoft.com/en-us/windows/win32/api/wingdi/nf-wingdi-lineto)
uses the current pen and excludes the ending point.

Inspection showed `gdi_object_delete_full` scanned live DC brush selections
only for type 2. Type 1 proceeded to `gdi_object_delete`, which cleared its
record without checking selections. One public compiled-x86 PUSH/CALL/RET
sequence reproduced the distinct missing path: CreatePen, SelectObject,
SaveDC, DeleteObject while still selected, replacement selection, RestoreDC,
MoveToEx and LineTo into a 5×4 top-down 32-bit DIB.

Baseline: DeleteObject returned 1; RestoreDC succeeded and GetCurrentObject
returned the original pen handle 4259842; LineTo returned 0 and all twenty
pixels retained sentinel `0x7b395173`. The baseline assertion failed only
after printing these observations; the finite supervised scope closed.

The repair extends the existing live-DC scan to type-1 pens, reading the pen
selection at DC offset 4; brushes retain offset 8 and their published behavior.
No other object type or SaveDC/RestoreDC behavior changes. Saved-state-only
references are outside this task. Source line count stays unchanged, preserving
the existing union-gate attributions.

The regression checks every public call's arguments, stack cleanup, stack
guards and nonvolatile registers. After refused deletion and restore, LineTo
paints exactly three literal `0x00112233` pixels and leaves seventeen sentinel
pixels. After deselection, deletion succeeds; the replacement pen independently
paints the same three positions `0x00446688`. All 34 public calls and 40 literal
pixels pass. Published brush regression, existing GDI state, object-record cache
and path tests pass, as does mandatory
`flock /tmp/wine-build.lock bash tools/build.sh`.

Evidence retains baseline/candidate modules and compiler facts, logs, finite
supervision receipts, source pin checks and exact relevant patches. The baseline
module is `a2f70e9b…`; the candidate is `3a1c1984…`. Concurrent unrelated D3D9
and Win16 changes mean these are not a whole-module isolated performance A/B;
the recorded GDI source pins identify the tested repair. This is a functional
public-call/pixel test, with no performance claim. All fixtures use one free
weighted emulator slot and finite supervision. No game, browser, Wine reference,
download, worker, deployment or Boat box was used; all box fields are null.

The first cache-test attempt stopped before instantiation because the render
artifact guard detected concurrent source changes during compilation; its
failed scope and log are retained separately from the fresh retry.
