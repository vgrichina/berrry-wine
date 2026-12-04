# Selected compatible bitmap lifetime (2026-12-04)

Run: `scratch/runs/20261204-refill-gdi-selected-bitmap-lifetime/`.

Following selected-brush `3f8c8657c` and selected-pen `d4803c501`, no equivalent public selected-bitmap refusal/pixel regression existed. Read bitmap backing-ownership, compatible-bitmap, public bitmap/region and DC-state tests first. The DC-state cleanup still expected successful deletion while its bitmap was selected.

The new public x86 fixture creates a 3x2 compatible bitmap in a live memory DC. Six distinct COLORREF values establish both dimensions and channel order. Baseline DeleteObject returned 1; GetCurrentObject retained the handle but all six GetPixel calls and six later SetPixel calls returned CLR_INVALID. Candidate DeleteObject returns 0, retains all six original pixels, and permits six different pixel writes/readbacks. Deselecting returns the bitmap handle; deletion then returns 1 and repeated deletion returns 0. All 48 public calls check stdcall stack cleanup, stack guards, argument words and EBX/ESI/EDI/EBP preservation.

The bitmap-type arm of `gdi_object_delete_full` now calls the existing `gdi_bitmap_selected_elsewhere(handle, 0)` before retiring GL/presentation/backing storage. The existing helper scans live DC entries; zero excludes no live DC. This adds three lines and preserves pen/brush and font arms. The existing DC-state test now restores the stock bitmap before its successful deletion assertion. No saved-only selection semantics are claimed.

Validation: new regression, selected-brush, selected-pen, DC-state, compatible-bitmap and bitmap backing-ownership tests; mandatory locked full build. Exact logs, patches and final status are in the run directory. An initial build failure from the concurrent host-audio callback-census change is retained separately and was reported to its owner.

Publication: the new regression and the two minimal existing-file edits remain uncommitted because `src/10e-gdi-metafile.wat` also contains the active font worker's guard. An explicit-path commit would capture that foreign code. The run retains `own.patch` (three-line guard plus one-line bitmap cleanup), `new-test.patch`, and the complete relevant shared-path diff. Only this independent note is committed. The font worker owns the necessary relocation of existing union-gate line pins for both insertions; no attribution proof is relaxed.

The first compatible-bitmap retry was required solely by the render harness detecting concurrent source drift before instantiation. A pinned-module attempt also failed before instantiation after an evidence script compared the module hash with the facts' source-build hash field; the corrected script checks `artifact.sha256`, and the fresh pinned run passes. Both closed failures are retained honestly.

Final validation: all six focused tests pass, pinned module `7118b4dbc2a5414e52d8f38bb90ef3f749e15919e2e87e75b25e871579de8750` passes the new regression, and `flock /tmp/wine-build.lock bash tools/build.sh` passes (55 processes, source reads x47.932). The audio review and GDI attribution relocation are resolved in the tested shared tree. No Boat box, game/browser route, reference Wine run or worker was created.

## Linked functional repair — 17:57 successor

Run `20261204-refill-1757-api-linked-repairs` claims the released linked
PolyPolygon 5007, GetFileAttributesExA/W 5008/5009, and SetBitmapDimensionEx
5010 repairs together. Their IDs are preserved. Generator specifications now
reproduce the exact table, hash and dispatch outputs starting from committed
5006; the projected union gate also passes with foreign changes excluded.
The original PolyPolygon fixture additionally requires the released three-line
selected-bitmap deletion guard. That guard, its dependent fixture and the
one-line original GDI-state bitmap deselection are part of this bounded chain.
The bitmap-dimension implementation fixture now checks that a refused selected
bitmap deletion preserves the literal logical SIZE. No original oracle was
weakened. Foreign font, path, text, filesystem and staged hunks are preserved.

Validation/publication details are recorded in the run result. Early build
queue and pre-runtime isolation scopes were terminated by the hard 6 GB disk
guard; those are UNKNOWN, not passes. No guest assertions ran in those scopes.
No Wine, Python, workers, game media or Boat boxes are used.

This successor did **not publish** the chain. Five mandatory-build scopes
ended UNKNOWN under the disk guard (including queued and first-sample stops);
one printed compiler completion but never completed the full command. The
isolated HEAD-plus-linked-patch module compiled and its PolyPolygon subtest
passed 44 calls and all 96 literal pixels, but the encompassing scope was
then disk-terminated as Ex started. Ex and bitmap runtime results are UNKNOWN
for this successor, including the added selected-logical-SIZE case. Historical
1747/1751 passes are not transferred. No failed assertion was retried or
weakened. Exact production, generated rows/imports/exports, required lifecycle
dependency, fixtures and notes remain together as uncommitted WIP. Recovery
uses the recorded base commit plus `reviewed.patch` in this run. Foreign
source and the ordinary index were not changed by staging or publication.

## Linked feature completion, 20261204-linked-api-complete-2318

The type-3 selected-bitmap deletion guard is published with bitmap dimensions and their storage cleanup, preserving the already published type-4 selected-font guard. The original selected-bitmap fixture passes on canonical and compatibility modules (48 calls, 18 pixel reads and 12 writes); original GDI-state, public bitmap/region and selected-font controls pass too.

The author ran a fresh full `flock /tmp/wine-build.lock bash tools/build.sh`
successfully after the focused and adjacent checks. Generated API, dispatch,
KERNEL32, import-signature, layout and union checks pass without renumbering.
The first adjacent projection scope failed before assertions because the
evidence loader did not intercept descriptor reads; correcting that loader
made a fresh scope pass, with production code and original assertions unchanged.
Exact Git projection, unique modules, logs and finite native scope receipts:
`scratch/runs/20261204-linked-api-complete-2318/` (`result.json` written last).
No browser/gameplay, performance, Windows reference or public deployment claim.
