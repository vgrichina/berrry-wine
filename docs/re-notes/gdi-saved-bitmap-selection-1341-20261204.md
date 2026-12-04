# Saved bitmap selection and independent DIB storage

Run: `20261204-refill-1341-gdi-saved-bitmap-selection`.

No defect reproduced. Production remained read-only. Added one public x86 GDI
sequence in `test/test-gdi-saved-bitmap-selection-1341.js` after inspecting
`test-gdi-selected-bitmap-lifetime.js`, the selected pen/brush/font lifecycle
tests, `test-wat-gdi-state.js`, and the other SaveDC/RestoreDC consumers.
Those cover deletion refusal, other object selections, and saved drawing modes,
origins and clips; none switches DIB bitmap selection across a save/restore and
checks both literal pixel buffers.

[SaveDC](https://learn.microsoft.com/en-us/windows/win32/api/wingdi/nf-wingdi-savedc)
includes selected bitmaps in the saved state.
[RestoreDC](https://learn.microsoft.com/en-us/windows/win32/api/wingdi/nf-wingdi-restoredc)
restores that state and consumes the saved entry.
[CreateDIBSection](https://learn.microsoft.com/en-us/windows/win32/api/wingdi/nf-wingdi-createdibsection)
provides direct pixel storage, released by DeleteObject when hSection is NULL;
the test calls GdiFlush before inspecting it. These are current Microsoft public
contracts, not a measured Windows 98 reference run.

The production handlers delegate selection to `gdi_dc_select_owned_object` and
save/restore to `gdi_dc_save`/`gdi_dc_restore` in `src/10f-gdi-dc.wat`.
The latter copy the canonical DC record into/out of a saved node. The selected
bitmap handle belongs to that state; bitmap pixel storage is owned separately.

The test creates two 3x2 top-down 32-bit BI_RGB DIBs with distinct literal BGRX
bytes. It selects A, saves, selects B, and draws one pixel into B. It verifies
A unchanged, restores, observes A through GetCurrentObject(OBJ_BITMAP), checks
both buffers unchanged by restoration, and draws a different pixel into A.
B retains its changed pixel. Both entire 4096-byte emulator allocations are
checked at every checkpoint, including all six pixels and every unused tail
byte. Pointer outputs have 16 surrounding guard bytes; the complete 40-byte
BITMAPINFO inputs and their guards remain unchanged.

Every public call checks finite return, stdcall ESP, argument words, CALL return
address, all stack bytes outside the call frame, EBX/ESI/EDI/EBP, immutable
generated code and strings, and released span cursor. Cleanup restores the stock
bitmap, deletes both DIBs and the memory DC, unloads GDI32 through FreeLibrary,
and frees all authored guest allocations. Span overflow is zero.

Validation: `node test/test-gdi-saved-bitmap-selection-1341.js` passed, 32 public
calls, including a final run after adding the CALL return-word assertion.
`flock /tmp/wine-build.lock bash tools/build.sh` passed. Both focused runs used
module SHA-256 `23af183798377320dd476597d208cf6ff9da134929b54df8ec4ad20b757b97de`;
the locked build left this module unchanged. Logs, relevant foreign WIP diff,
source hashes and native supervisor receipts are retained in the run directory.

Limits: one ordinary single-threaded synthetic emulator fixture, one relative
restore, one memory DC, two 32-bit DIBs. The page-tail check is emulator-specific.
No Windows VM/Wine reference, browser, game, performance, nested saves, deletion
while saved, cross-DC ownership or other bitmap formats were tested. No bench
box was created (box ID/state/expiry/stop receipt: null). Each emulator run held
one global slot; the build held no emulator slot. Task artifacts stay below
8 MiB, with free-space samples above the 6000000000-byte owner floor.
