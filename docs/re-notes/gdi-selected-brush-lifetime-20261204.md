# Selected brush deletion and restored PatBlt — 2026-12-04

Run: `scratch/runs/20261204-refill-gdi-selected-brush-lifetime/`.
This is emulated Windows GDI compatibility for guest applications.

Microsoft's [DeleteObject documentation](https://learn.microsoft.com/en-us/windows/win32/api/wingdi/nf-wingdi-deleteobject)
specifies zero when the object is currently selected into a DC.
[SelectObject](https://learn.microsoft.com/en-us/windows/win32/api/wingdi/nf-wingdi-selectobject)
replaces the selected object of the same type and returns the previous handle.
[SaveDC](https://learn.microsoft.com/en-us/windows/win32/api/wingdi/nf-wingdi-savedc)
saves selected objects, including the brush;
[RestoreDC](https://learn.microsoft.com/en-us/windows/win32/api/wingdi/nf-wingdi-restoredc)
restores and consumes that state. This investigation makes no assertion about
deletion when an object is referenced only by a saved state.

Existing coverage was checked before adding a regression:

- `test-wat-gdi-state.js:249` selects a brush, and its nested saves/restores
  check pens, modes and clipping. Its cleanup previously expected successful
  deletion of that still-selected brush; cleanup now restores the stock brush.
- `test-gdi-object-record-cache.js` checks object allocation/cache behavior,
  without selected-object deletion.
- `test-gdi-patblt-brush.js` checks public pattern-origin pixels and ordinary
  solid-brush PatBlt, without deletion across a saved selection.
- `test-brush-origin-mapping.cjs` saves/restores brush origin and paints a
  selected pattern; it deselects the brush before deleting it.

The new single sequence uses real x86 PUSH/CALL/RET instructions and public
LoadLibraryA/GetProcAddress GDI entry points. It selects a solid brush, saves
the DC, attempts deletion while still selected, selects another brush,
restores the DC, then performs an ordinary PATCOPY into a 5×4 top-down DIB.
Both the six painted pixels and fourteen untouched pixels have literal expected
values. Stack guards, arguments, stack cleanup and nonvolatile registers are
checked for every call. After deselection, successful deletion is checked;
the replacement brush then paints a second literal whole-bitmap control.

Baseline `baseline-detail.log`: DeleteObject returned 1; RestoreDC succeeded
and GetCurrentObject returned the original handle 4259842; PatBlt returned 0
and all twenty pixels retained sentinel `0x7b395173`. Thus the saved handle
survived but its object had been deleted. The earlier `baseline.log` stopped
at the same PatBlt failure before observations were printed; both scopes exited.

The fix checks live DC brush selections before freeing a type-2 object in
`gdi_object_delete_full`. It refuses the deletion with zero, preserving the
brush record. It does not change SaveDC/RestoreDC or expand deletion policy
for other object types. No lifetime matrix was added.

Validation: the new regression passes all 31 public calls and both complete
20-pixel images. The existing state test, object-record cache tests (6/6), and
PatBlt brush tests pass. The union gate's eleven existing variant site keys
were shifted by sixteen lines to follow the added code; their attributions
are unchanged. Initial build attempts exposed an invalid global spelling
(corrected to the existing DC-table mark slot 2), then these line references;
the failed logs are retained alongside the final build evidence.
The geometry suite (9/9, plus 562 public polygon calls) and path suite (28/28)
also pass. Mandatory `flock /tmp/wine-build.lock bash tools/build.sh` passes.
The retained candidate module's compiler-input hashes matched all current
source inputs at the recorded drift check. Every runtime used one weighted
emulator lock and finite native supervision, with no leaks. No reference Wine
run, game/browser route, benchmark, download, worker or Boat box was used.
