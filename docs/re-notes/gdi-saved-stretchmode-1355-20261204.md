# Saved StretchBlt mode investigation, 2026-12-04

Stopped at the mode-sensitive pixel-oracle prerequisite. No production edit,
new regression test, emulator execution, or reproduced SaveDC/RestoreDC defect.
The requested test path `test/test-gdi-saved-stretchmode-1355.js` was not created.
This is Windows 98 emulator compatibility investigation only.

Inspected coverage:

- `test/test-stretchblt-bounds.js` already has public x86-dispatch COLORONCOLOR
  3x2 to 5x4 asymmetric scaling with six literal source colors, all 168
  destination bytes including border, and source preservation. Its larger
  matrix saves/restores DC state and queries GetStretchBltMode, but does not
  change that mode between SaveDC and RestoreDC. It is not equivalent to the
  requested combined transition. Its clipped-color control also pins mapping.
- `test/test-gdi-stretch-nearest-map.js` pins the emulator's floor sampling
  through internal raster exports across 14 ratios. It is an implementation
  regression oracle, not Windows reference evidence for mode differences.
- `test/test-wat-gdi-raster.js` and `test/test-wat-gdi-raster-handlers.js` cover
  nearest-neighbor pixels and signed extents without restored-mode proof.
- `test/test-wat-gdi-state.js` checks nested saves, relative/absolute restores,
  selection, text color, auxiliary fields and clips. It does not change and
  pixel-prove stretch mode. The public-state-format suite saves graphics and
  system-palette modes instead.

Public contract sources inspected:

- [SaveDC](https://learn.microsoft.com/en-us/windows/win32/api/wingdi/nf-wingdi-savedc)
  saves selected objects and graphics modes; a positive result identifies state.
- [RestoreDC](https://learn.microsoft.com/en-us/windows/win32/api/wingdi/nf-wingdi-restoredc)
  restores that same DC; -1 consumes the latest saved state. Success is nonzero.
- [SetStretchBltMode](https://learn.microsoft.com/en-us/windows/win32/api/wingdi/nf-wingdi-setstretchbltmode)
  returns the previous mode. COLORONCOLOR discards eliminated pixel data;
  BLACKONWHITE combines it with AND, WHITEONBLACK with OR. HALFTONE uses
  averaging and requires resetting the brush origin.
- [StretchBlt](https://learn.microsoft.com/en-us/windows/win32/api/wingdi/nf-wingdi-stretchblt)
  uses the destination DC's stretch mode, transforms source and destination
  coordinates, and returns nonzero on success.
- [Scaling an Image](https://learn.microsoft.com/en-us/windows/win32/gdi/scaling-an-image)
  describes the reduction-mode differences but does not specify the exact
  retained source pixel phase for asymmetric COLORONCOLOR reduction.

Source inspection at the commit and hashes in `inspection.json`:
`GdiDcState.stretch_blt_mode` is at offset 80 inside the 96-byte state record.
The public setter/getter access this field, and SaveDC/RestoreDC copy the whole
record. That suggests state storage is present; it is not a runtime pass.
The public StretchBlt handler consumes eleven arguments (stdcall stack advance
48 bytes including return address), maps rectangles and enters the raster path.
Neither its nearest-neighbor fast32 scaling nor the generic scaling path reads
the stretch-mode field to choose filtering. Both select source pixels by floor
mapping. This is a static mode-independence finding, not a reproduced regression
in restoration. No disjoint production-function ownership was requested.

An expansion repeats pixels but eliminates none, so the existing literal
COLORONCOLOR expansion would not discriminate restoration from AND/OR modes.
A getter assertion plus the same expansion would check state and scaling
separately, without establishing the requested causal pixel proof. A useful
reduction needs a mode-sensitive reference and exact retained-pixel expectation;
the inspected Microsoft pages do not establish that literal phase. HALFTONE
would introduce another oracle and brush-origin concerns. Do not copy the
emulator's floor rule into a purported Windows contract.

Before resuming this exact pixel-proof task, obtain an owner-provided real
Windows VM reference for one tiny asymmetric reduction, including full input
and output bytes before mode change and after RestoreDC. No Wine reference was
used. No claim is made that every possible contract-level oracle requires a VM;
this bounded investigation stops rather than broadening its matrix.

ABI, full output guards and cleanup were inspected in the existing public
stretch fixture: stack sentinels, argument preservation, bounded dispatch,
stdcall ESP, literal output/source buffers, selection restoration and object/DC
deletion are present. That fixture does not establish full allocation guards,
nonvolatile-register checks or failure-path finally cleanup for a new test.
None of these were executed or accepted as passing in this task.

Evidence: `scratch/runs/20261204-refill-1355-gdi-saved-stretchmode/` contains
inspection identities, relevant working-tree binary diff and this new-file
patch; result.json is published last. Documentation only: no code commit and
no build or focused runtime test. Foreign WIP remains untouched. No module,
media or source-tree copies, workers, emulator slots or benchmark boxes were
used. Box ID/state/expiry/create/stop receipt are all null.
